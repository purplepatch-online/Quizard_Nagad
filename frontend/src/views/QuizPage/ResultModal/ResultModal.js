import React, { useContext, useEffect, useState } from 'react'
import '../../../assets/css/modal.css'
import './ResultModal.css'
import { Modal } from '@/components/ui/dialog';
import { useRouter } from 'next/navigation';
import { pushCleverTapEvent } from '../../../helper/clevertapFunction';
import { FaHome, FaMedal  } from "react-icons/fa";
import { getLeaderboardRoute } from '../../../helper/leaderboardRoute';
const ResultModal = ({ showResultModal, setShowResultModal, finalScore, eventDetails }) => {
  useEffect(() => {
    // if(sessionStorage.getItem('played_eventId') == 34){pushCleverTapEvent('CompletePlay-QuizPratidin')}
    // else if(sessionStorage.getItem('played_eventId') == 75){pushCleverTapEvent('CompletePlay-SportsQuiz')}
    // else if(sessionStorage.getItem('played_eventId') == 77){pushCleverTapEvent('CompletePlay-WinterQuiz')}
    sessionStorage.removeItem('played_eventId');
  }, [])
  const router = useRouter()
  function hideModalOperation() {
    setShowResultModal(false)
    router.push(`../`, { replace: true })
  }
  return (
    <>
      <Modal show={showResultModal} centered dialogClassName="modal-dialog" contentClassName="modalContent" onHide={hideModalOperation}>
        <Modal.Header closeButton >
          <Modal.Title>Score 😊</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="text-center fs-5">Your Score</div>
          <div className="finalScore text-center fs-4">{finalScore}</div>
          <div className="allBtn d-flex justify-content-center w-90 gap-4 mt-3">
            <div className="btn btn-light modalButtonIcon" onClick={() => { router.push(`/`, { replace: true }); }}><FaHome /></div>
            <div className="btn btn-light modalButtonIcon" onClick={() => { router.push(getLeaderboardRoute(eventDetails?.id), { replace: true }); }}><FaMedal /></div>
          </div>
        </Modal.Body>

      </Modal>
    </>
  )
}

export default ResultModal
