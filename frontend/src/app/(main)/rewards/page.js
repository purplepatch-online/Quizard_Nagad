import RewardsModal from "@/components/Modal/RewardsModal/RewardsModal";

export const dynamic = "force-static";
export const revalidate = 86400;

export const metadata = {
  title: "পুরস্কারের তালিকা (Rewards & Prizes) | Quizard",
  description: "কুইজার্ড কুইজ খেলার পুরস্কার এবং প্রাইজ পুলের বিস্তারিত তালিকা। Quizard Prizes and Rewards.",
};

export default function RewardsPage() {
  return <RewardsModal />;
}

