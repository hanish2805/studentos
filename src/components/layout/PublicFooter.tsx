import { Link } from 'react-router-dom';
import { Logo } from '../common/Logo';

export function PublicFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-xs space-y-3">
            <Link to="/" className="inline-block">
              <Logo />
            </Link>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              A focused academic workspace for college students managing coursework, exams, group projects, and programming practice.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
            <div className="space-y-3">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Platform</h3>
              <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                <li>
                  <a href="/#modules" className="hover:text-slate-950 dark:hover:text-slate-100">
                    Modules
                  </a>
                </li>
                <li>
                  <a href="/#benefits" className="hover:text-slate-950 dark:hover:text-slate-100">
                    Benefits
                  </a>
                </li>
                <li>
                  <a href="/#how-it-works" className="hover:text-slate-950 dark:hover:text-slate-100">
                    How it works
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Account</h3>
              <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                <li>
                  <Link to="/signup" className="hover:text-slate-950 dark:hover:text-slate-100">
                    Create account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-slate-950 dark:hover:text-slate-100">
                    Log in
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-slate-950 dark:hover:text-slate-100">
                    Reset password
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Roadmap</h3>
              <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                <li>Study Planner</li>
                <li>Exam Preparation</li>
                <li>Project Collaboration</li>
                <li>Programming Hub</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row sm:items-center">
          <p className="tabular-nums">© {year} StudentOS. All rights reserved.</p>
          <p>Phase 1 foundation</p>
        </div>
      </div>
    </footer>
  );
}
