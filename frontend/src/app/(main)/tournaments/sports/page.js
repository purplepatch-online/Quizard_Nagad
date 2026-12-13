import TournamentDetailPage from '@/components/TournamentDetailPage/TournamentDetailPage';

export const metadata = {
  title: 'স্পোর্টস কুইজ অ্যারেনা (Sports Quiz Arena) | Quizard',
  description: 'খেলাধুলার সাধারণ জ্ঞান নিয়ে স্পোর্টস কুইজ অ্যারেনায় অংশ নিন ও পুরস্কার জিতুন Quizard এ।',
};

export default function SportsQuizPage() {
  return <TournamentDetailPage eventId={75} />;
}

