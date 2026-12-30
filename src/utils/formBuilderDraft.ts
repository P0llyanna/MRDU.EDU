import type { FormQuestion } from '../types'

const DRAFT_STORAGE_KEY = 'seer_form_builder_draft'

export interface FormBuilderClassTarget {
  id: string
  name: string
}

export interface FormBuilderDraft {
  id: string
  role: 'cr' | 'faculty' | 'admin'
  returnPath: string
  name: string
  description: string
  dueDate: string
  assignedTo: string
  subjectId: string
  subjectLabel?: string
  isGeneral?: boolean
  departmentId?: string
  departmentName?: string
  yearId?: string
  yearName?: string
  classId?: string | null
  classIds?: string[]
  classTargets?: FormBuilderClassTarget[]
  isAllClasses?: boolean
  facultyAccessIds?: string[]
  userId?: string
  formInstructions: string
  formQuestions: FormQuestion[]
  reopenModalOnReturn?: boolean
  updatedAt: number
}

export function saveFormBuilderDraft(draft: FormBuilderDraft): void {
  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
  } catch (err) {
    console.warn('Unable to persist form builder draft:', err)
  }
}

export function loadFormBuilderDraft(): FormBuilderDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as FormBuilderDraft
  } catch {
    return null
  }
}

export function clearFormBuilderDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function createDraftId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}
