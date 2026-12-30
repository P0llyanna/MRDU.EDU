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
  formAnswers?: StudentFormAnswers | null;
  formEvaluation?: FormEvaluationSummary | null;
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

export type FormQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'text'
  | 'single_choice_graded'
  | 'multiple_choice_graded';

export interface ConditionalTextConfig {
  enabled: boolean;
  label: string;
  required: boolean;
}

export interface FormQuestionOption {
  id: string;
  label: string;
  isCorrect?: boolean;
  conditionalText?: ConditionalTextConfig;
}

export interface FormQuestion {
  id: string;
  type: FormQuestionType;
  prompt: string;
  description?: string;
  required: boolean;
  multiline?: boolean;
  marks?: number;
  options?: FormQuestionOption[];
}

export interface FormAnswerKeyEntry {
  questionId: string;
  type: 'single_choice_graded' | 'multiple_choice_graded';
  correctOptionIds: string[];
  marks: number;
}

export type FormAnswerKeys = Record<string, FormAnswerKeyEntry>;

export interface StudentQuestionAnswer {
  questionId: string;
  questionPrompt: string;
  questionType: FormQuestionType;
  selectedOptionIds?: string[];
  selectedOptionLabels?: string[];
  textAnswer?: string;
  conditionalTexts?: Record<
    string,
    {
      optionLabel: string;
      promptLabel: string;
      text: string;
    }
  >;
}

export type StudentFormAnswers = Record<string, StudentQuestionAnswer>;

export interface QuestionEvaluationResult {
  questionId: string;
  isCorrect: boolean;
  earnedMarks: number;
  maxMarks: number;
  selectedOptionIds: string[];
  correctOptionIds?: string[];
}

export interface FormEvaluationSummary {
  totalScore: number;
  maxScore: number;
  correctCount: number;
  gradedCount: number;
  results: Record<string, QuestionEvaluationResult>;
}

export interface Task {
  id: string;
  crId: string | null;
  name: string;
  description: string | null;
  dueDate: string | null; // Format: YYYY-MM-DD
  assignedTo?: string | null;
  subjectId?: string | null;
  subjectName?: string | null;
  departmentId?: string | null;
  yearId?: string | null;
  createdByRole?: 'admin' | 'faculty' | 'cr';
  createdByAdminId?: string | null;
  classId?: string | null;
  classIds?: string[];
  taskGroupId?: string | null;
  responseType?: TaskResponseType;
  formInstructions?: string | null;
  formSchema?: FormQuestion[] | null;
  formAnswerKeys?: FormAnswerKeys | null;
  shareToken?: string | null;
  shareTokenRevoked?: boolean;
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
  classId?: string;
  status: string; // 'completed' | 'pending'
  submitted: boolean;
  submissionDate: string | null;
  responseText?: string | null;
  formAnswers?: StudentFormAnswers | null;
  formEvaluation?: FormEvaluationSummary | null;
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
  departmentId?: string | null;
  yearId?: string | null;
  classId?: string | null;
  classIds?: string[];
  taskGroupId?: string | null;
  responseType?: TaskResponseType;
  formInstructions?: string | null;
  formQuestions?: FormQuestion[] | null;
  facultyAccessIds?: string[];
}

export interface AdminTaskListItem extends Task {
  departmentName?: string | null;
  yearName?: string | null;
  assignedClasses: Array<{ id: string; name: string; studentCount: number }>;
  totalStudents: number;
  submittedCount: number;
  grantedFacultyIds?: string[];
}

export interface AdminTaskReportStudent {
  id: string;
  classId: string;
  className: string;
  rollNumber: string;
  name: string | null;
  submitted: boolean;
  submissionDate: string | null;
  responseText: string | null;
  formAnswers: StudentFormAnswers | null;
  formEvaluation: FormEvaluationSummary | null;
  respondedAt: string | null;
}

export interface AdminTaskReportSection {
  classId: string;
  className: string;
  totalStudents: number;
  submittedCount: number;
  pendingCount: number;
  completionPercentage: number;
  students: AdminTaskReportStudent[];
}

export interface AdminTaskReportData {
  task: Task;
  departmentName: string | null;
  yearName: string | null;
  grantedFacultyIds?: string[];
  summary: {
    totalStudents: number;
    submittedCount: number;
    pendingCount: number;
    completionPercentage: number;
    sectionCount: number;
  };
  sections: AdminTaskReportSection[];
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

