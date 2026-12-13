"use client";
import React, { useContext, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from 'next/navigation';
import { dataContext } from '../../context/DataContext.js';
import activityLogSubmission from "../../helper/activitylog";
import styles from "./Campaign3.module.css";
import LoginDivOnly from "../../components/LoginDivOnly/LoginDivOnly";
import TCModalTournament from "../../components/Modal/TCModalTournament/TCModalTournament";
import analyticEvent from "../../helper/gaEvent";

const Campaign3 = ({subscriptionType, campaignPageNumber, bannerImgSrc, loginPlacement = "center"}) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [activeBottom, setActiveBottom] = useState("campaign");
  const [showLoginModalCampaign, setShowLoginModalCampaign] = useState(false);
  const [showTCModalTournament, setShowTCModalTournament] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const cid = searchParams.get("qcid");
  const {playerData} = useContext(dataContext);
  const redirectTimeoutRef = useRef(null);

  useEffect(() => {
    if(searchParams.get('qcid')){
      sessionStorage.setItem('cid', searchParams.get('qcid'));
    }
    if (loginPlacement !== "bottom" && campaignPageNumber !== '7') {
      setTimeout(() => {
        setShowLoginModalCampaign(true);
      }, 2000);
    }

    if (campaignPageNumber === '7') {
      redirectTimeoutRef.current = setTimeout(() => {
        router.push('/');
      }, 3500);
    }

    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("campaign", msisdn);
    activityLogSubmission(`campaign${campaignPageNumber}`, msisdn);
    analyticEvent('campaign', 'campaign-view')

    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  if (loginPlacement === "bottom") {
    return (
      <>
        <div className={styles.landingPageOuter}>
          <div className={styles.landingWrapper}>
            <img src={bannerImgSrc} alt="" className={styles.landingImgResponsive} />
            <div className={styles.loginOverlay}>
              <LoginDivOnly
                activeBottom={activeBottom}
                setActiveBottom={setActiveBottom}
                setShowOtpModal={setShowOtpModal}
                showOtpModal={showOtpModal}
                setShowTCModalTournament={setShowTCModalTournament}
                subscriptionType={subscriptionType}
                campaignPageNumber={campaignPageNumber}
                placement="bottom"
              />
            </div>
          </div>
        </div>
        {showTCModalTournament && <TCModalTournament
          showTCModalTournament={showTCModalTournament}
          setShowTCModalTournament={setShowTCModalTournament}
          isTournamentCampaignPage={true}
        />}
      </>
    );
  }

  return (
    <>
      <div className={`${styles.landingPage}`}>
        <img src={bannerImgSrc} alt="" srcSet="" className={styles.landingImg} onClick={()=>{
          if (campaignPageNumber === '7') {
            if (redirectTimeoutRef.current) {
              clearTimeout(redirectTimeoutRef.current);
            }
            router.push('/');
          } else {
            setShowLoginModalCampaign(true);
          }
        }} />
        {showLoginModalCampaign && <LoginDivOnly
          activeBottom={activeBottom}
          setActiveBottom={setActiveBottom}
          setShowOtpModal={setShowOtpModal}
          showOtpModal={showOtpModal}
          setShowTCModalTournament={setShowTCModalTournament}
          subscriptionType={subscriptionType}
          campaignPageNumber={campaignPageNumber}
        ></LoginDivOnly>}
        {showTCModalTournament && <TCModalTournament
          showTCModalTournament={showTCModalTournament}
          setShowTCModalTournament={setShowTCModalTournament}
          isTournamentCampaignPage={true}
        ></TCModalTournament>}
      </div>
    </>
  );
};

export default Campaign3;
