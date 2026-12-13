import React from "react";
import PrivacyPolicy from "@/components/PrivacyPolicy/PrivacyPolicy";
import {getCampaignLegal} from "@/lib/campaignAction";
import MarkdownInstructions from "@/components/Common/MarkdownInstructions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "গোপনীয়তা নীতি (Privacy Policy) | Quizard",
  description: "কুইজার্ড প্ল্যাটফর্মের গোপনীয়তা নীতি ও তথ্যের সুরক্ষা নির্দেশিকা। Quizard Privacy Policy.",
};

export default async function PrivacyPolicyPage() {
 const document=await getCampaignLegal("privacy-policy");
 return document.error?<PrivacyPolicy/>:<article className="m-4 space-y-5 rounded-3xl border border-slate-200 bg-white p-5"><h1 className="text-xl font-bold text-violet-900">{document.title}</h1><MarkdownInstructions content={document.markdown}/></article>;
}

