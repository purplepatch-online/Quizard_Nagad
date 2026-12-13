"use client";
import {useContext} from 'react';
import useEventCatalog from '@/hooks/useEventCatalog';
import {eventAvailability} from '@/lib/eventCatalog';
import {dataContext} from '@/context/DataContext';
export default function Services() {
  const {activeEvents,playerData}=useEventCatalog();
  const {quizClickHandlerInLogin,setActiveInfoService,setShowTournamentInfoModal}=useContext(dataContext);
  return <div className="grid grid-cols-1 gap-4 px-4 pb-24 pt-4 sm:grid-cols-2">{activeEvents.map(event=><article key={event.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><img src={event.banner_url || '/logo512.png'} alt={event.name} className="aspect-[2/1] w-full object-cover" /><h2 className="px-4 pt-3 font-bold text-slate-900">{event.name}</h2><div className="flex gap-2 p-4"><button type="button" onClick={()=>{setActiveInfoService(event.id);setShowTournamentInfoModal(true)}} className="rounded-xl bg-purple-50 px-4 py-2 text-sm font-bold text-purple-700">ইনফো</button><button type="button" disabled={eventAvailability(event)!=='playable'} onClick={()=>quizClickHandlerInLogin(event.id,playerData)} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{eventAvailability(event)==='upcoming'?'আসছে':'খেলুন'}</button></div></article>)}</div>;
}
