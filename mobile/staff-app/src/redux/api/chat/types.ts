export interface ChatThread {
  id: string;
  parentName: string;
  initials: string;
  studentLabel: string;
  lastMessage: string;
  lastAt: string;
  unread: number;
}

export interface ChatMessage {
  id: string;
  from: 'teacher' | 'parent';
  text: string;
  at: string;
}

export interface ChatThreadDetail {
  thread: ChatThread;
  messages: ChatMessage[];
  /** The parent is replying right now (demo). */
  typing: boolean;
  quietHours: string;
}

export interface SendMessageBody {
  threadId: string;
  text: string;
}
