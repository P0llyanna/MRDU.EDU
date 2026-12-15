export type UserRole = 'admin' | 'cr' | 'faculty'

export interface UserProfile {
  id: string
  name: string
  username: string
  role: UserRole
  class_name?: string | null
  department_id?: string | null
  section_id?: string | null
  department_name?: string | null
  dept_code?: string | null
  starting_roll_no?: string | number | null
  ending_roll_no?: string | number | null
  le_dept_code?: string | null
  le_starting_roll_no?: string | number | null
  le_ending_roll_no?: string | number | null
  must_change_password?: boolean
  created_at?: string
  is_active?: boolean
  department_ids?: string[]
  year_ids?: string[]
  subject_ids?: string[]
  class_ids?: string[]
}

export interface CRProfile {
  id: string
  name: string
  username: string
  role: string
  class_name: string | null
  class_id?: string | null
  allocated_student_count?: number | null
  department_id?: string | null
  section_id?: string | null
  department_name?: string | null
  dept_code?: string | null
  starting_roll_no: string | number | null
  ending_roll_no: string | number | null
  le_dept_code?: string | null
  le_starting_roll_no?: string | number | null
  le_ending_roll_no?: string | number | null
  must_change_password: boolean
  created_at: string
  updated_at: string
}

export interface UpdateCRProfileInput {
  name: string
  class_name: string
  dept_code?: string | null
  starting_roll_no: string | number
  ending_roll_no: string | number
  le_dept_code?: string | null
  le_starting_roll_no?: string | number | null
  le_ending_roll_no?: string | number | null
}

export interface AdminUpdateCRInput {
  userId: string
  name: string
  username: string
  class_name?: string | null
  department_id?: string | null
  section_id?: string | null
  dept_code?: string | null
  starting_roll_no: string | number
  ending_roll_no: string | number
  le_dept_code?: string | null
  le_starting_roll_no?: string | number | null
  le_ending_roll_no?: string | number | null
  resetSubmissions?: boolean
}

export interface AdminSession {
  username: string
  token: string
  role: 'admin'
  expiresAt: number
}

export interface CreateCRInput {
  name: string
  username: string
  password: string
  class_name?: string
  department_id?: string | null
  section_id?: string | null
  dept_code?: string | null
  starting_roll_no?: string | number
  ending_roll_no?: string | number
  le_dept_code?: string | null
  le_starting_roll_no?: string | number | null
  le_ending_roll_no?: string | number | null
  role?: 'cr' | 'admin'
}


