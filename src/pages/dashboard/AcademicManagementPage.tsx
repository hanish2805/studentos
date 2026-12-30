import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AcademicSkeleton } from '../../components/academic/AcademicSkeleton';
import { ConfirmDeleteDialog } from '../../components/academic/ConfirmDeleteDialog';
import { GROUP_TYPE_OPTIONS, getGroupTypeLabel } from '../../components/academic/constants';
import { GroupModal } from '../../components/academic/GroupModal';
import { SubjectCard } from '../../components/academic/SubjectCard';
import { SubjectDetailModal } from '../../components/academic/SubjectDetailModal';
import { SubjectModal } from '../../components/academic/SubjectModal';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  createAcademicGroup,
  createSubject,
  deleteAcademicGroup,
  deleteSubject,
  fetchAcademicGroups,
  fetchSubjects,
  setSubjectArchived,
  updateAcademicGroup,
  updateSubject,
  type AcademicGroupInput,
  type SubjectInput,
} from '../../services/academicService';
import type {
  AcademicGroupRow,
  AcademicGroupType,
  SubjectRow,
} from '../../types/database';

type ArchiveFilter = 'active' | 'archived';

const ALL_GROUPS = '__all__';
const UNGROUPED = '__ungrouped__';

export function AcademicManagementPage() {
  useDocumentTitle('Academic Management');

  const [groups, setGroups] = useState<AcademicGroupRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [busySubjectId, setBusySubjectId] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(ALL_GROUPS);
  const [selectedGroupType, setSelectedGroupType] = useState<AcademicGroupType | 'all'>('all');
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>('active');

  // Modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectRow | null>(null);
  const [viewingSubject, setViewingSubject] = useState<SubjectRow | null>(null);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<AcademicGroupRow | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'subject'; item: SubjectRow }
    | { kind: 'group'; item: AcademicGroupRow }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedGroups, loadedSubjects] = await Promise.all([
        fetchAcademicGroups(),
        fetchSubjects(),
      ]);
      setGroups(loadedGroups);
      setSubjects(loadedSubjects);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load your academic records.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const groupMap = useMemo(() => {
    const map = new Map<string, AcademicGroupRow>();
    for (const g of groups) {
      map.set(g.id, g);
    }
    return map;
  }, [groups]);

  const activeCount = useMemo(
    () => subjects.filter((s) => !s.is_archived).length,
    [subjects],
  );
  const archivedCount = useMemo(
    () => subjects.filter((s) => s.is_archived).length,
    [subjects],
  );

  const filteredGroups = useMemo(() => {
    if (selectedGroupType === 'all') return groups;
    return groups.filter((g) => g.group_type === selectedGroupType);
  }, [groups, selectedGroupType]);

  const filteredSubjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return subjects.filter((subject) => {
      if (archiveFilter === 'active' && subject.is_archived) return false;
      if (archiveFilter === 'archived' && !subject.is_archived) return false;

      if (selectedGroupId === UNGROUPED) {
        if (subject.group_id !== null) return false;
      } else if (selectedGroupId !== ALL_GROUPS) {
        if (subject.group_id !== selectedGroupId) return false;
      }

      if (selectedGroupType !== 'all') {
        const grp = subject.group_id ? groupMap.get(subject.group_id) : undefined;
        if (!grp || grp.group_type !== selectedGroupType) return false;
      }

      if (query) {
        const grp = subject.group_id ? groupMap.get(subject.group_id) : undefined;
        const haystack = [
          subject.name,
          subject.subject_code ?? '',
          subject.instructor_name ?? '',
          subject.description ?? '',
          grp?.name ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [subjects, archiveFilter, selectedGroupId, selectedGroupType, searchQuery, groupMap]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedGroupId !== ALL_GROUPS ||
    selectedGroupType !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedGroupId(ALL_GROUPS);
    setSelectedGroupType('all');
  };

  // Group handlers
  const handleSaveGroup = async (input: AcademicGroupInput) => {
    setNotice(null);
    if (editingGroup) {
      const updated = await updateAcademicGroup(editingGroup.id, input);
      setGroups((prev) =>
        prev
          .map((g) => (g.id === updated.id ? updated : g))
          .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
      );
      setNotice({ variant: 'success', message: `Updated group "${updated.name}".` });
    } else {
      const created = await createAcademicGroup(input);
      setGroups((prev) =>
        [...prev, created].sort(
          (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
        ),
      );
      setNotice({ variant: 'success', message: `Created group "${created.name}".` });
    }
  };

  // Subject handlers
  const handleSaveSubject = async (input: SubjectInput) => {
    setNotice(null);
    if (editingSubject) {
      const updated = await updateSubject(editingSubject.id, input);
      setSubjects((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setNotice({ variant: 'success', message: `Updated "${updated.name}".` });
    } else {
      const created = await createSubject(input);
      setSubjects((prev) => [created, ...prev]);
      setArchiveFilter('active');
      setNotice({ variant: 'success', message: `Added "${created.name}".` });
    }
  };

  const handleToggleArchive = async (subject: SubjectRow) => {
    setNotice(null);
    setBusySubjectId(subject.id);
    try {
      const nextArchived = !subject.is_archived;
      const updated = await setSubjectArchived(subject.id, nextArchived);
      setSubjects((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setNotice({
        variant: 'success',
        message: nextArchived
          ? `Archived "${updated.name}".`
          : `Restored "${updated.name}" to active subjects.`,
      });
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to update archive status.',
      });
    } finally {
      setBusySubjectId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    setNotice(null);
    try {
      if (deleteTarget.kind === 'subject') {
        await deleteSubject(deleteTarget.item.id);
        setSubjects((prev) => prev.filter((s) => s.id !== deleteTarget.item.id));
        if (viewingSubject?.id === deleteTarget.item.id) {
          setViewingSubject(null);
        }
        setNotice({
          variant: 'success',
          message: `Deleted "${deleteTarget.item.name}".`,
        });
      } else {
        const deletedId = deleteTarget.item.id;
        await deleteAcademicGroup(deletedId);
        // Reflect database ON DELETE SET NULL (group_id) immediately in local state
        setGroups((prev) => prev.filter((g) => g.id !== deletedId));
        setSubjects((prev) =>
          prev.map((s) => (s.group_id === deletedId ? { ...s, group_id: null } : s)),
        );
        if (selectedGroupId === deletedId) {
          setSelectedGroupId(ALL_GROUPS);
        }
        setNotice({
          variant: 'success',
          message: `Deleted group "${deleteTarget.item.name}". Its subjects were kept and set to Ungrouped.`,
        });
      }
      setDeleteTarget(null);
      setDeleteError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to delete right now.';
      setDeleteError(message);
      setNotice({
        variant: 'error',
        message,
      });
    } finally {
      setDeleting(false);
    }
  };

  const defaultGroupForNewSubject =
    selectedGroupId !== ALL_GROUPS && selectedGroupId !== UNGROUPED ? selectedGroupId : null;

  return (
    <DashboardShell title="Academic Management">
      <div className="space-y-7">
        {/* Page Heading */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Academic Management
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Organize your subjects and stay on top of your academics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingGroup(null);
                setGroupModalOpen(true);
              }}
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              New group
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingSubject(null);
                setSubjectModalOpen(true);
              }}
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Subject
            </button>
          </div>
        </section>

        {/* Feedback banner */}
        {notice && (
          <AlertBanner variant={notice.variant}>
            <div className="flex items-center justify-between gap-3">
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </AlertBanner>
        )}

        {loadError && (
          <AlertBanner variant="error" title="Could not load academic records">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="text-xs font-semibold underline hover:no-underline"
              >
                Retry
              </button>
            </div>
          </AlertBanner>
        )}

        {loading ? (
          <AcademicSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Academic Groups bar */}
            <section aria-label="Academic groups" className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Academic groups
                </h3>
                {groups.length > 0 && (
                  <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {groups.length} {groups.length === 1 ? 'group' : 'groups'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedGroupId(ALL_GROUPS)}
                  className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedGroupId === ALL_GROUPS
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  All subjects
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedGroupId(UNGROUPED)}
                  className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedGroupId === UNGROUPED
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  Ungrouped
                </button>

                {filteredGroups.map((group) => {
                  const isSelected = selectedGroupId === group.id;
                  return (
                    <div
                      key={group.id}
                      className={`inline-flex h-9 items-center rounded-lg border transition-colors ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedGroupId(isSelected ? ALL_GROUPS : group.id)}
                        className="h-full max-w-[200px] truncate px-3 text-xs font-medium"
                        title={`${group.name} (${getGroupTypeLabel(group.group_type)}${group.academic_year ? ` · ${group.academic_year}` : ''})`}
                      >
                        {group.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroup(group);
                          setGroupModalOpen(true);
                        }}
                        aria-label={`Edit group ${group.name}`}
                        title="Edit group"
                        className={`inline-flex h-full w-7 items-center justify-center rounded-none transition-colors ${
                          isSelected
                            ? 'hover:bg-white/15 dark:hover:bg-black/10'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                        }`}
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget({ kind: 'group', item: group });
                        }}
                        aria-label={`Delete group ${group.name}`}
                        title="Delete group"
                        className={`inline-flex h-full w-7 items-center justify-center rounded-r-lg transition-colors ${
                          isSelected
                            ? 'hover:bg-white/15 dark:hover:bg-black/10'
                            : 'text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-400'
                        }`}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Filter & View Toolbar */}
            <section
              aria-label="Filter subjects"
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by subject, code, instructor, or group..."
                    aria-label="Search subjects"
                    className="block h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
                  />
                </div>

                <select
                  value={selectedGroupType}
                  onChange={(e) => {
                    setSelectedGroupType(e.target.value as AcademicGroupType | 'all');
                    setSelectedGroupId(ALL_GROUPS);
                  }}
                  aria-label="Filter by group type"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="all">All types</option>
                  {GROUP_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  aria-label="Filter by academic group"
                  className="h-9 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 sm:max-w-[200px]"
                >
                  <option value={ALL_GROUPS}>All groups</option>
                  <option value={UNGROUPED}>Ungrouped</option>
                  {filteredGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Clear filters
                  </button>
                )}

                <div
                  role="tablist"
                  aria-label="Subject archive view"
                  className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={archiveFilter === 'active'}
                    onClick={() => setArchiveFilter('active')}
                    className={`h-8 whitespace-nowrap rounded-md px-3 text-xs font-medium tabular-nums transition-colors ${
                      archiveFilter === 'active'
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    Active ({activeCount})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={archiveFilter === 'archived'}
                    onClick={() => setArchiveFilter('archived')}
                    className={`h-8 whitespace-nowrap rounded-md px-3 text-xs font-medium tabular-nums transition-colors ${
                      archiveFilter === 'archived'
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    Archived ({archivedCount})
                  </button>
                </div>
              </div>
            </section>

            {/* Subject Cards Grid or Empty State */}
            {filteredSubjects.length === 0 ? (
              <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
                  {hasActiveFilters
                    ? 'No matching subjects found'
                    : archiveFilter === 'archived'
                      ? 'No archived subjects'
                      : 'No subjects added yet'}
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                  {hasActiveFilters
                    ? 'Try adjusting your search query, group, or type filters to view more subjects.'
                    : archiveFilter === 'archived'
                      ? 'Subjects you archive from past semesters or terms will appear here and can be restored anytime.'
                      : 'Add your first subject to start organizing your coursework. Academic groups are optional.'}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      Clear filters
                    </button>
                  ) : (
                    archiveFilter === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubject(null);
                            setSubjectModalOpen(true);
                          }}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          Add Subject
                        </button>
                        {groups.length === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroup(null);
                              setGroupModalOpen(true);
                            }}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            <FolderPlus className="h-4 w-4" aria-hidden="true" />
                            Create group
                          </button>
                        )}
                      </>
                    )
                  )}
                </div>
              </section>
            ) : (
              <section
                aria-label="Subjects list"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
              >
                {filteredSubjects.map((subject) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    group={subject.group_id ? groupMap.get(subject.group_id) : undefined}
                    busy={busySubjectId === subject.id}
                    onView={setViewingSubject}
                    onEdit={(target) => {
                      setEditingSubject(target);
                      setSubjectModalOpen(true);
                    }}
                    onToggleArchive={(target) => void handleToggleArchive(target)}
                    onDelete={(target) => {
                      setDeleteError(null);
                      setDeleteTarget({ kind: 'subject', item: target });
                    }}
                  />
                ))}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <SubjectModal
        open={subjectModalOpen}
        editingSubject={editingSubject}
        groups={groups}
        defaultGroupId={defaultGroupForNewSubject}
        onSave={handleSaveSubject}
        onClose={() => {
          setSubjectModalOpen(false);
          setEditingSubject(null);
        }}
      />

      <GroupModal
        open={groupModalOpen}
        editingGroup={editingGroup}
        defaultSortOrder={groups.length}
        onSave={handleSaveGroup}
        onClose={() => {
          setGroupModalOpen(false);
          setEditingGroup(null);
        }}
      />

      <SubjectDetailModal
        subject={viewingSubject}
        group={viewingSubject?.group_id ? groupMap.get(viewingSubject.group_id) : undefined}
        onClose={() => setViewingSubject(null)}
        onEdit={(target) => {
          setEditingSubject(target);
          setSubjectModalOpen(true);
        }}
        onToggleArchive={(target) => void handleToggleArchive(target)}
        onDelete={(target) => {
          setDeleteError(null);
          setDeleteTarget({ kind: 'subject', item: target });
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        loading={deleting}
        error={deleteError}
        title={
          deleteTarget?.kind === 'group'
            ? `Delete group "${deleteTarget.item.name}"?`
            : `Delete subject "${deleteTarget?.item.name ?? ''}"?`
        }
        description={
          deleteTarget?.kind === 'group'
            ? 'Subjects inside this group will NOT be deleted. Their group assignment will be cleared and they will appear under Ungrouped.'
            : 'This permanently removes this subject from your account. Assignments, exams, and study goals linked to this subject remain intact and become unlinked. If syllabus topics, study sessions, or revision history are still linked, remove them first or archive this subject instead.'
        }
        confirmLabel={deleteTarget?.kind === 'group' ? 'Delete group' : 'Delete subject'}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      />
    </DashboardShell>
  );
}
