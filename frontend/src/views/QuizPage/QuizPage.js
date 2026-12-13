import React, { useContext, useEffect, useState } from 'react'
import './QuizPage.css'
import { baseUrl, categoryEventId, dataContext, portal } from '../../context/DataContext.js';
import { useRouter, useSearchParams } from 'next/navigation';
import clientFetch from '@/lib/clientFetch';
import QuestionBody from './QuestionBody/QuestionBody';
import BlockRound from './BlockRound/BlockRound';
import { isUnrestrictedQuizPlayer } from '../../config/quizConfig';
import ResultModal from './ResultModal/ResultModal';
import { pushCleverTapEvent } from '../../helper/clevertapFunction';
import { apiUrl } from '../../api.config';
import { fetchUserPlayingHistory } from '../../services';
import NewyearPurchaseModal from '../../components/Modal/NewyearPurchaseModal/NewyearPurchaseModal';
import useEventCatalog from '@/hooks/useEventCatalog';
import { eventAvailability, isEventSubscribed } from '@/lib/eventCatalog';
import QuizLoading from './QuizLoading';
const QuizPage = () => {
  const router = useRouter()
  const {token, setToken, playerData, setPlayerData} = useContext(dataContext);
  const { byId } = useEventCatalog();
  const searchParams = useSearchParams();
  const eventId = parseInt(searchParams.get("eventId"))
  const isTrial = searchParams.get('trial') === '1';
  const subTopic = searchParams.get("subTopic")
  const [eventDetails, setEventDetails] = useState({})
  const [loadError, setLoadError] = useState('')
  const [showQuestions, setShowQuestions] = useState(false)
  const [quizStarted, setQuizStarted] = useState(false)
  const [showBlockModal, setShowBlockModal] = useState(false)
  const [showResultModal, setShowResultModal] = useState(false)
  const [showNewyearPurchaseModal, setShowNewyearPurchaseModal] = useState(false)
  const [finalScore, setFinalScore] = useState(0)
  const [playerRound, setPlayerRound] = useState(null)
  const [onDemandPurchaseTimes, setOnDemandPurchaseTimes] = useState(0)
  const [isLoadingEnd, setIsLoadingEnd] = useState(false)
  const [roundChecked, setRoundChecked] = useState(false)
  const [fetchRequest, setFetchRequest] = useState(false)
  const [userPlayingHistoryData, setUserPlayingHistoryData] = useState([])
  const { openingLoader } = useContext(dataContext);

  function insertData(isRight, mobile, round, questionId, selectedAns, category, eventId, ondemand=0) {
    // insert Data Function
    // console.log(isRight, mobile, round, questionId, selectedAns, category, eventId)
    clientFetch.post(`${baseUrl}/api/participant/`, {
      is_right: isRight,
      msisdn: mobile,
      round_number: round,
      question: questionId,
      selected_answer: selectedAns,
      category: category,
      event: eventId,
      portal: portal,
      ondemand: ondemand
    }, {
      headers: { Authorization: `Token ${token}` }
    });
  }

  useEffect(() => {
    // If we're currently loading profile, wait.
    if (openingLoader) return;

    if (token && eventId && playerData?.id) {
      fetchUserPlayingHistory(token, eventId)
        .then(response => {
          console.log('response of playing history', response)
          setUserPlayingHistoryData(response)
          // setPlayerData(response.data[0])
          // console.log(data);
          const rule=byId[eventId];
          if (rule) {
            if(eventAvailability(rule)!=='playable') setLoadError('এই কুইজটি এখন খেলার জন্য উপলব্ধ নয়।');
            else if(!isTrial && !isEventSubscribed(rule,playerData)) setLoadError('এই কুইজের জন্য সক্রিয় সাবস্ক্রিপশন প্রয়োজন।');
            else {setEventDetails(rule);setIsLoadingEnd(true);}
            return;
          }
          // Category quizzes retain their separate rules API.
          return clientFetch.get(`${apiUrl.getEventRules}?portal=${portal}&is_event=false`, {headers:{Authorization:`Token ${token}`}}).then(({data})=>{
            const category=(data || []).find(rule=>Number(rule.id)===eventId);
            if(category){setEventDetails(category);setIsLoadingEnd(true);}else setLoadError('এই কুইজের তথ্য পাওয়া যায়নি।');
          });
        }).catch(res => {
          // console.log(res.response.status === 401)
          // localStorage.setItem("AuthToken", "");
          // localStorage.setItem("user_msisdn", "");
          // setPlayerData({});
          // setShowLoginModal(true);
          // setToken(null);
          console.error('Unable to load quiz access history:', res);
          setLoadError('কুইজ লোড করা যায়নি। একটু পর আবার চেষ্টা করুন।');
        });
    } else if (!token || (token && !playerData?.id && !openingLoader)) {
        // Only redirect if we definitely aren't authenticated or loading is finished and failed
        router.push('/')
    }

  }, [token, eventId, isTrial, playerData?.id, playerData?.isSubscribe, playerData?.isSubscribeSports, playerData?.isSubscribeTournament, playerData?.isSubscribeBcs, openingLoader, byId])
  useEffect(() => {
    if (isLoadingEnd) {
      let playerLeaderboardArr = userPlayingHistoryData?.event_history;
      console.log('playerLeaderboardArr', playerLeaderboardArr,userPlayingHistoryData)
      let playerRoundNum = 0;
      let playerLeaderboard = []
      if(playerLeaderboardArr){playerLeaderboard = playerLeaderboardArr.filter((a)=>{if(a.event_id==eventDetails.id){return a}});}
      playerRoundNum = (playerLeaderboard.length)?playerLeaderboard[0]?.round_number__max : 0;
      let eventRound = eventDetails?.round
      setPlayerRound(playerRoundNum)
      const isUnrestrictedPlayer = Boolean(playerData?.isWhitelisted || playerData?.is_whitelisted)
        || isUnrestrictedQuizPlayer(playerData?.msisdn);
      // console.log(playerRoundNum,eventRound,eventDetails)
      const extraRoundsAvailable = Number(
        userPlayingHistoryData?.extra_rounds_available
          ?? userPlayingHistoryData?.extraRoundsAvailable
          ?? 0
      );
      if (isUnrestrictedPlayer || playerRoundNum < eventRound || extraRoundsAvailable > 0) {
        setShowQuestions(true)
        setQuizStarted(false)
        // if(eventId == 34){pushCleverTapEvent('StartPlay-QuizPratidin')}
        // else if(eventId == 75){pushCleverTapEvent('StartPlay-SportsQuiz')}
        // else if(eventId == 77){pushCleverTapEvent('StartPlay-WinterQuiz')}
        sessionStorage.setItem('played_eventId', eventId);
      } else {
        if(eventId == 150 && extraRoundsAvailable <= 0){
          let onDemandPurchaseToday = playerData?.new_year_tournament?.ondemand_purchase_today||0;
          let onDemandRound = onDemandPurchaseToday * 2;
          let onDemandPlayedRound = playerData?.new_year_tournament?.ondemand_play_today||0;
          if(onDemandRound > onDemandPlayedRound){
            setShowQuestions(true)
            setOnDemandPurchaseTimes(onDemandPurchaseToday)
          }else{
            if(playerData?.new_year_tournament?.day_spend > playerData?.new_year_tournament?.play_days){
              setShowNewyearPurchaseModal(true)
            }else{
              setShowBlockModal(true)
            }
          }
        }else{
          setShowBlockModal(true);
        }
      }
    }
  }, [isLoadingEnd])
  // CustomEvents Background and Element

  return (
    <div className='quizPageBody' style={{background:'linear-gradient(180deg, #f3edfc, #faf8ff)'}}>
      {!showQuestions && !showBlockModal && !showNewyearPurchaseModal && <QuizLoading error={loadError} onExit={() => router.push('/')} />}

      {(showQuestions) && (
        <div className="relative">
          {/* Do not mount QuestionBody until the player confirms. Its initial
              request can reserve/count a round on the backend. */}
          {quizStarted ? (
            <QuestionBody
              insertData={insertData}
              eventDetails={eventDetails}
              finalScore={finalScore}
              setFinalScore={setFinalScore}
              setShowResultModal={setShowResultModal}
              playerRound={playerRound}
              onDemandPurchaseTimes={onDemandPurchaseTimes}
              subTopic={subTopic}
              quizStarted
              isTrial={isTrial}
            />
          ) : (
            <div className="min-h-[calc(100dvh-8rem)] bg-gradient-to-b from-[#f3edfc] to-[#faf8ff]" aria-hidden="true" />
          )}
          {!quizStarted && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
                <h2 className="text-xl font-black text-slate-900">কুইজ শুরু করুন</h2>
                <p className="mt-2 text-sm text-slate-600">প্রস্তুত হলে শুরু করুন। শুরু করার পর সময় গণনা হবে।</p>
                <button type="button" onClick={() => setQuizStarted(true)} className="mt-5 w-full rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-3 font-bold text-white shadow-lg">কুইজ শুরু করুন</button>
                <button type="button" onClick={() => router.back()} className="mt-2 w-full rounded-2xl px-5 py-2.5 font-bold text-slate-500 hover:bg-slate-100">বাতিল</button>
              </div>
            </div>
          )}
        </div>
      )}
      {showBlockModal && (<BlockRound eventDetails={eventDetails} showBlockModal={showBlockModal} setShowBlockModal={setShowBlockModal}></BlockRound>)}
      {showResultModal && (<ResultModal eventDetails={eventDetails} showResultModal={showResultModal} setShowResultModal={setShowResultModal} finalScore={finalScore}></ResultModal>)}
      {showNewyearPurchaseModal && (
        <NewyearPurchaseModal
          showNewyearPurchaseModal={showNewyearPurchaseModal}
          setShowNewyearPurchaseModal={setShowNewyearPurchaseModal}
        ></NewyearPurchaseModal>
      )}
    </div>
  )
}

export default QuizPage
