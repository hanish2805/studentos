import { useState } from 'react';
import { History } from 'lucide-react';
import type {
  SubjectRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../../types/database';
import { formatStudyDateTime } from '../study/studyUtils';
import type {
  TopicRevisionIntelItem,
  TopicRevisionIntelligence,
} from './analyticsUtils';

type IntelBucketKey =
  | 'neverRevised'
  | 'revisedOnce'
  | 'multipleRevisions'
  | 'mastered'
  | 'notRevisedRecently';

interface RevisionIntelligencePanelProps {
  intelligence: TopicRevisionIntelligence;
  revisions: TopicRevisionHistoryRow[];
  subjectMap: Map<string, SubjectRow>;
  topicMap: Map<string, SyllabusTopicRow>;
}

export function RevisionIntelligencePanel({
  intelligence,
  revisions,
  subjectMap,
  topicMap,
}: RevisionIntelligencePanelProps) {
  const [selectedBucket, setSelectedBucket] = useState<IntelBucketKey>('neverRevised');

  const buckets: Array<{
    key: IntelBucketKey;
    label: string;
    detail: string;
    items: TopicRevisionIntelItem[];
    accent: string;
  }> = [
    {
      key: 'neverRevised',
      label: 'Never Revised',
      detail: '0 logged revisions',
      items: intelligence.neverRevised,
      accent: 'text-amber-700 dark:text-amber-400',
    },
    {
      key: 'revisedOnce',
      label: 'Revised Once',
      detail: '1 logged revision',
      items: intelligence.revisedOnce,
      accent: 'text-blue-700 dark:text-blue-400',
    },
    {
      key: 'multipleRevisions',
      label: 'Multiple Revisions',
      detail: '2+ logged revisions',
      items: intelligence.multipleRevisions,
      accent: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      key: 'mastered',
      label: 'Mastered',
      detail: 'Status marked mastered',
      items: intelligence.mastered,
      accent: 'text-indigo-700 dark:text-indigo-400',
    },
    {
      key: 'notRevisedRecently',
      label: 'Not Revised Recently',
      detail: `${intelligence.staleThresholdDays}+ days ago`,
      items: intelligence.notRevisedRecently,
      accent: 'text-red-700 dark:text-red-400',
    },
  ];

  const activeBucket = buckets.find((b) => b.key === selectedBucket) ?? buckets[0];
  const recentTimeline = revisions.slice(0, 10);

  return (
    <section className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-slate-950 dark:text-white">
          Topic Revision Intelligence
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Based strictly on logged revision history and your topic statuses — no fabricated mastery scores or retention predictions.
        </p>
      </div>

      {/* Bucket Selector Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {buckets.map((bucket) => {
          const isActive = selectedBucket === bucket.key;
          return (
            <button
              key={bucket.key}
              type="button"
              onClick={() => setSelectedBucket(bucket.key)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                isActive
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {bucket.label}
              </p>
              <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${bucket.accent}`}>
                {bucket.items.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {bucket.detail}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Selected Bucket Topic List */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
            <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
              {activeBucket.label} ({activeBucket.items.length})
            </h4>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Active syllabus topics matching this revision category
            </p>
          </div>

          {activeBucket.items.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {intelligence.totalActiveTopics === 0
                ? 'No active syllabus topics found yet.'
                : 'No topics currently fall into this category.'}
            </p>
          ) : (
            <ul className="mt-3 max-h-96 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
              {activeBucket.items.map((item) => (
                <li
                  key={item.topic.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.topic.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                        style={{ backgroundColor: item.subjectColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.subjectName}</span>
                      <span>· Status: {item.topic.status.replace('_', ' ')}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs tabular-nums">
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {item.revisionCount} {item.revisionCount === 1 ? 'rev' : 'revs'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.daysSinceLastRevision === null
                        ? 'Never'
                        : item.daysSinceLastRevision === 0
                          ? 'Today'
                          : `${item.daysSinceLastRevision}d ago`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Revision Activity Timeline */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
                Revision Timeline
              </h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Latest entries from topic revision history
              </p>
            </div>
            <History className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>

          {recentTimeline.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No revision entries logged yet.
            </p>
          ) : (
            <ol className="mt-4 max-h-96 space-y-3 overflow-y-auto border-l border-slate-200 pl-4 ml-1.5 dark:border-slate-800">
              {recentTimeline.map((rev) => {
                const topic = topicMap.get(rev.topic_id);
                const subject = subjectMap.get(rev.subject_id);
                return (
                  <li key={rev.id} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900"
                      aria-hidden="true"
                    />
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {topic?.title ?? 'Syllabus topic'}
                      </p>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        #{rev.revision_number}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {subject?.name ?? 'Unknown'} · {formatStudyDateTime(rev.revised_at)}
                    </p>
                    {rev.revision_notes && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                        {rev.revision_notes}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
