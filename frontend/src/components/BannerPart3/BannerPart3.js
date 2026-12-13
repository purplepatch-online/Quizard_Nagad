import { useContext, useEffect } from "react";
import { dataContext } from '../../context/DataContext.js';
import activityLogSubmission from "../../helper/activitylog";
import analyticEvent from "../../helper/gaEvent";
import dynamic from 'next/dynamic';

// const CategoryBox = dynamic(() => import('./categoryBox/categoryBox'), { ssr: true });
const PlayingHistory = dynamic(() => import('./PlayingHistory/PlayingHistory'), { ssr: false });
const QuizChallenges = dynamic(() => import('./QuizChallenges/QuizChallenges'), { ssr: true });


const BannerPart3 = () => {
  const { playerData, events, setShowShobDekho } =
    useContext(dataContext);

  useEffect(() => {
    let msisdn = null;
    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("home", msisdn);
    analyticEvent('home', 'home-view');
  }, []);

  return (
    <>
      <div className="flex w-full flex-col gap-5 overflow-x-hidden bg-[#fafafa] py-4">
        <QuizChallenges setShowShobDekho={setShowShobDekho} />
        <PlayingHistory events={events} playerData={playerData} />
      </div>
    </>
  );
};

export default BannerPart3;
