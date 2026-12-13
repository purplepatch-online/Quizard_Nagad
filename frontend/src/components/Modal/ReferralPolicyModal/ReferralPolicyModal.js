import React, { useContext, useEffect } from 'react'
import { Modal } from '@/components/ui/dialog';
import '../../../assets/css/modal.css'
import { dataContext } from '../../../context/DataContext.js';
import activityLogSubmission from '../../../helper/activitylog';
import analyticEvent from '../../../helper/gaEvent';
import ReferralPolicyTerms from '@/components/Referral/ReferralPolicyTerms';
const ReferralPolicyModal = ({ showReferralPolicyModal, setShowReferralPolicyModal }) => {
  const { token, setToken, playerData, setPlayerData } = useContext(dataContext);
  function hideModalOperation() {
    setShowReferralPolicyModal(false)
  }

  useEffect(() => {
    let msisdn = null;

    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("referral-policy", msisdn);
    analyticEvent('referral-policy', 'referral-policy-view')
  }, [])
  return (
    <>
      <Modal show={showReferralPolicyModal} centered dialogClassName="modal-dialog" contentClassName="modalContent" onHide={hideModalOperation}>
        <Modal.Header closeButton >
          <Modal.Title>রেফারাল পলিসি</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ maxHeight: "65vh", overflow: "scroll", display: 'block',overflowX:'hidden' }}>
          <ReferralPolicyTerms />
        </Modal.Body>
      </Modal>
    </>
  )
}

export default ReferralPolicyModal
