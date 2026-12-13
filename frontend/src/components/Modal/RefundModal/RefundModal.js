import React, { useContext, useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/dialog';
import { baseUrl, dataContext, portal } from '../../../context/DataContext.js';
import activityLogSubmission from '../../../helper/activitylog';
import analyticEvent from '../../../helper/gaEvent';
import clientFetch from '@/lib/clientFetch';
import { Spinner } from "@/components/ui/spinner";
import handleImageError from '../../../helper/defaultImage';
import { getUserAvatarSrc } from '../../../utils/avatar';
import useEventCatalog from '@/hooks/useEventCatalog';
import { getUnsubscribeOptions } from '@/lib/unsubscribeOptions';

const RefundModal = ({ showRefundModal: controlledShow, onClose }) => {
  const { 
    token, playerData,
    showRefundModal: contextShowRefundModal, setShowRefundModal,
    setShowUnSubscriptionModal,
    setToggleToUpdate
  } = useContext(dataContext);
  const showModal = controlledShow ?? contextShowRefundModal;
  const closeModal = onClose || (() => setShowRefundModal(false));
  const { events } = useEventCatalog();
  const subscriptionOptions = useMemo(() => getUnsubscribeOptions(events, playerData), [events, playerData]);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const selectedOption = subscriptionOptions.find(option => option.canCancel && option.eventId === selectedEventId)
    || subscriptionOptions.find(option => option.canCancel);
  const sharedSubscriptions = selectedOption ? subscriptionOptions.filter(option => option.canCancel
    && option.serviceType.toLowerCase() === selectedOption.serviceType.toLowerCase()) : [];
  const [showError, setShowError] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [mainReason, setMainReason] = useState('rulesNotClear');
  const [input, setInput] = useState('');
  const [errorOutLine, setErrorOutLine] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  function hideModalOperation() {
    closeModal()
  }
  async function submitOperation() {
    if (isLoading || !selectedOption) return;
    const details = input.trim();
    if (details) {
      setIsLoading(true)
      const serviceType = selectedOption.serviceType;
      try {
        const response = await clientFetch.get(`${baseUrl}/subscription/cancel/`, {
          params: { portal, reason: `${mainReason}_${details}`, serviceType },
          headers: {
            Authorization: `Token ${token}`,
          }
        });
        const responseData = response?.data || {};
        if (responseData?.errorCode || ['FAILED', 'ERROR'].includes(String(responseData?.status || '').toUpperCase())) {
          throw new Error(responseData?.message || responseData?.reason || 'Unsubscription failed');
        }
        activityLogSubmission("unsubscribe-success", playerData?.msisdn);
        setShowError(false)
        setErrorMessage('')
        setToggleToUpdate((value) => !value)
        closeModal()
        setShowUnSubscriptionModal(true)
      } catch (error) {
        setShowError(true)
        setErrorMessage(
          error?.response?.data?.message || error?.response?.data?.error || error?.message ||
          'আনসাবস্ক্রিপশন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'
        )
      } finally {
        setIsLoading(false)
      }
    } else {
      setErrorOutLine(true)
    }
  }

  useEffect(() => {
    if (!showModal) return;
    setSelectedEventId(current => subscriptionOptions.some(option => option.canCancel && option.eventId === current)
      ? current : subscriptionOptions.find(option => option.canCancel)?.eventId ?? null);
  }, [showModal, subscriptionOptions]);

  useEffect(() => {
    if (!showModal) return;
    let msisdn = null;

    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("refund", msisdn);
    analyticEvent('refundUnsubscribe', 'refundUnsubscribe-view')
  }, [showModal, playerData?.id, playerData?.msisdn])

  const getAvatarSrc = () => {
    return getUserAvatarSrc(playerData, baseUrl);
  };

  return (
    <>
      <Modal show={showModal} centered dialogClassName="!w-[92vw] !max-w-[440px] !overflow-hidden !rounded-xl !border-slate-200 !bg-white" onHide={hideModalOperation}>
        <Modal.Header closeButton className="border-slate-200 px-5 py-4">
          <Modal.Title className="text-xl font-semibold text-slate-900">আনসাবস্ক্রাইব</Modal.Title>
        </Modal.Header>
        <Modal.Body className="block max-h-[calc(92dvh-150px)] overflow-y-auto px-5 py-4 text-slate-700 sm:px-6">
          <>
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="shrink-0 rounded-full border-2 border-indigo-200 p-1">
                <img src={getAvatarSrc()} className="block h-16 w-16 rounded-full object-cover" alt="প্রোফাইল ছবি"
                onError={handleImageError} />
              </div>
            <div className="text-left">
              <div
                className="text-base font-semibold text-slate-900"
              >
                {((playerData?.name) ? playerData.name : '')}
              </div>
              <div className="mt-1 text-sm text-slate-500">{((playerData?.id) ? `0${(playerData.msisdn || '').toString().slice(-10)}` : '-')}</div>
            </div>
            </div>
            <p className="mb-3 mt-5 text-sm text-slate-600">যে সেবাটি বন্ধ করতে চান সেটি নির্বাচন করুন</p>
            <div className="grid w-full grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
              {subscriptionOptions.map(option => (
                <div key={option.eventId} className="flex min-h-12 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 has-[:checked]:border-indigo-400 has-[:checked]:bg-indigo-50">
                  <input className="accent-indigo-600" type="radio" id={'unsubscribe-' + option.eventId} name="refund" value={option.eventId} checked={selectedOption?.eventId === option.eventId} onChange={() => setSelectedEventId(option.eventId)} disabled={isLoading || !option.canCancel} />
                  <label className="min-w-0 cursor-pointer text-sm" htmlFor={'unsubscribe-' + option.eventId}>
                    <span className="block break-words">{option.name}</span>
                    <span className="mt-1 block text-xs text-slate-500">{option.isFree ? 'বিনামূল্যে' : option.canCancel ? 'সাবস্ক্রাইবড' : 'সাবস্ক্রাইবড নয়'}</span>
                  </label>
                </div>
              ))}
            </div>
            {!selectedOption && <p className="mt-3 text-sm text-slate-500" role="status">বন্ধ করার মতো কোনো সক্রিয় পেইড সাবস্ক্রিপশন নেই।</p>}
            {sharedSubscriptions.length > 1 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">{sharedSubscriptions.map(option => option.name).join(', ')} একই সাবস্ক্রিপশনের অন্তর্ভুক্ত। এটি বন্ধ করলে সবগুলোর পেইড সুবিধা বন্ধ হবে।</p>}
            <div className="mt-5 w-full">
              <label className="mb-2 block text-sm font-semibold text-slate-700" htmlFor="reasons">কারণ</label>
              { <select name="reasons" id="reasons" className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200" value={mainReason} onChange={(e) => { setMainReason(e.target.value) }}>
                <option value="rulesNotClear">নিয়ম বুঝিনি</option>
                <option value="questionHard">প্রশ্ন অনেক কঠিন</option>
                <option value="didnotGetPrize">প্রাইজ পাইনি</option>
                <option value="others">অন্যান্য</option>
              </select>}
            </div>
            <div className="mt-3 w-full">
              <label className="mb-2 block text-sm font-semibold text-slate-700" htmlFor="detailsReason">বিস্তারিত <span className="text-rose-500">*</span></label>
              <textarea name="detailsReason" id="detailsReason" rows="5"
                className={`min-h-28 w-full resize-y rounded-lg border bg-white px-3 py-3 text-slate-700 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 ${(errorOutLine) ? 'border-rose-400 ring-2 ring-rose-200' : 'border-slate-300'}`} value={input} onInput={e => { setInput(e.target.value); setErrorOutLine(false) }}></textarea>
            </div>
            {showError && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-center text-sm text-red-700" role="alert">{errorMessage || 'আনসাবস্ক্রিপশন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'}</div>}
          </>
        </Modal.Body>
        <Modal.Footer className="border-slate-200 px-5 pb-5 pt-4">
          <button type="button" className="min-h-12 w-full rounded-2xl border-0 bg-indigo-600 text-base font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-70" onClick={submitOperation} disabled={isLoading || !selectedOption}>
            {isLoading ? (
              <Spinner animation="border" variant="light" size="sm" />
            ) : (
              "Submit"
            )}
          </button>
        </Modal.Footer>
      </Modal>
    </>
  )
}

export default RefundModal
