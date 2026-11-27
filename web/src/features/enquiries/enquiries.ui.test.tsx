import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import { createAppStore } from '@/app/store';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { ToastHost } from '@/components/ui';
import { AdmissionSettingsPage } from './pages/AdmissionSettingsPage';
import { EnquiriesBoardPage } from './pages/EnquiriesBoardPage';
import { EnquiryDetailPage } from './pages/EnquiryDetailPage';
import { FollowUpsPage } from './pages/FollowUpsPage';
import { RegistrationFeesPage } from './pages/RegistrationFeesPage';
import { RteImportPage } from './pages/RteImportPage';
import { PublicEnquiryPage } from './public/PublicEnquiryPage';

/** Screens of Flow 10 (C) rendered against the simulated server: they load, show their states and take the main actions. */

const ADM = '/schools/sch_bop/admissions';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signedInStore(mobile: string, pick: string | ((w: WorkspaceDto) => boolean)) {
  const ch = (await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } })) as { data: OtpChallengeDto };
  const auth = (await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.data.challengeId, otp: lastOtp() } })) as { data: AuthResult };
  const ws = auth.data.session.workspaces.find((w) => (typeof pick === 'string' ? w.roleKey === pick : pick(w)));
  if (!ws) throw new Error('workspace not found');
  let session = auth.data.session;
  if (session.activeWorkspaceId !== ws.id) {
    const res = (await handleMockRequest({ method: 'POST', url: '/auth/session/workspace', token: auth.data.token, body: { workspaceId: ws.id } })) as { data: { session?: typeof session } };
    session = res.data.session ?? { ...session, activeWorkspaceId: ws.id };
  }
  return createAppStore({ session: { token: auth.data.token, data: session, endedReason: null } });
}

const officerStore = () => signedInStore('9825040001', 'administrative_officer');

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

describe('Enquiries board', () => {
  it('shows the stages, sources and cards, and the Add enquiry form saves', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/enquiries`, <EnquiriesBoardPage />, '/schools/:schoolId/admissions/enquiries');
    expect(await screen.findByRole('heading', { name: 'Enquiries' })).toBeInTheDocument();
    expect(await screen.findByText('Sources this season')).toBeInTheDocument();
    expect(screen.getAllByText('Follow up today').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Add enquiry' }));
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('button', { name: 'Save enquiry' }));
    expect((await within(drawer).findAllByText('Required')).length).toBeGreaterThan(0);

    await user.type(within(drawer).getByLabelText(/First name/), 'Mitul');
    await user.type(within(drawer).getByLabelText(/Surname/), 'Kothari');
    await user.type(within(drawer).getByLabelText(/Parent name/), 'Rajan Kothari');
    await user.type(within(drawer).getByLabelText(/Mobile number/), '9876509999');
    await user.click(within(drawer).getByRole('button', { name: 'Save enquiry' }));
    expect(await screen.findByText('Enquiry added. Prospectus link sent to the parent on WhatsApp.')).toBeInTheDocument();
    expect(getDb().enquiries.some((e) => e.firstName === 'Mitul')).toBe(true);
  });

  it('opens the share link with a QR picture and adds a tag', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/enquiries`, <EnquiriesBoardPage />, '/schools/:schoolId/admissions/enquiries');
    await user.click(await screen.findByRole('button', { name: 'Share enquiry link' }));
    const modal = await screen.findByRole('dialog');
    expect(await within(modal).findByRole('img', { name: /QR code/ })).toBeInTheDocument();
    expect(within(modal).getByRole('textbox', { name: 'Enquiry link' }).textContent).toContain('/admission/BOP');
    await user.type(within(modal).getByLabelText(/Source tag/), 'hoarding');
    await waitFor(() => expect(within(modal).getByRole('textbox', { name: 'Enquiry link' }).textContent).toContain('tag=hoarding'));
    expect(within(modal).getByRole('button', { name: 'Download QR' })).toBeEnabled();
  });

  it('says admissions are closed and filters the follow-ups due', async () => {
    const user = userEvent.setup();
    const settings = getDb().admissionSettings.find((s) => s.schoolId === 'sch_bop');
    if (settings) settings.open = false;
    show(await officerStore(), `${ADM}/enquiries`, <EnquiriesBoardPage />, '/schools/:schoolId/admissions/enquiries');
    expect(await screen.findByText(/Admissions are closed\. The public enquiry link/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Follow-ups due/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Follow-ups due/ })).toHaveAttribute('aria-pressed', 'true'));
  });
});

