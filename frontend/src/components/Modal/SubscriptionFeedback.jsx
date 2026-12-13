"use client";

import { ArrowRight, Check, Clock3, LoaderCircle, RefreshCw, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import styles from "./QuizFeedback.module.css";

export default function SubscriptionFeedback({ open, status = "verifying", serviceName, onPlay, onRetry, onClose }) {
  const success = status === "success";
  const verifying = status === "verifying";
  const title = success ? "সাবস্ক্রিপশন সফল!" : verifying ? "সাবস্ক্রিপশন যাচাই হচ্ছে" : status === "pending" ? "নিশ্চিতকরণের অপেক্ষায়" : "যাচাই করা যায়নি";
  const description = success
    ? `${serviceName || "এই কুইজ"}-এ আপনার সাবস্ক্রিপশন চালু হয়েছে। এবার খেলা শুরু করুন!`
    : verifying
      ? "আপনার সাবস্ক্রিপশনের অবস্থা যাচাই করছি। একটু অপেক্ষা করুন।"
      : status === "pending"
        ? "আপনার সাবস্ক্রিপশন এখনো নিশ্চিত হয়নি। পেমেন্ট সম্পন্ন করে থাকলে কিছুক্ষণ পর আবার যাচাই করুন।"
        : "এই মুহূর্তে সাবস্ক্রিপশনের অবস্থা জানা যাচ্ছে না। আবার চেষ্টা করুন।";

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className={styles.card} showCloseButton={false}>
        <DialogClose type="button" className={styles.close} aria-label="বন্ধ করুন"><X size={20} /></DialogClose>
        <div className={`${styles.emblem} ${success ? styles.success : verifying ? "" : styles.pending}`} aria-hidden="true">
          {success ? <Check size={36} strokeWidth={2.5} /> : verifying ? <LoaderCircle size={32} className={styles.spinner} /> : <Clock3 size={32} />}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <DialogTitle className={styles.title}>{title}</DialogTitle>
          <DialogDescription className={styles.description}>{description}</DialogDescription>
        </div>
        {success && <p className={styles.detail}>প্রতিদিনের রাউন্ড সীমা অনুযায়ী খেলতে পারবেন।</p>}
        <div className={styles.actions}>
          {success && onPlay && <button type="button" className={styles.primary} onClick={onPlay}>খেলুন <ArrowRight size={18} aria-hidden="true" /></button>}
          {!success && !verifying && onRetry && <button type="button" className={styles.primary} onClick={onRetry}><RefreshCw size={18} aria-hidden="true" />আবার যাচাই করুন</button>}
          <DialogClose type="button" className={styles.secondary}>{success ? "পরে খেলব" : "বন্ধ করুন"}</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
