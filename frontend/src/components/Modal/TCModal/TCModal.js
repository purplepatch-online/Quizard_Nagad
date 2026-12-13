'use client';

import useEventCatalog from '@/hooks/useEventCatalog';
import RuleInformation from '@/components/Common/RuleInformation';
import React, { useContext, useEffect } from 'react'
import { Modal } from '@/components/ui/dialog';
import { Accordion } from '@/components/ui/accordion';
import { dataContext } from '../../../context/DataContext.js';
import activityLogSubmission from '../../../helper/activitylog';
import analyticEvent from '../../../helper/gaEvent';
import { pushCleverTapEvent } from '../../../helper/clevertapFunction';
import { FaPhone, FaFacebook, FaGlobe } from 'react-icons/fa';
import termsImage from './tc.png';
import ReferralPolicyTerms from '@/components/Referral/ReferralPolicyTerms';

const accordionItemClass = 'overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_14px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_8px_20px_rgba(79,70,229,0.08)]';
const accordionTriggerClass = 'w-full px-4 py-4 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-indigo-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 sm:px-5';
const accordionBodyClass = 'border-t border-slate-100 bg-slate-50/60 px-4 pb-5 pt-4 text-sm leading-7 text-slate-600 sm:px-5';

const TCModal = ({ showTCModal, setShowTCModal, onUnsubscribe }) => {
  const { activeEvents }=useEventCatalog();
  const { token, setToken, playerData, setPlayerData, setShowRefundModal } = useContext(dataContext);

  function hideModalOperation() {
    setShowTCModal(false)
  }

  useEffect(() => {
    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("termsConditions", msisdn);
    analyticEvent('termsConditions', 'termsConditions-view')
    // pushCleverTapEvent('CheckIn-TC');
  }, [])

  return (
    <>
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-indigo-50/30 to-slate-100 pb-24">
        <div className="border-b border-indigo-100/80 bg-white px-5 pb-6 pt-7 text-slate-900 shadow-[0_4px_18px_rgba(79,70,229,0.06)] sm:px-7 sm:pt-8">
          <div className="mx-auto max-w-4xl lg:max-w-5xl xl:max-w-6xl">
            <div className="mb-3 flex items-center gap-3">
            <img
              src={termsImage.src || termsImage.default?.src || termsImage.default || termsImage}
              className="h-10 w-10 rounded-2xl object-contain shadow-[0_4px_10px_rgba(79,70,229,0.2)]"
              alt="terms"
            />
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">নিয়ম ও শর্তাবলী</span>
              <span className="text-xs font-medium text-indigo-500">খেলা শুরুর আগে জেনে নিন</span>
            </div>
            </div>
          <p className="text-sm leading-7 text-slate-600 sm:text-[15px]">
            QUIZARD কুইজ গেমে আপনাকে স্বাগতম ! QUIZARD এ কুইজ খেলে দৈনিক, সাপ্তাহিক, টুর্নামেন্ট ভিত্তিক আকর্ষণীয় পুরস্কার জিতে নিন । পাশাপাশি নিজের সাধারণ জ্ঞান ভিত্তিক দক্ষতা ও যাচাই করে ফেলুন । খেলা শুরু করার আগে, অনুগ্রহ করে আপনি নিচের নিয়ম ও শর্তাবলী মনোযোগ সহকারে পড়ুন এবং বুঝুন । এই কুইজ খেলায় অংশগ্রহণ করে, আপনি নিম্নলিখিত শর্তাবলী মেনে চলতে সম্মত হোন।
          </p>
          </div>
        </div>

        <div className="px-4 py-6 sm:px-6 sm:py-8">
          <Accordion className="mx-auto flex w-full max-w-4xl lg:max-w-5xl xl:max-w-6xl flex-col gap-3 border-0 bg-transparent">
            <Accordion.Item eventKey="0" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>খেলার যোগ্যতা</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                বাংলাদেশের নাগরিকেরা QUIZARD কুইজে অংশ নিতে পারবেন। তবে প্রতারণা, বাইরের সাহায্য নেওয়া বা কুইজ প্ল্যাটফর্মে কারসাজির চেষ্টা করলে অংশগ্রহণ বাতিল হবে এবং কোনো পুরস্কার পাওয়া যাবে না। আয়োজক প্রতিষ্ঠানের কর্মী ও তাঁদের পরিবারের সদস্যরা এই প্রতিযোগিতায় অংশ নিতে পারবেন না।
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="1" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>লিংক</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <a href="https://www.quizard.live/" target="_blank" rel="noopener noreferrer">https://www.quizard.live/</a>
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="2" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>কীভাবে যোগদান করবেন</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>সাবস্ক্রিপশন পৃষ্ঠায় প্রতিটি কুইজের বর্তমান মূল্য ও মেয়াদ দেখুন। নগদ পেমেন্টের মাধ্যমে সাবস্ক্রিপশন সম্পন্ন করা যাবে।</Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="3" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>কুইজ খেলার নিয়ম</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <ul>
                  <li>QUIZARD কুইজ গেমটিতে ইসলামিক কুইজ চ্যালেঞ্জ, স্পোর্টস কুইজ অ্যারেনা, মাইন্ড মাস্টার্স কুইজ, কুইজ টুর্নামেন্ট সহ একাধিক টুর্নামেন্ট কুইজ এর পাশাপাশি ক্যাটাগরি কুইজের একাধিক সেগমেন্টে কুইজ খেলার সুযোগ থাকবে ।</li>
                  <li>প্রতিটি ইভেন্টে প্রশ্নসংখ্যা, দৈনিক রাউন্ড, সময় ও পাসিং স্কোর আলাদা হতে পারে; সংশ্লিষ্ট ইভেন্টের নিয়মে প্রদর্শিত মান প্রযোজ্য।</li>
                  <li>সঠিক উত্তরে কুইজ স্কোরের পয়েন্ট যোগ হয়। XP আলাদা এবং XP নীতিমালা অনুযায়ী হিসাব হয়।</li>
                  <li>উত্তর নির্ধারিত সময়ের মধ্যে জমা দিতে হবে। ফলাফল সার্ভার যাচাই করে; সন্দেহজনক বা অসম্পূর্ণ রাউন্ড XP বা প্রতিযোগিতার ফলের জন্য গণ্য নাও হতে পারে।</li>
                  <li>উইনার হওয়ার ন্যূনতম স্কোর, রাউন্ড বাছাই এবং পুরস্কারের নিয়ম ইভেন্টভেদে আলাদা; ইভেন্টের নিজস্ব নিয়ম দেখুন।</li>
                </ul>
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="weekly-winner-strategy" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>সাপ্তাহিক বিজয়ী নির্বাচনের নিয়ম ও কনসিস্টেন্সি মডেল</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <div className="space-y-6">
                  <p className="text-slate-700">
                    সাপ্তাহিক প্রতিযোগিতায় অংশগ্রহণকারীদের মধ্যে নিরপেক্ষ ও মেধাভিত্তিক বিজয়ী নির্বাচনের জন্য কুইজার্ডের বিশেষ <strong>ধারাবাহিকতা মূল্যায়ন মডেল (Consistency Model)</strong> প্রয়োগ করা হয়। এটি নিশ্চিত করে যে বিজয়ী নির্ধারণে কেবল ১ দিনের আকস্মিক স্কোর নয়, বরং পুরো সপ্তাহজুড়ে ধারাবাহিক দক্ষতা ও মেধা মূল্যায়িত হয়।
                  </p>

                  {/* Benchmark Targets */}
                  <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">১. প্রতিযোগিতার প্যারামিটার</h4>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-indigo-100/80 bg-white p-3 text-center dark:border-slate-700 dark:bg-slate-800">
                        <span className="block text-[11px] font-medium text-slate-500">ম্যাক্স স্কোর / রাউন্ড</span>
                        <span className="text-base font-extrabold text-slate-900 dark:text-slate-100">৬০ পয়েন্ট</span>
                      </div>
                      <div className="rounded-xl border border-indigo-100/80 bg-white p-3 text-center dark:border-slate-700 dark:bg-slate-800">
                        <span className="block text-[11px] font-medium text-slate-500">ম্যাক্স সময় / রাউন্ড</span>
                        <span className="text-base font-extrabold text-slate-900 dark:text-slate-100">১৮০ সেকেন্ড</span>
                      </div>
                      <div className="rounded-xl border border-indigo-100/80 bg-white p-3 text-center dark:border-slate-700 dark:bg-slate-800">
                        <span className="block text-[11px] font-medium text-slate-500">সাপ্তাহিক বিবেচনা</span>
                        <span className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">সেরা ৩ দিন (Up to 3 Days)</span>
                      </div>
                    </div>
                  </div>

                  {/* Eligibility */}
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">সময় ও খেলার যোগ্যতা</h4>
                    <ul className="mt-2 list-disc space-y-2 pl-5 text-slate-600 dark:text-slate-300">
                      <li><strong>সময় গণনা:</strong> বাংলাদেশ সময় (Asia/Dhaka) অনুযায়ী প্রতি বৃহস্পতিবার রাত ১২:০০ টা থেকে পরবর্তী বুধবার রাত ১১:৫৯ টা পর্যন্ত ১ সপ্তাহ গণনা করা হয়।</li>
                      <li><strong>সেরা পারফরম্যান্স:</strong> সাপ্তাহিক ফলাফলের জন্য সর্বোচ্চ ৩টি ভিন্ন দিনের সেরা রাউন্ডের স্কোর ও সময় গণনা করা হয়। ১ বা ২ দিন খেললেও তা সাপ্তাহিক ফলাফলে বিবেচিত হবে, এবং ৩ বা ততোধিক দিন খেললে সর্বোচ্চ ৩ দিনের সেরা পারফরম্যান্স গৃহীত হবে।</li>
                      <li><strong>সক্রিয় সাবস্ক্রিপশন:</strong> প্রতিটি নির্বাচিত খেলার দিনে বৈধ ও সফল সাবস্ক্রিপশন বা রিনিউয়াল পেমেন্ট থাকতে হবে (খেলার তারিখের পূর্ববর্তী ৭ দিনের মধ্যে Nagad পেমেন্টের Due Date)।</li>
                      <li><strong>যাচাইকরণ:</strong> পরীক্ষামূলক বা হোয়াইটলিস্টভুক্ত নম্বর বিজয়ী তালিকায় অন্তর্ভুক্ত হবে না। অসম্পূর্ণ বা অযোগ্য ঘোষণা করা রাউন্ড সাপ্তাহিক হিসাবে গণ্য হবে না।</li>
                    </ul>
                  </div>

                  {/* Step by Step Procedure */}
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">২. বিজয়ী নির্বাচনের পদ্ধতি (Step-by-Step Procedure)</h4>
                    <div className="mt-3 space-y-3">
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          ধাপ ১: প্রতিদিনের সেরা চেষ্টা বাছাই
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          একজন খেলোয়াড় দিনে একাধিক রাউন্ড খেললেও, প্রতি ক্যালেন্ডার দিনে তার সর্বোচ্চ স্কোর এবং সমান স্কোরে সর্বনিম্ন সমাপ্তি সময়ের সেরা রাউন্ডটি স্বয়ংক্রিয়ভাবে ওই দিনের রেকর্ড হিসেবে সংরক্ষিত হয়।
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          ধাপ ২: সপ্তাহের সেরা ৩ দিনের পারফরম্যান্স নির্বাচন
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          সপ্তাহ শেষে সংগৃহীত দৈনিক রেকর্ডগুলো থেকে স্কোরের ক্রমানুসারে সর্বোচ্চ এবং সমান স্কোরে কম সময়ের সেরা ৩টি দিন বাছাই করা হয় (কেউ ১ বা ২ দিন খেললেও তা বিবেচিত হবে, তবে সর্বোচ্চ ৩ দিন নেওয়া হয়)।
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          ধাপ ৩: ধারাবাহিকতা ও সমতা রক্ষা (Consistency Advantage)
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          প্রতিটি দিন সমান দক্ষতায় খেলা খেলোয়াড়দের ধারাবাহিকতা অগ্রাধিকার পায়। নির্বাচিত দিনগুলোর স্কোর ও সময়ের পারফরম্যান্স স্থিতিশীল থাকলে সম্পূর্ণ স্কোর অক্ষুণ্ণ থাকে। পারফরম্যান্সে অতিরিক্ত ওঠানামা বা অস্থিরতা থাকলে ধারাবাহিকতার সূক্ষ্ম সমন্বয় করা হয়, যাতে ভাগ্যের পরিবর্তে স্থিতিশীল মেধার মূল্যায়ন নিশ্চিত হয়।
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          ধাপ ৪: চূড়ান্ত কার্যকর স্কোর ও সময় নির্ধারণ
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          বাছাইকৃত দিনগুলোর সমন্বিত ফলাফলের ধারাবাহিকতা মূল্যায়নের পর প্রতিটি খেলোয়াড়ের চূড়ান্ত "কার্যকরী মোট স্কোর" এবং "কার্যকরী সময়" নির্ধারিত হয়, যার ভিত্তিতে সাপ্তাহিক লিডারবোর্ডে চূড়ান্ত র‍্যাঙ্কিং তৈরি হয়।
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Concrete Example: Player A vs Player B */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      ৩. বাস্তব উদাহরণ ও প্লেয়ার পারফরম্যান্স মূল্যায়ন (Player A vs Player B)
                    </h4>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      ধারাবাহিকতার প্রভাব সহজে বোঝার জন্য নিচে দুজন খেলোয়াড়ের বাস্তব তুলনা দেওয়া হলো:
                    </p>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 dark:border-emerald-900/30 dark:bg-emerald-950/20">
                        <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                          প্লেয়ার A (ধারাবাহিক অংশগ্রহণকারী)
                        </span>
                        <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <li>• মোট খেলার দিন: ৭ দিন</li>
                          <li>• দৈনিক সেরা রেকর্ড: প্রতিদিন হুবহু (৫০ স্কোর, ১২০ সে.)</li>
                          <li>• সেরা ৩ দিন: ৫০, ৫০, ৫০ (সময়: ১২০, ১২০, ১২০)</li>
                          <li>• ধারাবাহিকতার ধরন: সম্পূর্ণ স্থিতিশীল (কোনো ওঠানামা নেই)</li>
                          <li className="font-semibold text-emerald-700 dark:text-emerald-400">• কার্যকরী স্কোর: ১৫০.০০ | কার্যকরী সময়: ৩৬০.০০ সে.</li>
                        </ul>
                      </div>

                      <div className="rounded-xl border border-amber-100 bg-amber-50/40 p-3 dark:border-amber-900/30 dark:bg-amber-950/20">
                        <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                          প্লেয়ার B (অস্থির কিন্তু সম-গড় অংশগ্রহণকারী)
                        </span>
                        <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <li>• মোট খেলার দিন: ৩ দিন</li>
                          <li>• দৈনিক সেরা রেকর্ড: ৫৫ (১১০ সে.), ৫০ (১২০ সে.), ৪৫ (১৩০ সে.)</li>
                          <li>• মোট সাধারণ স্কোর: ১৫০ | মোট সময়: ৩৬০ সে.</li>
                          <li>• ধারাবাহিকতার ধরন: স্কোরে ও সময়ে ওঠানামা বিদ্যমান</li>
                          <li className="font-semibold text-rose-600 dark:text-rose-400">• কার্যকরী স্কোর: ১৪৫.৯২ | কার্যকরী সময়: ৩৬৮.১৬ সে.</li>
                        </ul>
                      </div>
                    </div>

                    {/* Comparison Table */}
                    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full min-w-[620px] text-left text-xs">
                        <thead className="bg-slate-50 font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <tr>
                            <th className="px-3.5 py-2.5">প্লেয়ার</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">৩ দিনের মোট স্কোর</th>
                            <th className="px-3 py-2.5 text-center whitespace-nowrap">ধারাবাহিকতা</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">কার্যকরী স্কোর</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">মোট সময় (সে.)</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">কার্যকরী সময়</th>
                            <th className="px-3.5 py-2.5 text-center whitespace-nowrap">লিডারবোর্ড স্থান</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          <tr className="bg-emerald-50/30 dark:bg-emerald-950/10">
                            <td className="px-3.5 py-2.5 font-bold text-slate-900 dark:text-slate-100">প্লেয়ার A</td>
                            <td className="px-3 py-2.5 text-right font-mono">১৫০</td>
                            <td className="px-3 py-2.5 text-center font-medium text-emerald-600">সম্পূর্ণ ধারাবাহিক</td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">১৫০.০০</td>
                            <td className="px-3 py-2.5 text-right font-mono">৩৬০</td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">৩৬০.০০ সে.</td>
                            <td className="px-3.5 py-2.5 text-center font-bold text-emerald-700 dark:text-emerald-400">🥇 ১ম স্থান</td>
                          </tr>
                          <tr className="hover:bg-slate-50/50">
                            <td className="px-3.5 py-2.5 font-bold text-slate-900 dark:text-slate-100">প্লেয়ার B</td>
                            <td className="px-3 py-2.5 text-right font-mono">১৫০</td>
                            <td className="px-3 py-2.5 text-center font-medium text-amber-600">ওঠানামা যুক্ত</td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-800 dark:text-slate-200">১৪৫.৯২</td>
                            <td className="px-3 py-2.5 text-right font-mono">৩৬০</td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-800 dark:text-slate-200">৩৬৮.১৬ সে.</td>
                            <td className="px-3.5 py-2.5 text-center font-bold text-slate-500">🥈 ২য় স্থান</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-5 text-indigo-950 dark:border-indigo-900/40 dark:bg-indigo-950/30 dark:text-indigo-200">
                      <strong>💡 সহজ সিদ্ধান্ত ও ফলাফল:</strong> উভয় প্লেয়ারের ৩ দিনের সমষ্টিগত সাধারণ স্কোর সমান (১৫০) এবং মোট সমাপ্তির সময় সমান (৩৬০ সেকেন্ড)। কিন্তু <strong>প্লেয়ার A</strong> প্রতিদিন ধারাবাহিক দক্ষতা বজায় রাখায় কোনো সমন্বয় কাটছাঁট ছাড়াই পূর্ণ কার্যকরী স্কোর (১৫০) ধরে রেখেছেন। পক্ষান্তরে, <strong>প্লেয়ার B</strong>-এর ফলাফলে ওঠানামা থাকায় ধারাবাহিকতার নিয়মে তার কার্যকরী স্কোরে সূক্ষ্ম সমন্বয় হয়েছে (১৪৫.৯২)। ফলে লিডারবোর্ডে প্লেয়ার A শীর্ষস্থান ধরে রেখেছেন।
                    </div>
                  </div>

                  {/* Ranking Priority */}
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">৪. লিডারবোর্ড র‍্যাংকিং ও টাই-ব্রেকিং নিয়ম</h4>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      কার্যকর স্কোর ও সময় দশমিকের পর ২ ঘর পর্যন্ত হিসাব করে নিচের অগ্রাধিকার ক্রমে স্থান নির্ধারণ করা হয়:
                    </p>
                    <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs text-slate-700 dark:text-slate-300">
                      <li><strong>বেশি কার্যকরী স্কোর:</strong> সর্বোচ্চ কার্যকরী মোট স্কোর (বা কার্যকরী গড় স্কোর)।</li>
                      <li><strong>কম কার্যকরী সময়:</strong> কার্যকরী স্কোর সমান হলে কম কার্যকরী সময় সম্পন্ন খেলোয়াড় অগ্রাধিকার পাবেন।</li>
                      <li><strong>বেশি দিন খেলা:</strong> স্কোর ও সময় দুটিই সমান হলে যে খেলোয়াড় ওই সপ্তাহে বেশি আলাদা দিনে অংশ নিয়েছেন তিনি এগিয়ে থাকবেন।</li>
                      <li><strong>রেজিস্ট্রেশন অগ্রাধিকার:</strong> এরপরও সমান থাকলে রেজিস্ট্রেশন ক্রম অনুযায়ী কম ইউজার আইডি (Earlier User ID) অগ্রাধিকার পাবে।</li>
                    </ol>
                  </div>

                  {/* Passing Score */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                    <p>
                      <strong>পাসিং স্কোরের শর্ত:</strong> সাপ্তাহিক পুরস্কারের যোগ্যতা অর্জনে খেলোয়াড়ের কার্যকরী গড় স্কোর অন্তত সংশ্লিষ্ট টুর্নামেন্টের পাসিং স্কোরের সমান বা বেশি হতে হবে। প্রতিটি দিনে আলাদাভাবে পাসিং স্কোরে পৌঁছানো বাধ্যতামূলক নয়; সেরা ৩ দিনের সমন্বিত ফলাফলের কার্যকরী গড় স্কোর পাস স্কোরে পৌঁছালেই খেলোয়াড় বিজয়ী হওয়ার জন্য বিবেচিত হবেন।
                    </p>
                  </div>
                </div>
              </Accordion.Body>
            </Accordion.Item>

            {activeEvents.map(event=><Accordion.Item key={event.id} eventKey={`event-${event.id}`} className={accordionItemClass}><Accordion.Header className={accordionTriggerClass}>{event.name} — নিয়ম ও পুরস্কার</Accordion.Header><Accordion.Body className={accordionBodyClass}><RuleInformation rule={event} /></Accordion.Body></Accordion.Item>)}

            <Accordion.Item eventKey="10" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>রেফার কোড ব্যাবহারের নিয়ম</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <ReferralPolicyTerms />
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="17" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>রেটিং গণনা ও পারফরম্যান্স ব্যান্ড</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <p>প্রতিটি কুইজ ইভেন্টের রেটিং আলাদাভাবে হিসাব হয়। প্রথম বৈধ রাউন্ডের আগে প্রাথমিক রেটিং ২০। প্রতি বৈধ রাউন্ডে স্কোর হলো সঠিক উত্তরের সংখ্যা (সর্বোচ্চ ৬০)। নতুন রেটিং = আগের রেটিং + round(০.৬ × (রাউন্ড স্কোর − আগের রেটিং)); ফল ০–৬০ সীমায় রাখা হয়। ব্যবহারকারীর সামগ্রিক প্রোফাইল রেটিং হলো সর্বশেষ খেলা কুইজ রাউন্ডের রেটিং (সর্বশেষ খেলা রাউন্ডের রেটিংই খেলোয়াড়ের কার্যকর রেটিং, পূর্বের সব ইভেন্টের সর্বোচ্চ রেটিং নয়)। খেলোয়াড়ের অর্জিত সর্বকালের সর্বোচ্চ রেটিংটি 'পিক রেটিং' (Peak Rating) হিসেবে সংরক্ষিত ও প্রদর্শিত হয়।</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>০–১৯: ব্রেইনি</li><li>২০–২৯: থিঙ্কার</li><li>৩০–৩৯: স্পেশালিস্ট</li>
                  <li>৪০–৪৯: এক্সপার্ট</li><li>৫০–৫৯: মাস্টার</li><li>৬০: গ্র্যান্ডমাস্টার</li>
                </ul>
                <p className="mt-2">রেটিং কোনো XP বা নগদ ব্যালেন্স নয়। প্রতিটি রাউন্ডের পর ফল যাচাই ও সংরক্ষণের সময়ে রেটিং আপডেট হতে পারে।</p>
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="18" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>XP, দৈনিক স্ট্রিক ও ১৫ দিনের পুরস্কার</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <ul className="list-disc space-y-2 pl-5">
                  <li>বৈধ কুইজ রাউন্ড শেষ করলে সংশ্লিষ্ট ইভেন্টের নিয়মে নির্ধারিত XP আপনার হিসাবে যোগ হবে। ইভেন্টভেদে রাউন্ডের XP-এর পরিমাণ আলাদা হতে পারে।</li>
                  <li>বাংলাদেশ সময় অনুযায়ী প্রতিদিনের প্রথম বৈধ রাউন্ডের জন্য অতিরিক্ত ৫ XP দৈনিক চেক-ইন বোনাস পাবেন। এই বোনাস দিনে একবারই প্রযোজ্য এবং রাউন্ডের XP-এর অতিরিক্ত।</li>
                  <li>বাংলাদেশি ক্যালেন্ডারের যে দিনে অন্তত একটি বৈধ রাউন্ড খেলবেন, সে দিনটি স্ট্রিকের দিন হিসেবে গণ্য হবে। এভাবে একটানা খেলা দিনের সংখ্যাই আপনার বর্তমান স্ট্রিক। মাঝখানে কোনো দিন বাদ পড়লে স্ট্রিক ভেঙে যায়। রিডিম সেন্টারের শর্ত পূরণ হলে XP খরচ করে আগের ১৫ দিনের মধ্যে একটি মিসড দিন মেরামত করতে পারবেন।</li>
                  <li>এই পোর্টালে বাংলাদেশ সময় অনুযায়ী টানা ১৫ দিনের স্ট্রিক প্রথমবার পূর্ণ করলে এককালীন ৫০০ XP বোনাস পাবেন। XP লেজারে এটি “১৫ দিনের স্ট্রিক মাইলস্টোন” নামে দেখানো হবে।</li>
                  <li>XP পাওয়া ও খরচের সব লেনদেন এবং বর্তমান ব্যালেন্স XP লেজারে দেখতে পারবেন। রেফারেল থেকে পাওয়া XP-ও সেখানে আলাদা লেনদেন হিসেবে দেখানো হয়।</li>
                </ul>
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="19" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>XP রিডিম: অতিরিক্ত রাউন্ড ও স্ট্রিক মেরামত</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <ul className="list-disc space-y-2 pl-5">
                  <li>৬০ XP খরচ করে নির্বাচিত যোগ্য ইভেন্টে একটি অতিরিক্ত রাউন্ড নেওয়া যায়। ইভেন্টে সক্রিয় সাবস্ক্রিপশন থাকতে হবে; বিনামূল্যের ইভেন্ট ও অনুমোদিত বিশেষ অ্যাকাউন্টে এই শর্ত প্রযোজ্য নয়। কেনা রাউন্ডটি ওই ইভেন্ট ও বাংলাদেশি তারিখের জন্যই গণ্য হয়।</li>
                  <li>১০০ XP খরচ করে বিগত ১৫ দিনের মধ্যে একটি সত্যিকারের মিসড দিন একবার মেরামত করা যায়। আজকের দিন, ভবিষ্যতের দিন, আগে খেলা দিন বা আগে মেরামত করা দিন নির্বাচন করা যাবে না।</li>
                  <li>রিডিম করলে XP লেজারে ঋণাত্মক এন্ট্রি এবং নতুন ব্যালেন্স সংরক্ষিত হয়। নিশ্চিত করার আগে খরচ দেখে নিন।</li>
                </ul>
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="20" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>ব্যাজ, অর্জন ও XP লেজার</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                <p>প্রোফাইলের ব্যাজগুলো স্ট্রিক ও কুইজ-সম্পর্কিত মাইলস্টোনের অগ্রগতি/অর্জন দেখায়। ব্যাজ আনলক হওয়া নিজে থেকে XP, নগদ অর্থ বা প্রতিযোগিতার পুরস্কার তৈরি করে না। কোনো XP লেনদেন হয়েছে কি না তা XP লেজারে যাচাই করুন; কোনো প্রতিযোগিতার পুরস্কার ইভেন্টের নিজস্ব নিয়ম ও যাচাই করা ফলের ওপর নির্ভর করে।</p>
                <p className="mt-2">XP লেজারে কুইজ সম্পন্ন, দৈনিক চেক-ইন, রেফারেল বোনাস ও XP রিডিমের এন্ট্রি দেখা যায়। ভুল বা সন্দেহজনক খেলা যাচাই শেষে সংশোধিত হতে পারে।</p>
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="11" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>সাপ্তাহিক ক্যাম্পেইন এর সময়সীমা</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                প্রতি বৃহস্পতিবার থেকে বুধবার পর্যন্ত ।
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="12" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>কুইজ টুর্নামেন্ট এর সময়সীমা</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                ১লা জুলাই ২০২৬ থেকে ৩১ শে ডিসেম্বর ২০২৬ পর্যন্ত।
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="13" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>গোপনীয়তা</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                কুইজের সময় সংগৃহীত অংশগ্রহণকারীদের তথ্য শুধুমাত্র খেলা পরিচালনার উদ্দেশ্যে এবং প্রযোজ্য হলে পুরস্কার প্রদানের উদ্দেশ্যে ব্যবহার করা হবে। ব্যক্তিগত তথ্য পূর্ব সম্মতি ছাড়া তৃতীয় পক্ষের সাথে ভাগ করা হবে না।
              </Accordion.Body>
            </Accordion.Item>

            <Accordion.Item eventKey="16" className={accordionItemClass}>
              <Accordion.Header className={accordionTriggerClass}>কিভাবে আনসাবস্ক্রাইব করবেন</Accordion.Header>
              <Accordion.Body className={accordionBodyClass}>
                আন্সাবস্ক্রাইব করতে <button type="button" className="inline cursor-pointer border-0 bg-transparent p-0 font-inherit text-indigo-600 underline underline-offset-4 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setShowTCModal(false); onUnsubscribe ? onUnsubscribe() : setShowRefundModal(true); }}>এখানে ক্লিক করুন</button>
              </Accordion.Body>
            </Accordion.Item>
          </Accordion>

        <div className="mx-auto mt-7 flex w-full max-w-4xl lg:max-w-5xl xl:max-w-6xl flex-col gap-3 rounded-2xl border border-indigo-100 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:p-6">
          <div className="mb-1 text-base font-extrabold text-slate-900">যোগাযোগ করুন</div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
            <FaPhone className="shrink-0 text-xl text-indigo-500" />
            <div>
              <div className="mb-0.5 text-[11px] text-slate-500">হেল্পলাইন</div>
              <a href="tel:+8801988117755" className="text-sm font-medium text-slate-800 hover:text-indigo-600">8801988117755</a>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
            <FaFacebook className="shrink-0 text-xl text-indigo-500" />
            <div>
              <div className="mb-0.5 text-[11px] text-slate-500">ফেসবুক</div>
              <a href="https://www.facebook.com/quizard2024" target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-slate-800 hover:text-indigo-600">@quizard2024</a>
            </div>
          </div>
          <a href="https://www.quizard.live/" target="_blank" rel="noopener noreferrer" className="mt-1 block w-full rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-3 text-center text-sm font-bold text-white shadow-[0_6px_14px_rgba(99,102,241,0.25)] transition hover:from-indigo-600 hover:to-violet-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
            কুইজার্ড ভিজিট করুন
          </a>
        </div>
      </div>
        </div>

    </>
  )
}

export default TCModal
