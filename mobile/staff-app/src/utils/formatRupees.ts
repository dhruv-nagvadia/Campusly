/** 1841000 -> "₹ 18,41,000" (Indian grouping). */
export const formatRupees = (amount: number): string => {
  const digits = Math.round(Math.abs(amount)).toString();
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${lastThree}` : lastThree;
  return `${amount < 0 ? '-' : ''}₹ ${grouped}`;
};
