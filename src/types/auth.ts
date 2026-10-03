export type UserRole = 'admin' | 'cr'

export interface UserProfile {
  id: string
  name: string
  username: string
  role: UserRole
  class_name?: string | null
  starting_roll_no?: number | null
  ending_roll_no?: number | null
  le_starting_roll_no?: number | null
  le_ending_roll_no?: number | null
  must_change_password?: boolean
  created_at?: string
}

export interface CRProfile {
  id: string
  name: string
  username: string
  role: string
  class_name: string | null
  starting_roll_no: number | null
  ending_roll_no: number | null
  le_starting_roll_no?: number | null
  le_ending_roll_no?: number | null
  must_change_password: boolean
  created_at: string
  updated_at: string
}

export interface UpdateCRProfileInput {
  name: string
  class_name: string
  starting_roll_no: number
  ending_roll_no: number
  le_starting_roll_no?: number | null
  le_ending_roll_no?: number | null
}

export interface AdminUpdateCRInput {
  userId: string
  name: string
  username: string
  class_name?: string | null
  starting_roll_no: number
  ending_roll_no: number
  le_starting_roll_no?: number | null
  le_ending_roll_no?: number | null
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
  starting_roll_no?: number
  ending_roll_no?: number
  le_starting_roll_no?: number | null
  le_ending_roll_no?: number | null
  role?: 'cr' | 'admin'
}
