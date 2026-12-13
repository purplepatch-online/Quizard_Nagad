import React, { useContext, useEffect, useRef, useState } from 'react'
// import './QuestionBodyBoishakh.css'
import styles from './QuestionBodyBoishakh.module.css';
import rightImg from '../../../assets/img/v2/right.png'
import wrongImg from '../../../assets/img/v2/wrong.png'
const rightAudio = '/assets/sound/right.wav'
const wrongAudio = '/assets/sound/wrong2.mp3'
const timesUpAudio = '/assets/sound/timesUp.mp3'
const timerAudio = '/assets/sound/timer.mp3'
import clientFetch from '@/lib/clientFetch'
import { baseUrl, dataContext, portal } from '../../../context/DataContext.js'
import { useElapsedTime } from 'use-elapsed-time'
import { colorCleanUp, secondsToMS, translateToBanglaNum } from './questionHelper'
import TimerBoxLinear from '../TimerBoxLinear/TimerBoxLinear'
import CircularTimer from '../CircularTimer/CircularTimer'
import ProgressBar from '../ProgressBar/ProgressBar'
import activityLogSubmission from '../../../helper/activitylog'
import SingleOptionBoishakh from './SingleOptionBoishakh';


const QuestionBodyBoishakh = ({ eventDetails, finalScore, setFinalScore, setShowResultModal, playerRound }) => {
  const { token, setToken, playerData, setPlayerData, events, setEvents } = useContext(dataContext);
  // const [timerTick, setTimerTick] = useState(new Audio(timerAudio)) 
  const [allQuestions, setAllQuestions] = useState([])
  const [currentQues, setCurrentQues] = useState({})
  const [currentQuesIndex, setCurrentQuesIndex] = useState(null)
  const [isLoadingEnd, setIsLoadingEnd] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [totalRightAnswer, setTotalRightAnswer] = useState(0)
  const [totalWrongAnswer, setTotalWrongAnswer] = useState(0)
  const [timerWidth, setTimerWidth] = useState(100)
  const [progressWidth, setProgressWidth] = useState(0)
  const [singleTimerWidth, setsingleTimerWidth] = useState(100)
  const [timerTime, setTimerTime] = useState(0)
  const [singleTime, setSingleTime] = useState(6)
  const [isPlaying, setIsPlaying] = useState(false);
  const { elapsedTime } = useElapsedTime({ isPlaying });

  const [singleTimerLower, setSingleTimerLower] = useState(0.0)

  const tickingElm = useRef(0);
  // let timerTime;
  // let timerElm =new Audio(timerAudio)
  // timerElm.load()
  // Fetch Questions: initial submission 
  useEffect(() => {
    clientFetch.get(`${baseUrl}/api/questions/?rules=${eventDetails.id}&portal=${portal}`, {
      headers: { Authorization: `Token ${token}` }
    })
      .then(response => {
        setAllQuestions(response.data)
        setIsLoadingEnd(true)
        setCurrentQuesIndex(0)
        // let totalTime = (response.data).reduce(function (accumulator, currentValue) {
        //   // console.log(currentValue)
        //   return accumulator + (currentValue?.time_allocated ? currentValue.time_allocated : 6);
        // }, 0);
        let totalTime = eventDetails.allocated_time;
        let tempSingleTime = totalTime / response.data.length;
        setSingleTime(tempSingleTime)
        // console.log(totalTime)
        setTimerTime(totalTime)
        // insertData(0, playerData.msisdn, playerRound + 1, 1, 'initial', 'general', eventDetails.id)
        tickingElm.current = new Audio(timerAudio)
        tickingElm.current.play()
        tickingElm.current.loop = true;

        // timerTick.load()
        // timerTick.play()
        // timerTick.loop = true
      })
  }, [])


  useEffect(() => {
    setFinalScore(totalRightAnswer)
  }, [totalRightAnswer])

  // timerCode
  // let timerTime = eventDetails.allocated_time;
  let remainingWidth = (((timerTime - elapsedTime) / timerTime) * 100).toFixed(2);
  let remainingTime = (((timerTime - elapsedTime))).toFixed(2);

  useEffect(() => {
    setTimerWidth(remainingWidth)
  }, [remainingWidth])

  if (elapsedTime > timerTime) {
    if (isPlaying) {
      setIsPlaying(false)
      gameDone()
    }
  }

  // singleTimer with event time / question no
  let tempTime = (eventDetails?.allocated_time) || 6;
  let tempQuesLenght = (allQuestions?.length) || 1;

  // let singleTime = (tempTime / tempQuesLenght);
  let singleTimerUpper = singleTime + singleTimerLower;
  let singleTimerRemaining = (((singleTimerUpper - elapsedTime) / singleTime) * 100).toFixed(2);
  useEffect(() => {
    setsingleTimerWidth(singleTimerRemaining)
  }, [singleTimerRemaining])
  if (singleTimerUpper <= elapsedTime) {
    if (isPlaying && (!isSubmitted)) {
      setIsPlaying(false)
      new Audio(timesUpAudio).play();
      singleTimerSubmit()
    }
  }
  // Timer Done

  useEffect(() => {
    let msisdn = null;

    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission(`events-${eventDetails.id}`, msisdn);
  }, [])

  // Loading: [Done]
  useEffect(() => {
    if (isLoadingEnd) {
      setCurrentQues(allQuestions[currentQuesIndex])
      setIsPlaying(true)
      setSingleTimerLower(parseFloat(elapsedTime.toFixed(1)))
      // setSingleTime(allQuestions[currentQuesIndex].time_allocated)
      // setSingleTime((allQuestions[currentQuesIndex]?.time_allocated) ? allQuestions[currentQuesIndex].time_allocated : 6)
    }

    let progress = allQuestions.length ? ((currentQuesIndex) ? ((currentQuesIndex) / allQuestions.length) : 0) : 0;
    setProgressWidth((progress * 100).toFixed(2))
  }, [currentQuesIndex])

  useEffect(() => {
    return () => {
      tickingElm.current.pause()
      console.log("in cleanup")
    }
  }, [])

  // console.log(allQuestions)
  function handleAnswerClick(event, answerId) {
    if (isSubmitted) return;
    setIsSubmitted(true)

    let isRight = 0;
    let mobile = playerData.msisdn;
    let round = playerRound + 1;
    let questionId = currentQues.id;
    let selectedAns = `Option${answerId}`;
    let category = `general`;

    if (parseInt((currentQues.ans).slice(-1)) === answerId) {
      event.currentTarget.classList.add('bg_right')
      new Audio(rightAudio).play();
      setTotalRightAnswer((totalRightAnswer + 1))
      isRight = 1;
    } else {
      event.currentTarget.classList.add('bg_wrong')
      new Audio(wrongAudio).play()
      setTotalWrongAnswer((totalWrongAnswer + 1))
    }
    insertData(isRight, mobile, round, questionId, selectedAns, category, eventDetails.id);
    if (currentQuesIndex < (allQuestions.length - 1)) {
      setTimeout(() => {
        setIsPlaying(false)
        colorCleanUp('singleOptions')
        setCurrentQuesIndex((currentQuesIndex + 1))
        setIsSubmitted(false)
      }, 400);
    } else {
      gameDone()
    }
  }

  function gameDone() {
    tickingElm.current.pause()
    setIsPlaying(false)
    setShowResultModal(true)
    setProgressWidth('100')
  }

  function singleTimerSubmit() {
    // console.log('singleSubmitted')
    insertData(0, playerData.msisdn, playerRound + 1, currentQues.id, 'notSelected', 'general', eventDetails.id)
    setIsSubmitted(false)
    setTotalWrongAnswer((totalWrongAnswer + 1))
    if (currentQuesIndex < (allQuestions.length - 1)) {
      setCurrentQuesIndex((currentQuesIndex + 1))
    } else {
      gameDone()
    }
  }

  function insertData(isRight, mobile, round, questionId, selectedAns, category, eventId) {
    // insert Data Function
    // console.log(isRight, mobile, round, questionId, selectedAns, category, eventId)
    clientFetch.post(`${baseUrl}/api/participant/`, {
      is_right: isRight,
      msisdn: mobile,
      round_number: round,
      question: questionId,
      selected_answer: selectedAns,
      category: category,
      event: eventId
    }, {
      headers: { Authorization: `Token ${token}` }
    });
  }
  let progressSingleDivWidth = 0, remainingQuestion = 0;
  if (allQuestions?.length) {
    progressSingleDivWidth = (100 / (allQuestions.length))
    if (currentQuesIndex != null) {
      remainingQuestion = allQuestions.length - currentQuesIndex;
    }
  }
  let arrOfRemainingBox = []
  for (let i = 0; i < remainingQuestion; i++) {
    arrOfRemainingBox.push(<div style={{ height: '100%', width: `${progressSingleDivWidth}%`, background: 'linear-gradient(90deg,#246ebb 90%, #ffed4b00 90%)' }} className={styles.ramadanBoxList}></div>);
  }
  return (
    <>
      <div className={`${styles.progressBox} text-white text-center`} style={{ display: 'flex' }}>
        {/* <div className={styles.progressTop} style={{ width: `${progressWidth}%` }}></div> */}
        {arrOfRemainingBox.map((singleBox,index) => { return <React.Fragment key={index}>{singleBox}</React.Fragment> })}
      </div>
      <div className="newTimerBox" style={{ color: '#246ebb' }}>
        <div>সময়</div>
        <div>{translateToBanglaNum(secondsToMS(parseFloat((remainingTime < 0) ? '0' : remainingTime)))}</div>

      </div>
      {/* <div className="timerBox text-white text-center mt-1">
        <div className="totalTimerTop" style={{ width: `${timerWidth}%` }}></div>
      </div> */}

      {/* <div className="progressBox text-white text-center mt-3 mb-2" style={{border:"1px solid black"}}>
        <div className="progressTop" style={{ width: `${progressWidth}%` }}></div>
      </div> */}

      {/* <div className="div">
        <CircularTimer widthPercentage={singleTimerWidth}></CircularTimer>
      </div> */}

      {/* <div className="" style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
        <ProgressBar ProgressBarValue={parseFloat(progressWidth)}></ProgressBar>
      </div> */}

      <div className="Score-div mt-2">
        <div className="correctAnswer fw-bold">
          {/* <img src={rightImg} alt="" srcSet="" className="tickImg" /> */}
          <span className='text-black' style={{color:"#138d29"}}>সঠিক :</span>
          <span className="correctAnswerValue mx-2" style={{ color: '#138d29' }}>{translateToBanglaNum(totalRightAnswer.toString())}</span>
        </div>

        <div className="wrongAnswer fw-bold">
          {/* <img src={wrongImg} alt="" srcSet="" className="tickImg" /> */}
          <span className='text-black' style={{color:"#f00"}}>ভুল :</span>
          <span className="wrongAnswerValue mx-2" style={{ color: '#f00' }}>{translateToBanglaNum(totalWrongAnswer.toString())}</span>
        </div>
      </div>

      <div className="questionBox">

        <div className="questionFieldOuter" style={{ border: '1px solid #246ebb', borderLeft: 'none' }}>
          <div className="timerLinear">
            <TimerBoxLinear timerWidth={singleTimerWidth} outerBorderColor="#fff" innerColor="#246ebb"></TimerBoxLinear>
          </div>
          <div className="circle1" style={{ backgroundColor: '#fff' }}></div>
          <div className="circle2" style={{ backgroundColor: '#fff', left: '65px' }}></div>
          <div className="questionFieldWrapper">
            <div className="questionField" style={{ color: '#246ebb' }}>
              {currentQues?.question}
            </div>
          </div>
        </div>
        <div className="optionsWrapper">
          <div className="optionsField">
            <SingleOptionBoishakh props={{ currentQues, handleAnswerClick, currentQuesIndex }}></SingleOptionBoishakh>
          </div>
        </div>
      </div>
    </>
  )
}

export default QuestionBodyBoishakh