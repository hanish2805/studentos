import { useRef, type KeyboardEvent, type UIEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { tokenizeCode, type CodeTokenType } from './programmingUtils';

interface CodeEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  languageSlug: string;
  onReset?: () => void;
  minHeightClass?: string;
}

const TOKEN_CLASSES: Record<CodeTokenType, string> = {
  plain: 'text-slate-100',
  keyword: 'text-sky-300 font-medium',
  string: 'text-emerald-300',
  comment: 'text-slate-400 italic',
  number: 'text-amber-300',
};

export function CodeEditor({
  value,
  onChange,
  languageSlug,
  onReset,
  minHeightClass = 'min-h-[280px]',
}: CodeEditorProps) {
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const tokens = tokenizeCode(value, languageSlug);
  const lines = value.split('\n');

  const handleScroll = (e: UIEvent<HTMLTextAreaElement>) => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = scrollTop;
      preRef.current.scrollLeft = scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      window.requestAnimationFrame(() => {
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
        <span className="font-mono text-xs text-slate-300">
          solution.{languageSlug === 'python' ? 'py' : languageSlug === 'javascript' ? 'js' : languageSlug === 'java' ? 'java' : 'sql'}
        </span>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Starter
          </button>
        )}
      </div>

      <div className={`relative flex ${minHeightClass} font-mono text-[13px] leading-6`}>
        {/* Line number gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 shrink-0 select-none overflow-hidden border-r border-slate-800 bg-slate-900/60 py-3 pr-2 text-right text-slate-500"
        >
          {lines.map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        {/* Highlighted overlay + transparent textarea */}
        <div className="relative flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="pointer-events-none m-0 h-full w-full overflow-hidden whitespace-pre p-3 font-mono text-[13px] leading-6"
          >
            <code>
              {tokens.map((token, idx) => (
                <span key={idx} className={TOKEN_CLASSES[token.type]}>
                  {token.value}
                </span>
              ))}
              {value.endsWith('\n') ? ' ' : null}
            </code>
          </pre>

          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Code solution editor"
            className="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-3 font-mono text-[13px] leading-6 text-transparent caret-white focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