describe('Read only and visits', () => {
  it('disables Add enquiry with a reason for a view only trustee', async () => {
    show(await signedInStore('9825020004', (w) => w.kind === 'trust'), `${ADM}/enquiries`, <EnquiriesBoardPage />, '/schools/:schoolId/admissions/enquiries');
    const add = await screen.findByRole('button', { name: 'Add enquiry' });
    expect(add).toBeDisabled();
    expect(add.getAttribute('title')).toBeTruthy();
  });

  it('locks a full visit slot until the person agrees to book over the limit', async () => {
    const user = userEvent.setup();
    const booked = getDb().enquiries.flatMap((e) => e.visits).filter((v) => v.slot === '11:00' && v.status === 'booked');
    const full = booked.find((v) => booked.filter((o) => o.date === v.date).length >= 4);
    if (!full) throw new Error('seed has no full slot');
    const e = getDb().enquiries.find((x) => x.schoolId === 'sch_bop' && x.stage === 'contacted' && x.visits.length === 0);
    if (!e) throw new Error('seed has no contacted enquiry without a visit');
    show(await officerStore(), `${ADM}/enquiries/${e.id}`, <EnquiryDetailPage />, '/schools/:schoolId/admissions/enquiries/:enquiryId');
    await user.click(await screen.findByRole('button', { name: 'Book visit' }));
    const modal = await screen.findByRole('dialog');
    fireEvent.change(within(modal).getByLabelText(/^Date/), { target: { value: full.date } });
    await within(modal).findByText(/Full \(4 of 4\)/);
    const slot = within(modal).getByRole('radio', { name: /11:00 am/ });
    expect(slot).toBeDisabled();
    await user.click(within(modal).getByLabelText('Book a full slot anyway'));
    expect(slot).toBeEnabled();
    await user.click(slot);
    await user.click(within(modal).getByRole('button', { name: 'Book visit' }));
    expect(await screen.findByText(/Visit booked for/)).toBeInTheDocument();
  });
});

describe('Enquiry detail', () => {
  it('shows the story and asks for the note', async () => {
    const user = userEvent.setup();
    const e = getDb().enquiries.find((x) => x.schoolId === 'sch_bop' && x.stage === 'contacted');
    if (!e) throw new Error('seed has no contacted enquiry');
    show(await officerStore(), `${ADM}/enquiries/${e.id}`, <EnquiryDetailPage />, '/schools/:schoolId/admissions/enquiries/:enquiryId');
    expect(await screen.findByText('Follow-up log')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Register this child' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save follow-up' }));
    expect(await screen.findByText('Required')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Note/), 'Called the father, wants to visit.');
    await user.click(screen.getByRole('button', { name: 'Save follow-up' }));
    expect(await screen.findByText('Follow-up saved')).toBeInTheDocument();
  });

  it('asks for a reason before marking lost', async () => {
    const user = userEvent.setup();
    const e = getDb().enquiries.find((x) => x.schoolId === 'sch_bop' && x.stage === 'new');
    if (!e) throw new Error('seed has no new enquiry');
    show(await officerStore(), `${ADM}/enquiries/${e.id}`, <EnquiryDetailPage />, '/schools/:schoolId/admissions/enquiries/:enquiryId');
    await user.click(await screen.findByRole('button', { name: 'Mark lost' }));
    const modal = await screen.findByRole('dialog');
    await user.click(within(modal).getByRole('button', { name: 'Mark lost' }));
    expect(await within(modal).findByText('Pick a reason for losing this enquiry', { selector: 'p' })).toBeInTheDocument();
  });
});

