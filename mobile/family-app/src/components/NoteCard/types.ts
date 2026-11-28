export interface NoteCardProps {
  title: string;
  text: string;
  footer: string;
  /** Hidden for students. */
  onReply?: () => void;
}
