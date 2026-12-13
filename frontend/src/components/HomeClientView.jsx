"use client";

import React, { useContext, useState, Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppClientLayout from "./AppClientLayout/AppClientLayout";
import { dataContext } from "@/context/DataContext";
import activityLogSubmission from "@/helper/activitylog";
import BannerPart3 from "./BannerPart3/BannerPart3";
import ContentFeed from "./ContentFeed";

export default function HomeClientView({ initialContentFeed = null }) {
  const {
    playerData,
    setShowShobDekho,
    setShowLoadingModal,
    showLoadingModal,
    setShowRedeemModal,
    showRedeemModal,
    setShowReferModal,
    setShowFeedbackModal,
  } = useContext(dataContext);

  const [showOpeningBanner, setShowOpeningBanner] = useState(false);

  const hideOpeningBanner = () => setShowOpeningBanner(false);

  const popUpBannerClicked = () => {
    activityLogSubmission('feedback-popup-banner-click');
    setShowFeedbackModal(true);
  };

  return (
    <AppClientLayout>
      {/* Popup Banner */}
      {showOpeningBanner && (
        <div className="fixed left-1/2 top-1/2 z-[9999] flex aspect-[5/6] w-[65%] -translate-x-1/2 -translate-y-1/2 items-center justify-center text-center drop-shadow-[-5px_10px_10px_rgba(0,0,0,0.6)]">
          <button type="button" aria-label="বন্ধ করুন" className="absolute right-[1%] top-[1%] z-10 rounded-full border-2 border-[#291464] bg-white/30 px-1.5 text-sm font-black text-[#291464]" onClick={hideOpeningBanner}>
            ×
          </button>
          <img
            src={"/banners/popup/feedback_popup.png"}
            alt=""
            className="w-full cursor-pointer"
            onClick={() => {
              hideOpeningBanner();
              popUpBannerClicked();
            }}
          />
        </div>
      )}

      {/* Main Home Banner */}
      <Suspense fallback={null}>
        <BannerPart3 />
      </Suspense>

      <ContentFeed initialFeed={initialContentFeed} />

      {/* Handles ?page= search param redirects for legacy deep links */}
      <Suspense fallback={null}>
        <SearchParamsRedirect />
      </Suspense>
    </AppClientLayout>
  );
}

/**
 * Handles legacy URLs like /?page=profile by redirecting to proper routes.
 * Kept in Suspense because useSearchParams() requires it in Next.js App Router.
 */
function SearchParamsRedirect() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const qcid = searchParams.get("qcid");
    if (qcid && (!searchParams.get("page") || searchParams.get("page") === "home")) {
      router.replace(`${qcid === "46" ? "/campaign3" : "/campaign"}?${searchParams.toString()}`);
      return;
    }

    const page = searchParams.get("page");
    if (!page || page === "home") return;

    const routeMap = {
      category: "/other-services",
      tournaments: "/tournaments",
      winner: "/winner",
      leader: "/leaderboard",
      profile: "/profile",
      referral: "/referral",
      subscription: "/subscription",
      rewards: "/rewards",
      help: "/help",
      tc: "/terms",
      result: "/result",
      trialPage: "/trial",
    };

    const route = routeMap[page];
    if (route) {
      router.replace(route);
    }
  }, [searchParams, router]);

  return null;
}
