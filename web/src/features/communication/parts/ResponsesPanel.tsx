import { Download, FilePenLine, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ConsentPrintDto, FormDownloadInputDto, FormResultsDto } from '@/api/dto/communicationForms';
import { useGetAudienceOptionsQuery, useGetCircularQuery } from '@/api/endpoints/communication';
import { useDownloadFormResponsesMutation, useGetFormResultsQuery, usePrintConsentListMutation } from '@/api/endpoints/communicationForms';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, useToast, type SelectOption } from '@/components/ui';
import { downloadText } from '../../staff/importFile';
import styles from '../responses.module.css';
import { ConsentPrintSheet } from './ConsentPrintSheet';
import { PaperConsentDrawer } from './PaperConsentDrawer';
import { CloseFormDialog } from './ResponsesDialogs';
import { ResponsesList } from './ResponsesList';
import { ResponsesSummary } from './ResponsesSummary';

type Part = FormDownloadInputDto['part'];
const PART_LABEL: Record<Part, string> = { all: 'Download everything', answers: 'Download answers', no_answer: 'Download who has not answered' };

interface Props {
  schoolId: string;
  circularId: string;
}

/** Flow 14a-2, screen A14: the results block (counts, bars, answers, downloads, Close form, Print, Record paper consent). Shown on the Responses route and as the Responses tab of the circular detail. */
export function ResponsesPanel({ schoolId, circularId }: Props) {
  const { data, isLoading, isFetching, error, refetch } = useGetFormResultsQuery({ schoolId, circularId });
  return (
    <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
      {data && <Body schoolId={schoolId} circularId={circularId} data={data} fetching={isFetching} refreshError={error ? errorMessage(error) : null} refresh={() => void refetch()} />}
    </QueryState>
  );
}

interface BodyProps extends Props {
  data: FormResultsDto;
  fetching: boolean;
  refreshError: string | null;
  refresh: () => void;
}

function Body({ schoolId, circularId, data, fetching, refreshError, refresh }: BodyProps) {
  const toast = useToast();
  const [closing, setClosing] = useState(false);
  const [paper, setPaper] = useState(false);
  const [print, setPrint] = useState<ConsentPrintDto | null>(null);
  const [part, setPart] = useState<Part | null>(null);
  const [download, { isLoading: downloading }] = useDownloadFormResponsesMutation();
  const [prepare, { isLoading: preparing }] = usePrintConsentListMutation();
  const kind = data.kind;
  const consent = kind === 'consent';

  // The divisions a consent list can be narrowed to: the ones this circular was sent to (when the person may read the audience options).
  const circular = useGetCircularQuery({ schoolId, circularId }, { skip: !consent });
  const options = useGetAudienceOptionsQuery({ schoolId }, { skip: !consent });
  const divisions = useMemo((): SelectOption[] => {
    const all = options.data?.divisions ?? [];
    const a = circular.data?.audience;
    if (!a || all.length === 0) return [];
    let list = all;
    if (a.type === 'division') list = all.filter((d) => a.ids.includes(d.id));
    else if (a.type === 'class') {
      const labels = new Set((options.data?.classes ?? []).filter((c) => a.ids.includes(c.id)).map((c) => c.label));
      list = all.filter((d) => d.hint !== null && labels.has(d.hint));
    }
    return list.map((d) => ({ value: d.id, label: d.label }));
  }, [options.data, circular.data]);
  const pollOptions = data.summary.options.map((o) => o.text);

  const downloadPart = async (p: Part) => {
    setPart(p);
    try {
      const r = await download({ schoolId, circularId, body: { part: p } }).unwrap();
      downloadText(r.fileName, r.csv);
      toast('The list was downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    } finally {
      setPart(null);
    }
  };

  const prepareList = async () => {
    try {
      setPrint(await prepare({ schoolId, circularId }).unwrap());
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const showClose = data.can.close || !!data.closeReason;
  const showPaper = consent && (data.can.recordPaper || !!data.paperReason);
  const showPrint = consent && data.can.print;
  const showDownload = data.can.download;
  // The reasons a drawn button is disabled, each said once (and not again when the page already says it is read only).
  const reasons = [...new Set([showPaper && !data.can.recordPaper ? data.paperReason : null, showClose && !data.can.close ? data.closeReason : null].filter((r): r is string => !!r && r !== data.readOnlyReason))];
  const noActions = !showClose && !showPaper && !showPrint && !showDownload;

  return (
    <div className={styles.panel} aria-busy={fetching || undefined}>
      {refreshError && (
        <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>}>
          {refreshError}
        </Alert>
      )}
      {data.circularStatus === 'withdrawn' && (
        <Alert tone="warning" title="Withdrawn">
          This circular was withdrawn. The answers stay on record.
        </Alert>
      )}
      {data.readOnlyReason && <p className={styles.small}>{data.readOnlyReason}</p>}

      <ResponsesSummary data={data} />

      {!noActions && (
        <div className={`${styles.actions} no-print`}>
          <div className={styles.actionRow}>
            {showPaper && (
              <Button iconLeft={<FilePenLine size={16} aria-hidden="true" />} disabled={!data.can.recordPaper} title={data.can.recordPaper ? undefined : (data.paperReason ?? undefined)} onClick={() => setPaper(true)}>
                Record paper consent
              </Button>
            )}
            {showPrint && (
              <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} loading={preparing || print !== null} onClick={() => void prepareList()}>
                Print consent list
              </Button>
            )}
            {showDownload &&
              (['all', 'answers', 'no_answer'] as const).map((p) => (
                <Button key={p} variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={downloading && part === p} disabled={downloading && part !== p} onClick={() => void downloadPart(p)}>
                  {PART_LABEL[p]}
                </Button>
              ))}
            {showClose && (
              <Button variant="dangerSoft" disabled={!data.can.close} title={data.can.close ? undefined : (data.closeReason ?? undefined)} onClick={() => setClosing(true)}>
                Close form
              </Button>
            )}
          </div>
          {reasons.map((r) => (
            <p key={r} className={styles.small}>
              {r}
            </p>
          ))}
        </div>
      )}

      <div className="no-print">
        <ResponsesList schoolId={schoolId} circularId={circularId} kind={kind} divisions={divisions} pollOptions={pollOptions} />
      </div>

      {closing && <CloseFormDialog schoolId={schoolId} circularId={circularId} kind={kind} onClose={() => setClosing(false)} />}
      <PaperConsentDrawer schoolId={schoolId} circularId={circularId} open={paper} onClose={() => setPaper(false)} />
      {print && <ConsentPrintSheet data={print} onDone={() => setPrint(null)} />}
    </div>
  );
}
