export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      academic_years: {
        Row: {
          created_at: string
          department_id: string
          id: string
          name: string
          order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          department_id: string
          id: string
          name: string
          order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          id?: string
          name?: string
          order?: number
          updated_at?: string
        }
        Relationships: []
      }
      department_classes: {
        Row: {
          assigned_roll_numbers: string[]
          assigned_student_ids: string[]
          created_at: string
          department_id: string
          id: string
          lateral_first_roll: string | null
          lateral_last_roll: string | null
          name: string
          regular_first_roll: string | null
          regular_last_roll: string | null
          student_count: number
          transfer_first_roll: string | null
          transfer_last_roll: string | null
          updated_at: string
          year_id: string
        }
        Insert: {
          assigned_roll_numbers?: string[]
          assigned_student_ids?: string[]
          created_at?: string
          department_id: string
          id: string
          lateral_first_roll?: string | null
          lateral_last_roll?: string | null
          name: string
          regular_first_roll?: string | null
          regular_last_roll?: string | null
          student_count?: number
          transfer_first_roll?: string | null
          transfer_last_roll?: string | null
          updated_at?: string
          year_id: string
        }
        Update: {
          assigned_roll_numbers?: string[]
          assigned_student_ids?: string[]
          created_at?: string
          department_id?: string
          id?: string
          lateral_first_roll?: string | null
          lateral_last_roll?: string | null
          name?: string
          regular_first_roll?: string | null
          regular_last_roll?: string | null
          student_count?: number
          transfer_first_roll?: string | null
          transfer_last_roll?: string | null
          updated_at?: string
          year_id?: string
        }
        Relationships: []
      }
      department_year_subjects: {
        Row: {
          created_at: string
          department_id: string
          id: string
          subject_id: string
          year_id: string
        }
        Insert: {
          created_at?: string
          department_id: string
          id?: string
          subject_id: string
          year_id: string
        }
        Update: {
          created_at?: string
          department_id?: string
          id?: string
          subject_id?: string
          year_id?: string
        }
        Relationships: []
      }
      faculty_profiles: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          must_change_password: boolean
          name: string
          password_hash: string | null
          role: string
          salt: string | null
          updated_at: string
          username: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          name: string
          password_hash?: string | null
          role?: string
          salt?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          name?: string
          password_hash?: string | null
          role?: string
          salt?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      faculty_department_assignments: {
        Row: {
          created_at: string
          department_id: string
          faculty_id: string
          id: string
        }
        Insert: {
          created_at?: string
          department_id: string
          faculty_id: string
          id?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          faculty_id?: string
          id?: string
        }
        Relationships: []
      }
      faculty_year_assignments: {
        Row: {
          created_at: string
          department_id: string
          faculty_id: string
          id: string
          year_id: string
        }
        Insert: {
          created_at?: string
          department_id: string
          faculty_id: string
          id?: string
          year_id: string
        }
        Update: {
          created_at?: string
          department_id?: string
          faculty_id?: string
          id?: string
          year_id?: string
        }
        Relationships: []
      }
      faculty_subject_assignments: {
        Row: {
          created_at: string
          department_id: string
          faculty_id: string
          id: string
          subject_id: string
          year_id: string
        }
        Insert: {
          created_at?: string
          department_id: string
          faculty_id: string
          id?: string
          subject_id: string
          year_id: string
        }
        Update: {
          created_at?: string
          department_id?: string
          faculty_id?: string
          id?: string
          subject_id?: string
          year_id?: string
        }
        Relationships: []
      }
      faculty_class_assignments: {
        Row: {
          class_id: string
          created_at: string
          department_id: string
          faculty_id: string
          id: string
          year_id: string
        }
        Insert: {
          class_id: string
          created_at?: string
          department_id: string
          faculty_id: string
          id?: string
          year_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          department_id?: string
          faculty_id?: string
          id?: string
          year_id?: string
        }
        Relationships: []
      }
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
          department_id: string | null
          dept_code: string | null
          ending_roll_no: string | null
          id: string
          le_dept_code: string | null
          le_ending_roll_no: string | null
          le_starting_roll_no: string | null
          must_change_password: boolean
          name: string
          role: string
          section_id: string | null
          starting_roll_no: string | null
          updated_at: string
          username: string
        }
        Insert: {
          class_name?: string | null
          created_at?: string
          department_id?: string | null
          dept_code?: string | null
          ending_roll_no?: string | null
          id: string
          le_dept_code?: string | null
          le_ending_roll_no?: string | null
          le_starting_roll_no?: string | null
          must_change_password?: boolean
          name: string
          role?: string
          section_id?: string | null
          starting_roll_no?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          class_name?: string | null
          created_at?: string
          department_id?: string | null
          dept_code?: string | null
          ending_roll_no?: string | null
          id?: string
          le_dept_code?: string | null
          le_ending_roll_no?: string | null
          le_starting_roll_no?: string | null
          must_change_password?: boolean
          name?: string
          role?: string
          section_id?: string | null
          starting_roll_no?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "cr_profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cr_profiles_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "department_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      department_sections: {
        Row: {
          created_at: string
          department_id: string
          id: string
          section_name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          department_id: string
          id?: string
          section_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          id?: string
          section_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "department_sections_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          code: string | null
          created_at: string
          id: string
          name: string
          no_auto_sections: boolean
          section_count: number
          updated_at: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          name: string
          no_auto_sections?: boolean
          section_count: number
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          name?: string
          no_auto_sections?: boolean
          section_count?: number
          updated_at?: string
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
          roll_number: string | null
          updated_at: string
          username: string
        }
        Insert: {
          class_name?: string | null
          created_at?: string
          id: string
          name: string
          role?: string
          roll_number?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          class_name?: string | null
          created_at?: string
          id?: string
          name?: string
          role?: string
          roll_number?: string | null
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
          roll_number: string
          submission_date: string | null
          submitted: boolean
          updated_at: string
          department_id: string | null
          year_id: string | null
          entry_type: string | null
          name: string | null
          contact: string | null
        }
        Insert: {
          class_id?: string | null
          created_at?: string
          id?: string
          roll_number: string
          submission_date?: string | null
          submitted?: boolean
          updated_at?: string
          department_id?: string | null
          year_id?: string | null
          entry_type?: string | null
          name?: string | null
          contact?: string | null
        }
        Update: {
          class_id?: string | null
          created_at?: string
          id?: string
          roll_number?: string
          submission_date?: string | null
          submitted?: boolean
          updated_at?: string
          department_id?: string | null
          year_id?: string | null
          entry_type?: string | null
          name?: string | null
          contact?: string | null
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
      subjects: {
        Row: {
          code: string | null
          created_at: string
          department_id: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          department_id: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          department_id?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      task_submissions: {
        Row: {
          created_at: string
          id: string
          roll_number: string
          status: string
          submission_date: string | null
          submitted: boolean
          task_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          roll_number: string
          status?: string
          submission_date?: string | null
          submitted?: boolean
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          roll_number?: string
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
          assigned_to: string | null
          class_id?: string | null
          class_ids?: string[] | null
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
          subject_id: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          class_id?: string | null
          class_ids?: string[] | null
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
          subject_id?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          class_id?: string | null
          class_ids?: string[] | null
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
          subject_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      record_task_submission:
        | {
            Args: {
              p_roll_number: number
              p_submission_date?: string
              p_task_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_roll_number: string
              p_submission_date?: string
              p_task_id: string
            }
            Returns: Json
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
