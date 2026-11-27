import { ArrowRightLeft, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { FamilyTabDto, GuardianDto, PickupDto, PickupInput } from '@/api/dto/students';
import {
  useAddGuardianMutation,
  useAddPickupPersonMutation,
  useEditGuardianMutation,
  useGetFamilyTabQuery,
  useMoveFamilyMutation,
  useRemoveGuardianMutation,
  useRemovePickupPersonMutation,
} from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Drawer, EmptyState, FileField, Form, Modal, PhoneField, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { formatDate, formatMobile } from '@/lib/format';
import { STUDENT_STATUS_LABELS } from '@/domain/students';
import { guardianSchema, moveFamilySchema, pickupSchema } from '@/lib/validationStudents';
import { NotesBlockControl } from '../../diary/parts/NotesBlockControl';
import { GuardianResultsLimitControl } from '../../exams/results/parts/GuardianResultsLimitControl';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../forms';
import { emptyGuardian, GuardianFields, guardianBody, guardianFormOf, type GuardianForm } from './GuardianFields';
import styles from '../students.module.css';

const mobileText = (m: string) => (m.replace(/\D/g, '').length === 10 ? formatMobile(m) : m);

interface FamilyTabProps {
  schoolId: string;
  studentId: string;
  studentName: string;
  schoolName: string;
}

/** Flow 9, screen 4: guardians, siblings, address and authorised pick-up persons of the student's family. */
export function FamilyTab({ schoolId, studentId, studentName, schoolName }: FamilyTabProps) {
  const { data, isLoading, error, refetch } = useGetFamilyTabQuery({ schoolId, studentId });
  const [guardianDrawer, setGuardianDrawer] = useState<GuardianDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<GuardianDto | null>(null);
  const [pickupDrawer, setPickupDrawer] = useState(false);
  const [removingPickup, setRemovingPickup] = useState<PickupDto | null>(null);
  const [moving, setMoving] = useState(false);

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
      {data && (
        <div className={styles.stack}>
          {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

          <Card
            title="Guardians"
            actions={
              <Button
                size="sm"
                iconLeft={<UserPlus size={16} aria-hidden="true" />}
                onClick={() => setGuardianDrawer('new')}
                disabled={!data.can.addGuardian}
                title={data.addGuardianReason ?? undefined}
              >
                Add guardian
              </Button>
            }
          >
            <div className={styles.stack}>
              {data.addGuardianReason && !data.readOnlyReason && <p className={styles.small}>{data.addGuardianReason}</p>}
              <div className={styles.personGrid}>
                {data.guardians.map((g) => (
                  <div key={g.id} className={styles.personCard}>
                    <span className={styles.itemHead}>
                      <span className={styles.docName}>
                        <strong>{g.name}</strong>
                        <span className={styles.docMeta}>{g.relation}</span>
                      </span>
                      <span className={styles.tags}>
                        {g.primary && <Badge tone="accent">Primary contact</Badge>}
                        {g.emergency && <Badge tone="warning">Emergency</Badge>}
                      </span>
                    </span>
                    <span className={styles.docMeta}>
                      {mobileText(g.mobile)}
                      {g.email ? ` · ${g.email}` : ''}
                    </span>
                    {(g.occupation || g.incomeBand || g.education) && <span className={styles.docMeta}>{[g.occupation, g.education, g.incomeBand].filter(Boolean).join(' · ')}</span>}
                    <span className={styles.docMeta}>
                      {g.canPickUp ? 'Can pick up the child' : 'Cannot pick up the child'} · {g.receivesMessages ? 'Receives messages' : 'No messages'}
                    </span>
                    <NotesBlockControl schoolId={schoolId} studentId={studentId} studentName={studentName} guardian={g} canBlock={data.can.blockNotes === true} />
                    <GuardianResultsLimitControl schoolId={schoolId} studentId={studentId} studentName={studentName} guardian={g} locked={data.can.blockNotes === false} />
                    {data.can.edit && (
                      <div className={styles.rowActions}>
                        <Button size="sm" variant="ghost" iconLeft={<Pencil size={16} aria-hidden="true" />} onClick={() => setGuardianDrawer(g)} aria-label={`Edit ${g.name}`}>
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" iconLeft={<Trash2 size={16} aria-hidden="true" />} onClick={() => setRemoving(g)} aria-label={`Remove ${g.name}`}>
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <div className={styles.cols}>
            <Card title="Siblings in this school">
              {data.siblings.length <= 1 ? (
                <p className={styles.muted}>No other child of this family studies here.</p>
              ) : (
                <div className={styles.stack}>
                  {data.siblings
                    .filter((x) => x.id !== studentId)
                    .map((x) => (
                      <Link key={x.id} to={`/schools/${schoolId}/students/${x.id}`} className={styles.siblingLink}>
                        <strong>{x.name}</strong>
                        <span className={styles.docMeta}>
                          {x.divisionLabel ?? x.classLabel} · {x.admissionNo}
                          {x.status !== 'active' ? ` · ${STUDENT_STATUS_LABELS[x.status]}` : ''}
                        </span>
                      </Link>
                    ))}
                </div>
              )}
            </Card>
            <Card title="Family address">
              <p>{[data.address.line1, data.address.line2, data.address.area, data.address.city, `${data.address.state} ${data.address.pin}`].filter(Boolean).join(', ')}</p>
              <p className={styles.small}>
                Family {data.familyName} at {schoolName}
              </p>
              {data.can.move && (
                <div className={styles.rowActions}>
                  <Button variant="secondary" size="sm" iconLeft={<ArrowRightLeft size={16} aria-hidden="true" />} onClick={() => setMoving(true)}>
                    Move to another family
                  </Button>
                </div>
              )}
            </Card>
          </div>

          <Card
            title="Authorised pick-up persons"
            actions={
              <Button size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setPickupDrawer(true)} disabled={!data.can.addPickup} title={data.addPickupReason ?? undefined}>
                Add person
              </Button>
            }
          >
            {data.pickupPersons.length === 0 ? (
              <EmptyState title="No pick-up persons.">{data.can.addPickup ? 'Add someone other than the guardians who may collect the child. They need an ID proof and a valid-till date.' : (data.addPickupReason ?? 'Nobody else is authorised to collect the child.')}</EmptyState>
            ) : (
              <div className={styles.personGrid}>
                {data.pickupPersons.map((p) => (
                  <div key={p.id} className={styles.personCard}>
                    <span className={styles.itemHead}>
                      <span className={styles.docName}>
                        <strong>{p.name}</strong>
                        <span className={styles.docMeta}>{p.relation}</span>
                      </span>
                      {p.expired ? <Badge tone="danger">Expired</Badge> : <Badge tone="success">Valid</Badge>}
                    </span>
                    <span className={styles.docMeta}>{mobileText(p.mobile)}</span>
                    <span className={styles.docMeta}>
                      ID proof: {p.idProof} · Valid till {formatDate(p.validTill)}
                      {p.photoName ? ` · Photo ${p.photoName}` : ''}
                    </span>
                    {data.can.edit && (
                      <div className={styles.rowActions}>
                        <Button size="sm" variant="ghost" iconLeft={<Trash2 size={16} aria-hidden="true" />} onClick={() => setRemovingPickup(p)} aria-label={`Remove ${p.name}`}>
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {guardianDrawer && <GuardianDrawer schoolId={schoolId} studentId={studentId} studentName={studentName} schoolName={schoolName} family={data} guardian={guardianDrawer === 'new' ? null : guardianDrawer} onClose={() => setGuardianDrawer(null)} />}
          {removing && <RemoveGuardianModal schoolId={schoolId} studentId={studentId} guardian={removing} onClose={() => setRemoving(null)} />}
          {pickupDrawer && <PickupDrawer schoolId={schoolId} studentId={studentId} onClose={() => setPickupDrawer(false)} />}
          {removingPickup && <RemovePickupModal schoolId={schoolId} studentId={studentId} person={removingPickup} onClose={() => setRemovingPickup(null)} />}
          {moving && <MoveFamilyModal schoolId={schoolId} studentId={studentId} studentName={studentName} familyName={data.familyName} onClose={() => setMoving(false)} />}
        </div>
      )}
    </QueryState>
  );
}

/* ---------- add or edit a guardian ---------- */

interface GuardianDrawerProps {
  schoolId: string;
  studentId: string;
  studentName: string;
  schoolName: string;
  family: FamilyTabDto;
  guardian: GuardianDto | null;
  onClose: () => void;
}

function GuardianDrawer({ schoolId, studentId, studentName, schoolName, family, guardian, onClose }: GuardianDrawerProps) {
  const toast = useToast();
  const [add, adding] = useAddGuardianMutation();
  const [edit, editing] = useEditGuardianMutation();
  const isLoading = adding.isLoading || editing.isLoading;
  const [form, setForm] = useState<GuardianForm>(guardian ? guardianFormOf(guardian) : emptyGuardian(false));
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const hiddenMobile = guardian !== null && guardian.mobile.replace(/\D/g, '').length !== 10;
  const becomesPrimary = form.primary && !guardian?.primary && family.guardians.some((g) => g.primary);

  const onSubmit = async () => {
    setFormError(null);
    const body = guardianBody(form);
    const parsed = guardianSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      if (guardian) await edit({ schoolId, studentId, guardianId: guardian.id, body }).unwrap();
      else await add({ schoolId, studentId, body }).unwrap();
      toast(becomesPrimary ? `The primary contact for ${studentName} at ${schoolName} is now ${body.name}.` : 'Guardian saved');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title={guardian ? 'Edit guardian' : 'Add guardian'}
      subtitle={`${studentName} · family ${family.familyName}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form="student-guardian-form" loading={isLoading}>
            Save guardian
          </Button>
        </div>
      }
    >
      <Form
        id="student-guardian-form"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {becomesPrimary && <Alert tone="info">Making this person the primary contact sends an SMS to the old and the new number. The old number loses Parent app access for this child.</Alert>}
          <GuardianFields
            idPrefix="guardian-drawer"
            name=""
            value={form}
            onChange={setForm}
            errors={errors}
            mobileLocked={hiddenMobile ? 'The number is hidden for your role' : undefined}
            primaryHelper="Ticking this clears the tick on the other guardians"
          />
        </div>
      </Form>
    </Drawer>
  );
}

function RemoveGuardianModal({ schoolId, studentId, guardian, onClose }: { schoolId: string; studentId: string; guardian: GuardianDto; onClose: () => void }) {
  const toast = useToast();
  const [remove, { isLoading }] = useRemoveGuardianMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const run = async () => {
    setFormError(null);
    try {
      await remove({ schoolId, studentId, guardianId: guardian.id }).unwrap();
      toast('Guardian removed');
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Remove ${guardian.name}?`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void run()} loading={isLoading}>
            Remove guardian
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <p>
          {guardian.name} ({guardian.relation}) is removed from this family. The change is logged. The primary contact cannot be removed: make another guardian primary first.
        </p>
      </div>
    </Modal>
  );
}

/* ---------- pick-up persons ---------- */

function PickupDrawer({ schoolId, studentId, onClose }: { schoolId: string; studentId: string; onClose: () => void }) {
  const toast = useToast();
  const [add, { isLoading }] = useAddPickupPersonMutation();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [mobile, setMobile] = useState('');
  const [idProof, setIdProof] = useState('');
  const [validTill, setValidTill] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async () => {
    setFormError(null);
    const body: PickupInput = { name: name.trim(), relation: relation.trim(), mobile, idProof: idProof.trim(), validTill, photoName: photo?.name };
    const parsed = pickupSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await add({ schoolId, studentId, body }).unwrap();
      toast('Pick-up person added');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Add pick-up person"
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form="student-pickup-form" loading={isLoading}>
            Add person
          </Button>
        </div>
      }
    >
      <Form
        id="student-pickup-form"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="off" />
          <TextField label="Relation" required value={relation} onChange={(e) => setRelation(e.target.value)} error={errors.relation} helper="For example Uncle or Neighbour" />
          <PhoneField label="Mobile number" required value={mobile} onChange={(e) => setMobile(e.target.value)} error={errors.mobile} />
          <TextField label="ID proof" required value={idProof} onChange={(e) => setIdProof(e.target.value)} error={errors.idProof} helper="For example Driving licence" />
          <TextField label="Valid till" type="date" required min={istDay(Date.now() + 86_400_000)} value={validTill} onChange={(e) => setValidTill(e.target.value)} error={errors.validTill} />
          <FileField label="Photo" accept=".jpg,.jpeg,.png" file={photo ? { name: photo.name, size: photo.size } : null} onFile={setPhoto} error={errors.photoName} helper="Optional. JPG or PNG." />
        </div>
      </Form>
    </Drawer>
  );
}

function RemovePickupModal({ schoolId, studentId, person, onClose }: { schoolId: string; studentId: string; person: PickupDto; onClose: () => void }) {
  const toast = useToast();
  const [remove, { isLoading }] = useRemovePickupPersonMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const run = async () => {
    setFormError(null);
    try {
      await remove({ schoolId, studentId, personId: person.id }).unwrap();
      toast('Pick-up person removed');
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Remove ${person.name}?`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void run()} loading={isLoading}>
            Remove person
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <p>{person.name} will no longer be allowed to collect the child.</p>
      </div>
    </Modal>
  );
}

/* ---------- move to another family ---------- */

function MoveFamilyModal({ schoolId, studentId, studentName, familyName, onClose }: { schoolId: string; studentId: string; studentName: string; familyName: string; onClose: () => void }) {
  const toast = useToast();
  const [move, { isLoading }] = useMoveFamilyMutation();
  const [mobile, setMobile] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async () => {
    setFormError(null);
    const body = { mobile, reason: reason.trim() };
    const parsed = moveFamilySchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await move({ schoolId, studentId, body: { mobile: parsed.data.mobile, reason: parsed.data.reason } }).unwrap();
      toast(`${studentName} moved to another family`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Move to another family"
      description={`${studentName} is now in the ${familyName} family.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form="student-move-family-form" loading={isLoading}>
            Move student
          </Button>
        </div>
      }
    >
      <Form
        id="student-move-family-form"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <PhoneField label="Mobile of a guardian in the other family" required value={mobile} onChange={(e) => setMobile(e.target.value)} error={errors.mobile} helper="The family must already have a child in this school." />
          <TextField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} maxLength={200} />
          <p className={styles.small}>The move is logged. The guardians of the old family stay with it.</p>
        </div>
      </Form>
    </Modal>
  );
}
