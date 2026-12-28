export type ModuleKey = 'study-planner' | 'exam-prep' | 'projects' | 'programming';

export interface StudentOSModule {
  key: ModuleKey;
  index: string;
  title: string;
  shortTitle: string;
  sidebarLabel: string;
  route: string;
  summary: string;
  description: string;
  plannedCapabilities: string[];
  phaseLabel: string;
}

export const STUDENTOS_MODULES: StudentOSModule[] = [
  {
    key: 'study-planner',
    index: '01',
    title: 'Smart Study Planner',
    shortTitle: 'Study Planner',
    sidebarLabel: 'Academic Management',
    route: '/app/modules/study-planner',
    summary: 'Structured weekly schedules, course blocks, and assignment deadlines in one calm calendar.',
    description:
      'Designed to help students map lecture timetables, coursework milestones, and realistic daily study blocks without juggling scattered spreadsheets and sticky notes.',
    plannedCapabilities: [
      'Semester timetable and course management',
      'Assignment tracking with priority and due-date ordering',
      'Focused daily study blocks aligned with free hours',
      'Workload review before busy submission weeks',
    ],
    phaseLabel: 'Active',
  },
  {
    key: 'exam-prep',
    index: '02',
    title: 'Exam Preparation',
    shortTitle: 'Exam Prep',
    sidebarLabel: 'Exam Management',
    route: '/app/modules/exams',
    summary: 'Organize syllabi, revision schedules, and topic readiness ahead of midterms and finals.',
    description:
      'Built to turn dense exam syllabi into manageable revision sequences so students can track what has been covered and what still requires review.',
    plannedCapabilities: [
      'Syllabus breakdowns organized by subject and unit',
      'Countdown revision timelines tailored to exam dates',
      'Self-assessment notes for difficult topics',
      'Structured active-recall and practice prompt templates',
    ],
    phaseLabel: 'Active',
  },
  {
    key: 'projects',
    index: '03',
    title: 'Project Collaboration',
    shortTitle: 'Projects',
    sidebarLabel: 'Collaboration',
    route: '/app/modules/projects',
    summary: 'Coordinate group coursework, shared deliverables, and member responsibilities clearly.',
    description:
      'Created for lab teams, capstone groups, and seminar presentations where clear ownership and deadline visibility matter more than endless group chats.',
    plannedCapabilities: [
      'Shared project workspaces with milestone lists',
      'Clear task ownership for every team member',
      'Submission checklists and meeting decision notes',
      'Role-scoped access for invited project collaborators',
    ],
    phaseLabel: 'Active',
  },
  {
    key: 'programming',
    index: '04',
    title: 'Programming Learning Hub',
    shortTitle: 'Programming Hub',
    sidebarLabel: 'Programming Hub',
    route: '/app/modules/programming',
    summary: 'A dedicated space to track languages, CS fundamentals, problem logs, and lab practice.',
    description:
      'Tailored for computer science and engineering students building programming fluency across courses, data structures, algorithms, and personal builds.',
    plannedCapabilities: [
      'Structured practice logs by language and concept',
      'Code snippet library linked to coursework topics',
      'Progress tracking for algorithms and core CS subjects',
      'Guided debugging prompts powered by the AI Assistant',
    ],
    phaseLabel: 'Active',
  },
];

export function getModuleByKey(key: string): StudentOSModule | undefined {
  return STUDENTOS_MODULES.find((item) => item.key === key);
}
