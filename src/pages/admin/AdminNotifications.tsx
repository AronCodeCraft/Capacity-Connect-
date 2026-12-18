import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { NotificationPreferences } from '../../components/notifications';

export function AdminNotifications() {
  return (
    <div className="space-y-6">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Notifications"
        description="Manage your notification preferences."
      />
      <NotificationPreferences />
    </div>
  );
}
