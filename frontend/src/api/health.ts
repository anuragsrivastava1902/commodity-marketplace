import { api } from './client';

export interface HealthData {
  status: 'ok';
  uptimeSeconds: number;
  timestamp: string;
  environment: string;
}

export function getHealth(signal?: AbortSignal) {
  return api.get<HealthData>('/health', signal);
}
