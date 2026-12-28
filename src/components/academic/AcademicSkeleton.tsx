export function AcademicSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading academic subjects" className="space-y-6 animate-pulse">
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-9 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>

      <div className="h-11 w-full rounded-lg bg-slate-200 dark:bg-slate-800" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-44 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-3">
              <div className="h-3 w-3 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="mt-3 h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-5 space-y-2">
              <div className="h-3 w-44 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
