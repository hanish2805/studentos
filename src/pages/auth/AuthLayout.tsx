import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../../components/common/AlertBanner';
import { Logo } from '../../components/common/Logo';
import { SafeImage } from '../../components/common/SafeImage';
import { ThemeToggle } from '../../components/common/ThemeToggle';
import { useAuth } from '../../context/AuthContext';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { isConfigured } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:grid lg:grid-cols-12">
      {/* Left panel: Form */}
      <div className="flex min-h-screen flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" aria-label="Return to StudentOS Home" className="rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>

        <main className="mx-auto my-10 w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>

          <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {subtitle}
          </p>

          {!isConfigured && (
            <AlertBanner variant="warning" title="Supabase configuration required" className="mt-6">
              <p>
                Authentication is disabled until{' '}
                <code className="font-mono text-xs">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono text-xs">VITE_SUPABASE_ANON_KEY</code> are configured in your environment.
              </p>
            </AlertBanner>
          )}

          <div className="mt-7">{children}</div>

          {footer && <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">{footer}</div>}
        </main>

        <p className="text-xs text-slate-500 dark:text-slate-500">
          StudentOS · Secure student accounts powered by Supabase Auth
        </p>
      </div>

      {/* Right panel: Editorial imagery */}
      <div className="relative hidden overflow-hidden border-l border-slate-200 bg-slate-900 dark:border-slate-800 lg:col-span-6 lg:block xl:col-span-7">
        <SafeImage
          src="/src/assets/images/auth_library_interior_1798120274940.jpg"
          alt="Quiet modern university reading room with pale concrete columns and timber study tables"
          fallbackLabel="StudentOS reading room"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white xl:p-14">
          <p className="max-w-lg font-[family-name:var(--font-display)] text-2xl font-semibold leading-snug tracking-tight">
            A structured space for coursework, exam preparation, group projects, and programming growth.
          </p>
          <p className="mt-3 max-w-md text-sm text-slate-200">
            Your profile and preferences are protected with row-level security inside PostgreSQL.
          </p>
        </div>
      </div>
    </div>
  );
}
