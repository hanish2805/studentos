import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModuleIcon } from '../components/common/ModuleIcon';
import { SafeImage } from '../components/common/SafeImage';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { STUDENTOS_MODULES } from '../config/modules';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const BENEFITS = [
  {
    index: '01',
    title: 'Built for academic clarity',
    description:
      'Replace fragmented notes, spreadsheets, and reminders with one structured workspace designed around semesters, courses, and deadlines.',
  },
  {
    index: '02',
    title: 'Private by architecture',
    description:
      'Student accounts use real Supabase authentication and PostgreSQL Row Level Security so your profile and preferences stay strictly yours.',
  },
  {
    index: '03',
    title: 'Comfortable for long sessions',
    description:
      'Thoughtful typography, calm spacing, and full light and dark theme support help reduce visual fatigue during late-night study periods.',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Create your account',
    description: 'Register with your full name, email, and a strong password backed by Supabase authentication.',
  },
  {
    number: '02',
    title: 'Complete your student profile',
    description: 'Add your college, course or department, and year of study inside your private account settings.',
  },
  {
    number: '03',
    title: 'Access your StudentOS dashboard',
    description: 'Explore the roadmap of upcoming modules and return to one consistent workspace as each phase launches.',
  },
];

export function LandingPage() {
  useDocumentTitle('StudentOS — Academic Productivity Platform');
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <PublicHeader />

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-14 md:pb-24 md:pt-20">
          <div className="grid items-stretch gap-12 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                Built for college students worldwide
              </p>
              <h1 className="mt-4 text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-slate-950 dark:text-white">
                One calm workspace for your entire academic life.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 md:text-lg">
                StudentOS brings time planning, exam preparation, group project coordination, and programming practice into one coherent platform built to grow with your degree.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={user ? '/app' : '/signup'}
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-6 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {user ? 'Go to dashboard' : 'Create free account'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {!user && (
                  <Link
                    to="/login"
                    className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    Log in to account
                  </Link>
                )}
              </div>

              <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
                Phase 1 includes secure accounts, profile management, and the foundation dashboard.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <SafeImage
                  src="/src/assets/images/hero_student_desk_1798120275275.jpg"
                  alt="Quiet daylight university library study desk with an open notebook and laptop"
                  fallbackLabel="StudentOS study workspace"
                  className="aspect-[16/10] w-full object-cover lg:aspect-auto lg:h-full"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Four Feature Previews */}
        <section
          id="modules"
          className="scroll-mt-16 border-t border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900/50 md:py-24"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                Platform modules
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
                Four focused workspaces on the roadmap
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Each module addresses a core part of university study. Phase 1 establishes the secure account and dashboard foundation before rolling them out.
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {STUDENTOS_MODULES.map((mod) => (
                <article
                  key={mod.key}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-7 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        <ModuleIcon moduleKey={mod.key} />
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {mod.index} · {mod.phaseLabel}
                      </span>
                    </div>

                    <h3 className="mt-5 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                      {mod.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {mod.summary}
                    </p>
                  </div>

                  <p className="mt-6 border-t border-slate-200/80 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {mod.plannedCapabilities[0]} · {mod.plannedCapabilities[1]}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section
          id="benefits"
          className="scroll-mt-16 border-t border-slate-200 bg-slate-50 py-20 dark:border-slate-800 dark:bg-slate-950 md:py-24"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid items-stretch gap-12 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="h-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <SafeImage
                    src="/src/assets/images/workspace_planning_flatlay_1798120276011.jpg"
                    alt="Overhead view of a grid notebook, pencil, and laptop arranged cleanly on a light desk"
                    fallbackLabel="Organized student tools"
                    className="aspect-[4/3] w-full object-cover lg:aspect-auto lg:h-full"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-center lg:col-span-7">
                <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                  Why StudentOS
                </p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
                  Thoughtful foundations before feature sprawl
                </h2>

                <div className="mt-10 divide-y divide-slate-200 dark:divide-slate-800">
                  {BENEFITS.map((benefit) => (
                    <div key={benefit.index} className="grid gap-2 py-6 first:pt-0 last:pb-0 sm:grid-cols-12 sm:gap-6">
                      <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400 sm:col-span-1 sm:pt-1">
                        {benefit.index}
                      </span>
                      <div className="sm:col-span-11">
                        <h3 className="text-lg font-semibold text-slate-950 dark:text-white">
                          {benefit.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {benefit.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="scroll-mt-16 border-t border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900/50 md:py-24"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                How it works
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
                Start with a secure, personal account
              </h2>
            </div>

            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {STEPS.map((step) => (
                <div key={step.number} className="border-t border-slate-300 pt-6 dark:border-slate-700">
                  <span className="font-mono text-sm font-medium text-blue-700 tabular-nums dark:text-blue-400">
                    {step.number}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-slate-950 dark:text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="border-t border-slate-200 bg-slate-900 py-16 text-white dark:border-slate-800 dark:bg-slate-900 md:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Ready to set up your StudentOS account?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                Create your profile today and start from a clean, secure academic dashboard built to support upcoming study modules.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to={user ? '/app' : '/signup'}
                className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-6 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
              >
                {user ? 'Open dashboard' : 'Sign up'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {!user && (
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-600 px-5 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-800"
                >
                  Log in
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
