import type { IconName } from '../components/ui';

export type Role = 'admin' | 'trainer' | 'trainee';

export type NavItem = {
  label: string;
  path: string;
  icon: IconName;
  /** Title shown in the app header. Falls back to the label. */
  headerTitle?: string;
};

export type MobileNavItem = {
  label: string;
  path: string;
  icon: IconName;
};

export type RoleConfig = {
  role: Role;
  /** Workspace label shown under the wordmark, for example “Admin portal”. */
  workspace: string;
  /** Uppercase eyebrow shown in the desktop header. */
  eyebrow: string;
  userName: string;
  userRole: string;
  initials: string;
  basePath: string;
  nav: NavItem[];
  mobileNav: MobileNavItem[];
};

export const roles: Record<Role, RoleConfig> = {
  admin: {
    role: 'admin',
    workspace: 'Admin portal',
    eyebrow: 'Admin workspace',
    userName: 'Administrator',
    userRole: 'Portal administrator',
    initials: 'AD',
    basePath: '/admin',
    nav: [
      {
        label: 'Dashboard',
        path: '/admin',
        icon: 'home',
        headerTitle: 'Overview',
      },
      { label: 'Users', path: '/admin/users', icon: 'users' },
      { label: 'Courses', path: '/admin/courses', icon: 'book' },
      { label: 'Reports', path: '/admin/reports', icon: 'chart' },
      { label: 'Settings', path: '/admin/settings', icon: 'sliders' },
      { label: 'Profile', path: '/admin/profile', icon: 'user' },
    ],
    mobileNav: [
      { label: 'Overview', path: '/admin', icon: 'home' },
      { label: 'Users', path: '/admin/users', icon: 'users' },
      { label: 'Courses', path: '/admin/courses', icon: 'book' },
      { label: 'Reports', path: '/admin/reports', icon: 'chart' },
      { label: 'Profile', path: '/admin/profile', icon: 'user' },
    ],
  },
  trainer: {
    role: 'trainer',
    workspace: 'Trainer portal',
    eyebrow: 'Trainer workspace',
    userName: 'Trainer',
    userRole: 'Trainer',
    initials: 'TR',
    basePath: '/trainer',
    nav: [
      {
        label: 'Dashboard',
        path: '/trainer',
        icon: 'home',
        headerTitle: 'Teaching overview',
      },
      { label: 'Courses', path: '/trainer/courses', icon: 'book' },
      { label: 'Assignments', path: '/trainer/assignments', icon: 'file' },
      { label: 'Submissions', path: '/trainer/submissions', icon: 'check' },
      { label: 'Assessments', path: '/trainer/assessments', icon: 'chart' },
      { label: 'Trainees', path: '/trainer/trainees', icon: 'users' },
      { label: 'Notifications', path: '/trainer/notifications', icon: 'bell' },
      { label: 'Profile', path: '/trainer/profile', icon: 'user' },
    ],
    mobileNav: [
      { label: 'Overview', path: '/trainer', icon: 'home' },
      { label: 'Courses', path: '/trainer/courses', icon: 'book' },
      { label: 'Assignments', path: '/trainer/assignments', icon: 'file' },
      { label: 'Review', path: '/trainer/submissions', icon: 'check' },
      { label: 'Notifications', path: '/trainer/notifications', icon: 'bell' },
      { label: 'Profile', path: '/trainer/profile', icon: 'user' },
    ],
  },
  trainee: {
    role: 'trainee',
    workspace: 'Trainee portal',
    eyebrow: 'Trainee workspace',
    userName: 'Learner',
    userRole: 'Trainee',
    initials: 'LN',
    basePath: '/trainee',
    nav: [
      {
        label: 'Dashboard',
        path: '/trainee',
        icon: 'home',
        headerTitle: 'My learning',
      },
      { label: 'Courses', path: '/trainee/courses', icon: 'book' },
      { label: 'Assignments', path: '/trainee/assignments', icon: 'file' },
      { label: 'Progress', path: '/trainee/progress', icon: 'chart' },
      { label: 'Results', path: '/trainee/results', icon: 'award' },
      { label: 'Certificates', path: '/trainee/certificates', icon: 'award' },
      { label: 'Notifications', path: '/trainee/notifications', icon: 'bell' },
      { label: 'Profile', path: '/trainee/profile', icon: 'user' },
    ],
    mobileNav: [
      { label: 'Home', path: '/trainee', icon: 'home' },
      { label: 'Courses', path: '/trainee/courses', icon: 'book' },
      { label: 'Assignments', path: '/trainee/assignments', icon: 'file' },
      { label: 'Results', path: '/trainee/results', icon: 'chart' },
      { label: 'Certificates', path: '/trainee/certificates', icon: 'award' },
      { label: 'Notifications', path: '/trainee/notifications', icon: 'bell' },
      { label: 'Profile', path: '/trainee/profile', icon: 'user' },
    ],
  },
};

export function getNavItem(role: Role, pathname: string): NavItem {
  const config = roles[role];
  const exact = config.nav.find((item) => item.path === pathname);
  if (exact) return exact;

  // Nested screens (for example a course's materials) inherit the header
  // title of the section they belong to.
  const section = config.nav
    .filter(
      (item) =>
        item.path !== config.basePath && pathname.startsWith(`${item.path}/`),
    )
    .sort((a, b) => b.path.length - a.path.length)[0];

  return section ?? config.nav[0];
}
