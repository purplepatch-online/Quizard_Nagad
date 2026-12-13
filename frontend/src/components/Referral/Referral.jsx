"use client";
import ReferralShare from './ReferralShare';
import ReferralHistory from '@/components/Profile/ReferralHistory/ReferralHistory';
export default function Referral() {
  return <div className="pb-24 bg-[#f5f3fa]"><ReferralShare /><ReferralHistory /></div>;
}
