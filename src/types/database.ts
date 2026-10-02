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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
