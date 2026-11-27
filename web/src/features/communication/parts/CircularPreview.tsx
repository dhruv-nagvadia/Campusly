import { FileText } from 'lucide-react';
import type { AttachmentDto, CircularChannel } from '@/api/dto/communication';
import { Badge, Card } from '@/components/ui';
import { TEXTS } from '@/domain/communication';
import { formatFileSize } from '@/lib/format';
import styles from '../circularCompose.module.css';
import { CHANNEL_LABEL } from './CircularUi';

const LINK = '[link]';

interface Props {
  school: string;
  title: string;
  body: string;
  channels: CircularChannel[];
  staff: boolean;
  emergency: boolean;
  urgent: boolean;
  attachments: AttachmentDto[];
}

/** How parents will see the circular and the exact text that goes out on each ticked channel. */
export function CircularPreview({ school, title, body, channels, staff, emergency, urgent, attachments }: Props) {
  const heading = title.trim() || 'Your title';
  const messages: { key: string; label: string; text: string }[] = [];
  if (staff) {
    messages.push({ key: 'app', label: 'Notification in the app', text: TEXTS.staff(heading) });
  } else {
    if (channels.includes('whatsapp')) messages.push({ key: 'whatsapp', label: CHANNEL_LABEL.whatsapp, text: TEXTS.whatsapp(school, heading, LINK) });
    if (channels.includes('sms')) messages.push({ key: 'sms', label: CHANNEL_LABEL.sms, text: TEXTS.sms(school, LINK) });
    if (channels.includes('email')) {
      const mail = TEXTS.email(school, heading, '', LINK);
      messages.push({ key: 'email', label: `${CHANNEL_LABEL.email}, subject`, text: mail.subject });
    }
  }
  return (
    <Card title="Preview">
      <div className={styles.preview}>
        <div className={styles.previewCard}>
          {(emergency || urgent) && (
            <ul className={styles.chips} aria-label="Tags">
              {emergency && (
                <li>
                  <Badge tone="danger">Emergency</Badge>
                </li>
              )}
              {urgent && (
                <li>
                  <Badge tone="warning">Urgent</Badge>
                </li>
              )}
            </ul>
          )}
          <p className={styles.previewTitle}>{heading}</p>
          <p className={styles.previewText}>{body.trim() || 'Your message appears here.'}</p>
          {attachments.length > 0 && (
            <ul className={styles.files} aria-label="Attachments">
              {attachments.map((a, i) => (
                <li key={`${a.name}-${i}`} className={styles.small}>
                  <FileText size={14} aria-hidden="true" /> {a.name} · {formatFileSize(a.size)}
                </li>
              ))}
            </ul>
          )}
        </div>
        {messages.map((m) => (
          <div key={m.key} className={styles.message}>
            <span className={styles.messageLabel}>{m.label}</span>
            <p className={styles.messageText}>{m.text}</p>
          </div>
        ))}
        {!staff && messages.length > 0 && <p className={styles.small}>A different link goes to each parent.</p>}
      </div>
    </Card>
  );
}
