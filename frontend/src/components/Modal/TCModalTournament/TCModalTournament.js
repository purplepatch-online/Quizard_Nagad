"use client";
import TCModal from '../TCModal/TCModal';
export default function TCModalTournament({showTCModalTournament,setShowTCModalTournament,onUnsubscribe}) {
  return <TCModal showTCModal={showTCModalTournament} setShowTCModal={setShowTCModalTournament} onUnsubscribe={onUnsubscribe} />;
}
