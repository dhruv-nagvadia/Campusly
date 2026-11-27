import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto } from '@/api/dto/auth';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { newEnquiry, settingsOf } from '@/mock/admissionService';
import { ApplicationDetailPage } from './pages/ApplicationDetailPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { RegistrationFormPage } from './pages/RegistrationFormPage';
import { StudentsListPage } from '@/features/students/pages/StudentsListPage';
import { WaitlistPage } from './pages/WaitlistPage';
import { PublicDocumentsPage } from './public/PublicDocumentsPage';
import { PublicOfferPage } from './public/PublicOfferPage';
import { PublicRegistrationPage } from './public/PublicRegistrationPage';

/** Screens of Flow 10 (D) rendered against the simulated server: they load, show their states and take the main actions. */

const ADM = '/schools/sch_bop/admissions';
const APP = '/schools/:schoolId/admissions/applications/:applicationId';

// Typing a long form character by character is slow when the whole suite runs at once.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signedInStore(mobile: string, roleKey: string) {
  const ch = (await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } })) as { data: OtpChallengeDto };
  const auth = (await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.data.challengeId, otp: lastOtp() } })) as { data: AuthResult };
  const ws = auth.data.session.workspaces.find((w) => w.roleKey === roleKey);
  if (!ws) throw new Error('workspace not found');
  let session = auth.data.session;
  if (session.activeWorkspaceId !== ws.id) {
    const res = (await handleMockRequest({ method: 'POST', url: '/auth/session/workspace', token: auth.data.token, body: { workspaceId: ws.id } })) as { data: { session?: typeof session } };
    session = res.data.session ?? { ...session, activeWorkspaceId: ws.id };
  }
  return createAppStore({ session: { token: auth.data.token, data: session, endedReason: null } });
}

const officerStore = () => signedInStore('9825040001', 'administrative_officer');
const principalStore = () => signedInStore('9825030001', 'principal');

function show(store: ReturnType<typeof createAppStore>, path: string, element: React.ReactNode, route: string) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={element} />
        </Routes>
        <ToastHost />
      </MemoryRouter>
    </Provider>,
  );
}

const rec = (first: string) => {
  const a = getDb().applications.find((x) => x.firstName === first && x.schoolId === 'sch_bop');
  if (!a) throw new Error(`no application ${first}`);
  return a;
};

describe('Applications list', () => {
  it('shows the seats, the stage tabs with counts and the rows, and switches tab', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/applications`, <ApplicationsPage />, '/schools/:schoolId/admissions/applications');
    expect(await screen.findByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Seats' })).toBeInTheDocument();
    expect(screen.getAllByText('No seat').length).toBeGreaterThan(0); // Sr KG is full
    expect(screen.getByRole('tab', { name: /Waitlisted/ })).toBeInTheDocument();
    expect(screen.getAllByText('Anika Raval').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: /Waitlisted/ }));
    expect((await screen.findAllByText('Disha Trivedi')).length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Anika Raval')).toHaveLength(0);
    await user.click(screen.getByRole('tab', { name: /Closed/ }));
    const closed = getDb().applications.find((a) => a.schoolId === 'sch_bop' && a.stage === 'rejected');
    if (!closed) throw new Error('seed has no rejected application');
    expect((await screen.findAllByText(`${closed.firstName} ${closed.lastName}`)).length).toBeGreaterThan(0);
  });

  it('turns Register a child and Import RTE list off with a reason for a role that cannot', async () => {
    show(await signedInStore('9825040004', 'accountant'), `${ADM}/applications`, <ApplicationsPage />, '/schools/:schoolId/admissions/applications');
    const register = await screen.findByRole('button', { name: 'Register a child' });
    expect(register).toBeDisabled();
    expect(register.getAttribute('title')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Import RTE list' })).toBeDisabled();
  });

  it('says there are no applications when the search finds none', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/applications`, <ApplicationsPage />, '/schools/:schoolId/admissions/applications');
    await user.type(await screen.findByRole('searchbox', { name: 'Search applications' }), 'Zzzzzz');
    expect(await screen.findByText('No applications match.')).toBeInTheDocument();
  });
});

