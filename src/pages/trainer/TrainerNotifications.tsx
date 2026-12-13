import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { NotificationPreferences } from '../../components/notifications';

export function TrainerNotifications() {
  return (
    <div className="space-y-6">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Notifications"
        description="Manage your notification preferences."
      />
      <NotificationPreferences />
    </div>
  );
}