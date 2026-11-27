import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { ChatNoticeDto } from '@/api/dto/chat';
import { errorMessage } from '@/api/dto/common';
import { useAcceptParentChatNoticeMutation } from '@/api/endpoints/chat';
import { Alert, Button, useToast } from '@/components/ui';
import styles from '../parentChat.module.css';

/**
 * The first-use notice (CHD11): who can read the chat, that chats are kept as school records and that numbers are never shared. A guardian accepts it
 * once before the first message. Until then the page can still read, and every send is disabled with this card as the reason.
 */
export function ParentChatNotice({ notice }: { notice: ChatNoticeDto }) {
  const toast = useToast();
  const [accept, { isLoading }] = useAcceptParentChatNoticeMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const lines = notice.text.split(/\r?\n/).filter((l) => l.trim().length > 0);

  const confirm = async () => {
    setProblem(null);
    try {
      await accept().unwrap();
      toast('Thank you. You can write now.');
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <section className={styles.notice} aria-label="Before you write">
      <h3 className={styles.noticeTitle}>
        <ShieldCheck size={18} aria-hidden="true" />
        <span>Before you write</span>
      </h3>
      {problem && <Alert tone="danger">{problem}</Alert>}
      <div className={styles.noticeText}>
        {lines.map((l) => (
          <p key={l} className={styles.noticeLine}>
            {l}
          </p>
        ))}
      </div>
      <Button onClick={() => void confirm()} loading={isLoading}>
        I understand
      </Button>
    </section>
  );
}
