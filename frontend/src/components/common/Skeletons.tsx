import { useState, useEffect, type ReactNode } from 'react';

/**
 * The 300ms Rule Hook:
 * Prevents skeleton flashing on fast-loading data.
 * If data resolves in less than `delay` ms (default 300ms), no skeleton is shown at all.
 * Only when `isLoading` persists longer than `delay` ms will `showSkeleton` turn true.
 */
export function useDelayedLoading(isLoading: boolean, delay: number = 300): boolean {
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    if (isLoading) {
      timer = setTimeout(() => {
        setShowSkeleton(true);
      }, delay);
    } else {
      setShowSkeleton(false);
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isLoading, delay]);

  return showSkeleton;
}

/**
 * DelayedSkeleton wrapper:
 * Renders skeleton children ONLY if the loading state persists longer than `delay` ms.
 */
export function DelayedSkeleton({
  show,
  delay = 300,
  children,
}: {
  show: boolean;
  delay?: number;
  children: ReactNode;
}) {
  const shouldShow = useDelayedLoading(show, delay);
  if (!shouldShow) return null;
  return <>{children}</>;
}

/**
 * Basic shimmer skeleton box
 */
export function SkeletonBox({ className = '' }: { className?: string }) {
  return <div className={`skeleton-shimmer rounded-xl ${className}`} />;
}


/**
 * Skeletal loader for Dealer Cards (used on Explore & Wishlists)
 */
export function DealerCardSkeleton() {
  return (
    <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-2.5 flex flex-col gap-2.5 shadow-sm animate-in fade-in duration-200">
      {/* 16:9 Image Area with Shimmer */}
      <div className="relative aspect-[16/9] overflow-hidden rounded-xl skeleton-shimmer">
        <div className="absolute top-2.5 left-2.5 w-16 h-4 rounded-full skeleton-shimmer-subtle" />
        <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full skeleton-shimmer-subtle" />
      </div>

      {/* Card Info Area */}
      <div className="flex justify-between items-start px-1 pb-0.5 pt-1">
        <div className="space-y-1.5 flex-1 pr-3">
          {/* Dealer Title */}
          <div className="w-36 sm:w-44 h-4 rounded-md skeleton-shimmer" />
          {/* Location & Distance */}
          <div className="w-48 sm:w-56 h-3 rounded-md skeleton-shimmer" />
          {/* Price line */}
          <div className="w-28 h-3 rounded-md skeleton-shimmer pt-0.5" />
        </div>
        {/* Rating Badge Skeleton */}
        <div className="w-12 h-6 rounded-lg skeleton-shimmer shrink-0" />
      </div>
    </div>
  );
}

/**
 * Skeletal loader for Vehicle Cards in Dealer View & Wishlist
 */
export function VehicleCardSkeleton() {
  return (
    <div className="bg-[#2A2A2A] rounded-2xl overflow-hidden border border-gray-800 flex flex-col animate-in fade-in duration-200">
      {/* Square Image Area */}
      <div className="aspect-square w-full skeleton-shimmer relative">
        <div className="absolute top-2 left-2 w-12 h-4 rounded skeleton-shimmer-subtle" />
        <div className="absolute top-2 right-2 w-7 h-7 rounded-full skeleton-shimmer-subtle" />
      </div>

      {/* Vehicle Info */}
      <div className="p-3 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-1.5">
          <div className="w-3/4 h-4 rounded skeleton-shimmer" />
          <div className="w-1/2 h-3 rounded skeleton-shimmer" />
        </div>

        <div className="pt-2 flex items-center justify-between border-t border-gray-800">
          <div className="w-16 h-4 rounded skeleton-shimmer" />
          <div className="w-14 h-7 rounded-lg skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeletal loader for Booking Cards on Customer Bookings Page
 */
export function BookingCardSkeleton() {
  return (
    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
      {/* Vehicle Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="w-14 h-14 rounded-xl skeleton-shimmer shrink-0" />
          <div className="space-y-1.5 flex-1">
            <div className="w-36 h-4 rounded-md skeleton-shimmer" />
            <div className="w-24 h-3 rounded-md skeleton-shimmer" />
          </div>
        </div>
        <div className="w-16 h-5 rounded-full skeleton-shimmer shrink-0" />
      </div>

      {/* 4-Specs Grid */}
      <div className="grid grid-cols-4 gap-2 bg-[#1A1A1A] p-3 rounded-xl border border-gray-800">
        <div className="h-8 rounded-lg skeleton-shimmer" />
        <div className="h-8 rounded-lg skeleton-shimmer" />
        <div className="h-8 rounded-lg skeleton-shimmer" />
        <div className="h-8 rounded-lg skeleton-shimmer" />
      </div>

      {/* Trip Details Skeleton */}
      <div className="border-t border-gray-800 pt-3 space-y-2">
        <div className="w-20 h-3 rounded skeleton-shimmer" />
        <div className="w-48 h-3.5 rounded skeleton-shimmer" />
      </div>

      {/* Buttons */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div className="h-10 rounded-xl skeleton-shimmer" />
        <div className="h-10 rounded-xl skeleton-shimmer" />
      </div>
    </div>
  );
}

/**
 * Skeletal loader for Dealer Dashboard Vehicle Listings
 */
export function DealerListingSkeleton() {
  return (
    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-sm animate-in fade-in duration-200">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="w-16 h-14 rounded-xl skeleton-shimmer shrink-0" />
          <div className="space-y-1.5 flex-1">
            <div className="w-36 h-4 rounded skeleton-shimmer" />
            <div className="w-28 h-3 rounded skeleton-shimmer" />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-8 h-8 rounded-lg skeleton-shimmer" />
          <div className="w-8 h-8 rounded-lg skeleton-shimmer" />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-gray-800/80 pt-2.5">
        <div className="w-24 h-4 rounded skeleton-shimmer" />
        <div className="w-20 h-5 rounded-full skeleton-shimmer" />
      </div>
    </div>
  );
}

/**
 * Skeletal loader for Profile Page
 */
export function ProfileSkeleton() {
  return (
    <div className="w-full max-w-md mx-auto space-y-5 animate-in fade-in duration-200">
      {/* Page Title */}
      <div className="w-24 h-7 rounded-lg skeleton-shimmer mb-6" />

      {/* Large Name Card */}
      <div className="w-full bg-[#111111] rounded-[2rem] py-8 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg space-y-2">
        <div className="w-40 h-7 rounded-lg skeleton-shimmer" />
        <div className="w-24 h-3.5 rounded-md skeleton-shimmer" />
      </div>

      {/* Action Row Card */}
      <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-md divide-y divide-gray-800">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="px-5 py-4 flex items-center justify-between">
            <div className="w-32 h-4 rounded skeleton-shimmer" />
            <div className="w-3 h-3 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Full Explore Page Results Skeleton
 */
export function ExploreResultsSkeleton() {
  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      {/* Available near heading skeleton */}
      <div className="mb-6 space-y-2">
        <div className="w-24 h-3 rounded skeleton-shimmer" />
        <div className="w-64 sm:w-80 h-7 rounded-lg skeleton-shimmer" />
      </div>

      {/* 2-3 Dealer card skeletons */}
      <DealerCardSkeleton />
      <DealerCardSkeleton />
      <DealerCardSkeleton />
    </div>
  );
}
