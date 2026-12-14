import React, { useState, useRef, useEffect } from 'react'
import {
  Bell,
  BookOpen,
  Clock,
  AlertTriangle,
  Users,
  CheckCircle2,
  CheckCheck,
  Loader2,
  X,
  Calendar,
  UserCheck,
  History,
  ChevronRight,
} from 'lucide-react'
import type { AppNotification } from '../types/notifications'
import { Modal } from './ui/Modal'

interface NotificationBellProps {
  notifications: AppNotification[]
  unreadCount: number
  isLoading: boolean
  onMarkAsRead: (notificationId: string) => void | Promise<void>
  onMarkAllRead: () => void | Promise<void>
  onSelectNotification: (notification: AppNotification) => void
  onRefresh?: () => void
  emptySubtitle?: string
}

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime()
  if (isNaN(ts)) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

function getNotificationVisual(notif: AppNotification) {
  const meta = notif.metadata
  if (notif.notificationType === 'new_task') {
    return {
      icon: BookOpen,
      iconBg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      badge: 'New Task',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }
  if (notif.notificationType === 'faculty_all_submitted' || notif.notificationType === 'cr_all_submitted') {
    return {
      icon: CheckCircle2,
      iconBg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      badge: meta?.statusLabel || 'Completed',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }
  if (notif.metadata?.status === 'overdue') {
    return {
      icon: AlertTriangle,
      iconBg: 'bg-rose-100 text-rose-700 border-rose-200',
      badge: notif.metadata?.statusLabel || 'Overdue',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    }
  }
  if (notif.notificationType === 'faculty_pending_summary' || notif.notificationType === 'cr_pending_summary') {
    return {
      icon: Users,
      iconBg: 'bg-amber-100 text-amber-700 border-amber-200',
      badge: notif.metadata?.statusLabel || (notif.metadata?.status === 'due_today' ? 'Due Today' : 'Pending'),
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    }
  }
  return {
    icon: Clock,
    iconBg: 'bg-amber-100 text-amber-700 border-amber-200',
    badge: notif.metadata?.status === 'due_today' ? 'Due Today' : 'Reminder',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  notifications,
  unreadCount,
  isLoading,
  onMarkAsRead,
  onMarkAllRead,
  onSelectNotification,
  onRefresh,
  emptySubtitle = 'Notifications from the last 3 days will appear here.',
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [historyFilter, setHistoryFilter] = useState<'all' | 'unread'>('all')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  const handleToggle = () => {
    const next = !isOpen
    setIsOpen(next)
    if (next && onRefresh) {
      onRefresh()
    }
  }

  const handleItemClick = (notif: AppNotification) => {
    if (!notif.isRead) {
      onMarkAsRead(notif.id)
    }
    setIsOpen(false)
    setIsHistoryOpen(false)
    onSelectNotification(notif)
  }

  const historyItems =
    historyFilter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications

  const renderNotificationCard = (notif: AppNotification, compact = true) => {
    const visual = getNotificationVisual(notif)
    const Icon = visual.icon
    const meta = notif.metadata || {}

    return (
      <button
        key={notif.id}
        type="button"
        onClick={() => handleItemClick(notif)}
        className={`w-full text-left px-4 py-3 border-b border-slate-100 last:border-b-0 transition-colors cursor-pointer flex items-start gap-3 ${
          notif.isRead
            ? 'bg-white hover:bg-slate-50/90'
            : 'bg-emerald-50/45 hover:bg-emerald-50/80'
        }`}
      >
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${visual.iconBg}`}
        >
          <Icon className="w-4 h-4" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p
              className={`text-xs leading-snug ${
                notif.isRead ? 'font-semibold text-slate-700' : 'font-bold text-slate-900'
              }`}
            >
              {notif.title}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              {!notif.isRead && (
                <span
                  className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"
                  title="Unread"
                />
              )}
              <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                {formatRelativeTime(notif.createdAt)}
              </span>
            </div>
          </div>

          {/* Detailed breakdown for Student & New Task notifications */}
          {notif.notificationType === 'new_task' ? (
            <div className="mt-1 space-y-1 text-[11px] text-slate-600">
              <div className="grid grid-cols-1 gap-0.5 text-slate-600">
                <span>
                  Subject:{' '}
                  <strong className="font-semibold text-slate-700">
                    {meta.subjectName || 'Other'}
                  </strong>
                </span>
                {meta.taskTitle && (
                  <span>
                    Task Name:{' '}
                    <strong className="font-semibold text-slate-800">{meta.taskTitle}</strong>
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                  Due Date: {meta.dueDateLabel || 'No due date'}
                </span>
                {(meta.createdBy || meta.facultyName) && (
                  <span>
                    Created By:{' '}
                    <strong className="font-semibold text-slate-700">
                      {meta.createdBy || meta.facultyName}
                    </strong>
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
                  Submit To:{' '}
                  <strong className="font-semibold text-slate-700">
                    {meta.submissionRecipient || 'Class CR'}
                  </strong>
                </span>
              </div>
            </div>
          ) : notif.notificationType === 'due_reminder' ? (
            <div className="mt-1 space-y-1 text-[11px] text-slate-600">
              <p className={`text-slate-600 leading-relaxed ${compact ? 'line-clamp-2' : ''}`}>
                {notif.message}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                {meta.taskTitle && (
                  <span>
                    Task: <strong className="font-semibold text-slate-700">{meta.taskTitle}</strong>
                  </span>
                )}
                {meta.subjectName && (
                  <span className="inline-flex items-center gap-1">
                    Subject: <strong className="font-semibold text-slate-700">{meta.subjectName}</strong>
                  </span>
                )}
                {meta.facultyName && (
                  <span className="inline-flex items-center gap-1">
                    Faculty: <strong className="font-semibold text-slate-700">{meta.facultyName}</strong>
                  </span>
                )}
                {meta.dueDateLabel && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    Deadline: {meta.dueDateLabel}
                  </span>
                )}
                {meta.submissionRecipient && (
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-slate-400" />
                    Submit to: <strong className="font-semibold text-slate-700">{meta.submissionRecipient}</strong>
                  </span>
                )}
              </div>
              {meta.description && (
                <p className={`text-slate-500 ${compact ? 'line-clamp-2' : ''}`}>
                  {meta.description}
                </p>
              )}
            </div>
          ) : (
            <div className="mt-1 space-y-1 text-[11px] text-slate-600">
              <p className={`leading-relaxed ${compact ? 'line-clamp-2' : ''}`}>
                {notif.message}
              </p>
              {(meta.taskTitle || meta.subjectName || meta.facultyName || meta.dueDateLabel || typeof meta.totalStudents === 'number') && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  {meta.taskTitle && (
                    <span>
                      Task: <strong className="font-semibold text-slate-700">{meta.taskTitle}</strong>
                    </span>
                  )}
                  {meta.subjectName && (
                    <span>
                      Subject: <strong className="font-semibold text-slate-700">{meta.subjectName}</strong>
                    </span>
                  )}
                  {meta.facultyName && (
                    <span>
                      Faculty: <strong className="font-semibold text-slate-700">{meta.facultyName}</strong>
                    </span>
                  )}
                  {meta.dueDateLabel && (
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      Due: {meta.dueDateLabel}
                    </span>
                  )}
                  {typeof meta.submittedCount === 'number' && typeof meta.totalStudents === 'number' && (
                    <span className="font-medium text-slate-700">
                      Submitted: <strong>{meta.submittedCount}/{meta.totalStudents}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${visual.badgeClass}`}
              >
                {visual.badge}
              </span>
              {notif.className && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-600">
                  {notif.className}
                </span>
              )}
              {typeof meta.pendingCount === 'number' && meta.pendingCount > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  {meta.pendingCount} pending
                </span>
              )}
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          </div>
        </div>
      </button>
    )
  }

  return (
    <div className="relative" ref={containerRef}>
      {/* Bell Icon Button */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        title="Notifications"
        className="relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs border-2 border-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="fixed inset-x-3 top-14 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 max-h-[calc(100dvh-4.5rem)] sm:max-h-[32rem] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 max-h-96 overflow-y-auto overscroll-contain">
            {isLoading && notifications.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <Loader2 className="w-5 h-5 text-emerald-600 animate-spin mx-auto mb-2" />
                <p className="text-xs text-slate-500">Loading notifications...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-10 px-6 text-center">
                <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700">You&apos;re all caught up</p>
                <p className="text-[11px] text-slate-500 mt-1">{emptySubtitle}</p>
              </div>
            ) : (
              notifications.slice(0, 8).map((n) => renderNotificationCard(n, true))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between shrink-0">
            <span className="text-[10px] text-slate-400 font-medium">
              3-day retention
            </span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                setIsHistoryOpen(true)
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              View notification history
            </button>
          </div>
        </div>
      )}

      {/* Full 3-Day Notification History Modal */}
      <Modal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        maxWidthClass="max-w-2xl"
        backdropClassName="bg-slate-900/45 backdrop-blur-xs"
        panelClassName="rounded-3xl"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">Notification History</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing notifications from the last 3 days
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsHistoryOpen(false)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close notification history"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                historyFilter === 'all'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryFilter('unread')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                historyFilter === 'unread'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => onMarkAllRead()}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all as read
            </button>
          )}
        </div>

        <div className="modal-scroll-body divide-y divide-slate-100">
          {isLoading && historyItems.length === 0 ? (
            <div className="py-12 text-center">
              <Loader2 className="w-6 h-6 text-emerald-600 animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-500">Loading notification history...</p>
            </div>
          ) : historyItems.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">
                {historyFilter === 'unread' ? 'No unread notifications' : 'No notifications found'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{emptySubtitle}</p>
            </div>
          ) : (
            historyItems.map((n) => renderNotificationCard(n, false))
          )}
        </div>
      </Modal>
    </div>
  )
}
