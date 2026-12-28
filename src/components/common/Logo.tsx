interface LogoProps {
  className?: string;
}

export function Logo({ className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="5"
          className="fill-slate-900 dark:fill-slate-100"
        />
        <rect
          x="6.5"
          y="6.5"
          width="4.5"
          height="4.5"
          rx="1"
          className="fill-white dark:fill-slate-950"
        />
        <rect
          x="13"
          y="6.5"
          width="4.5"
          height="4.5"
          rx="1"
          className="fill-blue-500 dark:fill-blue-600"
        />
        <rect
          x="6.5"
          y="13"
          width="11"
          height="4.5"
          rx="1"
          className="fill-white/90 dark:fill-slate-900/80"
        />
      </svg>
      <span className="font-[family-name:var(--font-display)] text-[17px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
        StudentOS
      </span>
    </span>
  );
}
