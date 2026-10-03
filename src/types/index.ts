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
  submitted: boolean;
  submissionDate: string | null; // Format: YYYY-MM-DD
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

export interface Task {
  id: string;
  crId: string;
  name: string;
  description: string | null;
  dueDate: string | null; // Format: YYYY-MM-DD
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
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskInput {
  name: string;
  description?: string | null;
  dueDate?: string | null;
}

export interface TaskOverviewStats {
  task: Task;
  totalStudents: number;
  submittedCount: number;
  notSubmittedCount: number;
  completionPercentage: number;
  latestSubmissionDate: string | null;
}
