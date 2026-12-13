import React, { useContext, useEffect, useState } from "react";
import { useRouter, useSearchParams } from 'next/navigation';
import { dataContext } from '../../context/DataContext.js';
import newLandingImg from "./assets/campLanding.jpg";
import LoginModalCampaign from "../../components/LoginModalCampaign/LoginModalCampaign";
import activityLogSubmission from "../../helper/activitylog";
import styles from "./Campaign4.module.css";
import LoginDivOnly from "../../components/LoginDivOnly/LoginDivOnly";
import TCModalTournament from "../../components/Modal/TCModalTournament/TCModalTournament";
import analyticEvent from "../../helper/gaEvent";
const Campaign4 = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeBottom, setActiveBottom] = useState("campaign");
  const [showTCModalTournament, setShowTCModalTournament] = useState(false);
  const cid = searchParams.get("qcid");
  const {playerData} = useContext(dataContext);
  let navigate = useRouter();
  if (!cid) {
    router.push("../");
  }
  useEffect(() => {
    let campaignId = null;
    if(searchParams.get('qcid')){
      sessionStorage.setItem('cid', searchParams.get('qcid'));
      campaignId = searchParams.get('qcid');
    }

    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("campaign", msisdn);
    activityLogSubmission("campaign4", msisdn);
    analyticEvent('campaign', 'campaign-view')
  }, []);

  return (
    <>
      <div className={`${styles.landingPage}`}>
      <img src={`https://ms.quizard.live/bkash-quiz-banner/camp-banner/new_camp4.jpg`} alt="" srcSet="" className={styles.landingImg} onClick={()=>{
          router.push(`../?qcid=${cid}`);
        }} />

                <button 
          className={styles.tcButton} 
          onClick={() => setShowTCModalTournament(true)}
        >
          Terms & Conditions
        </button>
        <TCModalTournament
          showTCModalTournament={showTCModalTournament}
          setShowTCModalTournament={setShowTCModalTournament}
        ></TCModalTournament>

        
      </div>
    </>
  );
};

export default Campaign4;
