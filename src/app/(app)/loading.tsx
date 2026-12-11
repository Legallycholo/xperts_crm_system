export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-48 animate-pulse rounded-lg bg-brand-100" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-white shadow-sm ring-1 ring-line" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-white shadow-sm ring-1 ring-line" />
    </div>
  );
}
