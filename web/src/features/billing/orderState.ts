import type { CatalogDto, OrderDto, SchoolBillingDto } from '@/api/dto/billing';
import { pickSlab } from '@/domain/billing';
import { studentCountSchema } from '@/lib/validation';

/**
 * What the order editor holds while the person types. Students are text so a half-typed number does not
 * jump; `toOrder` turns the state into the order the server prices, or null while it is not valid.
 */
export interface OrderState {
  planKey: string;
  students: string;
  /** Quantity by add-on key; absent or 0 means not chosen. */
  addOns: Record<string, number>;
  /** What is typed in the coupon box. */
  couponInput: string;
  /** The code that was applied. */
  couponCode: string;
}

export const emptyOrder = (catalog: CatalogDto): OrderState => ({
  planKey: catalog.plans.find((p) => p.maxStudents !== null)?.key ?? '',
  students: '',
  addOns: {},
  couponInput: '',
  couponCode: '',
});

export function studentsError(text: string): string | undefined {
  const parsed = studentCountSchema.safeParse(text.trim() === '' ? NaN : Number(text));
  return parsed.success ? undefined : parsed.error.issues[0]?.message;
}

export function toOrder(state: OrderState): OrderDto | null {
  if (studentsError(state.students) || !state.planKey) return null;
  return {
    planKey: state.planKey,
    students: Number(state.students),
    addOns: Object.entries(state.addOns)
      .filter(([, quantity]) => quantity > 0)
      .map(([key, quantity]) => ({ key, quantity })),
    couponCode: state.couponCode || undefined,
  };
}

/** Starting point for paying a school that already has a plan: its plan, or the next slab when it outgrew it. */
export function orderFromBilling(b: SchoolBillingDto, catalog: CatalogDto): OrderState {
  const outgrew = b.slab.over === 'upgrade';
  const students = outgrew ? b.slab.studentsNow : b.students;
  const planKey = outgrew ? (pickSlab(catalog.plans, students)?.key ?? b.planKey ?? '') : (b.planKey ?? emptyOrder(catalog).planKey);
  return { planKey, students: String(students), addOns: Object.fromEntries(b.addOns.map((a) => [a.key, a.quantity])), couponInput: '', couponCode: '' };
}
