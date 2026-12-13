"use client";

import { useRouter } from "next/navigation";
import { CalendarCheck, Home, Trophy, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getLeaderboardRoute } from "../../../helper/leaderboardRoute";
import styles from "@/components/Modal/QuizFeedback.module.css";

export default function BlockRound({ showBlockModal, setShowBlockModal, eventDetails }) {
  const router = useRouter();
  const roundLimit = Number(eventDetails?.round);
  const hasRoundLimit = Number.isFinite(roundLimit) && roundLimit > 0;

  function goHome() {
    setShowBlockModal(false);
    router.replace("/");
  }

  function goLeaderboard() {
    if (eventDetails?.id) sessionStorage.setItem("leaderEventId", String(eventDetails.id));
    setShowBlockModal(false);
    router.replace(getLeaderboardRoute(eventDetails?.id));
  }

  return (
    <Dialog open={showBlockModal} onOpenChange={(open) => { if (!open) goHome(); }}>
      <DialogContent className={styles.card} showCloseButton={false}>
        <DialogClose type="button" className={styles.close} aria-label="বন্ধ করে হোমে ফিরুন"><X size={20} /></DialogClose>
        <div className={styles.emblem} aria-hidden="true"><CalendarCheck size={34} /></div>
        <DialogTitle className={styles.title}>আজকের রাউন্ড শেষ!</DialogTitle>
        <DialogDescription className={styles.description}>
          {hasRoundLimit ? `আজকের ${roundLimit.toLocaleString("bn-BD")}টি রাউন্ড আপনি খেলে ফেলেছেন।` : "আজকের সব রাউন্ড আপনি খেলে ফেলেছেন।"}
          <br />নতুন রাউন্ড নিয়ে আগামীকাল আবার খেলুন।
        </DialogDescription>
        <p className={styles.detail}>এটি দৈনিক রাউন্ড সীমা। আবার সাবস্ক্রাইব করার প্রয়োজন নেই।</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={goLeaderboard}><Trophy size={18} aria-hidden="true" />লিডারবোর্ড দেখুন</button>
          <button type="button" className={styles.secondary} onClick={goHome}><Home size={18} aria-hidden="true" />হোমে ফিরুন</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
