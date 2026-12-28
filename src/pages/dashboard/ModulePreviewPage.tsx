import { ArrowLeft, Check } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ModuleIcon } from '../../components/common/ModuleIcon';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { getModuleByKey } from '../../config/modules';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { NotFoundPage } from '../NotFoundPage';

export function ModulePreviewPage() {
  const { moduleKey } = useParams<{ moduleKey: string }>();
  const mod = moduleKey ? getModuleByKey(moduleKey) : undefined;

  useDocumentTitle(mod ? mod.title : 'Module not found');

  if (!mod) {
    return <NotFoundPage />;
  }

  return (
    <DashboardShell title={mod.title}>
      <div className="max-w-3xl space-y-8">
        <Link
          to="/app"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to overview
        </Link>

        <section className="rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              <ModuleIcon moduleKey={mod.key} className="h-5 w-5" />
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Module {mod.index} · {mod.phaseLabel}
            </span>
          </div>

          <h2 className="mt-6 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {mod.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            {mod.description}
          </p>

          <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
              Planned capabilities for a future release
            </h3>
            <ul className="mt-4 space-y-3">
              {mod.plannedCapabilities.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                >
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            This module is intentionally not active in Phase 1. No placeholder tasks, mock exam scores, or fake project records are displayed here.
          </p>
        </section>
      </div>
    </DashboardShell>
  );
}
