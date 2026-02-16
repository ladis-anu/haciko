import type { PromotionStatus } from '#shared/types';

const TRANSITIONS: Record<PromotionStatus, ReadonlySet<PromotionStatus>> = {
  active: new Set(['completed', 'failed', 'stopped_saved']),
  completed: new Set([]),
  failed: new Set([]),
  launching: new Set(['active', 'failed']),
  none: new Set(['failed', 'launching', 'none', 'queued']),
  queued: new Set(['failed', 'launching']),
  stopped_saved: new Set([]),
};

export function canTransitionPromotionStatus(from: PromotionStatus, to: PromotionStatus): boolean {
  if (from === to) {
    return true;
  }
  return TRANSITIONS[from].has(to);
}

export function assertPromotionStatusTransition(from: PromotionStatus, to: PromotionStatus): void {
  if (!canTransitionPromotionStatus(from, to)) {
    throw new Error(`Invalid promotion status transition: ${from} -> ${to}`);
  }
}
