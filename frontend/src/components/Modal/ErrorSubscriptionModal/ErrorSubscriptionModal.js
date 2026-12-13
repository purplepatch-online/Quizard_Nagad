import React, { useEffect } from 'react'
import GameOver from '../../Arcade/GameOver';
import { handlePushNotification } from '../../../helper/notificationHandler';

/** Nagad result FAILED (GAME OVER) or CANCELLED (no money taken). */
const ErrorSubscriptionModal = ({ showErrorSubscriptionModal, setShowErrorSubscriptionModal, searchParams, setSearchParams }) => {
  const cancelled = searchParams?.get?.('status') === 'CANCELLED'

  function clear() {
    const params = new URLSearchParams(searchParams.toString())
    for (const key of ['status', 'subscription_request_id', 'service_type', 'eventId']) params.delete(key)
    setSearchParams(params)
    setShowErrorSubscriptionModal(false)
  }

  useEffect(() => {
    if (cancelled) return
    handlePushNotification('errorSubscriptionNotification', 'আপনার পেমেন্ট সম্পন্ন হয়নি!', 'নগদে ব্যালেন্স রেখে আবার চেষ্টা করুন!', 'সাবস্ক্রাইব করুন', 'https://quizard.live/?page=subscription', true);
  }, [cancelled])

  if (!showErrorSubscriptionModal) return null
  return (
    <GameOver
      variant={cancelled ? 'cancelled' : 'failed'}
      onRetry={() => { clear(); window.location.assign('/subscription') }}
      onHome={() => { clear(); window.location.assign('/') }}
    />
  )
}

export default ErrorSubscriptionModal
