import { getAllStates } from '../../../gateways/db/automation-store.adapter';

export async function getStatesUsecase() {
  const states = await getAllStates();

  return {
    success: true,
    states,
    result: Object.values(states),
  };
}
