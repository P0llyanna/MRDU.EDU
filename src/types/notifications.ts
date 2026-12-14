export type NotificationRecipientType = 'class' | 'student' | 'faculty' | 'cr'

export type NotificationType =
  | 'new_task'
  | 'due_reminder'
  | 'faculty_pending_summary'
  | 'faculty_all_submitted'
  | 'cr_pending_summary'
  | 'cr_all_submitted'

export interface NotificationMetadata {
  taskTitle?: string
  dueDate?: string | null
  dueDateLabel?: string | null
  description?: string | null
  createdBy?: string | null
  facultyName?: string | null
  submissionRecipient?: string | null
  subjectId?: string | null
  subjectName?: string | null
  classId?: string | null
  className?: string | null
  daysRemaining?: number
  status?: 'upcoming' | 'due_today' | 'overdue' | 'all_submitted'
  statusLabel?: string
  totalStudents?: number
  submittedCount?: number
  pendingCount?: number
}

export interface AppNotification {
  id: string
  recipientType: NotificationRecipientType
  notificationType: NotificationType
  taskId: string
  classId: string | null
  className: string | null
  title: string
  message: string
  metadata: NotificationMetadata
  scheduledDate: string | null
  isRead: boolean
  createdAt: string
}

export interface NotificationFeedResponse {
  success: boolean
  unreadCount: number
  notifications: AppNotification[]
  classId?: string | null
  className?: string | null
  rollNumber?: string
  facultyId?: string | null
}
