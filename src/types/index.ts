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
  rollNumber: number;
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
