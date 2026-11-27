import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { Button, Modal } from '@/components/ui';
import styles from '../exams.module.css';

/**
 * "Leave without saving?" for a page with edits. `allow()` lets the very next navigation through (call it right before navigating after a save or a delete,
 * the state that clears the edits has not rendered yet). Also warns when the tab is closed.
 */
export function useLeaveGuard(dirty: boolean, busy = false) {
  const bypass = useRef(false);
  const blocker = useBlocker(() => dirty && !busy && !bypass.current);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const allow = useCallback(() => {
    bypass.current = true;
    setTimeout(() => {
      bypass.current = false;
    }, 500);
  }, []);
  const modal = (
    <Modal
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title="Leave without saving?"
      description="Your changes are not saved."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={() => blocker.reset?.()}>
            Stay here
          </Button>
          <Button variant="danger" onClick={() => blocker.proceed?.()}>
            Leave and discard
          </Button>
        </div>
      }
    />
  );
  return { allow, modal };
}
