import TournamentDetailPage from '@/components/TournamentDetailPage/TournamentDetailPage';

export const metadata = {
  title: 'ঈদ মেগা টুর্নামেন্ট (Eid Mega Tournament) | Quizard',
  description: 'ঈদ মেগা কুইজ টুর্নামেন্টে অংশ নিন এবং জিতে নিন স্মার্টফোন সহ মেগা প্রাইজ ও ক্যাশ রিওয়ার্ড!',
};

export default function EidTournamentPage() {
  return <TournamentDetailPage eventId={150} />;
}

