import { fetchReferralSummary } from './referralService';

export const fetchReferralHistory = async (token) => {
  if (!token) return { total_referral_amount: 0, data: [] };
  const summary = await fetchReferralSummary(token);
  return {
    total_referral_amount: summary.totalCommissionEarnedTk,
    data: summary.referrals.map(item => ({
      ...item,
      msisdn: item.msisdn || '',
      referral_amount: item.referralAmount,
      payment_status: item.paymentStatus,
      created_at: item.createdAt,
    })),
  };
};
