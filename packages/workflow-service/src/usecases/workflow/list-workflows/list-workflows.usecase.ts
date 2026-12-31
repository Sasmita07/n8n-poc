import { listN8nWorkflows } from '../../../gateways/external/n8n-client.adapter';
import { storeWorkflow } from '../../../gateways/db/automation-store.adapter';

export async function listWorkflowsUsecase() {
  console.log('📋 Fetching all workflows');

  const response = await listN8nWorkflows();
  const result = Array.isArray(response)
    ? response
    : Array.isArray(response?.data)
      ? response.data
      : [];

  await Promise.all(
    result
      .filter((workflow: any) => workflow?.id)
      .map((workflow: any) => storeWorkflow(workflow.id, workflow)),
  );

  return {
    success: true,
    message: 'Workflows retrieved',
    total: result.length,
    result,
  };
}
