import { getQuizAnswerReview } from '../../../../../../lib/quiz';
import QuizAnswerReviewPage from '../../../../../../components/Profile/PlayingHistoryPage/QuizAnswerReviewPage';

export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { attemptId } = await params;
  const review = await getQuizAnswerReview(attemptId, 15);
  return <QuizAnswerReviewPage data={review} />;
}
