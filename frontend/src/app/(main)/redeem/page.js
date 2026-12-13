import React from "react";
import RedeemContainer from "@/components/Redeem/RedeemContainer";
import { get_with_token } from "@/lib/action";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "রিডিম সেন্টার (XP Redeem) | Quizard",
  description: "XP খরচ করে অতিরিক্ত টুর্নামেন্ট রাউন্ড নিন এবং মিসড স্ট্রিক পুনরুদ্ধার করুন।",
  robots: { index: false, follow: false },
};

export default async function RedeemPage() {
  const response = await get_with_token("api/xp/catalog?portal=15");
  const initialCatalog = response?.error ? null : response;

  return <RedeemContainer initialCatalog={initialCatalog} />;
}
