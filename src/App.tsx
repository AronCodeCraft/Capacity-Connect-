import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireRole } from './components/auth/RequireRole';
import { AppShell } from './components/layout/AppShell';
import { ComponentGallery } from './dev/ComponentGallery';
import { roles } from './lib/navigation';
import type { Role } from './lib/navigation';
import { PagePlaceholder } from './pages/PagePlaceholder';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { TrainerDashboard } from './pages/trainer/TrainerDashboard';
import { TraineeDashboard } from './pages/trainee/TraineeDashboard';
import { CourseMaterials } from './pages/trainee/CourseMaterials';
import { QuizSession } from './pages/trainee/QuizSession';
import { CreateQuiz } from './pages/trainer/CreateQuiz';
import { QuizResults } from './pages/trainer/QuizResults';
import { CheckEmailPage } from './pages/auth/CheckEmailPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { SetNewPasswordPage } from './pages/auth/SetNewPasswordPage';
import { SignInPage } from './pages/auth/SignInPage';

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

function roleRoutes(role: Role) {
  const config = roles[role];

  return (
    <Route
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
                <PagePlaceholder
                  role={role}
                  title={item.headerTitle ?? item.label}
                />
              )
            }
          />
        );
      })}
      {role === 'trainee' && (
        <>
          <Route path="courses/:courseId/materials" element={<CourseMaterials />} />
          <Route path="courses/:courseId/quiz" element={<QuizSession />} />
          <Route
            path="courses/:courseId/results"
            element={<PagePlaceholder role="trainee" title="Results" />}
          />
        </>
      )}
      {role === 'trainer' && (
        <>
          <Route path="assessments/create" element={<CreateQuiz />} />
          <Route path="assessments/:quizId/results" element={<QuizResults />} />
        </>
      )}
    </Route>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/auth/sign-in" replace />} />
        <Route path="/auth" element={<Navigate to="/auth/sign-in" replace />} />
        <Route path="/auth/sign-in" element={<SignInPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/check-email" element={<CheckEmailPage />} />
        <Route path="/auth/set-new-password" element={<SetNewPasswordPage />} />
        <Route path="/design" element={<ComponentGallery />} />
        {roleRoutes('admin')}
        {roleRoutes('trainer')}
        {roleRoutes('trainee')}
        <Route path="*" element={<Navigate to="/auth/sign-in" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
