import { QUIZ_RESULT_KEY } from '@/lib/quizResult';
import React, { useContext, useEffect, useRef, useState } from 'react';
import rightImg from '../../../assets/img/v2/right.png'
import wrongImg from '../../../assets/img/v2/wrong.png'
const rightAudio = '/assets/sound/right.wav'
const wrongAudio = '/assets/sound/wrong2.mp3'
const timesUpAudio = '/assets/sound/timesUp.mp3'
const timerAudio = '/assets/sound/timer.mp3'
const sportsSound = '/assets/audio/sports.mp3'
const brainSound = '/assets/audio/brain.mp3'
const ramadanSound = '/assets/audio/ramadan.mp3'
const eidSound = '/assets/audio/eid.mp3'
import axios from 'axios'
import { baseUrl, dataContext, portal } from '../../../context/DataContext.js'
import { useElapsedTime } from 'use-elapsed-time'
import { colorCleanUp, getServiceTypeFromEventId, secondsToMS, translateToBanglaNum } from './questionHelper'
import TimerBoxLinear from '../TimerBoxLinear/TimerBoxLinear'
import ProgressBar from '../ProgressBar/ProgressBar'
import activityLogSubmission from '../../../helper/activitylog'
import SingleOption from './SingleOption'
import clockImg from './assets/clock.png'
import logoImg from './assets/white_logo.png'
import rightCircle from './assets/right_circle.png'
import wrongCircle from './assets/wrong_circle.png'
import bottomImage from './assets/bottomImage.png'
import bottomSportsImage from './assets/bottomSports.png'
// import CircularTimer from '../CircularTimer/CircularTimer'
import CircularTimer from '../../../components/CircularTimer/CircularTimer';
import { useRouter } from 'next/navigation'
import { FaHome, FaMedal } from 'react-icons/fa'
import analyticEvent, { logEvent } from '../../../helper/gaEvent'
import { handlePushNotification } from '../../../helper/notificationHandler'
import { getLeaderboardRoute } from '../../../helper/leaderboardRoute';
import { startQuizSession, recordQuizClick } from '../../../services/quizSessionService';
import QuizLoading from '../QuizLoading';
import QuizQuestionPrompt from './QuizQuestionPrompt';



