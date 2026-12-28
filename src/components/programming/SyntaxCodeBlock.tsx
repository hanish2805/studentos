import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { tokenizeCode, type CodeTokenType } from './programmingUtils';

interface SyntaxCodeBlockProps {
  code: string;
  languageSlug: string;
  title?: string;
  maxHeightClass?: string;
}

const TOKEN_CLASSES: Record<CodeTokenType, string> = {
  plain: 'text-slate-100',
  keyword: 'text-sky-300 font-medium',
  string: 'text-emerald-300',
  comment: 'text-slate-400 italic',
  number: 'text-amber-300',
};

export function SyntaxCodeBlock({
  code,
  languageSlug,
  title,
  maxHeightClass = 'max-h-80',
}: SyntaxCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const tokens = tokenizeCode(code, languageSlug);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
        <span className="font-mono text-xs text-slate-300">
          {title || languageSlug}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={`overflow-auto p-3.5 font-mono text-xs leading-6 ${maxHeightClass}`}>
        <code>
          {tokens.map((token, idx) => (
            <span key={idx} className={TOKEN_CLASSES[token.type]}>
              {token.value}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
