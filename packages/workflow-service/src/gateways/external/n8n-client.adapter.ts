import axios from 'axios';
import { envConfig } from '../../config/env.config';

function getN8nHeaders(): Record<string, string> {
  const key = envConfig.n8nApiKey?.trim();
  const headers: Record<string, string> = {};

  if (key) {
    headers['X-N8N-API-KEY'] = key;
  }

  return headers;
}

function getN8nErrorMessage(error: any, fallback: string) {
  const responseData = error?.response?.data;

  if (typeof responseData === 'string' && responseData.trim()) {
    return responseData;
  }

  if (responseData && typeof responseData === 'object') {
    if (typeof responseData.message === 'string') {
      return responseData.message;
    }
    if (typeof responseData.error === 'string') {
      return responseData.error;
    }
  }

  return fallback;
}

function normalizeN8nApiError(error: any, operation: string) {
  const status = error?.response?.status;
  if (status === 401) {
    return new Error(
      `n8n API authentication failed during ${operation}. Create a Public API key in n8n and set the same value as N8N_API_KEY in the workflow-service environment.`,
    );
  }
  if (status === 403) {
    return new Error(
      `n8n denied permission for ${operation}. Check the Public API key scopes in n8n.`,
    );
  }
  return error;
}

export async function createN8nWorkflow(workflowPayload: any) {
  const url = `${envConfig.n8nUrl}/api/v1/workflows`;

  console.log(`Calling: ${url}`);

  try {
    const response = await axios.post(url, workflowPayload, {
      headers: getN8nHeaders(),
      timeout: 30000,
    });
    return response.data;
  } catch (error: any) {
    const status = error?.response?.status;
    const message = getN8nErrorMessage(
      error,
      'Invalid workflow payload sent to n8n',
    );

    if (status === 400) {
      throw new Error(`Invalid workflow payload sent to n8n: ${message}`);
    }

    if (status === 401) {
      throw normalizeN8nApiError(error, 'workflow creation');
    }

    throw error;
  }
}

export async function activateN8nWorkflow(workflowId: string, data: any) {
  const url = `${envConfig.n8nUrl}/api/v1/workflows/${workflowId}/activate`;

  console.log(`🔄 Activating workflow: ${url}`);

  try {
    const response = await axios.post(url, data, {
      headers: getN8nHeaders(),
      timeout: 30000,
    });
    return response.data;
  } catch (error: any) {
    const status = error?.response?.status;

    if (status === 404) {
      throw new Error(`Workflow ${workflowId} not found in n8n`);
    }

    if (status === 401 || status === 403) {
      throw normalizeN8nApiError(error, 'workflow activation');
    }

    if (status === 409) {
      const message = getN8nErrorMessage(
        error,
        `Workflow ${workflowId} could not be activated because of a conflict`,
      );
      throw new Error(`n8n workflow activation conflict: ${message}`);
    }

    throw error;
  }
}

export async function deactivateN8nWorkflow(workflowId: string) {
  const url = `${envConfig.n8nUrl}/api/v1/workflows/${workflowId}/deactivate`;
  const response = await axios.post(
    url,
    {},
    {
      headers: getN8nHeaders(),
      timeout: 30000,
    },
  );
  return response.data;
}

export async function updateN8nWorkflow(workflowId: string, data: any) {
  const url = `${envConfig.n8nUrl}/api/v1/workflows/${workflowId}`;
  const response = await axios.patch(url, data, {
    headers: getN8nHeaders(),
    timeout: 30000,
  });
  return response.data;
}

export async function deleteN8nWorkflow(workflowId: string) {
  const url = `${envConfig.n8nUrl}/api/v1/workflows/${workflowId}`;
  const response = await axios.delete(url, {
    headers: getN8nHeaders(),
    timeout: 30000,
  });
  return response.data;
}

export async function triggerN8nWebhook(
  path: string,
  method: string = 'GET',
  data: any = null,
) {
  const url = `${envConfig.n8nUrl}/webhook/${path}`;

  console.log(`➡️ Forwarding ${method} event to ${url}`);

  const response = await axios.request({
    method,
    url,
    data: method !== 'GET' ? data : undefined,
    headers: getN8nHeaders(),
    timeout: 30000,
  });

  return response.data;
}

export async function getN8nWorkflowDetails(workflowId: string) {
  const url = `${envConfig.n8nUrl}/api/v1/workflows/${workflowId}`;

  console.log(`Calling: ${url}`);

  try {
    const response = await axios.get(url, {
      headers: getN8nHeaders(),
      timeout: 30000,
    });
    return response.data;
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new Error(`Workflow ${workflowId} not found in n8n`);
    }
    throw normalizeN8nApiError(error, 'workflow details request');
  }
}

export async function listN8nWorkflows() {
  const url = `${envConfig.n8nUrl}/api/v1/workflows`;

  console.log(`Calling: ${url}`);

  try {
    const response = await axios.get(url, {
      headers: getN8nHeaders(),
      timeout: 30000,
    });
    return response.data;
  } catch (error: any) {
    throw normalizeN8nApiError(error, 'workflow list request');
  }
}

export async function listN8nExecutions(limit = 100) {
  const url = `${envConfig.n8nUrl}/api/v1/executions`;

  console.log(`Calling: ${url}`);

  try {
    const response = await axios.get(url, {
      headers: getN8nHeaders(),
      params: { limit, includeData: false },
      timeout: 30000,
    });
    return response.data;
  } catch (error: any) {
    throw normalizeN8nApiError(error, 'execution history request');
  }
}
