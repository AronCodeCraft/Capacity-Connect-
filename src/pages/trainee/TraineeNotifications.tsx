import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { NotificationPreferences } from '../../components/notifications';

export function TraineeNotifications() {
  return (
    <div className="space-y-6">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="Notifications"
        description="Manage your notification preferences."
      />
      <NotificationPreferences />
    </div>
  );
}