import { invokeEdgeApi } from './api/edgeClient';
import type {
  CreateTaskInput,
  DepartmentClass,
  DepartmentStudent,
  Subject,
  Task,
  TaskSubmission,
} from '@/types/cr';
import { getCurrentDateFormatted } from '@/utils/date';
import {
  formatRollNumber,
  parseRollNumberToDb,
  sortStudentsByRollNumberGridOrder,
} from '@/utils/rollNumber';
import { getSubmitTo } from '@/utils/submitTo';

export function mapRowToSubmission(row: any): TaskSubmission {
  return {
    id: row.id,
    taskId: row.task_id,
    rollNumber: formatRollNumber(row.roll_number),
    status: row.status,
    submitted: row.submitted,
    submissionDate: row.submission_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapRowToTask(row: any): Task {
  const classId =
    row.class_id ||
    (Array.isArray(row.class_ids) && row.class_ids.length > 0 ? row.class_ids[0] : null) ||
    null;
  const classIds =
    (Array.isArray(row.class_ids) && row.class_ids.length > 0 ? row.class_ids : null) ||
    (classId ? [classId] : []);

  return {
    id: row.id,
    crId: row.cr_id,
    name: row.name,
    description: row.description,
    dueDate: row.due_date,
    assignedTo: getSubmitTo(row.assigned_to),
    subjectId: row.subject_id || null,
    subjectName: row.subjects?.name || null,
    classId,
    classIds,
    integrationType: row.integration_type,
    integrationUrl: row.integration_url,
    externalSheetId: row.external_sheet_id,
    externalFormId: row.external_form_id,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function doesTaskMatchClass(
  task: Task,
  classId?: string | null,
  classAliases?: string[]
): boolean {
  if (!classId && (!classAliases || classAliases.length === 0)) return true;
  const hasNoClass = !task.classId && (!task.classIds || task.classIds.length === 0);
  if (hasNoClass) return true;

  const targets = [classId, ...(classAliases || [])]
    .filter(Boolean)
    .map((c) => String(c).trim().toLowerCase());

  if (targets.length === 0) return true;
  if (task.classId && targets.includes(String(task.classId).trim().toLowerCase())) return true;
  if (
    task.classIds &&
    task.classIds.some((cid) => targets.includes(String(cid).trim().toLowerCase()))
  ) {
    return true;
  }
  return false;
}

export const crDashboardService = {
  async getSubjects(departmentId?: string): Promise<Subject[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Subject[] }>(
      'academic-api',
      'get-subjects',
      { departmentId }
    );
    return res.data || [];
  },

  async getClassByName(
    departmentId: string,
    className: string
  ): Promise<DepartmentClass | null> {
    if (!departmentId || !className) return null;
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentClass | null }>(
      'academic-api',
      'get-class-by-name',
      { departmentId, className }
    );
    return res.data ?? null;
  },

  async getStudentsForClass(
    departmentId: string,
    classId: string
  ): Promise<DepartmentStudent[]> {
    if (!departmentId || !classId) return [];
    const res = await invokeEdgeApi<{ success: boolean; data: DepartmentStudent[] }>(
      'academic-api',
      'get-students-for-class',
      { departmentId, classId }
    );
    return sortStudentsByRollNumberGridOrder(res.data || []);
  },

  async getTasksForSubjects(
    subjectIds: string[],
    crId?: string,
    classId?: string | null,
    classAliases?: string[]
  ): Promise<Task[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task[] }>(
      'task-api',
      'get-tasks-for-subjects',
      { subjectIds, crId, classId, classAliases }
    );
    return (res.data || []).map((t) => ({ ...t, assignedTo: getSubmitTo(t.assignedTo) }));
  },

  async getAllSubmissionsForTasks(taskIds: string[]): Promise<TaskSubmission[]> {
    if (!taskIds || taskIds.length === 0) return [];
    const res = await invokeEdgeApi<{ success: boolean; data: TaskSubmission[] }>(
      'task-api',
      'get-all-submissions-for-tasks',
      { taskIds }
    );
    return (res.data || []).map((s) => ({ ...s, rollNumber: formatRollNumber(s.rollNumber) }));
  },

  async getTaskSubmissions(taskId: string): Promise<TaskSubmission[]> {
    const res = await invokeEdgeApi<{ success: boolean; data: TaskSubmission[] }>(
      'task-api',
      'get-task-submissions',
      { taskId }
    );
    return (res.data || []).map((s) => ({ ...s, rollNumber: formatRollNumber(s.rollNumber) }));
  },

  async createTask(input: CreateTaskInput, crId: string): Promise<Task> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task }>(
      'task-api',
      'create-task',
      { input, crId }
    );
    return { ...res.data, assignedTo: getSubmitTo(res.data.assignedTo) };
  },

  async updateTask(
    taskId: string,
    updates: {
      name?: string;
      description?: string | null;
      dueDate?: string | null;
      assignedTo?: string | null;
    }
  ): Promise<Task> {
    const res = await invokeEdgeApi<{ success: boolean; data: Task }>(
      'task-api',
      'update-task',
      { taskId, updates }
    );
    return { ...res.data, assignedTo: getSubmitTo(res.data.assignedTo) };
  },

  async deleteTask(taskId: string): Promise<void> {
    await invokeEdgeApi('task-api', 'delete-task', { taskId });
  },

  async recordSubmission(
    taskId: string,
    rollNumber: number | string,
    submissionDate?: string
  ): Promise<{ submitted: boolean; submissionDate: string; alreadySubmitted?: boolean }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber);
    const dateToUse =
      submissionDate && /^\d{4}-\d{2}-\d{2}$/.test(submissionDate)
        ? submissionDate
        : submissionDate || getCurrentDateFormatted();

    const res = await invokeEdgeApi<{
      success: boolean;
      submitted: boolean;
      submissionDate: string;
      alreadySubmitted?: boolean;
    }>('task-api', 'record-submission', {
      taskId,
      rollNumber: dbRollNumber,
      submissionDate: dateToUse,
    });

    return {
      submitted: res.submitted,
      submissionDate: res.submissionDate,
      alreadySubmitted: res.alreadySubmitted,
    };
  },

  async unmarkSubmission(
    taskId: string,
    rollNumber: number | string
  ): Promise<{ submitted: boolean; submissionDate: null }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber);
    await invokeEdgeApi('task-api', 'unmark-submission', {
      taskId,
      rollNumber: dbRollNumber,
    });
    return { submitted: false, submissionDate: null };
  },

  async updateSubmissionDate(
    taskId: string,
    rollNumber: number | string,
    submissionDate: string | null
  ): Promise<{ submitted: boolean; submissionDate: string | null }> {
    const dbRollNumber = parseRollNumberToDb(rollNumber);
    const res = await invokeEdgeApi<{
      success: boolean;
      submitted: boolean;
      submissionDate: string | null;
    }>('task-api', 'update-submission-date', {
      taskId,
      rollNumber: dbRollNumber,
      submissionDate,
    });
    return {
      submitted: res.submitted,
      submissionDate: res.submissionDate,
    };
  },
};
