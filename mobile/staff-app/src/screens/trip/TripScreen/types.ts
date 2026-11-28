import type { RiderStatus } from '@/redux/api/trip/types';

export interface RiderRow {
  id: string;
  name: string;
  initials: string;
  classLabel: string;
  status: RiderStatus;
}
