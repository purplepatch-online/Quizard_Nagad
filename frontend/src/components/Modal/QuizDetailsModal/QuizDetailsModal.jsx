"use client";
import { useContext, useState, useEffect } from 'react';
import trackTikTokEvent from '@/helper/tiktokPixelEvent';
import trackSnapEvent from '@/helper/snapPixelEvent';
import { useRouter } from 'next/navigation';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { dataContext } from '@/context/DataContext';
import useEventCatalog from '@/hooks/useEventCatalog';
import { eventAvailability, isEventSubscribed } from '@/lib/eventCatalog';
import { fetchSubscriptionUrlByEventId } from '@/services';
import { convertToBengaliNumber as bn } from './helper';
import { Clock3, CircleHelp, Info, X } from 'lucide-react';

export default function QuizDetailsModal({ showQuizDetailsModal, setShowQuizDetailsModal, activeQuizBannerId }) {
  const { byId, playerData }=useEventCatalog();
  const { token, setShowLoginModal }=useContext(dataContext);
  const event=byId[activeQuizBannerId];
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [subTopic,setSubTopic]=useState('bcs_prep');
  const available=event && eventAvailability(event)==='playable';
  const subscribed=event && isEventSubscribed(event,playerData);
  useEffect(() => {
    if (showQuizDetailsModal && event) {
      const content = { content_ids: [String(event.id)], content_name: event.name, content_type: 'product' };
      trackTikTokEvent('ViewContent', content);
      trackSnapEvent('VIEW_CONTENT', { item_ids: content.content_ids, item_category: 'quiz' });
    }
  }, [showQuizDetailsModal, event?.id]);
  const play=(trial=false)=>{
    if (!playerData?.id) {setShowLoginModal(true);return;}
    setShowQuizDetailsModal(false);
    const query=new URLSearchParams({eventId:String(event.id),...(trial?{trial:'1'}:{}),...(event.id===149?{subTopic}:{})});
    router.push(`/quiz?${query}`);
  };
  const subscribe=async()=>{
    if (event) {
      const content = { content_ids: [String(event.id)], content_name: event.name, content_type: 'product' };
      trackTikTokEvent('AddToCart', content);
      trackSnapEvent('ADD_CART', { item_ids: content.content_ids, item_category: 'quiz' });
    }
    if(!token){setShowLoginModal(true);return;}
    setBusy(true);setError('');
    try {const result=await fetchSubscriptionUrlByEventId(token,event.id,event.serviceType);if(result.redirectURL)window.location.assign(result.redirectURL);else if(result.isSubscribe)router.refresh();}
    catch {setError('সাবস্ক্রিপশন শুরু করা যায়নি। আবার চেষ্টা করুন।');}
    finally {setBusy(false);}
  };
  return (
    <Dialog open={showQuizDetailsModal} onOpenChange={(open) => !open && setShowQuizDetailsModal(false)}>
      <DialogContent
        showCloseButton={false}
        className="!max-h-[min(86dvh,620px)] !max-w-[420px] !gap-0 !overflow-y-auto !rounded-[28px] !border-purple-100 !bg-gradient-to-br !from-white !via-white !to-purple-50/70 !p-0 !shadow-[0_28px_70px_-24px_rgba(49,20,82,0.48),inset_0_1px_2px_rgba(255,255,255,1)]"
      >
        <DialogHeader className="!space-y-0 flex-row items-center justify-between border-b border-purple-100/80 px-4 py-3.5 text-left">
          <DialogTitle className="min-w-0 truncate pr-2 !leading-7 font-ador text-base font-extrabold text-slate-900">
            {event?.name || 'কুইজ'}
          </DialogTitle>
          <DialogClose
            aria-label="বন্ধ করুন"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white/80 text-slate-500 shadow-[0_2px_5px_rgba(15,23,42,0.08),inset_0_1px_1px_white] transition hover:bg-purple-50 hover:text-purple-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">বন্ধ করুন</span>
          </DialogClose>
        </DialogHeader>
        <div className="space-y-3.5 p-4 font-[family-name:var(--font-noto-bengali),sans-serif]">
          {event ? (
            <>
              <img
                src={event.banner_url || '/logo512.png'}
                alt={event.name}
                className="aspect-[2/1] w-full rounded-2xl border border-white object-cover shadow-[0_7px_18px_rgba(49,20,82,0.16),inset_0_1px_1px_white]"
              />
              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5"><CircleHelp className="h-3.5 w-3.5 text-violet-600" />{bn(event.maxScore)}টি প্রশ্ন</span>
                <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 text-violet-600" />{bn(event.allocated_time)} সেকেন্ড</span>
                <span className="text-slate-500">দিনে {bn(event.roundsPerDay)} রাউন্ড</span>
              </DialogDescription>
              {event.id === 149 && (
                <select
                  aria-label="কুইজ সেগমেন্ট"
                  value={subTopic}
                  onChange={(e) => setSubTopic(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white/90 px-3 py-2.5 text-sm text-slate-800 shadow-[inset_0_1px_2px_rgba(49,20,82,0.06)] focus:outline-none focus:ring-2 focus:ring-purple-400"
                >
                  <option value="bcs_prep">BCS প্রস্তুতি</option>
                  <option value="bcs_job">জব প্রিপারেশন</option>
                  <option value="bcs_class8">বৃত্তি প্রস্তুতি</option>
                </select>
              )}
              {!available ? (
                <div className="flex items-start gap-2 rounded-xl border border-purple-100 bg-purple-50/80 px-3 py-2.5 text-xs font-medium leading-relaxed text-purple-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
                  {eventAvailability(event) === 'upcoming' ? `শুরু হবে ${event.sdate}` : 'এই কুইজটি এখন খেলার জন্য উপলব্ধ নয়।'}
                </div>
              ) : subscribed ? (
                <button
                  type="button"
                  onClick={() => play()}
                  className="h-11 w-full rounded-xl border border-violet-500/70 bg-gradient-to-b from-violet-500 to-violet-700 font-ador text-sm font-extrabold text-white shadow-[0_6px_14px_rgba(109,40,217,0.3),inset_0_1px_2px_rgba(255,255,255,0.35),inset_0_-2px_3px_rgba(55,20,100,0.25)] transition hover:brightness-105 active:translate-y-px"
                >
                  খেলুন →
                </button>
              ) : (
                <div className="grid gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={subscribe}
                    className="h-11 w-full rounded-xl border border-violet-500/70 bg-gradient-to-b from-violet-500 to-violet-700 font-ador text-sm font-extrabold text-white shadow-[0_6px_14px_rgba(109,40,217,0.3),inset_0_1px_2px_rgba(255,255,255,0.35),inset_0_-2px_3px_rgba(55,20,100,0.25)] transition hover:brightness-105 active:translate-y-px disabled:cursor-wait disabled:opacity-60"
                  >
                    {busy ? 'অপেক্ষা করুন…' : 'সাবস্ক্রাইব করুন'}
                  </button>
                  {playerData?.is_trial_played !== true && (
                    <button
                      type="button"
                      onClick={() => play(true)}
                      className="h-10 w-full rounded-xl border border-purple-200 bg-white/80 font-ador text-sm font-bold text-purple-800 shadow-[0_3px_8px_rgba(49,20,82,0.06),inset_0_1px_1px_white] transition hover:bg-purple-50 active:translate-y-px"
                    >
                      ফ্রি ট্রাই করুন
                    </button>
                  )}
                </div>
              )}
              {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
            </>
          ) : (
            <DialogDescription className="text-sm text-slate-500">এই কুইজের তথ্য পাওয়া যায়নি।</DialogDescription>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
