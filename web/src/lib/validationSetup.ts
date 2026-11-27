import { z } from 'zod';
import { COPY_ITEM_KEYS } from '@/domain/setup';

/** Flow 8: copy setup from another school (screen 3). */
export const copySetupSchema = z.object({
  sourceSchoolId: z.string().min(1, 'Choose the school to copy from'),
  items: z.array(z.enum(COPY_ITEM_KEYS)).min(1, 'Pick at least one item'),
});