const QuestionBody = ({ eventDetails, finalScore, setFinalScore, setShowResultModal, playerRound, insertData, onDemandPurchaseTimes, subTopic, quizStarted = true, isTrial = false }) => {
  const { token, setToken, playerData, setPlayerData, events, setEvents } = useContext(dataContext);
  const isSubmitRef = useRef(false);
  const submissionLockRef = useRef(false);
  const startTimeRef = useRef(null);
  const actionTraceRef = useRef([]);
  const mountedRef = useRef(false);
  const answerRequestRef = useRef(null);
  const advanceTimeoutRef = useRef(null);
  const finishingRef = useRef(false);
  const interruptedRef = useRef(false);
  const deadlineRef = useRef(null);
  const [loadError, setLoadError] = useState('');
  const [answerError, setAnswerError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const roundNumber = (Number(playerRound) || 0) + 1;
  const [allQuestions, setAllQuestions] = useState([])
  const [allGeneralQuestions, setAllGeneralQuestions] = useState([])
  const [currentQues, setCurrentQues] = useState({})
  const [currentQuesIndex, setCurrentQuesIndex] = useState(null)
  const [isFinishing, setIsFinishing] = useState(false);
  const [isLoadingEnd, setIsLoadingEnd] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [_r1, set_r1] = useState(0)
  const [_w1, set_w1] = useState(0)
  const [timerWidth, setTimerWidth] = useState(100)
  const [progressWidth, setProgressWidth] = useState(0)
  const [singleTimerWidth, setsingleTimerWidth] = useState(100)
  const [timerTime, setTimerTime] = useState(0)
  const [singleTime, setSingleTime] = useState(6)
  const [isPlaying, setIsPlaying] = useState(false);
  const { elapsedTime } = useElapsedTime({ isPlaying });
  const router = useRouter();
  const isEventQuiz = [34, 75, 150, 149].includes(eventDetails.id)
  const [singleTimerLower, setSingleTimerLower] = useState(0.0)

  const tickingElm = useRef(null);
  const _rf1 = useRef(0);
  const _rf2 = useRef(0);
  const hasLoadedQuestions = useRef(false); // Guard against duplicate calls
  const sessionStartedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    const cleanup = () => {
      mountedRef.current = false;
      clearTimeout(advanceTimeoutRef.current);
    };
    // The token is restored from the browser after the provider mounts. Do
    // not make the one-time question request until authentication is ready;
    // otherwise production builds can permanently cache an initial 401.
    if (!token) {
      return cleanup;
    }
    // Prevent duplicate calls (React 18 StrictMode or component remount)
    if (hasLoadedQuestions.current) {
      return cleanup;
    }
    hasLoadedQuestions.current = true;

    let questionUrl = `${baseUrl}/api/questions/?rules=${eventDetails.id}&portal=${portal}&ondemand=${onDemandPurchaseTimes}${isTrial ? '&trial=true' : ''}`;
    if (isEventQuiz) {
      questionUrl = `${baseUrl}/api/questions/questions-map/?rules=${eventDetails.id}&portal=${portal}&ondemand=${onDemandPurchaseTimes}&event_type=${eventDetails.event_type}${subTopic ? `&sub_topic=${subTopic}` : ''}${isTrial ? '&trial=true' : ''}`;
    }
    axios.get(questionUrl, {
      headers: { Authorization: `Token ${token}` },
      timeout: 15000,
    })
      .then(async response => {
        if (!mountedRef.current) return;
        if (!Array.isArray(response.data) || response.data.length === 0) {
          throw new Error('এই কুইজে এখন কোনো প্রশ্ন পাওয়া যায়নি।');
        }
        activityLogSubmission(`question-count-${eventDetails.id}-${response.data.length}`)
        if (isEventQuiz) {
          setAllGeneralQuestions(response.data)
          setAllQuestions(response.data.slice(0, isTrial ? 5 : Number(eventDetails.question_set || response.data.length)))
        } else {
          setAllGeneralQuestions(response.data)
          setAllQuestions(response.data.slice(0, isTrial ? 5 : Number(eventDetails.question_set || response.data.length)))
        }
        setIsLoadingEnd(true)
        setCurrentQuesIndex(0)
        startTimeRef.current = null;
        submissionLockRef.current = false;
        actionTraceRef.current = [];
        let totalTime = eventDetails.allocated_time;
        let tempSingleTime = totalTime / response.data.length;
        setSingleTime(tempSingleTime)
        // console.log(totalTime)
        setTimerTime(totalTime)

        sessionStorage.removeItem(QUIZ_RESULT_KEY);
        sessionStorage.setItem('quizPlay_totalRightScore',0)
        sessionStorage.setItem('quizPlay_totalWrongScore',0)

        // Stop any existing audio before starting a new one
        if (tickingElm.current) {
          tickingElm.current.pause();
          tickingElm.current = null;
        }

        if (eventDetails.id === 150) {
          tickingElm.current = new Audio(eidSound)
        } else if (eventDetails.id === 149) {
          tickingElm.current = new Audio(brainSound)
        } else if (eventDetails.id === 75) {
          tickingElm.current = new Audio(sportsSound)
        } else if (eventDetails.id === 34) {
          tickingElm.current = new Audio(ramadanSound)
        } else {
          tickingElm.current = new Audio(sportsSound)
        }
        
        if (tickingElm.current) {
          tickingElm.current.play().catch(e => console.log("Audio play failed:", e));
          tickingElm.current.loop = true;
        }

        // timerTick.load()
        // timerTick.play()
        // timerTick.loop = true
      })
      .catch(error => {
        if (!mountedRef.current) return;
        const response = error?.response;
        if (response?.status >= 500 || response?.data?.code === 'quiz_cache_unavailable') {
          setLoadError('কুইজ সেবা সাময়িকভাবে চালু নেই। একটু পর আবার চেষ্টা করুন।');
        } else {
          setLoadError(response?.data?.message || response?.data?.detail || error?.message || 'প্রশ্ন লোড করা যায়নি।');
        }
      });
    return cleanup;
  }, [token, eventDetails.id, eventDetails.event_type, eventDetails.allocated_time, onDemandPurchaseTimes, subTopic, roundNumber, isEventQuiz])


  useEffect(() => {
    setFinalScore(_r1)
  }, [_r1])

  // timerCode
  // let timerTime = eventDetails.allocated_time;
  let remainingWidth = (((timerTime - elapsedTime) / timerTime) * 100).toFixed(2);
  let remainingTime = (((timerTime - elapsedTime))).toFixed(2);

  useEffect(() => {
    setTimerWidth(remainingWidth)
  }, [remainingWidth])

  useEffect(() => {
    if (quizStarted && sessionReady && isLoadingEnd && deadlineRef.current && Date.now() >= deadlineRef.current && !finishingRef.current && !answerError) {
      void gameDone();
    }
  }, [elapsedTime, timerTime, isLoadingEnd, quizStarted, sessionReady, answerError]);

  // singleTimer with event time / question no
  let tempTime = (eventDetails?.allocated_time) || 6;
  let tempQuesLenght = (allQuestions?.length) || 1;

  // let singleTime = (tempTime / tempQuesLenght);
  let singleTimerUpper = singleTime + singleTimerLower;
  let singleTimerRemaining = (((singleTimerUpper - elapsedTime) / singleTime) * 100).toFixed(2);
  useEffect(() => {
    setsingleTimerWidth(singleTimerRemaining)
  }, [singleTimerRemaining])
  // if (singleTimerUpper <= elapsedTime) {
  //   if (isPlaying && (!isSubmitted)) {
  //     setIsPlaying(false)
  //     new Audio(timesUpAudio).play();
  //     singleTimerSubmit()
  //   }
  // }
  // Timer Done

  useEffect(() => {
    let msisdn = null;

    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission(`events-${eventDetails.id}-start`, msisdn);
    logEvent("start_quiz", {
      quiz_id: eventDetails.id,
      quiz_name: eventDetails.events,
    });
  }, [])

  // Loading: [Done]
  useEffect(() => {
    if (isLoadingEnd && !finishingRef.current) {
      setCurrentQues(allQuestions[currentQuesIndex])
      setIsPlaying(quizStarted && sessionReady)
      setSingleTimerLower(parseFloat(elapsedTime.toFixed(1)))
      // setSingleTime(allQuestions[currentQuesIndex].time_allocated)
      // setSingleTime((allQuestions[currentQuesIndex]?.time_allocated) ? allQuestions[currentQuesIndex].time_allocated : 6)
    }

    let progress = allQuestions.length ? ((currentQuesIndex) ? ((currentQuesIndex) / allQuestions.length) : 0) : 0;
    setProgressWidth((progress * 100).toFixed(2))
    if (currentQuesIndex === 20) {
      submitBatchRecord(allQuestions.slice(0, 20).map(q => q.id), Math.floor(elapsedTime));
    }
    if (currentQuesIndex === 40) {
      submitBatchRecord(allQuestions.map(q => q.id), Math.floor(elapsedTime));
    }

    if (currentQuesIndex === 19 && isEventQuiz && (allGeneralQuestions.length === 120)) {
      activityLogSubmission(`question-count-${eventDetails.id}-20-right-${_r1}-${allQuestions.length}`)
      if (_r1 >= 15) {
        setAllQuestions(prev => [
          ...prev.slice(0, 20),                 // keep index 0–19
          ...allGeneralQuestions.slice(60, 80), // replace with index 60–79
          ...prev.slice(40)                     // keep index 40–59
        ]);
      }
    }
    if (currentQuesIndex === 39 && isEventQuiz && (allGeneralQuestions.length === 120)) {
      activityLogSubmission(`question-count-${eventDetails.id}-40-right-${_r1}-${allQuestions.length}`)
      if (_r1 >= 30) {
        setAllQuestions(prev => [
          ...prev.slice(0, 40),                 // keep index 0–19
          ...allGeneralQuestions.slice(100) // replace with index 60–79
        ]);
      } else if (_r1 >= 24) {
        setAllQuestions(prev => [
          ...prev.slice(0, 40),                 // keep index 0–19
          ...allGeneralQuestions.slice(80, 100) // replace with index 80–99
        ]);
      }
    }

  }, [currentQuesIndex])

  useEffect(() => {
    if (!quizStarted || !isLoadingEnd || !allQuestions.length || sessionStartedRef.current) return;
    sessionStartedRef.current = true;
    setSessionReady(false);
    if (isTrial) {
      startTimeRef.current = Date.now();
      deadlineRef.current = Date.now() + Number(eventDetails.allocated_time) * 1000;
      setSessionReady(true);
      return;
    }
    startQuizSession({
      token, eventId: eventDetails.id, roundNumber,
      allocatedTime: eventDetails.allocated_time, questionCount: allQuestions.length, subTopic,
    }).then(session => {
      if (!session?.success) {
        setLoadError('কুইজ শুরু করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      if (Number(session.questionCount) !== allQuestions.length) {
        setLoadError('প্রশ্নের সংখ্যা মেলেনি। রাউন্ড গণনা হয়নি। আবার শুরু করুন।');
        return;
      }
      startTimeRef.current = Date.now();
      const remaining = Number(session.remainingTimeSeconds ?? session.allocatedTime);
      deadlineRef.current = Date.now() + remaining * 1000;
      setTimerTime(remaining);
      setSessionReady(true);
      submitBatchRecord([], 0);
    }).catch(error => {
      setLoadError(error?.message || 'কুইজ শুরু করা যায়নি। আবার চেষ্টা করুন।');
    });
  }, [quizStarted, isLoadingEnd, allQuestions.length, isTrial])

  useEffect(() => {
    if (quizStarted && isLoadingEnd && sessionReady && !finishingRef.current) {
      setIsPlaying(true);
      setSingleTimerLower(parseFloat(elapsedTime.toFixed(1)));
    }
  }, [quizStarted, isLoadingEnd, sessionReady])

  useEffect(() => {
    return () => {
      if (tickingElm.current) {
        tickingElm.current.pause();
        tickingElm.current = null;
      }
      console.log("in cleanup")
    }
  }, [])

  // console.log(allQuestions)
  async function handleAnswerClick(event, answerId) {
    if (isSubmitRef.current || finishingRef.current || !currentQues?.id || currentQues.id !== allQuestions[currentQuesIndex]?.id) return;
    isSubmitRef.current = true;
    setIsSubmitted(true);
    setFeedback({ option: answerId, status: 'pending' });
    setAnswerError('');
    const selectedAns = `Option${answerId}`;
    const clickedAt = Math.floor(elapsedTime);
    const request = (isTrial
      ? Promise.resolve({
          isCorrect: String(currentQues.answer || '').replace(/\s/g, '').endsWith(String(answerId)),
          currentScore: _rf1.current + (String(currentQues.answer || '').replace(/\s/g, '').endsWith(String(answerId)) ? 1 : 0),
          totalAnswered: _rf1.current + _rf2.current + 1,
        })
      : recordQuizClick({
      eventId: eventDetails.id, roundNumber, questionId: currentQues.id,
      selectedOption: selectedAns, clientElapsedSeconds: clickedAt, token,
    })).then(result => {
      if (!mountedRef.current) return;
      _rf1.current = result.currentScore;
      _rf2.current = result.totalAnswered - result.currentScore;
      set_r1(_rf1.current);
      set_w1(_rf2.current);
      sessionStorage.setItem('quizPlay_totalRightScore', _rf1.current);
      sessionStorage.setItem('quizPlay_totalWrongScore', _rf2.current);
      setFeedback({ option: answerId, status: result.isCorrect ? 'right' : 'wrong' });
      new Audio(result.isCorrect ? rightAudio : wrongAudio).play().catch(() => {});
      actionTraceRef.current.push({ q: currentQues.id, a: selectedAns, r: result.isCorrect ? 1 : 0, t: clickedAt });

    });
    answerRequestRef.current = request;
    try {
      await request;
    } catch {
      interruptedRef.current = true;
      setIsPlaying(false);
      // A failed answer request invalidates this attempt.
      if (mountedRef.current) {
        setFeedback(null);
        setAnswerError('নেটওয়ার্ক সমস্যায় রাউন্ডটি বাতিল হয়েছে। রাউন্ড গণনা হবে না। আবার শুরু করুন।');
      }
      return;
    } finally {
      answerRequestRef.current = null;
    }
    if (!mountedRef.current || finishingRef.current) return;

    if (currentQuesIndex < (allQuestions.length - 1)) {
      advanceTimeoutRef.current = setTimeout(() => {
        if (!mountedRef.current || finishingRef.current) return;
        setFeedback(null);
        setCurrentQuesIndex((currentQuesIndex + 1))
        setIsSubmitted(false)
        isSubmitRef.current = false;
      }, 400);
    } else {
      void gameDone();
    }
  }

  function submitBatchRecord(roundQuestions, timeTaken) {
    axios.post(`${baseUrl}/api/participant/quizplay_record`, {
      msisdn: playerData?.msisdn,
      category: null,
      time_taken: timeTaken,
      round_number: playerRound + 1,
      event: eventDetails?.id,
      right_count: _rf1.current,
      question_count: _rf1.current + _rf2.current,
      serviceType: getServiceTypeFromEventId(eventDetails?.id),
      portal: 15,
      round_questions: roundQuestions,
      sub_topic: subTopic,
    }, {
      headers: { Authorization: `Token ${token}` }
    }).catch(e => console.log("Batch record failed:", e));
  }

  function submitFinalScore() {
    if (submissionLockRef.current) return;
    submissionLockRef.current = true;

    // Calculate elapsed time in seconds between Date.now() and startTimeRef
    let totalTimeTakenIntegrity = 0;
    if (startTimeRef.current) {
      totalTimeTakenIntegrity = Math.floor((Date.now() - startTimeRef.current) / 1000);
    }

    // Fallback/Validation: compare with elapsedTime state and cap at 180
    let finalTimeTaken = Math.min(Math.max(totalTimeTakenIntegrity, Math.floor(elapsedTime)), Number(eventDetails.allocated_time));

    // Create integrity hash
    const integrityHash = btoa(JSON.stringify({
      trace: actionTraceRef.current,
      right_count: _rf1.current,
      time_taken: finalTimeTaken,
      ts: Date.now(),
      rn: Math.random().toString(36).substring(7)
    }));

    const parsedPlayerRound = Number(playerRound);
    const nextRoundNumber = Number.isFinite(parsedPlayerRound) && parsedPlayerRound >= 0
      ? parsedPlayerRound + 1
      : 1;

    if (isTrial) {
      return Promise.resolve({ success: true, data: { right_count: _rf1.current, question_count: _rf1.current + _rf2.current } });
    }

    const payload = {
      // user: playerData?.id,
      msisdn: playerData?.msisdn,
      category: null,
      time_taken: finalTimeTaken,
      round_number: nextRoundNumber,
      event: eventDetails?.id,
      right_count: _rf1.current,
      question_count: _rf1.current + _rf2.current,
      serviceType: getServiceTypeFromEventId(eventDetails?.id),
      portal: 15,
      round_questions: actionTraceRef.current.map(item => item.q),
      sub_topic: subTopic,
      // integrity_token: integrityHash
    };

    const submitUrl = `${baseUrl}/api/participant/quizplay_result_submit`;
    const requestConfig = {
      headers: { Authorization: `Token ${token}` },
      timeout: 15000,
    };
    // Scores are verified from Redis. A semantic 409 must not be retried with
    // another encoding; only the explicit retry button repeats finalization.
    return axios.post(submitUrl, payload, requestConfig)
      .then(response => {
        if (response?.data?.status === false) {
          throw new Error(response.data.message || 'The server did not save the quiz result.');
        }
        console.log('Quiz submission successful:', response.data);
        activityLogSubmission(`events-${eventDetails.id}-end-score-${_rf1.current}-${integrityHash}`);
        logEvent("complete_quiz", {
          quiz_id: eventDetails.id,
          quiz_name: eventDetails.events,
          quiz_score: _rf1.current,
          quiz_time_taken: finalTimeTaken,
        });
        return { success: true, data: response.data };
      })
      .catch(error => {
        const serverMessage = error?.response?.data?.message
          || error?.response?.data?.detail
          || error?.message
          || 'Unknown submission error';
        console.error('Quiz submission failed:', {
          status: error?.response?.status,
          message: serverMessage,
          response: error?.response?.data,
        });
        if (error?.response?.data?.code === 'ROUND_INCOMPLETE') interruptedRef.current = true;
        submissionLockRef.current = false; // Unlock to allow retry
        return { success: false, error: serverMessage };
      });
  }

  async function gameDone() {
    if (interruptedRef.current) return;
    if (finishingRef.current) return;
    finishingRef.current = true;
    setIsFinishing(true);
    setIsPlaying(false);
    clearTimeout(advanceTimeoutRef.current);
    if (tickingElm.current) tickingElm.current.pause();
    await answerRequestRef.current?.catch(() => {});
    if (!mountedRef.current || interruptedRef.current) {
      if (mountedRef.current) setIsFinishing(false);
      return;
    }
    console.log(_rf1.current, _rf2.current);
    
    // Wait for submission to complete
    const submissionResult = await submitFinalScore();
    
    if (!submissionResult || !submissionResult.success) {
      console.error('Failed to submit quiz results:', submissionResult?.error);

      submissionLockRef.current = false;
      finishingRef.current = false;
      setIsFinishing(false);
      setAnswerError(interruptedRef.current ? 'রাউন্ডটি সম্পূর্ণ হয়নি, তাই গণনা হয়নি। আবার শুরু করুন।' : 'স্কোর জমা দেওয়া যায়নি। আবার জমা দিন।');
      return;  // Don't proceed to result page
    }
    
    // Reconcile even when an answer response was lost after Redis accepted it.
    const verifiedScore = submissionResult.data?.right_count;
    if (Number.isFinite(verifiedScore)) {
      _rf1.current = verifiedScore;
      set_r1(verifiedScore);
      sessionStorage.setItem('quizPlay_totalRightScore', verifiedScore);
    }
    sessionStorage.setItem(QUIZ_RESULT_KEY, JSON.stringify({
      ...submissionResult.data,
      event_id: eventDetails.id,
      completed_at: Date.now(),
    }));
    analyticEvent('quiz', 'quiz-done')
    sessionStorage.setItem('quizPlay_eventId', eventDetails.id);
    sessionStorage.setItem('quizPlay_passingScore', eventDetails.passing_score);
    // Update leaderboard in localStorage
    updateLocalLeaderboard(eventDetails.id, roundNumber, _rf1.current, Math.floor(elapsedTime));
    if (tickingElm.current) tickingElm.current.pause();
    setIsPlaying(false)
    setProgressWidth('100')
    if (isTrial || eventDetails.id === 145) {
      router.push(`/trial`)
    } else {
      if ([34, 75, 150, 149].includes(eventDetails.id)) {
        let redirectPath = eventDetails.id === 34 ? "quiz_weekly" : eventDetails.id === 75 ? "sports_weekly" : eventDetails.id === 149 ? "bcs_weekly" : "tournament_weekly";
        if (_rf1.current < 60) {
          handlePushNotification('realTimeScoreNotification', `আপনার স্কোর ${_rf1.current}`, 'পরের রাউন্ডে আরও বেশি স্কোর করে বিজয়ী হোন', 'খেলুন', `/?active=${redirectPath}`, true);
        }
        if (parseInt(playerRound) === 1) {
          handlePushNotification('referNotification', 'বন্ধুকে রেফার করুন', 'Quizard রেফার করলেই টানা ৩ সপ্তাহ পর্যন্ত বোনাস পাবার সুযোগ!', 'রেফার করুন', '/referral', true);
        }
        if (parseInt(playerRound) === 0) {
          handlePushNotification('questionMapNotification', 'Quizard এখন আরও ফেয়ার!', 'ভালো খেললেই প্রশ্ন হবে আরও চ্যালেঞ্জিং', 'খেলুন', `/?active=${redirectPath}`, true);
        }
      }
      router.push(`/result?eventId=${eventDetails.id}`)
    }
  }


  // Helper function to update leaderboard in localStorage
  function updateLocalLeaderboard(eventId, roundNumber, score, totalTime) {
    try {
      // Get existing leaderboard data from localStorage
      const existingData = localStorage.getItem('quizLeaderboard');
      let leaderboardArray = existingData ? JSON.parse(existingData) : [];

      // Check if entry with same event_id already exists
      const existingIndex = leaderboardArray.findIndex(entry => entry.event_id === eventId);

      const newEntry = {
        event_id: eventId,
        round_number: roundNumber,
        score: score,
        totalTime: totalTime,
        updateTime: new Date().toISOString()
      };

      if (existingIndex !== -1) {
        // Update existing entry
        leaderboardArray[existingIndex] = newEntry;
      } else {
        // Add new entry
        leaderboardArray.push(newEntry);
      }

      // Save updated array back to localStorage
      localStorage.setItem('quizLeaderboard', JSON.stringify(leaderboardArray));

      // console.log('Leaderboard updated:', newEntry);
    } catch (error) {
      // console.error('Error updating leaderboard:', error);
    }
  }

  if (loadError || !isLoadingEnd || (quizStarted && !sessionReady)) return <QuizLoading error={loadError} onExit={() => router.push('/')} />;

  return (
    <>
      {/* 1. Compact Top Bar (Timer, Logo, Question Counter & Progress Bar) */}
      <div className="mx-3.5 mt-2 p-2.5 flex flex-col gap-2 rounded-[20px] bg-gradient-to-br from-[#8654de] to-[#52279f] border border-white/35 shadow-[0_6px_16px_rgba(96,60,161,0.15),inset_0_2px_3px_rgba(255,255,255,0.35),inset_0_-3px_5px_rgba(52,21,106,0.3)] font-bengali">
        <div className="flex items-center justify-between text-white gap-2">
          <div className="text-[11px] font-bold flex items-center gap-1 px-2 py-1 rounded-lg bg-[#321365]/35 shadow-[inset_0_1px_2px_rgba(37,16,77,0.3),0_1px_0_rgba(255,255,255,0.15)]">
            <img src={clockImg?.src || clockImg} style={{ height: '14px' }} alt="Clock" className="h-3.5 w-auto" />
            <span>{translateToBanglaNum(secondsToMS(parseFloat((remainingTime < 0) ? '0' : remainingTime)))}</span>
          </div>
          <img src={logoImg?.src || logoImg} alt="Logo" className="h-5 w-auto" />
          <div className="text-[11px] font-bold flex items-center gap-1 px-2 py-1 rounded-lg bg-[#321365]/35 shadow-[inset_0_1px_2px_rgba(37,16,77,0.3),0_1px_0_rgba(255,255,255,0.15)]">
            <span>প্রশ্ন:</span>
            <span>{translateToBanglaNum((currentQuesIndex + 1).toString())}/{translateToBanglaNum(allQuestions.length.toString())}</span>
          </div>
        </div>
        <div className="w-full">
          <div className="h-1.5 bg-[#321365]/40 rounded-full overflow-hidden shadow-[inset_0_1px_2px_rgba(35,13,83,0.4)]">
            <div className="h-full bg-gradient-to-r from-[#ffe68c] to-[#ffbd52] rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)] transition-[width] duration-300 ease-out" style={{ width: `${progressWidth}%` }}></div>
          </div>
        </div>
      </div>

      {/* 2. Compact Actions & Score Row (Single merged row) */}
      <div className="flex items-center justify-between px-4 mt-1.5 font-bengali">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (tickingElm.current) tickingElm.current.pause();
              router.push('/');
            }}
            className="w-7 h-7 grid place-items-center rounded-lg bg-white/80 border border-purple-100 shadow-[0_2px_4px_rgba(0,0,0,0.04)] text-[#270D6F] hover:scale-105 transition-transform cursor-pointer"
            aria-label="হোম"
          >
            <FaHome size={14} />
          </button>
          <div className="flex items-center gap-1 py-0.5 px-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold text-xs shadow-[inset_0_1px_1.5px_#ffffff]">
            <img src={rightCircle?.src || rightCircle} alt="" style={{ height: '14px' }} className="h-3.5 w-auto" />
            <span>{translateToBanglaNum(_r1.toString())}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 py-0.5 px-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200/80 font-bold text-xs shadow-[inset_0_1px_1.5px_#ffffff]">
            <img src={wrongCircle?.src || wrongCircle} alt="" style={{ height: '14px' }} className="h-3.5 w-auto" />
            <span>{translateToBanglaNum(_w1.toString())}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('leaderEventId', eventDetails.id);
              if (tickingElm.current) tickingElm.current.pause();
              router.push(getLeaderboardRoute(eventDetails.id))
            }}
            className="w-7 h-7 grid place-items-center rounded-lg bg-white/80 border border-purple-100 shadow-[0_2px_4px_rgba(0,0,0,0.04)] text-[#270D6F] hover:scale-105 transition-transform cursor-pointer"
            aria-label="লিডারবোর্ড"
          >
            <FaMedal size={14} />
          </button>
        </div>
      </div>

      {/* 3. Compact Question Box & Options */}
      <div className="w-full px-3.5 pt-1.5 pb-4 flex flex-col gap-2 relative font-bengali">
        <div className="relative w-full text-center py-3 px-3.5 text-[#39235e] min-h-[70px] bg-gradient-to-br from-white to-[#f6f0fd] rounded-[20px] border border-purple-100/80 shadow-[0_4px_14px_rgba(107,70,147,0.06),inset_0_2px_3px_#ffffff] flex flex-col items-center justify-center gap-1">
          <span className="px-2.5 py-0.5 rounded-full bg-[#e9def9] text-[#7046ab] text-[10px] font-bold shadow-[inset_0_1px_2px_rgba(116,80,156,0.12)]">
            প্রশ্ন {translateToBanglaNum(String(currentQuesIndex + 1))}
          </span>
          <QuizQuestionPrompt question={currentQues?.question} />
        </div>

        <div className="w-full">
          <SingleOption props={{ currentQues, handleAnswerClick, currentQuesIndex, disabled: isSubmitted || isFinishing || Boolean(answerError), feedback }} />
        </div>

        <div className="min-h-[18px] text-center text-xs font-bold text-[#62428e]" role="status" aria-live="polite">
          {isFinishing ? 'স্কোর জমা হচ্ছে…' : feedback?.status === 'pending' ? 'উত্তর যাচাই হচ্ছে…' : feedback?.status === 'right' ? 'সঠিক উত্তর! দারুণ খেলছেন ✨' : feedback?.status === 'wrong' ? 'ভুল উত্তর — পরের প্রশ্নে চেষ্টা করুন' : ''}
        </div>
        {answerError && (
          <div className="p-3.5 rounded-[18px] bg-[#fff5f5] text-[#912b42] text-center text-xs" role="alert">
            <p>{answerError}</p>
            <button type="button" className="mt-2 px-4 py-2 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white font-bold cursor-pointer hover:opacity-90 transition-opacity" onClick={() => interruptedRef.current ? window.location.reload() : void gameDone()}>{interruptedRef.current ? 'আবার শুরু করুন' : 'স্কোর জমা দিন'}</button>
          </div>
        )}
      </div>

      {/* <div className="questionBox">

        <div className="questionFieldOuter">
          <div className="circle1"></div>
          <div className="circle2"></div>
          <div className="questionFieldWrapper">
            <div className="questionField">
              {currentQues?.question}
            </div>
          </div>
        </div>
        <div className="optionsWrapper">
          <div className="optionsField">
            <SingleOption props={{ currentQues, handleAnswerClick, currentQuesIndex }}></SingleOption>
          </div>
        </div>
      </div> */}
      <button
        id="submit-score-bot-trap"
        style={{ opacity: 0, position: 'absolute', zIndex: -1, pointerEvents: 'none' }}
        onClick={() => {
          actionTraceRef.current.push({ bot_attempt: true, ts: Date.now() });
        }}
        tabIndex="-1"
        aria-hidden="true"
      >
        Submit Score
      </button>
    </>
  )
}

export default QuestionBody
