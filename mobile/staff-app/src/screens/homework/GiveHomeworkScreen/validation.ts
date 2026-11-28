import type { GiveHomeworkErrors } from './types';

export const validateHomework = (title: string): GiveHomeworkErrors => ({
  title: title.trim().length < 5 ? 'Write a title of at least 5 characters.' : null,
});
