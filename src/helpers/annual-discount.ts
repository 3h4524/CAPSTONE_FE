/** Discount implied by an annual price compared with twelve monthly payments. */
export const getAnnualDiscountPercent = (monthlyPrice: number, annualPrice: number): number | null => {
  const fullYearPrice = monthlyPrice * 12;
  if (!Number.isFinite(fullYearPrice) || fullYearPrice <= 0 || !Number.isFinite(annualPrice)) return null;
  const discount = ((fullYearPrice - annualPrice) / fullYearPrice) * 100;
  if (discount <= 0) return null;
  return Math.round(discount * 10) / 10;
};
