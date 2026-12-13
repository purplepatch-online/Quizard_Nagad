"use client";
import React, { useContext, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { dataContext } from "../../context/DataContext.js";
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent from "../../helper/gaEvent";
import styles from "./Campaign9.module.css";

const REDIRECT_DELAY_MS = 3500;

const Campaign9 = ({ bannerImgSrc }) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { playerData } = useContext(dataContext);
  const redirectTimeoutRef = useRef(null);

  const qcid = searchParams.get("qcid");
  const redirectTarget = qcid ? `/?qcid=${encodeURIComponent(qcid)}` : "/";

  const goHome = () => {
    if (redirectTimeoutRef.current) {
      clearTimeout(redirectTimeoutRef.current);
      redirectTimeoutRef.current = null;
    }
    router.push(redirectTarget);
  };

  useEffect(() => {
    if (qcid) {
      sessionStorage.setItem("cid", qcid);
    }

    const msisdn = playerData?.id ? playerData?.msisdn : null;
    activityLogSubmission("campaign", msisdn);
    activityLogSubmission("campaign9", msisdn);
    analyticEvent("campaign", "campaign-view");

    redirectTimeoutRef.current = setTimeout(() => {
      router.push(redirectTarget);
    }, REDIRECT_DELAY_MS);

    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  return (
    <div className={styles.landingPage}>
      <img
        src={bannerImgSrc}
        alt=""
        className={styles.landingImg}
        onClick={goHome}
      />
    </div>
  );
};

export default Campaign9;
