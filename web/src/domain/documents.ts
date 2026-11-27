/**
 * The document vault of a Trust: which documents are asked for depends on how the Trust is registered
 * (flow 3 brief, section 5). Used by the screens and by the mock server.
 */

export const REGISTERED_AS = ['trust', 'society', 'section8'] as const;
export type RegisteredAs = (typeof REGISTERED_AS)[number];

export const REGISTERED_AS_LABELS: Record<RegisteredAs, string> = {
  trust: 'Public Charitable Trust',
  society: 'Society',
  section8: 'Section 8 Company',
};

export type NeededFor = 'Profile' | 'Payment checks' | 'Profile and payment checks' | 'Only if it applies';

export interface DocumentType {
  key: string;
  label: string;
  /** Which registration asks for it; undefined = every registration. */
  only?: RegisteredAs;
  required: boolean;
  neededFor: NeededFor;
  hint?: string;
}

const AUTH_HINT = 'Trust and Society: authorisation letter or power of attorney. Section 8 Company: board resolution or power of attorney.';

export const DOCUMENT_TYPES: DocumentType[] = [
  { key: 'org_pan', label: 'Organization PAN card', required: true, neededFor: 'Profile and payment checks', hint: 'The name must match the registration and the bank account.' },
  { key: 'signatory_pan', label: 'Signatory PAN card', required: true, neededFor: 'Payment checks', hint: 'Same person as the address proof.' },
  { key: 'signatory_address', label: 'Signatory address proof', required: true, neededFor: 'Payment checks', hint: 'Aadhaar (masked is fine), Voter ID or Passport.' },
  { key: 'signatory_authorisation', label: 'Authorisation of the signatory', required: true, neededFor: 'Payment checks', hint: AUTH_HINT },
  { key: 'beneficial_owner', label: 'Beneficial owner declaration', required: true, neededFor: 'Payment checks', hint: 'Form with the PAN of each person above the ownership limit.' },
  { key: 'tax_exemption', label: '12A / 80G / 10AC certificate', required: false, neededFor: 'Only if it applies', hint: 'Needed only for donation receipts.' },

  { key: 'trust_deed', label: 'Trust deed', only: 'trust', required: true, neededFor: 'Profile and payment checks', hint: 'Complete copy, notarised or verified by the registrar.' },
  { key: 'trust_registration', label: 'Trust registration certificate', only: 'trust', required: true, neededFor: 'Profile and payment checks', hint: 'Issued by the Charity Commissioner.' },
  { key: 'trustee_list', label: 'List of trustees and beneficiaries', only: 'trust', required: true, neededFor: 'Payment checks', hint: 'On the Trust letterhead, signed.' },
  { key: 'darpan_trust', label: 'DARPAN declaration', only: 'trust', required: false, neededFor: 'Only if it applies', hint: 'Only for non-profit trusts: no individual holds profit or a share.' },

  { key: 'society_registration', label: 'Society registration certificate', only: 'society', required: true, neededFor: 'Profile and payment checks' },
  { key: 'bye_laws', label: 'Bye-laws or memorandum', only: 'society', required: true, neededFor: 'Profile and payment checks', hint: 'All pages. Files with missing pages are sent back.' },
  { key: 'society_members', label: 'List of members', only: 'society', required: true, neededFor: 'Payment checks', hint: 'Certified by the Registrar of Societies.' },

  { key: 'incorporation', label: 'Certificate of incorporation', only: 'section8', required: true, neededFor: 'Profile and payment checks', hint: 'Shows the 21 character CIN.' },
  { key: 'moa', label: 'Memorandum of Association (MOA)', only: 'section8', required: true, neededFor: 'Payment checks' },
  { key: 'aoa', label: 'Articles of Association (AOA)', only: 'section8', required: true, neededFor: 'Payment checks' },
  { key: 'directors_list', label: 'List of directors', only: 'section8', required: true, neededFor: 'Payment checks' },
  { key: 'darpan_s8', label: 'DARPAN registration proof', only: 'section8', required: false, neededFor: 'Only if it applies' },
];

export function documentTypeByKey(key: string): DocumentType | undefined {
  return DOCUMENT_TYPES.find((d) => d.key === key);
}

/** Types that apply to a registration. Without a registration only the common ones apply. */
export function documentTypesFor(registeredAs: RegisteredAs | null): DocumentType[] {
  return DOCUMENT_TYPES.filter((d) => !d.only || d.only === registeredAs);
}

export type DocumentGroup = 'common' | 'specific' | 'option';

export function groupOf(type: DocumentType): DocumentGroup {
  if (!type.required) return 'option';
  return type.only ? 'specific' : 'common';
}

/** Upload rules (flow 2 decision: 5 MB, superseding the SRS). */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const DOCUMENT_TYPE_ERROR = 'This file type is not allowed. Choose a PDF, JPG or PNG.';
export const DOCUMENT_SIZE_ERROR = 'This file is larger than 5 MB.';

export function checkDocumentFile(name: string, size: number): string | null {
  if (!/\.(pdf|jpe?g|png)$/i.test(name)) return DOCUMENT_TYPE_ERROR;
  if (size > MAX_DOCUMENT_BYTES) return DOCUMENT_SIZE_ERROR;
  return null;
}

export type DocumentStatus = 'missing' | 'uploaded' | 'in_review' | 'verified' | 'needs_new_file';

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  missing: 'Missing',
  uploaded: 'Uploaded',
  in_review: 'In review',
  verified: 'Verified',
  needs_new_file: 'Needs a new file',
};

/** Statuses that count as "uploaded" in the x of N progress. */
export const isUploaded = (s: DocumentStatus) => s !== 'missing' && s !== 'needs_new_file';
