import type { PaymentStatus, PromotionStatus } from '#shared/types';

export type PromotionUiStatus =
  | 'paymentPending'
  | 'launching'
  | 'active'
  | 'failed'
  | 'completed'
  | 'stoppedSaved'
  | 'expired';

export function resolvePromotionUiStatus(
  paymentStatus: PaymentStatus | null | undefined,
  promotionStatus: PromotionStatus | null | undefined,
): PromotionUiStatus | null {
  if (promotionStatus === 'active') {
    return 'active';
  }
  if (promotionStatus === 'queued' || promotionStatus === 'launching') {
    return 'launching';
  }
  if (promotionStatus === 'failed') {
    return 'failed';
  }
  if (promotionStatus === 'completed') {
    return 'completed';
  }
  if (promotionStatus === 'stopped_saved') {
    return 'stoppedSaved';
  }
  if (paymentStatus === 'checkout_created') {
    return 'paymentPending';
  }
  if (paymentStatus === 'expired') {
    return 'expired';
  }
  if (paymentStatus === 'failed') {
    return 'failed';
  }
  return null;
}

export function promotionUiStatusClassName(status: PromotionUiStatus): string {
  switch (status) {
    case 'active':
      return 'bg-sky-600/90';
    case 'launching':
      return 'bg-amber-600/90';
    case 'paymentPending':
      return 'bg-violet-600/90';
    case 'completed':
      return 'bg-emerald-600/90';
    case 'stoppedSaved':
      return 'bg-emerald-700/90';
    case 'expired':
      return 'bg-zinc-600/90';
    case 'failed':
      return 'bg-rose-700/90';
    default:
      return 'bg-zinc-600/90';
  }
}
