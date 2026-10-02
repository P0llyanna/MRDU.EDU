import { supabase } from './supabase'
import type { ClassConfig, CreateClassInput } from '../types'
import type { Database } from '../types/database'

type ClassConfigRow = Database['public']['Tables']['class_configurations']['Row']

function mapRowToClassConfig(row: ClassConfigRow): ClassConfig {
  return {
    id: row.id,
    startingRollNumber: row.starting_roll_number,
    endingRollNumber: row.ending_roll_number,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export const classService = {
  /**
   * Fetches the currently active class configuration.
   * Returns null if no active configuration exists yet.
   */
  async getActiveClassConfig(): Promise<ClassConfig | null> {
    const { data, error } = await supabase
      .from('class_configurations')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      console.error('Error fetching active class configuration:', error)
      throw new Error(`Failed to load class configuration: ${error.message}`)
    }

    if (!data) return null
    return mapRowToClassConfig(data)
  },

  /**
   * Creates a new class configuration.
   * Deactivates any previous configurations before activating the new one.
   */
  async createClassConfig(input: CreateClassInput): Promise<ClassConfig> {
    const { startingRollNumber, endingRollNumber } = input

    if (
      !Number.isInteger(startingRollNumber) ||
      !Number.isInteger(endingRollNumber)
    ) {
      throw new Error('Roll numbers must be integers.')
    }

    if (startingRollNumber <= 0 || endingRollNumber <= 0) {
      throw new Error('Roll numbers must be positive integers.')
    }

    if (startingRollNumber > endingRollNumber) {
      throw new Error(
        'Starting roll number must be less than or equal to ending roll number.'
      )
    }

    // Deactivate previous active configurations
    await supabase
      .from('class_configurations')
      .update({ is_active: false })
      .eq('is_active', true)

    // Insert new class configuration
    const { data, error } = await supabase
      .from('class_configurations')
      .insert({
        starting_roll_number: startingRollNumber,
        ending_roll_number: endingRollNumber,
        is_active: true,
      })
      .select()
      .single()

    if (error || !data) {
      console.error('Error creating class configuration:', error)
      throw new Error(`Failed to save class configuration: ${error?.message || 'Unknown error'}`)
    }

    return mapRowToClassConfig(data)
  },

  /**
   * Deletes or deactivates a class configuration and its cascade students.
   */
  async resetClass(classId: string): Promise<void> {
    const { error } = await supabase
      .from('class_configurations')
      .delete()
      .eq('id', classId)

    if (error) {
      console.error('Error resetting class configuration:', error)
      throw new Error(`Failed to reset class: ${error.message}`)
    }
  },
}
