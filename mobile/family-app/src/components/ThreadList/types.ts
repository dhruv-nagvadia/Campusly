export interface ThreadListItem {
  id: string;
  teacherName: string;
  initials: string;
  roleLabel: string;
  lastMessage: string;
  time: string;
  unread: number;
  replyWindow: string;
}

export interface ThreadListProps {
  threads: ThreadListItem[];
  onOpen: (id: string) => void;
}
