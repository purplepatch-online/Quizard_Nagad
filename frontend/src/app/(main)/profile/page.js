import React from "react";
import Profile from "../../../components/Profile/Profile";
import { getProfile } from '../../../lib/profile';
import { getRules } from '../../../lib/quiz';

export const dynamic = "force-dynamic";

export const metadata = {
  title: "প্রোফাইল | Quizard",
  description: "User profile, rating trajectory, achievements, and leaderboard stats",
};

export default async function ProfilePage() {
  const [profile, rules] = await Promise.all([getProfile(), getRules(15, true)]);
  const rating = Number(profile?.user_rating ?? profile?.rating ?? 0);
  const initialExtraData = {
    AverageQuizScore: rating,
    PeakRating: Number(profile?.hightest ?? rating),
    latestRating: rating,
  };
  return (
    <Profile
      initialProfile={profile}
      initialExtraData={initialExtraData}
      initialRules={rules}
    />
  );
}
