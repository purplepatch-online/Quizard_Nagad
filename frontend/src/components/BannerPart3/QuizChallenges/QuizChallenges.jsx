"use client";
import { useContext, useEffect, useState } from 'react';
import { Clock3, CircleHelp, Info, CalendarDays } from 'lucide-react';
import { dataContext } from '@/context/DataContext';
import useEventCatalog from '@/hooks/useEventCatalog';
import { eventAvailability } from '@/lib/eventCatalog';
import { convertToBengaliNumber as bn } from '../helper';

export default function QuizChallenges({ setShowShobDekho }) {
  const { playerData, quizClickHandlerInLogin, setShowTournamentInfoModal, setActiveInfoService } = useContext(dataContext);
  const { activeEvents } = useEventCatalog();
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(Date.now()); const timer=setInterval(()=>setNow(Date.now()),1000); return ()=>clearInterval(timer); }, []);
  return <section className="font-[family-name:var(--font-noto-bengali),sans-serif]">
    <div className="mb-3 flex items-center justify-between px-4"><h2 className="text-lg font-extrabold text-slate-900">কুইজ চ্যালেঞ্জেস</h2><button type="button" onClick={()=>setShowShobDekho(true)} className="rounded-full border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs font-bold">সবগুলো দেখো</button></div>
    <div className="space-y-3.5 px-4">{activeEvents.map((event,index)=>{
      const upcoming=eventAvailability(event)==='upcoming';
      const seconds=now && upcoming ? Math.max(0,Math.floor((new Date(`${event.sdate}T00:00:00+06:00`).getTime()-now)/1000)):null;
      return <article key={event.id} className={`overflow-hidden rounded-[20px] border p-3 shadow-[0_8px_24px_rgba(15,23,42,0.06)] ${upcoming?'border-purple-200 bg-gradient-to-br from-white to-purple-50':'border-neutral-200 bg-white'}`}>
        <button type="button" disabled={upcoming} className="block w-full" onClick={()=>quizClickHandlerInLogin(event.id,playerData)} aria-label={`${event.name} খেলুন`}><img src={event.banner_url || '/logo512.png'} alt={event.name} loading={index===0?'eager':'lazy'} fetchPriority={index===0?'high':'auto'} className="aspect-[272/138] w-full rounded-[14px] object-cover" /></button>
        <div className="px-1 pt-3"><h3 className="mb-2 text-base font-extrabold text-slate-900">{event.name}</h3><div className="flex items-center justify-between gap-2">
          <div className="space-y-1 text-xs font-semibold text-slate-500"><p className="flex items-center gap-1.5"><Clock3 size={14} className="text-amber-500" />{bn(event.allocated_time)} সে.</p><p className="flex items-center gap-1.5"><CircleHelp size={14} className="text-amber-500" />{bn(event.maxScore)}টি প্রশ্ন</p>{upcoming&&<p className="flex items-center gap-1.5 text-rose-800"><CalendarDays size={14} />শুরু {new Intl.DateTimeFormat('bn-BD',{timeZone:'Asia/Dhaka',day:'numeric',month:'long'}).format(new Date(`${event.sdate}T12:00:00+06:00`))}</p>}</div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={()=>{setActiveInfoService(event.id);setShowTournamentInfoModal(true)}} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-600"><Info size={15} className="text-blue-500" />ইনফো</button>
            {upcoming?<span className="inline-flex min-h-11 items-center rounded-full border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-800">আসছে</span>:<button type="button" onClick={()=>quizClickHandlerInLogin(event.id,playerData)} className="inline-flex min-h-11 items-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-500 px-4 text-xs font-bold text-white">খেলুন →</button>}
          </div>
        </div>{seconds!==null&&<div className="mt-3 flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50 p-2.5 text-xs font-bold text-purple-800"><span>শুরু হতে বাকি</span><div className="flex gap-1">{[[Math.floor(seconds/86400),'দিন'],[Math.floor(seconds%86400/3600),'ঘণ্টা'],[Math.floor(seconds%3600/60),'মিনিট'],[seconds%60,'সেকেন্ড']].map(([value,label])=><span key={label} className="min-w-9 rounded-lg border border-purple-100 bg-white px-1 py-1 text-center">{bn(value)}<small className="block text-[8px]">{label}</small></span>)}</div></div>}</div>
      </article>;
    })}</div>
  </section>;
}
