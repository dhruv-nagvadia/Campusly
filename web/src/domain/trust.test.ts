import { describe, expect, it } from 'vitest';
import { trustProfileSchema, inviteMemberSchema } from '@/lib/validation';
import { capabilitiesFor } from './access';
import { checkDocumentFile, documentTypesFor, groupOf } from './documents';

describe('access levels', () => {
  it('lets Owner do everything and Full access everything except owner actions', () => {
    expect(capabilitiesFor('Owner')).toMatchObject({ editSetup: true, manageMembers: true, manageOwners: true, ownerActions: true, readOnly: false });
    expect(capabilitiesFor('Full access')).toMatchObject({ editSetup: true, manageMembers: true, manageOwners: false, ownerActions: false });
  });

  it('keeps Approver and View only read-only, and treats an unknown level as read-only', () => {
    for (const level of ['Approver', 'View only', undefined, 'Anything']) {
      expect(capabilitiesFor(level)).toMatchObject({ editSetup: false, manageMembers: false, readOnly: true });
    }
  });
});

describe('document list', () => {
  const required = (kind: 'trust' | 'society' | 'section8' | null) => documentTypesFor(kind).filter((d) => d.required).length;

  it('asks for 8 required documents from a Trust, 8 from a Society and 9 from a Section 8 Company', () => {
    expect(required('trust')).toBe(8);
    expect(required('society')).toBe(8);
    expect(required('section8')).toBe(9);
  });

  it('asks only the common documents until the Trust says how it is registered', () => {
    expect(required(null)).toBe(5);
    expect(documentTypesFor(null).every((d) => !d.only)).toBe(true);
  });

  it('groups option documents apart from the required ones', () => {
    const groups = documentTypesFor('trust').map(groupOf);
    expect(groups.filter((g) => g === 'option')).toHaveLength(2);
    expect(groups.filter((g) => g === 'specific')).toHaveLength(3);
  });

  it('accepts PDF, JPG and PNG up to 5 MB only', () => {
    expect(checkDocumentFile('deed.PDF', 1000)).toBeNull();
    expect(checkDocumentFile('scan.jpeg', 5 * 1024 * 1024)).toBeNull();
    expect(checkDocumentFile('notes.docx', 10)).toBe('This file type is not allowed. Choose a PDF, JPG or PNG.');
    expect(checkDocumentFile('big.png', 5 * 1024 * 1024 + 1)).toBe('This file is larger than 5 MB.');
  });
});

describe('profile and invite schemas', () => {
  const profile = {
    registeredAs: 'trust',
    legalName: 'Demo Education Trust',
    registrationNo: 'E/4521/Ahmedabad',
    registrationDate: '2009-06-15',
    pan: ' abcte1234f ',
    twelveAB: '',
    eightyG: '',
    gstRegistered: false,
    gstin: '',
    address: '12, Demo Campus Road',
    city: 'Ahmedabad',
    district: '',
    pin: '380058',
    state: 'Gujarat',
    officialEmail: '',
    phone: '',
    website: '',
    language: 'en',
    timezone: 'Asia/Kolkata',
    logoName: '',
  };

  it('upper-cases the PAN and needs a GSTIN only when registered for GST', () => {
    expect(trustProfileSchema.parse(profile).pan).toBe('ABCTE1234F');
    expect(trustProfileSchema.safeParse({ ...profile, gstRegistered: true, gstin: '' }).success).toBe(false);
    expect(trustProfileSchema.safeParse({ ...profile, gstRegistered: true, gstin: '24ABCTE1234F1Z5' }).success).toBe(true);
  });

  it('refuses a registration date in the future', () => {
    expect(trustProfileSchema.safeParse({ ...profile, registrationDate: '2999-01-01' }).success).toBe(false);
  });

  it('normalises the invitee mobile and refuses Owner as an invite level', () => {
    const base = { name: 'Dilip Raval', mobile: '+91 98765 00020', governanceRole: 'Trustee', level: 'Approver', branchAccess: 'all' };
    expect(inviteMemberSchema.parse(base).mobile).toBe('9876500020');
    expect(inviteMemberSchema.safeParse({ ...base, level: 'Owner' }).success).toBe(false);
  });
});
