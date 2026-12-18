export interface ClassConfig {
  id: string;
  startingRollNumber: number;
  endingRollNumber: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  classId: string | null;
  rollNumber: number | string;
  entryType?: StudentEntryType;
  name?: string;
  contact?: string;
  submitted: boolean;
  submissionDate: string | null; // Format: YYYY-MM-DD
  responseText?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  totalStudents: number;
  submittedCount: number;
  notSubmittedCount: number;
}

export interface CreateClassInput {
  startingRollNumber: number;
  endingRollNumber: number;
}

export interface Department {
  id: string
  name: string
  code?: string | null
  sectionCount: number
  createdAt: string
  updatedAt: string
}

export interface DepartmentSection {
  id: string
  departmentId: string
  sectionName: string
  createdAt: string
  updatedAt: string
}

export interface AcademicYear {
  id: string
  departmentId: string
  name: string
  order?: number
  createdAt: string
  updatedAt: string
}

export interface DepartmentClass {
  id: string
  departmentId: string
  yearId: string
  name: string
  regularFirstRoll?: string | null
  regularLastRoll?: string | null
  lateralFirstRoll?: string | null
  lateralLastRoll?: string | null
  transferFirstRoll?: string | null
  transferLastRoll?: string | null
  studentCount?: number
  assignedRollNumbers?: string[]
  assignedStudentIds?: string[]
  crUsername?: string | null
  crId?: string | null
  createdAt: string
  updatedAt: string
}

export type StudentEntryType = 'regular' | 'lateral' | 'transfer'

export interface DepartmentStudent {
  id: string
  departmentId: string
  yearId: string
  rollNumber: string
  entryType: StudentEntryType
  name?: string
  contact?: string
  classId?: string | null
  createdAt: string
  updatedAt: string
}

export interface Subject {
  id: string
  departmentId: string
  yearId?: string
  name: string
  code: string | null
  createdAt: string
  updatedAt: string
}

export type TaskResponseType = 'grid' | 'form';

export interface Task {
  id: string;
  crId: string;
  name: string;
  description: string | null;
  dueDate: string | null; // Format: YYYY-MM-DD
  assignedTo?: string | null;
  subjectId?: string | null;
  subjectName?: string | null;
  classId?: string | null;
  classIds?: string[];
  taskGroupId?: string | null;
  responseType?: TaskResponseType;
  formInstructions?: string | null;
  integrationType: string | null;
  integrationUrl: string | null;
  externalSheetId: string | null;
  externalFormId: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSubmission {
  id: string;
  taskId: string;
  rollNumber: number | string;
  status: string; // 'completed' | 'pending'
  submitted: boolean;
  submissionDate: string | null;
  responseText?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskInput {
  name: string;
  description?: string | null;
  dueDate?: string | null;
  subjectId?: string | null;
  assignedTo?: string | null;
  classId?: string | null;
  classIds?: string[];
  taskGroupId?: string | null;
  responseType?: TaskResponseType;
  formInstructions?: string | null;
}

export interface TaskOverviewStats {
  task: Task;
  totalStudents: number;
  submittedCount: number;
  notSubmittedCount: number;
  completionPercentage: number;
  latestSubmissionDate: string | null;
}

export * from './faculty'

