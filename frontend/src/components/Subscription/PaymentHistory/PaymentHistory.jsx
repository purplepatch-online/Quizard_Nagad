"use client";

import React, { useContext, useEffect, useMemo, useState } from "react";
import { dataContext } from "../../../context/DataContext.js";
import { fetchPaymentHistory } from "../../../services";
import { toRows, normalizePayment, isCancellationRecord, getVisiblePayments, formatPaymentDate } from "@/utils/paymentHistory";
import { convertToBengaliNumber } from "../../BannerPart3/helper";
import activityLogSubmission from "../../../helper/activitylog";
import { logEvent } from "../../../helper/gaEvent";

const SERVICE_NAMES = {
  Daily: "ইসলামিক কুইজ চ্যালেঞ্জ",
  Tournament: "কুইজ টুর্নামেন্ট",
  Sports: "স্পোর্টস কুইজ অ্যারেনা",
  BCS: "মাইন্ড মাস্টার্স কুইজ",
};

const PaymentHistory = ({ initialPaymentHistory = [] }) => {
  const { token } = useContext(dataContext);
  const [data, setData] = useState(() => toRows(initialPaymentHistory).map(normalizePayment));
  useEffect(() => {
    activityLogSubmission("payment_history");
    logEvent("view_payment_history");
  }, []);

  useEffect(() => {
    if (toRows(initialPaymentHistory).length || !token) return;

    let active = true;
    fetchPaymentHistory(token)
      .then((response) => {
        if (active) setData(toRows(response).map(normalizePayment));
      })
      .catch(() => {
        if (active) setData([]);
      });

    return () => {
      active = false;
    };
  }, [initialPaymentHistory, token]);

  const payments = useMemo(() => getVisiblePayments(data), [data]);

  return (
    <section className="px-4 pb-24">
      <h1 className="mb-3.5 font-ador text-xl font-extrabold tracking-tight text-slate-900">পেমেন্ট হিস্ট্রি</h1>
      {payments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
          এখনো কোনো পেমেন্ট হিস্ট্রি পাওয়া যায়নি।
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {payments.map((payment) => (
            <article key={payment.id} className="flex items-center justify-between gap-4 rounded-[18px] border border-slate-200 bg-white px-[18px] py-4 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
              <div className="min-w-0">
                <h2 className="font-ador text-[15px] font-bold text-slate-900">
                  {SERVICE_NAMES[payment.serviceType] || payment.serviceType}
                </h2>
                <p className="mt-1 text-base text-slate-800">৳{convertToBengaliNumber(payment.amount)}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm text-slate-800">
                  {payment.paymentDate ? formatPaymentDate(payment.paymentDate) : "তারিখ পাওয়া যায়নি"}
                </p>
                {isCancellationRecord(payment) && (
                  <span className="mt-1 inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                    {String(payment.status).toLowerCase() === 'expired' ? 'মেয়াদ শেষ' : 'বাতিল'}
                  </span>
                )}
                {payment.duration != null && (
                  <span className="text-[11px] text-slate-400">
                    {convertToBengaliNumber(payment.duration)} দিনের জন্য
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default PaymentHistory;
