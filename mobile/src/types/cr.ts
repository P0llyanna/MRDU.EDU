export type UserRole = 'admin' | 'cr' | 'faculty';

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  class_name?: string | null;
  department_id?: string | null;
  section_id?: string | null;
  department_name?: string | null;
  dept_code?: string | null;
  starting_roll_no?: string | number | null;
  ending_roll_no?: string | number | null;
  le_dept_code?: string | null;
  le_starting_roll_no?: string | number | null;
  le_ending_roll_no?: string | number | null;
  must_change_password?: boolean;
  created_at?: string;
}

export interface UpdateCRProfileInput {
  name: string;
  class_name: string;
  dept_code?: string | null;
  starting_roll_no: string | number;
  ending_roll_no: string | number;
  le_dept_code?: string | null;
  le_starting_roll_no?: string | number | null;
  le_ending_roll_no?: string | number | null;
}

export type StudentEntryType = 'regular' | 'lateral' | 'transfer';

export interface DepartmentClass {
  id: string;
  departmentId: string;
  yearId: string;
  name: string;
  regularFirstRoll?: string | null;
  regularLastRoll?: string | null;
  lateralFirstRoll?: string | null;
  lateralLastRoll?: string | null;
  transferFirstRoll?: string | null;
  transferLastRoll?: string | null;
  studentCount?: number;
  crUsername?: string | null;
  crId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentStudent {
  id: string;
  departmentId: string;
  yearId: string;
  rollNumber: string;
  entryType: StudentEntryType;
  name?: string;
  contact?: string;
  classId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Subject {
  id: string;
  departmentId: string;
  yearId?: string;
  name: string;
  code: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  crId: string;
  name: string;
  description: string | null;
  dueDate: string | null;
  assignedTo?: string | null;
  subjectId?: string | null;
  subjectName?: string | null;
  classId?: string | null;
  classIds?: string[];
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
  status: string;
  submitted: boolean;
  submissionDate: string | null;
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
}

export interface TaskOverviewStats {
  task: Task;
  totalStudents: number;
  submittedCount: number;
  notSubmittedCount: number;
  completionPercentage: number;
  latestSubmissionDate: string | null;
}

export interface Student {
  id: string;
  classId: string | null;
  rollNumber: number | string;
  entryType?: StudentEntryType;
  name?: string;
  contact?: string;
  submitted: boolean;
  submissionDate: string | null;
  createdAt: string;
  updatedAt: string;
}
