import Subscription from "@/components/Subscription/Subscription";
import { getPaymentHistory } from "@/lib/profile";
import { getRules } from "@/lib/quiz";

export const metadata = {
  title: 'সাবস্ক্রিপশন ও পেমেন্ট হিস্ট্রি (Subscription) | Quizard',
  description: 'আপনার কুইজার্ড সাবস্ক্রিপশন স্ট্যাটাস এবং পেমেন্ট হিস্ট্রি দেখুন। Quizard Subscription Management.',
};

export const dynamic = "force-dynamic";

export default async function SubscriptionPage() {
  const paymentHistory = await getPaymentHistory();
  const rules = await getRules(15, true);
  return <Subscription initialPaymentHistory={paymentHistory} initialRules={rules} />;
}
