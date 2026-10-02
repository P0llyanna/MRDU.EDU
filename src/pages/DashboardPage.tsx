import React, { useEffect, useState, useMemo, useCallback } from 'react'
import type { ClassConfig, Student, DashboardSummary as DashboardSummaryType } from '../types'
import { classService } from '../services/classService'
import { studentService } from '../services/studentService'
import { Header } from '../components/Header'
import { ClassSetupForm } from '../components/ClassSetupForm'
import { DashboardSummary } from '../components/DashboardSummary'
import { StatusLegend } from '../components/StatusLegend'
import { RollNumberGrid } from '../components/RollNumberGrid'
import { StudentDetailPanel } from '../components/StudentDetailPanel'
import { ErrorMessage } from '../components/ErrorMessage'
import { Loader2 } from 'lucide-react'

export const DashboardPage: React.FC = () => {
  const [classConfig, setClassConfig] = useState<ClassConfig | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true)
  const [isSettingUp, setIsSettingUp] = useState<boolean>(false)
  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null)
  const [isResetting, setIsResetting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Load initial data from Supabase
  const loadDashboardData = useCallback(async () => {
    try {
      setIsInitialLoading(true)
      setErrorMessage(null)

      const activeClass = await classService.getActiveClassConfig()
      setClassConfig(activeClass)

      if (activeClass) {
        const studentList = await studentService.getStudentsByClassId(activeClass.id)
        setStudents(studentList)
      } else {
        setStudents([])
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to Supabase.'
      console.error('Initialization error:', err)
      setErrorMessage(msg)
    } finally {
      setIsInitialLoading(false)
    }
  }, [])

  useEffect(() => {
    let isCancelled = false
    async function init() {
      try {
        const activeClass = await classService.getActiveClassConfig()
        if (isCancelled) return
        setClassConfig(activeClass)

        if (activeClass) {
          const studentList = await studentService.getStudentsByClassId(activeClass.id)
          if (isCancelled) return
          setStudents(studentList)
        } else {
          setStudents([])
        }
      } catch (err: unknown) {
        if (isCancelled) return
        const msg = err instanceof Error ? err.message : 'Failed to connect to Supabase.'
        console.error('Initialization error:', err)
        setErrorMessage(msg)
      } finally {
        if (!isCancelled) {
          setIsInitialLoading(false)
        }
      }
    }

    init()
    return () => {
      isCancelled = true
    }
  }, [])

  // Dynamic summary calculation directly from actual student records
  const summary: DashboardSummaryType = useMemo(() => {
    const totalStudents = students.length
    const submittedCount = students.filter((s) => s.submitted).length
    const notSubmittedCount = totalStudents - submittedCount

    return {
      totalStudents,
      submittedCount,
      notSubmittedCount,
    }
  }, [students])

  // Handle first-time class setup
  const handleCreateClass = async (
    startingRollNumber: number,
    endingRollNumber: number
  ) => {
    try {
      setIsSettingUp(true)
      setErrorMessage(null)

      // 1. Create class configuration in Supabase
      const newClass = await classService.createClassConfig({
        startingRollNumber,
        endingRollNumber,
      })

      // 2. Dynamically generate and insert roll numbers into Supabase
      const generatedStudents = await studentService.generateStudentsForClass(
        newClass.id,
        startingRollNumber,
        endingRollNumber
      )

      setClassConfig(newClass)
      setStudents(generatedStudents)
      setSelectedStudent(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error setting up class.'
      console.error('Class creation error:', err)
      setErrorMessage(msg)
    } finally {
      setIsSettingUp(false)
    }
  }

  // Handle clicking a roll number circle to toggle submission status
  const handleToggleStudent = async (student: Student) => {
    if (updatingStudentId) return // Prevent overlapping requests

    try {
      setUpdatingStudentId(student.id)
      setErrorMessage(null)

      // Update Supabase
      const updatedStudent = await studentService.toggleSubmissionStatus(
        student.id,
        student.submitted
      )

      // Update local state immediately on success
      setStudents((prev) =>
        prev.map((s) => (s.id === updatedStudent.id ? updatedStudent : s))
      )

      // Update selected inspector if currently viewing this student
      if (selectedStudent?.id === updatedStudent.id) {
        setSelectedStudent(updatedStudent)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update submission status.'
      console.error('Submission update error:', err)
      setErrorMessage(msg)
    } finally {
      setUpdatingStudentId(null)
    }
  }

  // Handle reconfiguring the class
  const handleResetClass = async () => {
    if (!classConfig) return

    const confirmReset = window.confirm(
      'Are you sure you want to reconfigure this class? This will remove current roll number submissions and allow you to set a new range.'
    )
    if (!confirmReset) return

    try {
      setIsResetting(true)
      setErrorMessage(null)
      await classService.resetClass(classConfig.id)
      setClassConfig(null)
      setStudents([])
      setSelectedStudent(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset class.'
      setErrorMessage(msg)
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <Header
        classConfig={classConfig}
        onResetClass={classConfig ? handleResetClass : undefined}
        isResetting={isResetting}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {errorMessage && (
          <ErrorMessage
            message={errorMessage}
            onRetry={loadDashboardData}
            onDismiss={() => setErrorMessage(null)}
          />
        )}

        {/* Initial Loading State */}
        {isInitialLoading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
            <p className="text-sm font-semibold text-slate-600">
              Connecting to Supabase and loading class data...
            </p>
          </div>
        ) : !classConfig ? (
          /* First-time Setup Form */
          <ClassSetupForm
            onSubmit={handleCreateClass}
            isLoading={isSettingUp}
            error={errorMessage}
          />
        ) : (
          /* Main Dashboard */
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Dashboard Summary Cards */}
            <DashboardSummary summary={summary} />

            {/* Visual Legend */}
            <StatusLegend />

            {/* Selected Student Details Panel */}
            {selectedStudent && (
              <StudentDetailPanel
                student={selectedStudent}
                onClose={() => setSelectedStudent(null)}
                onToggleStatus={handleToggleStudent}
                isUpdating={updatingStudentId === selectedStudent.id}
              />
            )}

            {/* Roll Number Grid */}
            <RollNumberGrid
              students={students}
              onToggleStudent={handleToggleStudent}
              updatingStudentId={updatingStudentId}
              selectedStudent={selectedStudent}
              onSelectStudent={(student) => setSelectedStudent(student)}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        <p>Student Task Tracking Dashboard • Real-time persistence via Supabase</p>
      </footer>
    </div>
  )
}
