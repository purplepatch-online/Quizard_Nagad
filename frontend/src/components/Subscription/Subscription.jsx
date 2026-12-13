'use client';
import React, { useContext, useEffect } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import SubscriptionStatus from './SubscriptionStatus/SubscriptionStatus'
import { dataContext } from '../../context/DataContext.js'
import PaymentHistory from './PaymentHistory/PaymentHistory'
import activityLogSubmission from '../../helper/activitylog'
import { logEvent } from '../../helper/gaEvent'

const Subscription = ({ initialPaymentHistory = [], initialRules = [] }) => {
  const { playerData, setShowLoginModal, quizClickHandlerInLogin } = useContext(dataContext);
  useEffect(() => {
    activityLogSubmission("subscription");
    logEvent("view_subscription");
  }, []);

  return (
    <Tabs defaultValue="subscription" className="flex flex-col gap-5 bg-slate-50 px-4 pb-24 pt-5">
      <TabsList className="flex h-auto w-full rounded-2xl border border-slate-200 bg-slate-100 p-1 text-slate-500">
        <TabsTrigger value="subscription" className="w-1/2 font-[family-name:var(--font-noto-bengali),sans-serif] data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-[0_4px_14px_rgba(124,58,237,0.3)]">সাবস্ক্রিপশন</TabsTrigger>
        <TabsTrigger value="payment" className="w-1/2 font-[family-name:var(--font-noto-bengali),sans-serif] data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-[0_4px_14px_rgba(124,58,237,0.3)]">পেমেন্ট হিস্টোরি</TabsTrigger>
      </TabsList>
      <TabsContent value="subscription" className="mt-0"><SubscriptionStatus rules={initialRules} setShowLoginModal={setShowLoginModal} isSubscribe={playerData?.isSubscribe} isSubscribeTournament={playerData?.isSubscribeTournament} isSubscribeBcs={playerData?.isSubscribeBcs} isSubscribeSports={playerData?.isSubscribeSports} quizClickHandler={quizClickHandlerInLogin} /></TabsContent>
      <TabsContent value="payment" className="mt-0"><PaymentHistory initialPaymentHistory={initialPaymentHistory} /></TabsContent>
    </Tabs>
  )
}

export default Subscription
