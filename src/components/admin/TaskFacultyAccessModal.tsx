import React, { useEffect, useMemo, useState } from 'react'
import {
  CheckSquare,
  Loader2,
  Search,
  ShieldCheck,
  Square,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { Modal } from '../ui/Modal'
import { facultyApiService } from '../../services/api/facultyApiService'
import { taskApiService } from '../../services/api/taskApiService'
import type { FacultyProfile } from '../../types/faculty'

interface TaskFacultyAccessModalProps {
  isOpen: boolean
  onClose: () => void
  taskId: string
  taskName: string
  initialFacultyIds?: string[]
  facultyList?: FacultyProfile[]
  onSaved?: (savedFacultyIds: string[]) => void
}

export const TaskFacultyAccessModal: React.FC<TaskFacultyAccessModalProps> = ({
  isOpen,
  onClose,
  taskId,
  taskName,
  initialFacultyIds,
  facultyList: providedFacultyList,
  onSaved,
}) => {
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>(providedFacultyList || [])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [initialSavedIds, setInitialSavedIds] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !taskId) return
    let active = true
    setError(null)
    setSearchQuery('')
    setIsLoading(true)

    const loadFacultyPromise =
      providedFacultyList && providedFacultyList.length > 0
        ? Promise.resolve(providedFacultyList)
        : facultyApiService.getFacultyList()

    const loadAccessPromise =
      initialFacultyIds !== undefined
        ? Promise.resolve(initialFacultyIds)
        : taskApiService.getTaskFacultyAccess(taskId)

    Promise.all([loadFacultyPromise, loadAccessPromise])
      .then(([facs, grantedIds]) => {
        if (!active) return
        setFacultyList(facs)
        setSelectedIds(grantedIds)
        setInitialSavedIds(grantedIds)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Failed to load faculty access settings.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [isOpen, taskId, initialFacultyIds, providedFacultyList])

  const filteredFaculty = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const visible = facultyList.filter((f) => f.isActive || selectedIds.includes(f.id))
    const sorted = [...visible].sort((a, b) => {
      const aHas = initialSavedIds.includes(a.id) ? 0 : 1
      const bHas = initialSavedIds.includes(b.id) ? 0 : 1
      if (aHas !== bHas) return aHas - bHas
      return a.name.localeCompare(b.name)
    })
    if (!q) return sorted
    return sorted.filter(
      (f) => f.name.toLowerCase().includes(q) || f.username.toLowerCase().includes(q)
    )
  }, [facultyList, searchQuery, selectedIds, initialSavedIds])

  const toggleFaculty = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleSave = async () => {
    try {
      setIsSaving(true)
      setError(null)
      const saved = await taskApiService.setTaskFacultyAccess(taskId, selectedIds)
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save faculty access.')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isSaving}
      maxWidthClass="max-w-xl"
      panelClassName="rounded-2xl"
      ariaLabelledBy="task-faculty-access-title"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 id="task-faculty-access-title" className="text-base font-bold text-slate-900">
              Faculty Access
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              Grant or revoke combined Excel report access for <span className="font-semibold text-slate-700">{taskName}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="modal-scroll-body p-5 space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search faculty by name or @username..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
              {selectedIds.length} Selected
            </span>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                disabled={isSaving}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Revoke All
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Loading faculty accounts...</span>
          </div>
        ) : filteredFaculty.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 space-y-2">
            <Users className="w-7 h-7 mx-auto text-slate-300" />
            <p>No matching faculty accounts found.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {filteredFaculty.map((fac) => {
              const isSelected = selectedIds.includes(fac.id)
              const currentlySaved = initialSavedIds.includes(fac.id)
              return (
                <button
                  key={fac.id}
                  type="button"
                  disabled={isSaving}
                  onClick={() => toggleFaculty(fac.id)}
                  className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/80 border-emerald-300 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {fac.name}
                        </span>
                        {!fac.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold">
                            Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono truncate">
                        @{fac.username}
                      </p>
                    </div>
                  </div>

                  {currentlySaved && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                      <UserCheck className="w-3 h-3" />
                      Has Access
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isLoading || isSaving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          <span>Save Access</span>
        </button>
      </div>
    </Modal>
  )
}
