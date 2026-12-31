import { getState } from '../../../gateways/db/automation-store.adapter';

export async function getStateByIdUsecase(type: string, id: string) {
  const status = await getState(`${type}:${id}`);

  return {
    type,
    id,
    status,
    lastUpdate: new Date(),
  };
}
