import styles from '../messages.module.css';

/** The text of a circular exactly as written: plain text, line breaks kept. It is a React text child, so HTML is never rendered. */
export function CircularText({ text }: { text: string }) {
  return <p className={styles.body}>{text}</p>;
}
