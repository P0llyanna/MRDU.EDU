import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, LogIn, LogOut } from 'lucide-react'
import mrLogo from '../assets/MRlogo.png'
import { ParticleHero } from '../components/ParticleHero'
import { useAuth } from '../contexts/AuthContext'
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '../components/ui/accordion'

import { studentService } from '../services/studentService'

export const LandingPage: React.FC = () => {
  const { user, profile, role, isAdminDev, signOut } = useAuth()
  const [studentSession, setStudentSession] = React.useState(() =>
    studentService.getStudentSession()
  )

  // Target dashboard for authenticated users
  // If CR still must change password, route to /change-password
  const dashboardLink = isAdminDev || role === 'admin'
    ? '/admin'
    : role === 'faculty'
    ? '/faculty-dashboard'
    : studentSession?.rollNumber
    ? `/student-dashboard?roll=${encodeURIComponent(studentSession.rollNumber)}`
    : profile?.must_change_password
    ? '/change-password'
    : '/cr-dashboard'

  const handleLogout = async () => {
    if (studentSession) {
      studentService.clearStudentSession()
      setStudentSession(null)
    }
    await signOut()
  }

  const activeDisplayName = isAdminDev || role === 'admin'
    ? (profile?.name || 'Admin')
    : studentSession
    ? studentSession.name
    : profile?.name || user?.email?.split('@')[0]

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Clean Minimal Top Navigation */}
      <header className="border-b border-slate-100 bg-white/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={mrLogo}
              alt="Malla Reddy University Logo"
              className="w-10 h-10 object-contain rounded-xl shadow-xs"
            />
            <span className="font-bold text-base tracking-tight text-slate-900">
              CR Tracker
            </span>
          </div>

          {/* Authentication Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {!user && !isAdminDev && !studentSession && role !== 'faculty' ? (
              /* Unauthenticated users ONLY see [ Sign In ] */
              <Link
                to="/sign-in"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </Link>
            ) : (
              /* Authenticated users see account info, [ Go to Dashboard ], and Sign Out */
              <>
                <span className="hidden sm:inline-flex items-center text-xs text-slate-600 mr-1">
                  Hello, <strong className="ml-1 text-slate-900">{activeDisplayName}</strong>
                </span>

                <Link
                  to={dashboardLink}
                  className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section: Particle Typography Transition Animation */}
      <main className="flex-1 w-full bg-white">
        <ParticleHero />

        {/* Clean FAQ Section in Green and White Theme using Radix Accordion */}
        <section className="py-20 bg-slate-50/60 border-t border-slate-100">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Frequently Asked Questions
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Class Representative Task Tracking
              </h2>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm">
              <Accordion type="single" collapsible className="w-full divide-y divide-slate-100">
                <AccordionItem value="item-1">
                  <AccordionTrigger className="text-slate-900 hover:text-emerald-600 font-semibold py-4">
                    How does the roll number submission flow work?
                  </AccordionTrigger>
                  <AccordionContent className="text-slate-600 text-sm leading-relaxed">
                    The CR initializes the class with a starting and ending roll number (e.g. 91 to 180). All student records are dynamically persisted in Supabase with one-click toggling between white (not submitted) and green (submitted).
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-2">
                  <AccordionTrigger className="text-slate-900 hover:text-emerald-600 font-semibold py-4">
                    How does the particle animation connect with tasks?
                  </AccordionTrigger>
                  <AccordionContent className="text-slate-600 text-sm leading-relaxed">
                    The particle system visually represents the student workflow lifecycle: drifting particles converge directly into ASSIGNMENT with 100% letterform precision (zero outer halo or field), responding dynamically to upward anti-gravity repulsion and mouse physics.
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-3">
                  <AccordionTrigger className="text-slate-900 hover:text-emerald-600 font-semibold py-4">
                    Is data saved in real time?
                  </AccordionTrigger>
                  <AccordionContent className="text-slate-600 text-sm leading-relaxed">
                    Yes. All class configurations, student roll numbers, submission statuses, and actual submission dates are saved directly to a dedicated Supabase PostgreSQL project.
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="item-4">
                  <AccordionTrigger className="text-slate-900 hover:text-emerald-600 font-semibold py-4">
                    Can I unmark a student if marked by mistake?
                  </AccordionTrigger>
                  <AccordionContent className="text-slate-600 text-sm leading-relaxed">
                    Simply click any green submitted circle to return it to white. The submission status and date will be immediately updated and cleared in Supabase.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-100 py-8 bg-white text-center text-xs text-slate-400">
        <p>© 2026 CR Task Tracker • Green & White Theme</p>
      </footer>
    </div>
  )
}
