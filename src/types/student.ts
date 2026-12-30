import type { FormEvaluationSummary, FormQuestion, StudentFormAnswers } from './index'

export interface StudentInfo {
  rollNumber: string
  name?: string | null
  departmentId?: string | null
  departmentName: string
  sectionId?: string | null
  sectionName: string
  className: string
  semester?: string | null
  batch?: string | null
  academicYear?: string | null
}

export type AssignmentStatusType = 'submitted' | 'due-soon' | 'overdue' | 'pending'

export interface StudentTask {
  id: string
  crId: string
  name: string
  description: string | null
  dueDate: string | null
  assignedTo: string | null
  subjectId: string | null
  subjectName: string | null
  responseType?: 'grid' | 'form'
  formInstructions?: string | null
  formSchema?: FormQuestion[] | null
  createdByRole?: 'admin' | 'faculty' | 'cr'
  isSubmitted: boolean
  submissionDate: string | null
  responseText?: string | null
  formAnswers?: StudentFormAnswers | null
  formEvaluation?: FormEvaluationSummary | null
  respondedAt?: string | null
  status: AssignmentStatusType
  daysUntilDue: number | null
}

export interface StudentSubjectData {
  id: string
  departmentId: string
  name: string
  code: string | null
  tasks: StudentTask[]
  submittedCount: number
  totalCount: number
  completionPercentage: number
}

export interface StudentOtherData {
  id: string
  name: string
  tasks: StudentTask[]
  submittedCount: number
  totalCount: number
  completionPercentage: number
}

export interface StudentDashboardStats {
  totalSubjects: number
  totalAssignments: number
  submittedCount: number
  pendingCount: number
  urgentCount: number
  overdueCount: number
  completionPercentage: number
}

export interface StudentDashboardData {
  student: StudentInfo
  subjects: StudentSubjectData[]
  other: StudentOtherData
  allTasks: StudentTask[]
  stats: StudentDashboardStats
}

export interface StudentSession {
  rollNumber: string
  name?: string | null
  className: string
  departmentName: string
  lastActive: string
}

export interface TaskDashboardTask {
  id: string
  crId: string
  name: string
  description: string | null
  dueDate: string | null
  assignedTo: string | null
  subjectId: string | null
  subjectName: string | null
  subjectCode: string | null
  className: string | null
  responseType?: 'grid' | 'form'
  formInstructions?: string | null
  formSchema?: FormQuestion[] | null
  createdByRole?: 'admin' | 'faculty' | 'cr'
  createdAt?: string
  updatedAt?: string
}

export interface TaskDashboardStats {
  totalStudents: number
  submittedCount: number
  pendingCount: number
}

export interface TaskDashboardData {
  task: TaskDashboardTask
  studentStatus: {
    rollNumber?: string | null
    isSubmitted: boolean
    submissionDate: string | null
    responseText?: string | null
    formAnswers?: StudentFormAnswers | null
    formEvaluation?: FormEvaluationSummary | null
    respondedAt?: string | null
    status: 'submitted' | 'overdue' | 'pending'
  }
  stats: TaskDashboardStats
}

