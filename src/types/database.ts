export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      class_configurations: {
        Row: {
          created_at: string
          ending_roll_number: number
          id: string
          is_active: boolean
          starting_roll_number: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          ending_roll_number: number
          id?: string
          is_active?: boolean
          starting_roll_number: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          ending_roll_number?: number
          id?: string
          is_active?: boolean
          starting_roll_number?: number
          updated_at?: string
        }
        Relationships: []
      }
      cr_profiles: {
        Row: {
          class_name: string | null
          created_at: string
          ending_roll_no: number | null
          id: string
          le_ending_roll_no: number | null
          le_starting_roll_no: number | null
          must_change_password: boolean
          name: string
          role: string
          starting_roll_no: number | null
          updated_at: string
          username: string
        }
        Insert: {
          class_name?: string | null
          created_at?: string
          ending_roll_no?: number | null
          id: string
          le_ending_roll_no?: number | null
          le_starting_roll_no?: number | null
          must_change_password?: boolean
          name: string
          role?: string
          starting_roll_no?: number | null
          updated_at?: string
          username: string
        }
        Update: {
          class_name?: string | null
          created_at?: string
          ending_roll_no?: number | null
          id?: string
          le_ending_roll_no?: number | null
          le_starting_roll_no?: number | null
          must_change_password?: boolean
          name?: string
          role?: string
          starting_roll_no?: number | null
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      student_profiles: {
        Row: {
          class_name: string | null
          created_at: string
          id: string
          name: string
          role: string
          roll_number: number | null
          updated_at: string
          username: string
        }
        Insert: {
          class_name?: string | null
          created_at?: string
          id: string
          name: string
          role?: string
          roll_number?: number | null
          updated_at?: string
          username: string
        }
        Update: {
          class_name?: string | null
          created_at?: string
          id?: string
          name?: string
          role?: string
          roll_number?: number | null
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      students: {
        Row: {
          class_id: string | null
          created_at: string
          id: string
          roll_number: number
          submission_date: string | null
          submitted: boolean
          updated_at: string
        }
        Insert: {
          class_id?: string | null
          created_at?: string
          id?: string
          roll_number: number
          submission_date?: string | null
          submitted?: boolean
          updated_at?: string
        }
        Update: {
          class_id?: string | null
          created_at?: string
          id?: string
          roll_number?: number
          submission_date?: string | null
          submitted?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "class_configurations"
            referencedColumns: ["id"]
          },
        ]
      }
      task_submissions: {
        Row: {
          created_at: string
          id: string
          roll_number: number
          status: string
          submission_date: string | null
          submitted: boolean
          task_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          roll_number: number
          status?: string
          submission_date?: string | null
          submitted?: boolean
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          roll_number?: number
          status?: string
          submission_date?: string | null
          submitted?: boolean
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          cr_id: string
          created_at: string
          description: string | null
          due_date: string | null
          external_form_id: string | null
          external_sheet_id: string | null
          id: string
          integration_type: string | null
          integration_url: string | null
          last_synced_at: string | null
          name: string
          updated_at: string
        }
        Insert: {
          cr_id: string
          created_at?: string
          description?: string | null
          due_date?: string | null
          external_form_id?: string | null
          external_sheet_id?: string | null
          id?: string
          integration_type?: string | null
          integration_url?: string | null
          last_synced_at?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          cr_id?: string
          created_at?: string
          description?: string | null
          due_date?: string | null
          external_form_id?: string | null
          external_sheet_id?: string | null
          id?: string
          integration_type?: string | null
          integration_url?: string | null
          last_synced_at?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      record_task_submission: {
        Args: {
          p_task_id: string
          p_roll_number: number
          p_submission_date?: string
        }
        Returns: {
          id: string
          taskId: string
          rollNumber: number
          status: string
          submitted: boolean
          submissionDate: string
          alreadySubmitted: boolean
          createdAt: string
          updatedAt: string
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
