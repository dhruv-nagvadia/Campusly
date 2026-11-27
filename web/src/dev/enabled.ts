import { API_MODE } from '@/api/baseQuery';

/** Demo helpers (dev panel, demo SMS, demo accounts) exist only with the simulated backend, in development or when asked for. */
export const DEMO_TOOLS = API_MODE === 'mock' && (import.meta.env.DEV || import.meta.env.VITE_SHOW_DEV_TOOLS === 'true');
