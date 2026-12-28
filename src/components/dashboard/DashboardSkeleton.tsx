export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-8 animate-pulse">
      {/* Greeting skeleton */}
      <div className="space-y-2.5">
        <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-8 w-72 max-w-full rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-64 max-w-full rounded bg-slate-200 dark:bg-slate-800" />
      </div>

      {/* Overview cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-8 w-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="mt-4 h-7 w-12 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-2 h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      {/* Two-column body skeleton */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-64 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7" />
        <div className="h-64 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5" />
      </div>

      {/* Activity + AI skeleton */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-56 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7" />
        <div className="h-56 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5" />
      </div>
    </div>
  );
}
