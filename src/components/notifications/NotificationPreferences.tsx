import { useEffect, useState } from 'react';
import { Button, Card, Input, Switch } from '../ui';
import { PanelHeading } from '../../components/dashboard/DashboardUI';
import { getNotificationPreferences, updateNotificationPreferences } from '../../lib/notifications';
import type { NotificationPreferences } from '../../lib/notifications';

export function NotificationPreferences() {
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await getNotificationPreferences();
        setPrefs(data);
      } catch (e) {
        console.error('Failed to load preferences', e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function handleSave() {
    if (!prefs) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updateNotificationPreferences({
        email_enabled: prefs.email_enabled,
        in_app_enabled: prefs.in_app_enabled,
        quiz_due_reminder: prefs.quiz_due_reminder,
        quiz_due_reminder_hours: prefs.quiz_due_reminder_hours,
        module_due_reminder: prefs.module_due_reminder,
        module_due_reminder_hours: prefs.module_due_reminder_hours,
        cohort_start_reminder: prefs.cohort_start_reminder,
        cohort_start_reminder_hours: prefs.cohort_start_reminder_hours,
        certificate_issued: prefs.certificate_issued,
        new_enrollment: prefs.new_enrollment,
        new_announcement: prefs.new_announcement,
      });
      setPrefs(updated);
      setMessage({ type: 'success', text: 'Preferences saved' });
    } catch (e) {
      setMessage({ type: 'error', text: 'Failed to save preferences' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card className="p-6"><p className="text-body-m text-muted">Loading preferences…</p></Card>;
  if (!prefs) return <Card className="p-6"><p className="text-label-m text-danger">Could not load preferences</p></Card>;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-h3">Notification Preferences</h2>
        <p className="text-body-s text-muted mt-1">
          Choose how and when you want to be notified.
        </p>
      </div>

      {message && (
        <div
          className={`p-3 rounded-lg text-body-s ${
            message.type === 'success' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
          }`}
          role="alert"
        >
          {message.text}
        </div>
      )}

      <Card className="p-5 space-y-6">
        <PanelHeading
          title="Delivery Methods"
          description="Choose where you receive notifications."
        />
        <div className="space-y-4">
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">Email notifications</p>
              <p className="text-body-s text-muted">Receive notifications via email</p>
            </div>
            <Switch
              checked={prefs.email_enabled}
              onChange={(checked) => setPrefs({ ...prefs, email_enabled: checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">In-app notifications</p>
              <p className="text-body-s text-muted">Show notifications in the app</p>
            </div>
            <Switch
              checked={prefs.in_app_enabled}
              onChange={(checked) => setPrefs({ ...prefs, in_app_enabled: checked })}
            />
          </label>
        </div>
      </Card>

      <Card className="p-5 space-y-6">
        <PanelHeading
          title="Quiz Reminders"
          description="Get reminded before quiz deadlines."
        />
        <div className="space-y-4">
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">Quiz due reminders</p>
              <p className="text-body-s text-muted">Notify me when a quiz is due soon</p>
            </div>
            <Switch
              checked={prefs.quiz_due_reminder}
              onChange={(checked) => setPrefs({ ...prefs, quiz_due_reminder: checked })}
            />
          </label>
          {prefs.quiz_due_reminder && (
            <Input
              label="Remind me"
              type="number"
              min={1}
              max={168}
              value={prefs.quiz_due_reminder_hours}
              onChange={(e) => setPrefs({ ...prefs, quiz_due_reminder_hours: Number(e.target.value) || 24 })}
              className="w-32"
              helperText="Hours before due date"
            />
          )}
        </div>
      </Card>

      <Card className="p-5 space-y-6">
        <PanelHeading
          title="Module Reminders"
          description="Get reminded before module deadlines."
        />
        <div className="space-y-4">
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">Module due reminders</p>
              <p className="text-body-s text-muted">Notify me when a module is due soon</p>
            </div>
            <Switch
              checked={prefs.module_due_reminder}
              onChange={(checked) => setPrefs({ ...prefs, module_due_reminder: checked })}
            />
          </label>
          {prefs.module_due_reminder && (
            <Input
              label="Remind me"
              type="number"
              min={1}
              max={168}
              value={prefs.module_due_reminder_hours}
              onChange={(e) => setPrefs({ ...prefs, module_due_reminder_hours: Number(e.target.value) || 24 })}
              className="w-32"
              helperText="Hours before due date"
            />
          )}
        </div>
      </Card>

      <Card className="p-5 space-y-6">
        <PanelHeading
          title="Cohort Reminders"
          description="Get reminded when a cohort is about to start."
        />
        <div className="space-y-4">
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">Cohort start reminders</p>
              <p className="text-body-s text-muted">Notify me before a cohort begins</p>
            </div>
            <Switch
              checked={prefs.cohort_start_reminder}
              onChange={(checked) => setPrefs({ ...prefs, cohort_start_reminder: checked })}
            />
          </label>
          {prefs.cohort_start_reminder && (
            <Input
              label="Remind me"
              type="number"
              min={1}
              max={168}
              value={prefs.cohort_start_reminder_hours}
              onChange={(e) => setPrefs({ ...prefs, cohort_start_reminder_hours: Number(e.target.value) || 48 })}
              className="w-32"
              helperText="Hours before start date"
            />
          )}
        </div>
      </Card>

      <Card className="p-5 space-y-6">
        <PanelHeading
          title="Other Notifications"
          description="Additional notification types."
        />
        <div className="space-y-4">
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">Certificate earned</p>
              <p className="text-body-s text-muted">Notify me when I earn a certificate</p>
            </div>
            <Switch
              checked={prefs.certificate_issued}
              onChange={(checked) => setPrefs({ ...prefs, certificate_issued: checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">New enrollment</p>
              <p className="text-body-s text-muted">Notify me when I'm enrolled in a course</p>
            </div>
            <Switch
              checked={prefs.new_enrollment}
              onChange={(checked) => setPrefs({ ...prefs, new_enrollment: checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <div>
              <p className="text-label-m text-ink">Announcements</p>
              <p className="text-body-s text-muted">Receive system-wide announcements</p>
            </div>
            <Switch
              checked={prefs.new_announcement}
              onChange={(checked) => setPrefs({ ...prefs, new_announcement: checked })}
            />
          </label>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save Preferences'}
        </Button>
      </div>
    </div>
  );
}