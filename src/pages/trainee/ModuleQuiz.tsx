import { useParams } from 'react-router-dom';
import { Card } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { QuizRunner } from '../../components/trainee/QuizRunner';

export function ModuleQuiz() {
  const { courseId, moduleId } = useParams<{
    courseId: string;
    moduleId: string;
  }>();

  if (!courseId || !moduleId) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title="Quiz"
          mobileTitle="Quiz"
          description="Quiz unavailable"
          mobileDescription="Module quiz"
        />
        <Card className="p-6">
          <p className="text-body-m text-muted">
            This quiz link is missing its course or module.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <QuizRunner
      courseId={courseId}
      moduleId={moduleId}
      quizType="module"
    />
  );
}
