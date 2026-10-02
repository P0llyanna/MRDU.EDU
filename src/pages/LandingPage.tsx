import React from 'react'
import { Link } from 'react-router-dom'
import { GraduationCap, ArrowRight } from 'lucide-react'
import { ParticleHero } from '../components/ParticleHero'
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '../components/ui/accordion'

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Clean Minimal Top Navigation */}
      <header className="border-b border-slate-100 bg-white/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900">
              CR Tracker
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer"
            >
              <span>Go to Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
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