describe('Follow-ups, fees, RTE import and settings', () => {
  it('lists follow-ups by owner and reassigns the selected ones', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/follow-ups`, <FollowUpsPage />, '/schools/:schoolId/admissions/follow-ups');
    expect(await screen.findByText('Due today')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reassign' })).toBeDisabled();
    const boxes = screen.getAllByRole('checkbox', { name: /^Select (?!all)/ });
    await user.click(boxes[0] as HTMLElement);
    await user.click(screen.getByRole('button', { name: /^Reassign \(1\)/ }));
    const modal = await screen.findByRole('dialog');
    await user.click(within(modal).getByRole('button', { name: 'Reassign' }));
    expect(await within(modal).findByText('Choose who takes over')).toBeInTheDocument();
  });

  it('shows the registration fees page', async () => {
    show(await officerStore(), `${ADM}/fees`, <RegistrationFeesPage />, '/schools/:schoolId/admissions/fees');
    expect(await screen.findByRole('heading', { name: 'Registration fees' })).toBeInTheDocument();
    expect(await screen.findByText('Receipts are never deleted. A cancellation needs approval.')).toBeInTheDocument();
  });

  it('starts the RTE import at the upload step', async () => {
    show(await officerStore(), `${ADM}/rte-import`, <RteImportPage />, '/schools/:schoolId/admissions/rte-import');
    expect(await screen.findByRole('heading', { name: 'Import RTE list' })).toBeInTheDocument();
    expect(await screen.findByText('Upload the allotment list')).toBeInTheDocument();
    expect(screen.getByLabelText('Round')).toHaveValue(1);
  });

  it('maps and previews an RTE file, and blocks Import while a row has an error', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/rte-import`, <RteImportPage />, '/schools/:schoolId/admissions/rte-import');
    await screen.findByText('Upload the allotment list');
    const csv = 'Child first name,Surname,Date of birth,Gender\nAarav,Patel,14/08/2023,Male\nBhavya,,not a date,Female\n';
    await user.upload(screen.getByLabelText(/Excel or CSV file/), new File([csv], 'rte.csv', { type: 'text/csv' }));
    expect(await screen.findByText(/Match the columns of rte\.csv/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Check rows' }));
    expect(await screen.findByText(/Nothing is saved yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Import/ })).toBeDisabled();
  });

  it('shows the admission settings and saves them', async () => {
    const user = userEvent.setup();
    show(await officerStore(), `${ADM}/settings`, <AdmissionSettingsPage />, '/schools/:schoolId/admissions/settings');
    expect(await screen.findByRole('heading', { name: 'Admission settings' })).toBeInTheDocument();
    const days = await screen.findByLabelText(/Offer validity/);
    await user.clear(days);
    await user.type(days, '90');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText('Enter whole days from 1 to 60')).toBeInTheDocument();
    await user.clear(days);
    await user.type(days, '10');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
  });
});

describe('Public enquiry form', () => {
  const open = () => {
    const store = createAppStore();
    return show(store, '/admission/BOP?tag=hoarding', <PublicEnquiryPage />, '/admission/:schoolCode');
  };

  it('takes an enquiry with the OTP and says thank you', async () => {
    const user = userEvent.setup();
    open();
    expect(await screen.findByRole('heading', { name: 'Admission enquiry' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Send OTP' }));
    expect((await screen.findAllByText('Required')).length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText(/Your mobile number/), '9876508888');
    await user.type(screen.getByLabelText(/Parent name/), 'Sunita Shah');
    await user.type(screen.getByLabelText(/first name/i), 'Dev');
    await user.type(screen.getByLabelText(/surname/i), 'Shah');
    await user.selectOptions(screen.getByLabelText(/Class wanted/), screen.getAllByRole('option').find((o) => /Nursery/i.test(o.textContent ?? ''))!);
    await user.selectOptions(screen.getByLabelText(/How you heard/), 'Google search');
    await user.click(screen.getByRole('button', { name: 'Send OTP' }));
    expect(await screen.findByText('Tick this to continue')).toBeInTheDocument();
    await user.click(screen.getByLabelText('I agree to be contacted by the school about admission.'));
    await user.click(screen.getByRole('button', { name: 'Send OTP' }));

    const first = await screen.findByLabelText('Digit 1 of 6');
    await user.click(first);
    await user.paste(lastOtp());
    expect(await screen.findByText('Thank you. The school will call you.')).toBeInTheDocument();
    const made = getDb().enquiries.find((e) => e.firstName === 'Dev' && e.mobile === '9876508888');
    expect(made?.linkTag).toBe('hoarding');
  });

  it('shows the closed message when admissions are closed', async () => {
    const settings = getDb().admissionSettings.find((s) => s.schoolId === 'sch_bop');
    if (settings) settings.open = false;
    open();
    expect(await screen.findByText('Admissions are closed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send OTP' })).not.toBeInTheDocument();
  });

  it('shows an error for a link that is not active', async () => {
    show(createAppStore(), '/admission/NOPE', <PublicEnquiryPage />, '/admission/:schoolCode');
    expect(await screen.findByText(/not active/)).toBeInTheDocument();
  });
});
