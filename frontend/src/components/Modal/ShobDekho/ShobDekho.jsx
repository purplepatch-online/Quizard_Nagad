"use client";
import {Modal} from '@/components/ui/dialog';
import Services from '@/components/Services/Services';
export default function ShobDekho({showShobDekho,setShowShobDekho}) {
  return <Modal show={showShobDekho} onHide={()=>setShowShobDekho(false)} contentClassName="!p-0 !max-h-[85vh]"><Modal.Header closeButton className="p-4"><Modal.Title>সকল কুইজ</Modal.Title></Modal.Header><Modal.Body><Services /></Modal.Body></Modal>;
}
