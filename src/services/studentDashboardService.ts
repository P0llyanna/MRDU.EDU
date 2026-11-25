/**
 * Backward-compatible re-export of `studentService` as `studentDashboardService`.
 * All backend logic is centralized in `studentService.ts` -> `student-api` Edge Function.
 */
export {
  studentService as studentDashboardService,
  formatAcademicDate,
  formatFullAcademicDate,
  isAssignmentOverdue,
  calculateDaysUntilDue,
} from './studentService'
