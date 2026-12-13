'use client'
import {useState} from 'react'
import TCModal from '@/components/Modal/TCModal/TCModal'
import RefundModal from '@/components/Modal/RefundModal/RefundModal'
export default function LegacyTerms(){
 const [open,setOpen]=useState(true),[refund,setRefund]=useState(false)
 return <><TCModal showTCModal={open} setShowTCModal={setOpen} onUnsubscribe={()=>setRefund(true)}/><RefundModal showRefundModal={refund} onClose={()=>setRefund(false)}/></>
}
