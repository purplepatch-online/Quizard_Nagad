"use client";
import React, { useContext, useEffect, useState } from "react";
import { useRouter, useSearchParams } from 'next/navigation';
import { dataContext } from '../../context/DataContext.js';
import activityLogSubmission from "../../helper/activitylog";
import styles from "./Campaign6.module.css";
import TCModalTournament from "../../components/Modal/TCModalTournament/TCModalTournament";
import LoginDivOnlyWithCamp from "../../components/LoginDivOnly/LoginDivOnlyWithCamp";
import QuizDetailsModalCamp from "./QuizDetailsModalCamp/QuizDetailsModalCamp";
import analyticEvent from "../../helper/gaEvent";

const Campaign6 = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [activeBottom, setActiveBottom] = useState("campaign");
  const [showTCModalTournament, setShowTCModalTournament] = useState(false);
  const [showLoginModalCampaign, setShowLoginModalCampaign] = useState(false);
  const [showQuizDetailsModalCamp, setShowQuizDetailsModalCamp] = useState(false);
  const [activeQuizBannerId, setActiveQuizBannerId] = useState(80);
  const [playerDataInLogin, setPlayerDataInLogin] = useState({});
  const cid = searchParams.get("qcid");
  const {playerData} = useContext(dataContext);

  useEffect(() => {
    let campaignId = null;
    if(searchParams.get('qcid')){
      sessionStorage.setItem('cid', searchParams.get('qcid'));
      campaignId = searchParams.get('qcid');
    }
    setTimeout(() => {
      setShowLoginModalCampaign(true);
    }, 2000);

    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("campaign", msisdn);
    activityLogSubmission("campaign6", msisdn);
    analyticEvent('campaign', 'campaign-view')
  }, []);

  return (
    <>
      <div className={`${styles.landingPage}`}>
        <img src={`https://ms.quizard.live/bkash-quiz-banner/camp-banner/new_camp6.jpg`} alt="" srcSet="" className={styles.landingImg} onClick={()=>{
          setShowLoginModalCampaign(true)
        }} />
        {showLoginModalCampaign && <LoginDivOnlyWithCamp
          activeBottom={activeBottom}
          setActiveBottom={setActiveBottom}
          setShowTCModalTournament={setShowTCModalTournament}
          setPlayerDataInLogin={setPlayerDataInLogin}
          setShowLoginModalCampaign={setShowLoginModalCampaign}
          setShowQuizDetailsModalCamp={setShowQuizDetailsModalCamp}
        ></LoginDivOnlyWithCamp>}
        <TCModalTournament
          showTCModalTournament={showTCModalTournament}
          setShowTCModalTournament={setShowTCModalTournament}
        ></TCModalTournament>
        <QuizDetailsModalCamp
          showQuizDetailsModalCamp={showQuizDetailsModalCamp}
          setShowQuizDetailsModalCamp={setShowQuizDetailsModalCamp}
          activeQuizBannerId={activeQuizBannerId}
        ></QuizDetailsModalCamp>
      </div>
    </>
  );
};

export default Campaign6;
