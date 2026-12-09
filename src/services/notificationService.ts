import { supabase } from './supabase'
import { invokeEdgeApi } from './api/edgeClient'
import type { AppNotification, NotificationFeedResponse } from '../types/notifications'

function getTodayIstDateString(): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000
  return new Date(istMs).toISOString().slice(0, 10)
}

export const notificationService = {
  async getStudentNotifications(rollNumber: string): Promise<NotificationFeedResponse> {
    const { data, error } = await supabase.functions.invoke('student-api', {
      body: {
        action: 'get-notifications',
        rollNumber,
      },
    })

    if (error) {
      throw new Error(error.message || 'Failed to load student notifications.')
    }
    if (data && data.success === false) {
      throw new Error(data.error || 'Failed to load student notifications.')
    }

    return data as NotificationFeedResponse
  },

  async markStudentNotificationRead(
    rollNumber: string,
    notificationId?: string,
    markAll = false
  ): Promise<void> {
    const { data, error } = await supabase.functions.invoke('student-api', {
      body: {
        action: 'mark-notification-read',
        rollNumber,
        notificationId,
        markAll,
      },
    })

    if (error) {
      throw new Error(error.message || 'Failed to mark notification as read.')
    }
    if (data && data.success === false) {
      throw new Error(data.error || 'Failed to mark notification as read.')
    }
  },

  async getFacultyNotifications(): Promise<NotificationFeedResponse> {
    return await invokeEdgeApi<NotificationFeedResponse>('faculty-api', 'get-notifications')
  },

  async markFacultyNotificationRead(
    notificationId?: string,
    markAll = false
  ): Promise<void> {
    await invokeEdgeApi('faculty-api', 'mark-notification-read', {
      notificationId,
      markAll,
    })
  },

  async getCRNotifications(crUserId: string): Promise<NotificationFeedResponse> {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
    const todayIst = getTodayIstDateString()

    const { data, error } = await (supabase as any)
      .from('notifications')
      .select('*')
      .eq('recipient_type', 'cr')
      .eq('cr_id', crUserId)
      .gte('created_at', threeDaysAgo)
      .or(`scheduled_date.is.null,scheduled_date.lte.${todayIst}`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50)

    if (error) {
      throw new Error(error.message || 'Failed to load CR notifications.')
    }

    const notifications: AppNotification[] = (data || []).map((n: any) => ({
      id: n.id,
      recipientType: n.recipient_type,
      notificationType: n.notification_type,
      taskId: n.task_id,
      classId: n.class_id,
      className: n.class_name,
      title: n.title,
      message: n.message,
      metadata: n.metadata || {},
      scheduledDate: n.scheduled_date,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
    }))

    return {
      success: true,
      unreadCount: notifications.filter((n) => !n.isRead).length,
      notifications,
    }
  },

  async markCRNotificationRead(
    crUserId: string,
    notificationId?: string,
    markAll = false
  ): Promise<void> {
    const nowIso = new Date().toISOString()

    if (markAll) {
      const { error } = await (supabase as any)
        .from('notifications')
        .update({ is_read: true, read_at: nowIso })
        .eq('recipient_type', 'cr')
        .eq('cr_id', crUserId)
        .eq('is_read', false)
      if (error) throw new Error(error.message || 'Failed to mark CR notifications as read.')
      return
    }

    if (!notificationId) return
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('id', notificationId)
      .eq('recipient_type', 'cr')
      .eq('cr_id', crUserId)
    if (error) throw new Error(error.message || 'Failed to mark CR notification as read.')
  },
}
