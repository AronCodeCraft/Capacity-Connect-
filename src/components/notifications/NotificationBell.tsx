import { useEffect, useRef, useState } from 'react';
import { Bell, X, Mail, AlertCircle, Award, Users, BookOpen, CheckCircle } from 'lucide-react';
import { Button } from '../ui';
import { getNotifications, getUnreadCount, markNotificationsRead, markAllNotificationsRead, subscribeToNotifications } from '../../lib/notifications';
import { formatDateDisplay } from '../../lib/course';
import type { Notification } from '../../lib/notifications';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  async function loadNotifications() {
    setLoading(true);
    try {
      const [notifs, count] = await Promise.all([
        getNotifications({ limit: 20 }),
        getUnreadCount(),
      ]);
      setNotifications(notifs);
      setUnreadCount(count);
    } catch (e) {
      console.error('Failed to load notifications', e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();

    // Subscribe to real-time updates
    const unsubscribe = subscribeToNotifications(
      (newNotif) => {
        setNotifications((prev) => [newNotif, ...prev.slice(0, 19)]);
        setUnreadCount((c) => c + 1);
      },
      (updatedNotif) => {
        if (updatedNotif.read_at) {
          setNotifications((prev) =>
            prev.map((n) => (n.id === updatedNotif.id ? updatedNotif : n))
          );
          setUnreadCount((c) => Math.max(0, c - 1));
        }
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
          setOpen(false);
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleMarkRead(id: string) {
    await markNotificationsRead([id]);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }

  async function handleMarkAllRead() {
    await markAllNotificationsRead();
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, read_at: new Date().toISOString() }))
    );
    setUnreadCount(0);
  }

  function getIcon(type: Notification['type']) {
    switch (type) {
      case 'quiz_due': return <AlertCircle size={16} className="text-warning" />;
      case 'module_due': return <BookOpen size={16} className="text-brand" />;
      case 'cohort_start': return <Users size={16} className="text-info" />;
      case 'certificate_issued': return <Award size={16} className="text-success" />;
      case 'new_enrollment': return <Mail size={16} className="text-brand" />;
      case 'grade_released': return <CheckCircle size={16} className="text-success" />;
      case 'announcement': return <AlertCircle size={16} className="text-info" />;
      default: return <Bell size={16} className="text-muted" />;
    }
  }

  function getTypeLabel(type: Notification['type']) {
    const labels: Record<Notification['type'], string> = {
      quiz_due: 'Quiz Due',
      module_due: 'Module Due',
      cohort_start: 'Cohort Starting',
      certificate_issued: 'Certificate Earned',
      new_enrollment: 'New Enrollment',
      grade_released: 'Grade Released',
      announcement: 'Announcement',
      system: 'System',
    };
    return labels[type] ?? type;
  }

  if (loading) {
    return (
      <Button
        ref={bellRef}
        variant="ghost"
        size="sm"
        aria-label="Notifications"
        disabled
      >
        <Bell size={20} />
      </Button>
    );
  }

  return (
    <div className="relative">
      <Button
        ref={bellRef}
        variant="ghost"
        size="sm"
        onClick={() => setOpen(!open)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            ref={dropdownRef}
            className="fixed right-4 top-full z-50 mt-2 w-96 max-h-[60vh] bg-surface rounded-xl border border-line shadow-xl overflow-hidden animate-in fade-in-0 duration-150"
            role="menu"
          >
            <div className="flex items-center justify-between border-b border-line p-4">
              <h3 className="text-label-m font-semibold">Notifications</h3>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <Button size="sm" variant="ghost" onClick={handleMarkAllRead}>
                    Mark all read
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
                  <X size={16} />
                </Button>
              </div>
            </div>

            <div className="max-h-[50vh] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <Bell size={32} className="mx-auto text-muted mb-2" />
                  <p className="text-body-s text-muted">No notifications yet</p>
                </div>
              ) : (
                <ul className="divide-y divide-line" role="list">
                  {notifications.map((notif) => (
                    <li
                      key={notif.id}
                      className={`p-4 hover:bg-subtle transition-colors ${
                        notif.read_at ? '' : 'bg-brand-soft/50'
                      }`}
                      role="menuitem"
                    >
                      <div className="flex gap-3">
                        <div className="flex-shrink-0 mt-0.5">{getIcon(notif.type)}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`font-medium ${notif.read_at ? 'text-ink' : 'text-ink'}`}>
                              {notif.title}
                            </p>
                            <span className="text-[10px] text-muted whitespace-nowrap">
                              {formatDateDisplay(notif.created_at)}
                            </span>
                          </div>
                          {notif.body && (
                            <p className="mt-1 text-body-s text-muted line-clamp-2">{notif.body}</p>
                          )}
                          <div className="mt-2 flex items-center gap-2">
                            <span className="text-[10px] px-2 py-0.5 rounded bg-subtle text-muted">
                              {getTypeLabel(notif.type)}
                            </span>
                            {!notif.read_at && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => handleMarkRead(notif.id)}
                              >
                                Mark read
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}