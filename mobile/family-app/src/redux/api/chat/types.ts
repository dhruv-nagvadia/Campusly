export interface ChatMessage {
  id: string;
  /** 'me' is the signed-in parent. */
  from: 'me' | 'them';
  text: string;
  sentAt: string;
}

export interface ChatThread {
  id: string;
  teacherName: string;
  initials: string;
  roleLabel: string;
  replyWindow: string;
  messages: ChatMessage[];
}

export interface SendMessageBody {
  threadId: string;
  text: string;
}
