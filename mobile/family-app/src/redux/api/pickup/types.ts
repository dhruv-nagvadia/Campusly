export type PickupStatus = 'pending' | 'approved' | 'declined';

export interface PickupRequest {
  id: string;
  personName: string;
  initials: string;
  relation: string;
  verification: string;
  studentName: string;
  classLabel: string;
  requestedAt: string;
  pickupAt: string;
  reason: string;
  status: PickupStatus;
  /** Four digits the guard checks; set after approval. */
  releaseCode: string | null;
}

export interface DecidePickupBody {
  id: string;
  decision: 'approve' | 'decline';
}
