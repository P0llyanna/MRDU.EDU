import React from 'react'
import {
  User,
  GraduationCap,
  Hash,
  ArrowLeft,
  Users,
  ShieldCheck,
  BookOpen,
  Lock,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import type { UserProfile } from '../types/auth'
import { padRollNumber } from '../utils/rollNumber'

interface UserProfileViewProps {
  profile: UserProfile | null
  onBackToDashboard: () => void
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  profile,
  onBackToDashboard,
}) => {
  const startNum = parseInt(String(profile?.starting_roll_no ?? '91'), 10)
  const endNum = parseInt(String(profile?.ending_roll_no ?? '180'), 10)
  const regularStrength = !isNaN(startNum) && !isNaN(endNum) ? Math.max(0, endNum - startNum + 1) : 0
  const leStartNum = profile?.le_starting_roll_no != null ? parseInt(String(profile.le_starting_roll_no), 10) : NaN
  const leEndNum = profile?.le_ending_roll_no != null ? parseInt(String(profile.le_ending_roll_no), 10) : NaN
  const leStrength = !isNaN(leStartNum) && !isNaN(leEndNum) ? Math.max(0, leEndNum - leStartNum + 1) : 0
  const classStrength = regularStrength + leStrength

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Header Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <User className="w-6 h-6 text-emerald-600" />
            Account Status & Details
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Institutional account credentials and administrator-assigned class scope.
          </p>
        </div>

        {/* Status Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 self-start sm:self-auto">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Active CR Account</span>
        </div>
      </div>

      {/* Grid of Non-Editable Information Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: Representative Identity */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                CR Identity
              </h3>
              <p className="text-xs text-slate-400">Personal account details</p>
            </div>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                Full Name
              </span>
              <span className="text-sm font-bold text-slate-900">
                {profile?.name || 'Class Representative'}
              </span>
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                Username
              </span>
              <span className="font-mono text-sm font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 inline-block">
                @{profile?.username || 'user'}
              </span>
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                System Role
              </span>
              <span className="inline-flex items-center gap-1.5 uppercase font-bold text-[10px] text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                <GraduationCap className="w-3.5 h-3.5 text-slate-500" />
                Class Representative
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Assigned Class Scope */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Assigned Scope
              </h3>
              <p className="text-xs text-slate-400">Class & roll-number boundaries</p>
            </div>
          </div>

          <div className="space-y-3.5 text-xs">
            {profile?.department_name && (
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                  Department
                </span>
                <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-emerald-600" />
                  {profile.department_name}
                </span>
              </div>
            )}

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                Class / Section
              </span>
              <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-600" />
                {profile?.class_name ? profile.class_name : 'General Section'}
              </span>
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                Authorized Roll Number Range
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 inline-flex items-center gap-2">
                <Hash className="w-3.5 h-3.5 text-slate-400" />
                {profile?.dept_code
                  ? `${profile.dept_code}${padRollNumber(profile.starting_roll_no ?? '', 3)} → ${padRollNumber(profile.ending_roll_no ?? '', 3)}`
                  : `${profile?.starting_roll_no ?? 91} → ${profile?.ending_roll_no ?? 180}`}
                {profile?.le_dept_code && profile.le_starting_roll_no && profile.le_ending_roll_no && (
                  <span className="text-emerald-700 text-xs font-semibold ml-1">
                    (Lateral Entry: {profile.le_dept_code}{padRollNumber(profile.le_starting_roll_no, 3)} → {padRollNumber(profile.le_ending_roll_no, 3)})
                  </span>
                )}
              </span>
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                Configured Class Strength
              </span>
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-slate-500" />
                {classStrength} students in authorized range
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Institutional Admin Policy Notice */}
      <div className="bg-slate-50 rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3">
        <div className="flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-slate-200/80 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
            <Lock className="w-4.5 h-4.5" />
          </div>
          <div className="space-y-1 text-xs">
            <h4 className="font-bold text-slate-900">
              Administrator Managed Account
            </h4>
            <p className="text-slate-600 leading-relaxed max-w-3xl">
              All profile attributes—including your assigned class/section, username, and roll-number boundaries—are strictly controlled by institution administrators. Class Representatives cannot edit these settings. If your class or roll number range needs modification, please contact your administrator.
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between">
          <Link
            to="/change-password"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Change Your Account Password</span>
          </Link>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  )
}
