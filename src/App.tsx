import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireRole } from './components/auth/RequireRole';
import { AppShell } from './components/layout/AppShell';
import { ComponentGallery } from './dev/ComponentGallery';
import { InstallPrompt } from './components/pwa/InstallPrompt';
import { AuthProvider } from './lib/authContext';
import { roles } from './lib/navigation';
import type { Role } from './lib/navigation';

import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminCourses } from './pages/admin/AdminCourses';
import { AdminReports } from './pages/admin/AdminReportsV2';
import { AdminCertificates } from './pages/admin/AdminCertificates';
import { AdminSettings } from './pages/admin/AdminSettings';
import { AdminNotifications } from './pages/admin/AdminNotifications';
import { AdminProfile } from './pages/admin/AdminProfile';
import { TrainerDashboard } from './pages/trainer/TrainerDashboard';
import { TraineeDashboard } from './pages/trainee/TraineeDashboard';
import { CourseResults } from './pages/trainee/CourseResults';
import { TraineeCourses } from './pages/trainee/TraineeCourses';
import { TraineeAssignments } from './pages/trainee/TraineeAssignments';
import { TraineeAssignmentDetail } from './pages/trainee/TraineeAssignmentDetail';
import { TraineeResults } from './pages/trainee/TraineeResults';
import { TraineeProgress } from './pages/trainee/TraineeProgress';
import { TraineeProfile } from './pages/trainee/TraineeProfile';
import { TraineeCertificates } from './pages/trainee/TraineeCertificates';
import { TraineeNotifications } from './pages/trainee/TraineeNotifications';
import { VerifyCertificatePage } from './pages/public/VerifyCertificatePage';
import { ModuleView } from './pages/trainee/ModuleView';
import { ModuleQuiz } from './pages/trainee/ModuleQuiz';
import { FinalQuiz } from './pages/trainee/FinalQuiz';
import { CreateQuiz } from './pages/trainer/CreateQuiz';
import { QuizResults } from './pages/trainer/QuizResults';
import { TrainerCourses } from './pages/trainer/TrainerCourses';
import { TrainerAssessments } from './pages/trainer/TrainerAssessments';
import { TrainerAssignments } from './pages/trainer/TrainerAssignments';
import { AssignmentEditor } from './pages/trainer/AssignmentEditor';
import { TrainerSubmissions } from './pages/trainer/TrainerSubmissions';
import { TrainerSubmissionDetail } from './pages/trainer/TrainerSubmissionDetail';
import { TrainerTrainees } from './pages/trainer/TrainerTrainees';
import { TrainerProfile } from './pages/trainer/TrainerProfile';
import { TrainerNotifications } from './pages/trainer/TrainerNotifications';
import { CourseEditor } from './pages/shared/CourseEditor';
import { CheckEmailPage } from './pages/auth/CheckEmailPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { SetNewPasswordPage } from './pages/auth/SetNewPasswordPage';
import { SignInPage } from './pages/auth/SignInPage';
import type { ReactElement } from 'react';

const pageOverrides: Partial<Record<Role, Record<string, ReactElement>>> = {
  admin: {
    '/admin/users': <AdminUsers />,
    '/admin/courses': <AdminCourses />,
    '/admin/certificates': <AdminCertificates />,
    '/admin/reports': <AdminReports />,
    '/admin/settings': <AdminSettings />,
    '/admin/notifications': <AdminNotifications />,
    '/admin/profile': <AdminProfile />,
  },
  trainer: {
    '/trainer/courses': <TrainerCourses />,
    '/trainer/assignments': <TrainerAssignments />,
    '/trainer/submissions': <TrainerSubmissions />,
    '/trainer/assessments': <TrainerAssessments />,
    '/trainer/trainees': <TrainerTrainees />,
    '/trainer/profile': <TrainerProfile />,
    '/trainer/notifications': <TrainerNotifications />,
  },
  trainee: {
    '/trainee/courses': <TraineeCourses />,
    '/trainee/assignments': <TraineeAssignments />,
    '/trainee/results': <TraineeResults />,
    '/trainee/progress': <TraineeProgress />,
    '/trainee/profile': <TraineeProfile />,
    '/trainee/certificates': <TraineeCertificates />,
    '/trainee/notifications': <TraineeNotifications />,
  },
};

function dashboardFor(role: Role) {
  switch (role) {
    case 'admin':
      return <AdminDashboard />;
    case 'trainer':
      return <TrainerDashboard />;
    case 'trainee':
      return <TraineeDashboard />;
  }
}

function CourseRedirect() {
  return <Navigate to="/trainee/courses" replace />;
}

function roleRoutes(role: Role) {
  const config = roles[role];

  return (    <Route
      key={role}
      path={config.basePath}
      element={
        <RequireRole role={role}>
          <AppShell role={role} />
        </RequireRole>
      }
    >
      {config.nav.map((item) => {
        const isIndex = item.path === config.basePath;

        return (
          <Route
            key={item.path}
            {...(isIndex
              ? { index: true }
              : { path: item.path.slice(config.basePath.length + 1) })}
            element={
              isIndex ? (
                dashboardFor(role)
              ) : (
                pageOverrides[role]?.[item.path] ?? dashboardFor(role)
              )
            }
          />
        );
      })}
      {role === 'trainee' && (
        <>
          <Route path="courses/:courseId/materials" element={<CourseRedirect />} />
          <Route path="courses/:courseId/quiz" element={<CourseRedirect />} />
          <Route path="courses/:courseId/results" element={<CourseResults />} />
          <Route path="courses/:courseId/modules/:moduleId" element={<ModuleView />} />
          <Route path="courses/:courseId/modules/:moduleId/quiz" element={<ModuleQuiz />} />
          <Route path="courses/:courseId/final-quiz" element={<FinalQuiz />} />
          <Route path="assignments/:assignmentId" element={<TraineeAssignmentDetail />} />
        </>
      )}
      {role === 'admin' && (
        <Route path="courses/:courseId" element={<CourseEditor role="admin" />} />
      )}
      {role === 'trainer' && (
        <>
          <Route path="courses/:courseId" element={<CourseEditor role="trainer" />} />
          <Route path="assessments/create" element={<CreateQuiz />} />
          <Route path="assessments/:quizId/results" element={<QuizResults />} />
          <Route path="assignments/create" element={<AssignmentEditor />} />
          <Route path="assignments/:assignmentId/edit" element={<AssignmentEditor />} />
          <Route path="submissions/:submissionId" element={<TrainerSubmissionDetail />} />
        </>
      )}
    </Route>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/auth/sign-in" replace />} />
          <Route path="/auth" element={<Navigate to="/auth/sign-in" replace />} />
          <Route path="/auth/sign-in" element={<SignInPage />} />
          <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/auth/check-email" element={<CheckEmailPage />} />
          <Route path="/auth/set-new-password" element={<SetNewPasswordPage />} />
          <Route path="/verify" element={<VerifyCertificatePage />} />
          <Route path="/verify/:certificateCode" element={<VerifyCertificatePage />} />
          {import.meta.env.DEV && (
            <Route path="/design" element={<ComponentGallery />} />
          )}
          {roleRoutes('admin')}
          {roleRoutes('trainer')}
          {roleRoutes('trainee')}
          <Route path="*" element={<Navigate to="/auth/sign-in" replace />} />
        </Routes>
        <InstallPrompt />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

