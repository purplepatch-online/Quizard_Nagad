"use client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import ReferralShare from '@/components/Referral/ReferralShare';
export default function ReferModal({ showReferModal, setShowReferModal }) {
  return (
    <Dialog open={showReferModal} onOpenChange={setShowReferModal}>
      <DialogContent className="p-0 pt-10 gap-0 bg-[#f5f3fa] border-white">
        <DialogTitle className="sr-only">বন্ধুকে আমন্ত্রণ জানান</DialogTitle>
        <DialogDescription className="sr-only">রেফারেল লিংক শেয়ার করুন এবং বোনাসের নিয়ম জানুন।</DialogDescription>
        <ReferralShare />
      </DialogContent>
    </Dialog>
  );
}