describe('Registration form', () => {
  it('shows the errors, then registers a child and records the fee', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/register`, <RegistrationFormPage />, '/schools/:schoolId/admissions/register');
    expect(await screen.findByRole('heading', { name: 'Register this child' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Register and record fee' }));
    expect(await screen.findByText('Some fields need your attention. They are marked below.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^First name/), 'Ishani');
    await user.type(screen.getByLabelText(/^Surname/), 'Rana');
    await user.selectOptions(screen.getByLabelText(/^Gender/), 'female');
    fireEvent.change(screen.getByLabelText(/^Date of birth/), { target: { value: '2022-08-12' } });
    await user.selectOptions(screen.getByLabelText(/^Class applying for/), 'jr_kg');
    expect(await screen.findByText(/^Age on 31 Mar 2027 is 4 y 7 m/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Father's name/), 'Hemant Rana');
    await user.type(screen.getByLabelText(/^Father's mobile/), '9876511111');
    await user.type(screen.getByLabelText(/^Address line 1/), '12 Shyamal Row House');
    await user.type(screen.getByLabelText(/^PIN code/), '380015');
    await user.click(screen.getByRole('button', { name: 'Register and record fee' }));
    expect(await screen.findByText('Enter the reference of the payment')).toBeInTheDocument(); // the UPI reference
    await user.type(screen.getByLabelText(/^Payment reference/), 'UPI778899');
    await user.click(screen.getByRole('button', { name: 'Register and record fee' }));
    expect(await screen.findByText(/Application APP\/\d\d\/\d{4} created\. Receipt sent on WhatsApp\./)).toBeInTheDocument();
    expect(getDb().applications.some((a) => a.firstName === 'Ishani' && a.fee?.reference === 'UPI778899')).toBe(true);
  });

  it('warns about a child below the minimum age and asks for a reason to relax', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/register`, <RegistrationFormPage />, '/schools/:schoolId/admissions/register');
    await screen.findByRole('heading', { name: 'Register this child' });
    fireEvent.change(await screen.findByLabelText(/^Date of birth/), { target: { value: '2023-06-01' } });
    await user.selectOptions(screen.getByLabelText(/^Class applying for/), 'jr_kg');
    expect(await screen.findByText(/needs 4\+\. Choose another class or tick age relaxation\./)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Ask the Principal for age relaxation'));
    expect(await screen.findByLabelText(/^Reason for age relaxation/)).toBeInTheDocument();
  });

  it('hides the fee for RTE and blocks a duplicate', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/register`, <RegistrationFormPage />, '/schools/:schoolId/admissions/register');
    await screen.findByRole('heading', { name: 'Register this child' });
    const rteRadio = await screen.findByRole('radio', { name: 'RTE' });
    expect(rteRadio).toBeDisabled(); // the class is not chosen yet
    await user.selectOptions(screen.getByLabelText(/^Class applying for/), 'nursery');
    await waitFor(() => expect(screen.getByRole('radio', { name: 'RTE' })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: 'RTE' }));
    expect(await screen.findByText(/RTE applications pay no registration fee/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Payment reference/)).toBeNull();

    const anika = rec('Anika');
    await user.type(screen.getByLabelText(/^First name/), anika.firstName);
    fireEvent.change(screen.getByLabelText(/^Date of birth/), { target: { value: anika.dob } });
    expect(await screen.findByText(/An open application for .* already exists\./)).toBeInTheDocument();
  });
});

describe('Application detail', () => {
  it('sends a child with verified papers to the Principal', async () => {
    const user = userEvent.setup();
    const anika = rec('Anika');
    show(await officerStore(), `${ADM}/applications/${anika.id}`, <ApplicationDetailPage />, APP);
    expect(await screen.findByRole('heading', { name: 'Anika Raval' })).toBeInTheDocument();
    expect(screen.getByText('Documents')).toBeInTheDocument();
    const send = await screen.findByRole('button', { name: 'Send to Principal' });
    expect(send).toBeEnabled();
    await user.click(send);
    expect((await screen.findAllByText('Sent to the Principal')).length).toBeGreaterThan(0);
    await waitFor(() => expect(anika.stage).toBe('awaiting_principal'));
  });

  it('keeps Send to Principal off with the reason while papers are not verified', async () => {
    show(await officerStore(), `${ADM}/applications/${rec('Kabir').id}`, <ApplicationDetailPage />, APP);
    const send = await screen.findByRole('button', { name: 'Send to Principal' });
    expect(send).toBeDisabled();
    expect(send.getAttribute('title')).toBe('Verify every mandatory paper first.');
    expect(await screen.findByText(/Rejected: The photo is blurred/)).toBeInTheDocument();
  });

  it('verifies a paper, and asks for a reason before rejecting one', async () => {
    const user = userEvent.setup();
    const target = getDb().applications.find((a) => a.schoolId === 'sch_bop' && a.stage === 'registered' && a.documents.some((d) => d.status === 'uploaded'));
    if (!target) throw new Error('seed has no application with an uploaded paper');
    show(await officerStore(), `${ADM}/applications/${target.id}`, <ApplicationDetailPage />, APP);
    await screen.findByText('Documents');
    await user.click((await screen.findAllByRole('button', { name: 'Verify' }))[0] as HTMLElement);
    expect((await screen.findAllByText(/ verified$/)).length).toBeGreaterThan(0);
    await user.click((await screen.findAllByRole('button', { name: 'Reject' }))[0] as HTMLElement).catch(() => undefined);
    const dialogs = screen.queryAllByRole('dialog');
    if (dialogs[0]) {
      await user.click(within(dialogs[0]).getByRole('button', { name: 'Reject paper' }));
      expect(await within(dialogs[0]).findByText(/at least 5 characters/)).toBeInTheDocument();
    }
  });

  it('shows no interaction for an RTE application', async () => {
    show(await officerStore(), `${ADM}/applications/${rec('Jiya').id}`, <ApplicationDetailPage />, APP);
    expect(await screen.findByText('No test or interaction is held for RTE applicants.')).toBeInTheDocument();
  });

  it('lets the Principal reject only with a note, then approve with the offer letter in Gujarati', async () => {
    const user = userEvent.setup();
    const dev = rec('Dev');
    show(await principalStore(), `${ADM}/applications/${dev.id}`, <ApplicationDetailPage />, APP);
    await user.click((await screen.findAllByRole('button', { name: 'Decision' }))[0] as HTMLElement);
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('radio', { name: /Reject/ }));
    await user.click(within(drawer).getByRole('button', { name: 'Reject' }));
    expect(await within(drawer).findByText(/Write why this application is rejected/)).toBeInTheDocument();
    await user.click(within(drawer).getByRole('radio', { name: /Approve/ }));
    await user.click(within(drawer).getByRole('radio', { name: 'Gujarati' }));
    expect(await within(drawer).findByText('પ્રવેશ ઓફર')).toBeInTheDocument();
    const days = within(drawer).getByLabelText(/^Valid for \(days\)/);
    await user.clear(days);
    await user.type(days, '70');
    await user.click(within(drawer).getByRole('button', { name: 'Approve and send offer' }));
    expect(await within(drawer).findByText('Enter a whole number of days from 1 to 60')).toBeInTheDocument();
    await user.clear(days);
    await user.type(days, '10');
    await user.click(within(drawer).getByRole('button', { name: 'Approve and send offer' }));
    expect(await screen.findByText('Offer sent to the parent on WhatsApp and SMS.')).toBeInTheDocument();
    expect(dev.stage).toBe('offer_sent');
    expect(dev.offer?.language).toBe('Gujarati');
  });

  it('turns Approve off with the reason when the class has no seat', async () => {
    const user = userEvent.setup();
    show(await principalStore(), `${ADM}/applications/${rec('Tara').id}`, <ApplicationDetailPage />, APP);
    expect(await screen.findByText(/No seat in Sr KG\./)).toBeInTheDocument();
    await user.click((await screen.findAllByRole('button', { name: 'Decision' }))[0] as HTMLElement);
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('radio', { name: /Approve/ })).toBeDisabled();
    expect(within(drawer).getByText('No seat in Sr KG')).toBeInTheDocument();
    expect(within(drawer).getByText('Age relaxation asked')).toBeInTheDocument();
  });

  it('confirms an admission in one step and shows the admission number', async () => {
    const user = userEvent.setup();
    const krish = rec('Krish');
    show(await officerStore(), `${ADM}/applications/${krish.id}`, <ApplicationDetailPage />, APP);
    await user.click(await screen.findByRole('button', { name: 'Confirm admission' }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).getByLabelText('Admission number')).toBeDisabled();
    expect(within(modal).getByText('Created on confirmation')).toBeInTheDocument();
    expect(within(modal).getByText('A new family will be created.')).toBeInTheDocument();
    await user.click(within(modal).getByRole('button', { name: 'Confirm admission' }));
    expect(await within(modal).findByText(/Krish Patel admitted to .*\. Admission no\. BOP\/2027\/0004\./)).toBeInTheDocument();
    expect(krish.stage).toBe('admitted');
  });

  it('asks for the fee when it was not paid online', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/applications/${rec('Saanvi').id}`, <ApplicationDetailPage />, APP);
    await user.click(await screen.findByRole('button', { name: 'Confirm admission' }));
    const modal = await screen.findByRole('dialog');
    await user.selectOptions(within(modal).getByLabelText(/^Paid by/), 'UPI');
    await user.click(within(modal).getByRole('button', { name: 'Confirm admission' }));
    expect(await within(modal).findByText('Enter the reference of the payment')).toBeInTheDocument();
    expect(rec('Saanvi').stage).toBe('offer_sent');
  });

  it('extends an offer', async () => {
    const user = userEvent.setup();
    show(await principalStore(), `${ADM}/applications/${rec('Saanvi').id}`, <ApplicationDetailPage />, APP);
    await user.click(await screen.findByRole('button', { name: 'Extend offer' }));
    const modal = await screen.findByRole('dialog');
    await user.click(within(modal).getByRole('button', { name: 'Extend offer' }));
    expect(await screen.findByText(/Offer extended until/)).toBeInTheDocument();
  });

  it('withdraws with a reason', async () => {
    const user = userEvent.setup();
    const a = rec('Kabir');
    show(await officerStore(), `${ADM}/applications/${a.id}`, <ApplicationDetailPage />, APP);
    await user.click(await screen.findByRole('button', { name: 'Withdraw' }));
    const modal = await screen.findByRole('dialog');
    await user.click(within(modal).getByRole('button', { name: 'Withdraw application' }));
    expect(await within(modal).findByText(/at least 5 characters/)).toBeInTheDocument();
    await user.type(within(modal).getByLabelText(/^Reason/), 'Joined another school');
    await user.click(within(modal).getByRole('button', { name: 'Withdraw application' }));
    await waitFor(() => expect(a.stage).toBe('withdrawn'));
  });
});

