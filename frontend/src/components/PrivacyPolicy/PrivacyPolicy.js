"use client";
import React, { useContext, useEffect } from 'react'
import { dataContext } from '../../context/DataContext.js'
import activityLogSubmission from '../../helper/activitylog'
import analyticEvent from '../../helper/gaEvent'
import { FaEnvelope, FaPhone, FaRegClock } from 'react-icons/fa'
import tcIcon from '../Sidebar/assets/tc.png';

const PrivacyPolicy = () => {
  const { playerData } = useContext(dataContext);

  useEffect(() => {
    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("privacyPolicy", msisdn);
    analyticEvent('privacyPolicy', 'privacyPolicy-view');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="min-h-full pb-24">
      <div className="rounded-b-3xl border-b border-white/10 bg-gradient-to-br from-[#2a0b63] to-[#1c0461] px-[18px] py-6 text-white shadow-lg">
        <div className="mb-2 flex items-center">
          <img
            src={tcIcon.src || tcIcon.default?.src || tcIcon.default || tcIcon}
            className="mr-2.5 h-[26px] w-[26px] drop-shadow-[0_0_8px_rgba(255,215,0,0.5)]"
            alt="privacy policy"
          />
          <span className="font-ador text-xl font-extrabold text-white">Quizard Privacy Policy</span>
        </div>
        <p className="text-[13px] leading-5 text-white/80">
          This Privacy Policy explains how Quizard collects, uses, protects and shares your personal information. Please read it carefully to understand our practices.
        </p>
      </div>

      <div className="space-y-3.5 px-4 pb-8 pt-5">
        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">1. Introduction</h2>
          <p className="text-[13px] leading-[22px] text-white/85">
            Quizard is a subscription-based quiz platform where users participate in quiz categories, leaderboards, referral campaigns and promotional reward programs. This Privacy Policy explains how we collect, use, protect and share personal information.
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">2. Information We Collect</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-[22px] text-white/85">
            <li>Mobile number</li>
            <li>Nagad payment information (transaction references only)</li>
            <li>Subscription status</li>
            <li>Quiz scores and leaderboard data</li>
            <li>Referral codes and campaign participation</li>
            <li>Device, browser, IP address, cookies</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">3. How We Use Information</h2>
          <p className="text-[13px] leading-[22px] text-white/85">
            We use personal information to manage subscriptions, process payments, calculate quiz scores, maintain leaderboards, provide rewards, detect fraud, improve services and comply with legal obligations.
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">4. Cookies and Analytics</h2>
          <p className="text-[13px] leading-[22px] text-white/85">
            Quizard uses cookies, Meta Pixel and Google Analytics to understand website usage, measure campaign performance and improve user experience.
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">5. Information Sharing</h2>
          <p className="text-[13px] leading-[22px] text-white/85">
            Information may be shared with payment providers (Nagad), analytics providers, hosting partners and authorities where required by law. We do not sell personal information.
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">6. Data Security</h2>
          <p className="text-[13px] leading-[22px] text-white/85">
            Reasonable administrative, technical and organizational safeguards are used to protect personal information.
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <h2 className="mb-2.5 font-ador text-base font-bold text-amber-300">7. User Rights</h2>
          <p className="text-[13px] leading-[22px] text-white/85">
            Users may request access, correction or deletion of personal information subject to applicable law.
          </p>
        </section>

        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-gradient-to-br from-[#220c4a] to-[#12052d] p-[18px] text-white shadow-lg">
          <div className="mb-1 font-ador text-base font-bold text-amber-300">8. Contact</div>
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/10 px-3.5 py-3">
            <FaEnvelope className="shrink-0 text-xl text-violet-300" />
            <div>
              <div className="mb-0.5 text-[11px] text-white/60">Support Email</div>
              <a href="mailto:quizard.live@gmail.com" className="text-sm font-semibold text-white hover:text-amber-300">quizard.live@gmail.com</a>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/10 px-3.5 py-3">
            <FaPhone className="shrink-0 text-xl text-violet-300" />
            <div>
              <div className="mb-0.5 text-[11px] text-white/60">Helpline</div>
              <a href="tel:+8801988117755" className="text-sm font-semibold text-white hover:text-amber-300">+8801988117755</a>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/10 px-3.5 py-3">
            <FaRegClock className="shrink-0 text-xl text-violet-300" />
            <div>
              <div className="mb-0.5 text-[11px] text-white/60">Support Hours</div>
              <div className="text-sm font-semibold text-white hover:text-amber-300">Sunday–Thursday, 10:00 AM–6:00 PM</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PrivacyPolicy
