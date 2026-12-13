import { useParams } from 'react-router-dom';
import { Card } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { QuizRunner } from '../../components/trainee/QuizRunner';

export function FinalQuiz() {
  const { courseId } = useParams<{ courseId: string }>();

  if (!courseId) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title="Final Assessment"
          mobileTitle="Final Assessment"
          description="Assessment unavailable"
          mobileDescription="Course final quiz"
        />
        <Card className="p-6">
          <p className="text-body-m text-muted">
            This assessment link is missing its course.
          </p>
        </Card>
      </div>
    );
  }

  return <QuizRunner courseId={courseId} quizType="final" />;
}
