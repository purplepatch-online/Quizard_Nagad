import TournamentDetailPage from '@/components/TournamentDetailPage/TournamentDetailPage';

export const metadata = {
  title: 'ইসলামিক কুইজ চ্যালেঞ্জ (Islamic Quiz Challenge) | Quizard',
  description: 'ইসলামিক কুইজ খেলে দৈনিক ও সাপ্তাহিক আকর্ষণীয় পুরস্কার জিতে নিন। ইসলামিক জ্ঞানচর্চায় অংশ নিন কুইজার্ডে।',
};

export default function IslamicQuizPage() {
  return <TournamentDetailPage eventId={34} />;
}

