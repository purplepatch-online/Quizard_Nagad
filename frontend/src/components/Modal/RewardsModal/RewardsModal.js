'use client';
import useEventCatalog from '@/hooks/useEventCatalog';
import RuleInformation from '@/components/Common/RuleInformation';
import ReferralPolicyTerms from '@/components/Referral/ReferralPolicyTerms';
import React, { useContext, useEffect } from 'react'
import { Modal } from '@/components/ui/dialog';
import { Accordion } from '@/components/ui/accordion';
import { dataContext } from '../../../context/DataContext.js';
import activityLogSubmission from '../../../helper/activitylog';
import analyticEvent from '../../../helper/gaEvent';
import { pushCleverTapEvent } from '../../../helper/clevertapFunction';
import rewardsIcon from './rewards.png';

const RewardsModal = ({ showRewardsModal, setShowRewardsModal }) => {
  const { activeEvents }=useEventCatalog();
  const { playerData } = useContext(dataContext);

  function hideModalOperation() {
    setShowRewardsModal(false)
  }

  useEffect(() => {
    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("rewards", msisdn);
    analyticEvent('rewards', 'rewards-view')
    // pushCleverTapEvent('CheckIn-Prize');
  }, [])

  return (
    <>
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-indigo-50/30 to-slate-100 px-4 pb-24 pt-7 font-ador text-slate-800 sm:px-6">
        <div className="mx-auto max-w-2xl">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <img
            src={rewardsIcon.src || rewardsIcon.default?.src || rewardsIcon.default || rewardsIcon}
            className="h-16 w-16 rounded-[22px] object-contain shadow-[0_10px_22px_rgba(124,58,237,0.2)]"
            alt="medal"
          />
          <h1 className="text-2xl font-black tracking-tight text-slate-900">প্রাইজের তালিকা</h1>
          <p className="max-w-md text-center text-sm leading-6 text-slate-500">কুইজ খেলুন, স্কোর করুন এবং আপনার প্রাপ্য পুরস্কার সম্পর্কে জেনে নিন।</p>
        </div>
        <div className="mt-6 rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-5 text-sm leading-7 text-slate-700 shadow-[0_10px_24px_rgba(245,158,11,0.08)] sm:p-6">
          <div className="mb-3 flex items-center gap-2 text-base font-extrabold text-amber-900">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-100 text-lg">💡</span>
            বিশেষ দ্রষ্টব্য
          </div>
          <p>একটি নির্দিষ্ট Nagad নম্বর দিয়েই Quizard-এর উপলব্ধ কুইজগুলোতে সাবস্ক্রিপশন করতে পারবেন।</p>
          <p className="font-bold text-slate-900">{activeEvents.map(event=>event.name).join(' · ')}</p>
          <p>ওই Nagad নম্বরের সাবস্ক্রিপশনগুলো থেকে প্রতি সেগমেন্টে শুধু একটি নম্বরই উইনার হিসেবে নির্বাচিত হবে।</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-amber-500">
            <li>টুর্নামেন্ট শেষে মোট স্কোর ও সময় অনুযায়ী প্রাইজ দেওয়া হবে।</li>
            <li>মেগা উইনার হতে নিয়মিত সাপ্তাহিক রিনিউ, অংশগ্রহণ এবং টপ স্কোর প্রয়োজন।</li>
          </ul>
        </div>
        <Accordion className="mt-5 flex flex-col gap-3">
          {activeEvents.map(event=><Accordion.Item key={event.id} eventKey={`event-${event.id}`} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"><Accordion.Header className="w-full px-5 py-4 text-left text-sm font-bold text-slate-900">{event.name} পুরস্কার</Accordion.Header><Accordion.Body className="border-t border-slate-100 px-5 py-4"><RuleInformation rule={event} /></Accordion.Body></Accordion.Item>)}

          <Accordion.Item eventKey="8" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_5px_16px_rgba(15,23,42,0.05)]">
            <Accordion.Header className="w-full px-5 py-4 text-left text-sm font-bold text-slate-900 transition hover:bg-indigo-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">২০% ক্যাশব্যাক প্রাইজ</Accordion.Header>
            <Accordion.Body className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 text-sm leading-7 text-slate-600 [&_b]:font-extrabold [&_b]:text-slate-900">
              ইসলামিক কুইজ চ্যালেঞ্জ, স্পোর্টস কুইজ অ্যারেনা, মাইন্ড মাস্টার্স কুইজ এবং কুইজ টুর্নামেন্ট বান্ডেল প্যাকেজে একসাথে সাবস্ক্রাইব করলে আপনি ২০% ক্যাশব্যাক পাবেন।
              <br />
              প্রতি ইউজার এই ক্যাশব্যাক অফারটি শুধুমাত্র একবার উপভোগ করতে পারবেন।
              <br />
              <br />
              ***প্রতি সপ্তাহের রবিবার প্রাইজ দেয়া হয়ে থাকে।
            </Accordion.Body>
          </Accordion.Item>

          <Accordion.Item eventKey="5" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_5px_16px_rgba(15,23,42,0.05)]">
            <Accordion.Header className="w-full px-5 py-4 text-left text-sm font-bold text-slate-900 transition hover:bg-indigo-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">রেফারেল নীতি ও সুবিধা</Accordion.Header>
            <Accordion.Body className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 text-sm leading-7 text-slate-600 [&_b]:font-extrabold [&_b]:text-slate-900">
              <ReferralPolicyTerms />
            </Accordion.Body>
          </Accordion.Item>

        </Accordion>
        </div>
      </div>
    </>
  )
}

export default RewardsModal
