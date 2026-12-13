import React, { Suspense } from "react";
import OpeningLoader from "@/components/OpeningLoader/OpeningLoader";
import QuizPageClient from "@/components/Quiz/QuizPageClient";

export const metadata = {
  title: "কুইজ খেলুন (Play Quiz) | Quizard",
  description: "দৈনিক কুইজ খেলুন এবং সাধারণ জ্ঞানের দক্ষতা বাড়িয়ে জিতে নিন আকর্ষণীয় পুরস্কার। Quizard Online Quiz.",
};

export default function NextQuizPage() {
  return (
    <Suspense fallback={<OpeningLoader />}>
      <QuizPageClient />
    </Suspense>
  );
}