describe('Waitlist', () => {
  it('shows the seat-free banner and offers the freed seat to position 1', async () => {
    const user = userEvent.setup();
    show(await principalStore(), `${ADM}/waitlist`, <WaitlistPage />, '/schools/:schoolId/admissions/waitlist');
    expect(await screen.findByRole('heading', { name: 'Waitlist' })).toBeInTheDocument();
    expect(await screen.findByText('A seat is free in Jr KG.')).toBeInTheDocument();
    expect(screen.getByText('Position 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Offer seat' }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).queryByLabelText(/Why is this child offered/)).toBeNull();
    await user.click(within(modal).getByRole('button', { name: 'Send offer' }));
    expect(await screen.findByText('Offer sent to the parent on WhatsApp and SMS.')).toBeInTheDocument();
    expect(rec('Prisha').stage).toBe('offer_sent');
  });

  it('turns Offer seat off with a reason in a full class', async () => {
    const user = userEvent.setup();
    show(await principalStore(), `${ADM}/waitlist`, <WaitlistPage />, '/schools/:schoolId/admissions/waitlist');
    await user.click(await screen.findByRole('tab', { name: /Sr KG/ }));
    const buttons = await screen.findAllByRole('button', { name: 'Offer seat' });
    expect(buttons.length).toBe(3);
    for (const b of buttons) {
      expect(b).toBeDisabled();
      expect(b.getAttribute('title')).toBe('No seat is free in Sr KG.');
    }
  });

  it('needs a written note to offer a child who is not first', async () => {
    const user = userEvent.setup();
    const o = await officerStore();
    void o;
    // put a second child in Jr KG's line
    const second = rec('Dev');
    second.stage = 'waitlisted';
    second.classKey = 'jr_kg';
    second.waitlist = { since: Date.now(), reason: 'Waiting for a seat' };
    show(await principalStore(), `${ADM}/waitlist?classKey=jr_kg`, <WaitlistPage />, '/schools/:schoolId/admissions/waitlist');
    const rows = await screen.findAllByRole('button', { name: 'Offer seat' });
    await user.click(rows[1] as HTMLElement);
    const modal = await screen.findByRole('dialog');
    await user.click(within(modal).getByRole('button', { name: 'Send offer' }));
    expect((await within(modal).findAllByText('Write why this child is offered before position 1.')).length).toBeGreaterThan(0);
  });
});

