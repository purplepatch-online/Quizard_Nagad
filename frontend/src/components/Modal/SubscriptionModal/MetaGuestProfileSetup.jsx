'use client';
import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getMetaGuestProfile, completeMetaGuestProfile } from '@/lib/campaignAction';

export default function MetaGuestProfileSetup({ requestId, onDone, onClose, onNotRequired }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let timer;
    async function load(remaining = 4) {
      try {
        const result = await getMetaGuestProfile(requestId);
        if (!active) return;
        if (result.requiresProfile === false) { onNotRequired(); return; }
        if (result.msisdn) setPhone(`0${result.msisdn}`);
        else if (remaining > 0) timer = setTimeout(() => load(remaining - 1), 1000);
      } catch { /* A retry or manual submission can recover a delayed response. */ }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [requestId, onNotRequired]);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await completeMetaGuestProfile(requestId, phone, name);
      if (result.error || !result.token) throw new Error('Profile pairing failed');
      onDone(result);
    } catch {
      setError('নগদে পেমেন্ট করা মোবাইল নম্বর ব্যবহার করুন। পেমেন্ট তথ্য না এলে একটু পর আবার চেষ্টা করুন।');
    } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => !open && onClose()}>
    <DialogContent className="max-w-[400px] rounded-3xl">
      <DialogHeader><DialogTitle>আপনার প্রোফাইল সম্পূর্ণ করুন</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">পেমেন্ট সফল হয়েছে। পরে লগইন করতে নগদে পেমেন্ট করা নম্বর ও আপনার নাম দিন।</p>
        <label className="block text-sm font-semibold">আপনার নাম<input required maxLength={200} value={name} onChange={event => setName(event.target.value)} autoComplete="name" className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2"/></label>
        <label className="block text-sm font-semibold">মোবাইল নম্বর<input required value={phone} onChange={event => setPhone(event.target.value)} type="tel" inputMode="tel" autoComplete="tel" pattern="(?:\+88|88)?01[3-9][0-9]{8}" placeholder="01XXXXXXXXX" className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2"/></label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <button disabled={busy} type="submit" className="w-full rounded-xl bg-violet-700 px-4 py-3 font-bold text-white disabled:opacity-50">{busy ? 'অপেক্ষা করুন…' : 'প্রোফাইল যুক্ত করুন'}</button>
      </form>
    </DialogContent>
  </Dialog>;
}
