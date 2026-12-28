import type { ProblemTestCase } from '../../types/database';

export interface SandboxTestResult {
  id: string;
  label: string;
  passed: boolean;
  inputDisplay: string;
  expectedDisplay: string;
  actualDisplay: string;
  error?: string;
}

export interface SandboxRunSummary {
  results: SandboxTestResult[];
  logs: string[];
  passedCount: number;
  totalCount: number;
  fatalError?: string;
  timedOut?: boolean;
}

const TIMEOUT_MS = 2000;

function escapeClosingScript(code: string): string {
  return code.replace(/<\/script/gi, '<\\/script');
}

/**
 * Executes untrusted JavaScript practice solutions inside an isolated
 * null-origin <iframe sandbox="allow-scripts"> with strict CSP blocking
 * network calls and zero access to cookies, storage, or the parent app.
 * Automatically terminates infinite loops after TIMEOUT_MS.
 */
export function runJavaScriptInSandbox(
  userCode: string,
  functionName: string,
  testCases: ProblemTestCase[]
): Promise<SandboxRunSummary> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve({
      results: [],
      logs: [],
      passedCount: 0,
      totalCount: testCases.length,
      fatalError: 'Browser sandbox is unavailable in this environment.',
    });
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(functionName)) {
    return Promise.resolve({
      results: [],
      logs: [],
      passedCount: 0,
      totalCount: testCases.length,
      fatalError: 'Invalid target function name for this problem.',
    });
  }

  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const serializedTests = escapeClosingScript(JSON.stringify(testCases));
  const safeUserCode = escapeClosingScript(userCode);
  const safeFnName = JSON.stringify(functionName);

  const srcDoc = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; font-src 'none'; frame-src 'none';" />
</head>
<body>
<script>
(function() {
  var RUN_ID = ${JSON.stringify(runId)};
  var TARGET_FN = ${safeFnName};
  var TESTS = ${serializedTests};
  var logs = [];

  function formatValue(val) {
    if (val === undefined) return 'undefined';
    if (typeof val === 'function') return '[Function]';
    try {
      return JSON.stringify(val);
    } catch (e) {
      return String(val);
    }
  }

  function deepEqual(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    if (typeof a === 'object') {
      var ka = Object.keys(a).sort();
      var kb = Object.keys(b).sort();
      if (ka.length !== kb.length) return false;
      for (var j = 0; j < ka.length; j++) {
        if (ka[j] !== kb[j]) return false;
        if (!deepEqual(a[ka[j]], b[kb[j]])) return false;
      }
      return true;
    }
    return false;
  }

  var origLog = console.log;
  console.log = function() {
    var parts = [];
    for (var i = 0; i < arguments.length; i++) {
      parts.push(typeof arguments[i] === 'string' ? arguments[i] : formatValue(arguments[i]));
    }
    if (logs.length < 40) logs.push(parts.join(' '));
  };

  function post(payload) {
    parent.postMessage({ type: 'STUDENTOS_SANDBOX_RESULT', runId: RUN_ID, payload: payload }, '*');
  }

  window.addEventListener('error', function(ev) {
    post({ results: [], logs: logs, passedCount: 0, totalCount: TESTS.length, fatalError: ev.message || 'Syntax or runtime error.' });
  });

  try {
    ${safeUserCode}
    var fn = typeof ${functionName} === 'function' ? ${functionName} : null;
    if (!fn) {
      post({
        results: [],
        logs: logs,
        passedCount: 0,
        totalCount: TESTS.length,
        fatalError: 'Could not find function "' + TARGET_FN + '". Make sure your function keeps that exact name.'
      });
      return;
    }

    var results = [];
    var passedCount = 0;
    for (var idx = 0; idx < TESTS.length; idx++) {
      var tc = TESTS[idx];
      var clonedArgs = JSON.parse(JSON.stringify(tc.input || []));
      try {
        var actual = fn.apply(null, clonedArgs);
        var passed = deepEqual(actual, tc.expectedOutput);
        if (passed) passedCount++;
        results.push({
          id: tc.id || ('tc-' + (idx + 1)),
          label: tc.label || ('Test Case ' + (idx + 1)),
          passed: passed,
          inputDisplay: formatValue(tc.input),
          expectedDisplay: formatValue(tc.expectedOutput),
          actualDisplay: formatValue(actual)
        });
      } catch (err) {
        results.push({
          id: tc.id || ('tc-' + (idx + 1)),
          label: tc.label || ('Test Case ' + (idx + 1)),
          passed: false,
          inputDisplay: formatValue(tc.input),
          expectedDisplay: formatValue(tc.expectedOutput),
          actualDisplay: 'Error',
          error: err && err.message ? String(err.message) : String(err)
        });
      }
    }
    post({ results: results, logs: logs, passedCount: passedCount, totalCount: TESTS.length });
  } catch (err) {
    post({
      results: [],
      logs: logs,
      passedCount: 0,
      totalCount: TESTS.length,
      fatalError: err && err.message ? String(err.message) : String(err)
    });
  }
})();
</script>
</body>
</html>`;

  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('title', 'Sandboxed JavaScript Code Runner');
    iframe.style.display = 'none';

    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    const finish = (summary: SandboxRunSummary) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(summary);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data as { type?: string; runId?: string; payload?: SandboxRunSummary } | null;
      if (!data || data.type !== 'STUDENTOS_SANDBOX_RESULT' || data.runId !== runId || !data.payload) {
        return;
      }
      finish(data.payload);
    };

    const timer = window.setTimeout(() => {
      finish({
        results: [],
        logs: [],
        passedCount: 0,
        totalCount: testCases.length,
        timedOut: true,
        fatalError: `Execution timed out after ${TIMEOUT_MS / 1000}s. Check for an infinite loop.`,
      });
    }, TIMEOUT_MS);

    window.addEventListener('message', onMessage);
    iframe.srcdoc = srcDoc;
    document.body.appendChild(iframe);
  });
}
