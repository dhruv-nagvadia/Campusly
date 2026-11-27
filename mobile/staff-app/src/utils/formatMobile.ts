/** 9825070001 -> "+91 98250 70001" */
export const formatMobile = (mobile: string): string => `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`;

/** 9825070001 -> "+91 98XXX XX001" */
export const maskMobile = (mobile: string): string => `+91 ${mobile.slice(0, 2)}XXX XX${mobile.slice(7)}`;