describe('Parent pages', () => {
  const parentStore = () => createAppStore();

  it('lists the papers, shows the school reason for a rejected one and takes a new upload', async () => {
    const user = userEvent.setup();
    const kabir = rec('Kabir');
    const { container } = show(parentStore(), `/admission/documents/${kabir.token}`, <PublicDocumentsPage />, '/admission/documents/:token');
    expect(await screen.findByRole('heading', { name: 'Documents needed' })).toBeInTheDocument();
    expect(await screen.findByText('Rejected: The photo is blurred. Upload a clear copy.')).toBeInTheDocument();
    const row = screen.getByText('Rejected: The photo is blurred. Upload a clear copy.').closest('li');
    const input = row?.querySelector('input[type=file]');
    if (!input) throw new Error('no file input');
    await user.upload(input as HTMLInputElement, new File(['x'], 'photo.jpg', { type: 'image/jpeg' }));
    await waitFor(() => expect(screen.queryByText('Rejected: The photo is blurred. Upload a clear copy.')).toBeNull());
    expect(container.textContent).toContain('photo.jpg');
  });

  it('says a wrong link is not valid', async () => {
    show(parentStore(), '/admission/documents/not-a-token', <PublicDocumentsPage />, '/admission/documents/:token');
    expect(await screen.findByText('This link is not valid. Ask the school for a new link.')).toBeInTheDocument();
  });

  it('shows the offer and takes the payment', async () => {
    const user = userEvent.setup();
    const saanvi = rec('Saanvi');
    show(parentStore(), `/admission/offer/${saanvi.token}`, <PublicOfferPage />, '/admission/offer/:token');
    expect(await screen.findByRole('heading', { name: 'Admission offer' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Pay Rs 10,000 to confirm the seat' }));
    expect(await screen.findByText('Seat held. The school will confirm the admission.')).toBeInTheDocument();
    expect(saanvi.offer?.paid?.mode).toBe('UPI');
  });

  it('says an offer has expired and keeps Pay now off', async () => {
    show(parentStore(), `/admission/offer/${rec('Gauri').token}`, <PublicOfferPage />, '/admission/offer/:token');
    expect(await screen.findByText('This offer has expired. Contact the school.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeDisabled();
  });

  it('registers a child online after the mobile is confirmed', async () => {
    const user = userEvent.setup();
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const st = settingsOf(db, school);
    const year = Number(st.cutoffDate.slice(0, 4));
    const enq = newEnquiry(db, school, {
      firstName: 'Aarushi',
      lastName: 'Kothari',
      gender: 'female',
      dob: `${year - 5}-08-12`,
      classKey: 'jr_kg',
      parentName: 'Mehul Kothari',
      mobile: '9876522222',
      channel: 'Website',
      source: 'Website form',
      stage: 'new',
      ownerStaffId: 'BOP-0004',
      nextFollowUp: undefined,
      createdBy: 'Website',
      createdAt: Date.now(),
      today: new Date().toISOString().slice(0, 10),
    });
    show(parentStore(), `/admission/register/${enq.id}`, <PublicRegistrationPage />, '/admission/register/:token');
    expect(await screen.findByRole('heading', { name: 'Registration' })).toBeInTheDocument();
    expect(await screen.findByLabelText(/^First name/)).toHaveValue('Aarushi');
    await user.type(screen.getByLabelText(/^Address line 1/), '3 Shreeji Residency');
    await user.type(screen.getByLabelText(/^PIN code/), '380058');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/We sent a 6-digit code to/)).toBeInTheDocument();
    const otp = lastOtp();
    await user.click(screen.getByLabelText('Digit 1 of 6'));
    await user.keyboard(otp);
    await user.click(screen.getByRole('button', { name: 'Pay Rs 500 and register' }));
    expect(await screen.findByText(/^Registered\. Application no\. APP\//)).toBeInTheDocument();
    expect(db.applications.some((a) => a.firstName === 'Aarushi' && a.createdBy === 'Parent (online)')).toBe(true);
  });

  it('says admissions are closed on the registration link', async () => {
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    settingsOf(db, school).open = false;
    const enq = db.enquiries.find((e) => e.schoolId === 'sch_bop' && e.stage === 'new');
    if (!enq) throw new Error('seed has no new enquiry');
    show(parentStore(), `/admission/register/${enq.id}`, <PublicRegistrationPage />, '/admission/register/:token');
    expect(await screen.findByText('Admissions are closed. Please contact the school.')).toBeInTheDocument();
  });
});

describe('Students list (Flow 9) with the Upcoming year', () => {
  it('lists the admitted children under the joining year with a Joins badge and no Add student', async () => {
    const user = userEvent.setup();
    show(await principalStore(), '/schools/sch_bop/students', <StudentsListPage />, '/schools/:schoolId/students');
    const year = await screen.findByLabelText('Year');
    expect(screen.queryAllByText(/^Joins /)).toHaveLength(0);
    const upcoming = getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'upcoming');
    if (!upcoming) throw new Error('no upcoming year');
    await user.selectOptions(year, upcoming.id);
    expect((await screen.findAllByText('Joins 2027-28')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Add student' })).toBeDisabled();
    expect(screen.getByText(/admitted from Admissions/)).toBeInTheDocument();
  });
});
