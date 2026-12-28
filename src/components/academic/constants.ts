import type { AcademicGroupType } from '../../types/database';

export const GROUP_TYPE_OPTIONS: Array<{ value: AcademicGroupType; label: string }> = [
  { value: 'semester', label: 'Semester' },
  { value: 'year', label: 'Academic Year' },
  { value: 'term', label: 'Term' },
  { value: 'category', label: 'Category' },
  { value: 'custom', label: 'Custom' },
];

export function getGroupTypeLabel(type: AcademicGroupType): string {
  return GROUP_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? type;
}

export const SUBJECT_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#1D4ED8', label: 'Cobalt' },
  { hex: '#0F766E', label: 'Teal' },
  { hex: '#15803D', label: 'Forest' },
  { hex: '#B45309', label: 'Amber' },
  { hex: '#B91C1C', label: 'Crimson' },
  { hex: '#6D28D9', label: 'Indigo' },
  { hex: '#BE185D', label: 'Berry' },
  { hex: '#475569', label: 'Slate' },
];
