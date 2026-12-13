import TournamentDetailPage from '@/components/TournamentDetailPage/TournamentDetailPage';

export const metadata = {
  title: 'ব্রেইন পাওয়ার কুইজ (Brain Power Quiz) | Quizard',
  description: 'বুদ্ধিমত্তা ও সাধারণ জ্ঞানের চ্যালেঞ্জ নিন ব্রেইন পাওয়ার কুইজে এবং জিতে নিন আকর্ষণীয় পুরস্কার।',
};

export default function BrainPowerQuizPage() {
  return <TournamentDetailPage eventId={149} />;
}

