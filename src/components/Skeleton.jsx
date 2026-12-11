export function SkeletonBox({ className = '' }) {
  return (
    <div
      className={`cream-shimmer rounded-2xl border border-blush/50 dark:border-copper/20 ${className}`}
      aria-hidden="true"
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-10">
      <SkeletonBox className="h-52 rounded-3xl" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonBox key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SkeletonBox className="h-96 rounded-2xl lg:col-span-8" />
        <SkeletonBox className="h-96 rounded-2xl lg:col-span-4" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SkeletonBox className="h-72 rounded-2xl" />
        <SkeletonBox className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
