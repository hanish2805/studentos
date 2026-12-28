export function ExamSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading exams">
      {/* Overview grid skeleton */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-32 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-3 h-6 w-48 max-w-[85%] rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-4 h-4 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-4 h-7 w-12 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>

      {/* Filter toolbar skeleton */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="h-9 flex-1 rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="flex flex-wrap gap-2">
            <div className="h-9 w-32 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-28 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-32 rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      </div>

      {/* List rows skeleton */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-4 border-b border-slate-100 px-4 py-4 last:border-b-0 dark:border-slate-800"
          >
            <div className="flex-1 space-y-2">
              <div className="h-4 w-52 max-w-[75%] rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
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
