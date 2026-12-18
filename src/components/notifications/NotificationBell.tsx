import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, X, Mail, AlertCircle, Award, Users, BookOpen, CheckCircle } from 'lucide-react';
import { Button } from '../ui';
import { getNotifications, getUnreadCount, markNotificationsRead, markAllNotificationsRead, subscribeToNotifications } from '../../lib/notifications';
import { formatDateDisplay } from '../../lib/course';
import type { Notification } from '../../lib/notifications';
import type { Role } from '../../lib/navigation';

export function NotificationBell({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  async function loadNotifications() {
    try {
      const [notifs, count] = await Promise.all([
        getNotifications({ limit: 20 }),
        getUnreadCount(),
      ]);
      setNotifications(notifs);
      setUnreadCount(count);
    } catch (e) {
      console.error('Failed to load notifications', e);
    }
  }

  useEffect(() => {
    void loadNotifications();
    const unsubscribe = subscribeToNotifications(
      (newNotif) => {
        setNotifications((prev) => [newNotif, ...prev.slice(0, 19)]);
        setUnreadCount((c) => c + 1);
      },
      (updatedNotif) => {
        if (updatedNotif.read_at) {
          setNotifications((prev) => prev.map((n) => (n.id === updatedNotif.id ? updatedNotif : n)));
          setUnreadCount((c) => Math.max(0, c - 1));
        }
      },
      'notifications-desktop-bell',
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        if (bellRef.current && !bellRef.current.contains(e.target as Node)) setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleMarkRead(id: string) {
    await markNotificationsRead([id]);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  }

  async function handleMarkAllRead() {
    await markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: new Date().toISOString() })));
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

  return (
    <div className="relative">
      <Button
        ref={bellRef}
        variant="ghost"
        size="sm"
        onClick={() => { void loadNotifications(); setOpen((value) => !value); }}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          ref={dropdownRef}
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 max-h-[60vh] w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-surface shadow-xl animate-in fade-in-0 duration-150"
        >
          <div className="flex items-center justify-between border-b border-line p-4">
            <h3 className="text-label-m font-semibold">Notifications</h3>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <Button size="sm" variant="ghost" onClick={handleMarkAllRead}>Mark all read</Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setOpen(false)} aria-label="Close notifications">
                <X size={16} />
              </Button>
            </div>
          </div>

          <div className="max-h-[50vh] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell size={32} className="mx-auto mb-2 text-muted" />
                <p className="text-body-s text-muted">No notifications yet</p>
                <p className="mt-1 text-caption text-muted">You are all caught up — no notifications right now.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line" role="list">
                {notifications.map((notif) => (
                  <li key={notif.id} className={`p-4 transition-colors hover:bg-subtle ${notif.read_at ? '' : 'bg-brand-soft/50'}`} role="menuitem">
                    <div className="flex gap-3">
                      <div className="mt-0.5 flex-shrink-0">{getIcon(notif.type)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-ink">{notif.title}</p>
                          <span className="whitespace-nowrap text-[10px] text-muted">{formatDateDisplay(notif.created_at)}</span>
                        </div>
                        {notif.body && <p className="mt-1 line-clamp-2 text-body-s text-muted">{notif.body}</p>}
                        <div className="mt-2 flex items-center gap-2">
                          <span className="rounded bg-subtle px-2 py-0.5 text-[10px] text-muted">{getTypeLabel(notif.type)}</span>
                          {!notif.read_at && (
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => handleMarkRead(notif.id)}>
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
          <div className="border-t border-line p-3 text-center">
            <Link to={`/${role}/notifications`} onClick={() => setOpen(false)} className="text-body-s text-accent hover:underline">
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
