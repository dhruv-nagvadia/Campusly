export type NoticeCategory = 'academic' | 'event' | 'admin' | 'holiday' | 'transport';

export interface Notice {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  audience: string;
  postedBy: string;
  postedAt: string;
  read: boolean;
  important: boolean;
  attachment: { name: string; sizeLabel: string } | null;
}
