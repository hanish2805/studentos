export function AssignmentSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading assignments">
      {/* Summary strip skeleton */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-3 h-7 w-12 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      {/* Toolbar skeleton */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="h-9 flex-1 rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="flex flex-wrap gap-2">
            <div className="h-9 w-28 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-28 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-36 rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      </div>

      {/* Rows skeleton */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-4 border-b border-slate-100 px-4 py-3.5 last:border-b-0 dark:border-slate-800"
          >
            <div className="h-5 w-5 shrink-0 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-56 max-w-[70%] rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="hidden h-5 w-24 rounded bg-slate-100 dark:bg-slate-800 sm:block" />
            <div className="hidden h-6 w-20 rounded bg-slate-100 dark:bg-slate-800 md:block" />
            <div className="h-7 w-7 rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        ))}
      </div>
    </div>
  );
}
