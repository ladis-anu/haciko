import type { ListingTier } from '#shared/types';

export interface PromotionPlan {
  code: Exclude<ListingTier, 'free'>;
  currency: 'czk';
  durationDays: number;
  objective: 'REACH';
  platforms: 'facebook+instagram';
  radiusKm: number;
  totalBudgetMajor: number;
  totalBudgetMinor: number;
}

export const LOST_BOOST_CZK_1000_3D_20KM = {
  code: 'paid_lost_boost',
  currency: 'czk',
  durationDays: 3,
  objective: 'REACH',
  platforms: 'facebook+instagram',
  radiusKm: 20,
  totalBudgetMajor: 1000,
  totalBudgetMinor: 100000,
} as const satisfies PromotionPlan;

export const PROMOTION_PLANS: Record<string, PromotionPlan> = {
  [LOST_BOOST_CZK_1000_3D_20KM.code]: LOST_BOOST_CZK_1000_3D_20KM,
};

export function getPromotionPlanByCode(code: string | null | undefined): PromotionPlan | null {
  if (!code) {
    return null;
  }
  return PROMOTION_PLANS[code] ?? null;
}
