export function SkeletonCard({ rows = 3 }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse space-y-3" aria-busy="true" aria-label="Loading">
      <div className="h-3 bg-gray-200 rounded w-1/3" />
      <div className="h-6 bg-gray-200 rounded w-1/2" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-2.5 bg-gray-100 rounded w-full" />
      ))}
    </div>
  );
}

export function SkeletonGrid({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} rows={1} />
      ))}
    </div>
  );
}
