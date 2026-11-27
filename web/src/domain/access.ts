/**
 * Trust access levels and what each may do (flow 3 brief, section 1). One definition used by the
 * screens (to hide or disable buttons) and by the mock server (to refuse the call).
 */

export const ACCESS_LEVELS = ['Owner', 'Full access', 'Approver', 'View only'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** Levels that can be picked when inviting or editing. Owner is only given through "Make owner". */
export const GRANTABLE_LEVELS = ['Full access', 'Approver', 'View only'] as const;

export const MAX_OWNERS = 2;

export const ACCESS_DESCRIPTIONS: Record<AccessLevel, string> = {
  Owner: 'Everything, including billing, ownership changes and the data processing agreement.',
  'Full access': 'Edits the Trust profile, documents and members who are not Owners. No billing.',
  Approver: 'Sees everything and approves requests. Cannot change the Trust setup.',
  'View only': 'Sees everything and changes nothing.',
};

export const GOVERNANCE_ROLES = ['Chairman', 'Managing Trustee', 'Trustee', 'Secretary', 'Treasurer', 'MD / Director', 'CEO'] as const;
export type GovernanceRole = (typeof GOVERNANCE_ROLES)[number];

export interface Capabilities {
  /** Edit profile and settings, upload documents, skip a checklist step. */
  editSetup: boolean;
  /** Invite, edit, resend and remove members who are not Owners. */
  manageMembers: boolean;
  /** Edit or remove an Owner, make someone an Owner. */
  manageOwners: boolean;
  /** Accept the data processing agreement and request a data export. */
  ownerActions: boolean;
  readOnly: boolean;
}

export function isAccessLevel(value: string | undefined): value is AccessLevel {
  return !!value && (ACCESS_LEVELS as readonly string[]).includes(value);
}

export function capabilitiesFor(level: string | undefined): Capabilities {
  const owner = level === 'Owner';
  const full = owner || level === 'Full access';
  return { editSetup: full, manageMembers: full, manageOwners: owner, ownerActions: owner, readOnly: !full };
}

export const VIEW_ONLY_BANNER = 'You have view-only access. You cannot change anything here.';
