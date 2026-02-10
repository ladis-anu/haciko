'use client';

import { useMemo, useState } from 'react';

import { cn } from '@/lib/utils';

export interface AnimalPhotoGalleryProps {
  photoUrls: string[];
  alt: string;
  className?: string;
}

export function AnimalPhotoGallery({ photoUrls, alt, className }: AnimalPhotoGalleryProps) {
  const urls = useMemo(() => photoUrls.filter((u) => u && typeof u === 'string'), [photoUrls]);
  const [activeIndex, setActiveIndex] = useState(0);

  const activeUrl = urls[activeIndex] ?? urls[0] ?? null;
  if (!activeUrl) {
    return null;
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="relative aspect-[16/9] w-full bg-muted">
          <img src={activeUrl} alt={alt} className="h-full w-full object-cover" />
        </div>
      </div>

      {urls.length > 1 ? (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {urls.map((url, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  'overflow-hidden rounded-lg border bg-card transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                  isActive ? 'border-foreground/50' : 'border-border hover:border-foreground/30',
                )}
                aria-label={`Photo ${idx + 1}`}>
                <div className="relative aspect-square w-full bg-muted">
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </div>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
