import { supabase } from './supabase';

export type NotificationType =
  | 'quiz_due'
  | 'module_due'
  | 'cohort_start'
  | 'certificate_issued'
  | 'new_enrollment'
  | 'grade_released'
  | 'announcement'
  | 'system';

export type Notification = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

export type NotificationPreferences = {
  user_id: string;
  email_enabled: boolean;
  in_app_enabled: boolean;
  quiz_due_reminder: boolean;
  quiz_due_reminder_hours: number;
  module_due_reminder: boolean;
  module_due_reminder_hours: number;
  cohort_start_reminder: boolean;
  cohort_start_reminder_hours: number;
  certificate_issued: boolean;
  new_enrollment: boolean;
  new_announcement: boolean;
  updated_at: string;
};

/** Fetch notifications for the current user. */
export async function getNotifications(
  options: { unreadOnly?: boolean; limit?: number; offset?: number } = {}
): Promise<Notification[]> {
  let query = supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false });

  if (options.unreadOnly) {
    query = query.is('read_at', null);
  }
  if (options.limit) {
    query = query.limit(options.limit);
  }
  if (options.offset) {
    query = query.range(options.offset, options.offset + (options.limit ?? 50) - 1);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/** Get unread notification count. */
export async function getUnreadCount(): Promise<number> {
  const { data, error } = await supabase.rpc('get_unread_notification_count');
  if (error) throw error;
  return data ?? 0;
}

/** Mark specific notifications as read. */
export async function markNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const { error } = await supabase.rpc('mark_notifications_read', {
    p_notification_ids: notificationIds,
  });
  if (error) throw error;
}

/** Mark all notifications as read. */
export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await supabase.rpc('mark_all_notifications_read');
  if (error) throw error;
}

/** Send a notification (admin/system use). */
export async function sendNotification(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  notificationData?: Record<string, unknown>
): Promise<string | null> {
  const { data, error } = await supabase.rpc('send_notification', {
    p_user_id: userId,
    p_type: type,
    p_title: title,
    p_body: body,
    p_data: notificationData ?? {},
  });
  if (error) throw error;
  return data;
}

/** Broadcast announcement to users (admin only). */
export async function sendAnnouncement(
  title: string,
  body: string,
  userIds?: string[],
  announcementData?: Record<string, unknown>
): Promise<number> {
  const { data, error } = await supabase.rpc('send_announcement', {
    p_title: title,
    p_body: body,
    p_user_ids: userIds ?? null,
    p_data: announcementData ?? {},
  });
  if (error) throw error;
  return data ?? 0;
}

/** Get notification preferences for current user. */
export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const { data, error } = await supabase.rpc('get_notification_preferences');
  if (error) throw error;
  return data;
}

/** Update notification preferences for current user. */
export async function updateNotificationPreferences(
  prefs: Partial<Omit<NotificationPreferences, 'user_id' | 'updated_at'>>
): Promise<NotificationPreferences> {
  const { data, error } = await supabase.rpc('update_notification_preferences', prefs);
  if (error) throw error;
  return data;
}

/**
 * Subscribe to real-time notifications. Each subscriber should pass a distinct
 * channel name so desktop and mobile headers don't share one channel instance.
 */
export function subscribeToNotifications(
  onInsert: (notification: Notification) => void,
  onUpdate: (notification: Notification) => void,
  channelName = 'notifications'
) {
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications' },
      (payload) => onInsert(payload.new as Notification)
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'notifications' },
      (payload) => onUpdate(payload.new as Notification)
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}