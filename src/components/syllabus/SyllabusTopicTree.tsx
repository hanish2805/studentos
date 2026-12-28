import type { SyllabusTopicRow, SyllabusTopicStatus } from '../../types/database';
import { SyllabusTopicCard } from './SyllabusTopicCard';
import type { SyllabusTopicNode } from './syllabusUtils';

interface SyllabusTopicTreeProps {
  nodes: SyllabusTopicNode[];
  expandedIds: Set<string>;
  busyId: string | null;
  linkedExamCounts: Map<string, number>;
  onToggleExpand: (topicId: string) => void;
  onStatusChange: (topic: SyllabusTopicRow, status: SyllabusTopicStatus) => void;
  onReorderSiblings: (siblings: SyllabusTopicRow[], fromIndex: number, toIndex: number) => void;
  onAddSubtopic: (parentTopic: SyllabusTopicRow) => void;
  onEdit: (topic: SyllabusTopicRow) => void;
  onDelete: (topic: SyllabusTopicRow) => void;
}

export function SyllabusTopicTree({
  nodes,
  expandedIds,
  busyId,
  linkedExamCounts,
  onToggleExpand,
  onStatusChange,
  onReorderSiblings,
  onAddSubtopic,
  onEdit,
  onDelete,
}: SyllabusTopicTreeProps) {
  const renderLevel = (levelNodes: SyllabusTopicNode[]) => {
    const siblings = levelNodes.map((node) => node.topic);

    return levelNodes.map((node, index) => {
      const { topic, children, depth } = node;
      const hasChildren = children.length > 0;
      const isExpanded = expandedIds.has(topic.id);

      return (
        <div key={topic.id}>
          <SyllabusTopicCard
            topic={topic}
            depth={depth}
            hasChildren={hasChildren}
            childCount={children.length}
            isExpanded={isExpanded}
            canMoveUp={index > 0}
            canMoveDown={index < siblings.length - 1}
            busy={busyId === topic.id}
            linkedExamCount={linkedExamCounts.get(topic.id) ?? 0}
            onToggleExpand={() => onToggleExpand(topic.id)}
            onStatusChange={(nextStatus) => onStatusChange(topic, nextStatus)}
            onMoveUp={() => onReorderSiblings(siblings, index, index - 1)}
            onMoveDown={() => onReorderSiblings(siblings, index, index + 1)}
            onAddSubtopic={() => onAddSubtopic(topic)}
            onEdit={() => onEdit(topic)}
            onDelete={() => onDelete(topic)}
          />
          {hasChildren && isExpanded && renderLevel(children)}
        </div>
      );
    });
  };

  return <div className="divide-y divide-slate-200 dark:divide-slate-800">{renderLevel(nodes)}</div>;
}
