export default function Skeleton({ className = '' }) {
  return (
    <div
      className={`animate-pulse bg-surface-200 dark:bg-surface-800 rounded-lg ${className}`}
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 p-3 flex flex-col gap-3">
      {/* Image box */}
      <Skeleton className="aspect-square w-full rounded-xl" />
      {/* Name line */}
      <Skeleton className="h-4 w-3/4" />
      {/* Price line */}
      <Skeleton className="h-5 w-1/2" />
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-8 animate-pulse">
      {/* Left Image Carousel Skeleton */}
      <div className="space-y-4">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <div className="flex gap-3">
          <Skeleton className="w-20 h-20 rounded-xl" />
          <Skeleton className="w-20 h-20 rounded-xl" />
          <Skeleton className="w-20 h-20 rounded-xl" />
        </div>
      </div>

      {/* Right Product Info Skeleton */}
      <div className="space-y-6">
        <Skeleton className="h-8 w-2/3 rounded-lg" />
        <div className="flex gap-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-10 w-1/3 rounded-lg" />
        <div className="space-y-2 pt-4">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
        <div className="pt-6 flex gap-4">
          <Skeleton className="h-12 w-1/2 rounded-xl" />
          <Skeleton className="h-12 w-1/2 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function OrderSkeleton() {
  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl p-5 space-y-4 animate-pulse">
      {/* Header Info */}
      <div className="flex justify-between items-center pb-3 border-b border-surface-100 dark:border-surface-800">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>

      {/* Order Item */}
      <div className="flex gap-4 items-center">
        <Skeleton className="w-16 h-16 rounded-xl flex-shrink-0" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3.5 w-1/4" />
        </div>
        <Skeleton className="h-5 w-16" />
      </div>
    </div>
  );
}

export function CartItemSkeleton() {
  return (
    <div className="flex gap-4 p-4 bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl animate-pulse">
      {/* Product Image */}
      <Skeleton className="w-20 h-20 rounded-xl flex-shrink-0" />

      {/* Text Info */}
      <div className="flex-1 space-y-2 py-1">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3.5 w-1/3" />
        <div className="flex gap-3 pt-1">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-6 w-12" />
        </div>
      </div>

      {/* Action Trigger */}
      <Skeleton className="w-8 h-8 rounded-lg self-center" />
    </div>
  );
}
