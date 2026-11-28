import { useEffect, useState } from 'react';
import { useRoute } from '@react-navigation/native';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';

import {
  useCollectPaymentMutation,
  useGetStudentDuesQuery,
  useSearchStudentsQuery,
} from '@/redux/api/collection/collectionApi';
import type { DueStatus, PaymentMode } from '@/redux/api/collection/types';
import { formatDate } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { ToneName } from '@/utils/types';

import type { CollectFeesRoute, DueRow, ModeOption, StudentResultRow } from './types';
import { validateCollection } from './validation';

export const MODES: ModeOption[] = [
  { key: 'cash', label: 'Cash', icon: 'cash-outline', referenceLabel: null },
  { key: 'upi', label: 'UPI', icon: 'paper-plane-outline', referenceLabel: 'UPI transaction ID' },
  { key: 'cheque', label: 'Cheque', icon: 'document-text-outline', referenceLabel: 'Cheque number' },
  { key: 'card', label: 'Card', icon: 'card-outline', referenceLabel: 'Card approval code' },
];

const STATUS: Record<DueStatus, { label: string; tone: ToneName }> = {
  due: { label: 'Due', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'danger' },
  upcoming: { label: 'Upcoming', tone: 'neutral' },
};

/** "18,400": the amount without the rupee symbol, for the amount field. */
const groupDigits = (value: number) => formatRupees(value).replace('₹ ', '');

export const useCollectFeesScreen = () => {
  const route = useRoute<CollectFeesRoute>();
  const toast = useToast();
  const { navigation } = useAppNavigation();
  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState<string | null>(route.params?.studentId ?? null);
  const [selectedDues, setSelectedDues] = useState<string[]>([]);
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [amount, setAmount] = useState(0);
  const [reference, setReference] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const searching = !studentId && search.trim().length >= 2;
  const results = useSearchStudentsQuery(search.trim(), { skip: !searching });
  const dues = useGetStudentDuesQuery(studentId ?? '', { skip: !studentId });
  const [collect, { isLoading: isCollecting }] = useCollectPaymentMutation();

  useEffect(() => {
    if (route.params?.studentId) setStudentId(route.params.studentId);
  }, [route.params?.studentId]);

  // When a student's dues load, pick everything that is due now.
  useEffect(() => {
    if (!dues.data) return;
    setSearch(dues.data.student.name);
    const dueNow = dues.data.dues.filter((due) => due.status !== 'upcoming').map((due) => due.id);
    setSelectedDues(dueNow);
  }, [dues.data]);

  const allDues = dues.data?.dues ?? [];
  const total = allDues.filter((due) => selectedDues.includes(due.id)).reduce((sum, due) => sum + due.amount, 0);

  useEffect(() => {
    setAmount(total);
  }, [total]);

  const modeOption = MODES.find((option) => option.key === mode) ?? MODES[0];
  const errors = validateCollection(amount, total, modeOption.referenceLabel !== null, reference);
  const student = dues.data?.student;

  const resultRows: StudentResultRow[] = (results.data ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    initials: item.initials,
    meta: `${item.classLabel} · Roll ${item.roll} · ${item.admissionNo}`,
  }));

  const dueRows: DueRow[] = allDues.map((due) => ({
    id: due.id,
    title: due.title,
    meta: `Due ${formatDate(due.dueDate)}`,
    amount: formatRupees(due.amount),
    statusLabel: STATUS[due.status].label,
    tone: STATUS[due.status].tone,
    selected: selectedDues.includes(due.id),
  }));

  const reset = () => {
    setStudentId(null);
    setSearch('');
    setSelectedDues([]);
    setReference('');
    setMode('cash');
    setShowErrors(false);
  };

  const onCollect = async () => {
    setShowErrors(true);
    if (!student || errors.amount || errors.reference || total === 0) return;
    try {
      const result = await collect({
        studentId: student.id,
        dueIds: selectedDues,
        mode,
        amount,
        reference: modeOption.referenceLabel ? reference.trim() : undefined,
      }).unwrap();
      setShowErrors(false);
      reset();
      navigation.navigate('CollectSuccess', { receiptId: result.receiptId });
    } catch (collectError) {
      toast(getErrorMessage(collectError), 'danger');
    }
  };

  return {
    search,
    student,
    studentMeta: student ? `${student.classLabel} · Roll ${student.roll} · ${student.admissionNo}` : '',
    parentLine: student ? `Parent: ${student.parentName} · ${student.parentMobile.slice(0, 5)} ${student.parentMobile.slice(5)}` : '',
    resultRows,
    isSearching: results.isFetching,
    noResults: searching && !results.isFetching && resultRows.length === 0,
    showHint: !studentId && !searching,
    dueRows,
    isLoadingDues: dues.isLoading,
    duesError: dues.isError ? getErrorMessage(dues.error) : null,
    onRetryDues: dues.refetch,
    mode,
    modeOption,
    amountText: amount > 0 ? groupDigits(amount) : '',
    reference,
    amountError: showErrors ? errors.amount : null,
    referenceError: showErrors ? errors.reference : null,
    cashInHand: dues.data ? `Cash in hand today: ${formatRupees(dues.data.cashInHand)}` : '',
    total: formatRupees(total),
    hasTotal: total > 0,
    receiptNote: dues.data ? `Receipt ${dues.data.nextReceiptNumber} will be created` : '',
    isCollecting,
    onSearch: (value: string) => {
      if (studentId) reset();
      setSearch(value);
    },
    onPickStudent: (id: string) => setStudentId(id),
    onChangeStudent: reset,
    onToggleDue: (id: string) =>
      setSelectedDues((current) => (current.includes(id) ? current.filter((dueId) => dueId !== id) : [...current, id])),
    onChangeMode: (next: PaymentMode) => {
      setMode(next);
      setReference('');
    },
    onChangeAmount: (value: string) => setAmount(Number(value.replace(/\D/g, '')) || 0),
    onChangeReference: setReference,
    onCollect,
  };
};
