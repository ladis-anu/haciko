export type ListingTier = 'free' | 'paid_lost_boost';

export type PaymentStatus = 'none' | 'checkout_created' | 'paid' | 'failed' | 'expired';

export type PromotionStatus = 'none' | 'queued' | 'launching' | 'active' | 'stopped_saved' | 'completed' | 'failed';

export type PromotionJobType = 'launch' | 'stop';

export interface ListingPromotionSummary {
  payment_status: PaymentStatus | null;
  promotion_status: PromotionStatus | null;
  end_at: string | null;
}
