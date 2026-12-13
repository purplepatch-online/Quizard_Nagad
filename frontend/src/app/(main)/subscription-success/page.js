"use client";

import { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function SubscriptionSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const rawUrl = searchParams.get("url");
    const status = searchParams.get("status") || "PENDING";
    const reference = searchParams.get("reference") || "";
    const serviceType = searchParams.get("service_type");
    const requestId = searchParams.get("subscription_request_id");

    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        if (status && !parsed.searchParams.has("status")) {
          parsed.searchParams.set("status", status);
        }
        if (reference && !parsed.searchParams.has("reference")) {
          parsed.searchParams.set("reference", reference);
        }
        if (serviceType && !parsed.searchParams.has("service_type")) {
          parsed.searchParams.set("service_type", serviceType);
        }
        if (requestId) parsed.searchParams.set("subscription_request_id", requestId);
        window.location.replace(parsed.toString());
        return;
      } catch {
        // Fall back to relative navigation below
      }
    }

    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (reference) params.set("reference", reference);
    if (serviceType) params.set("service_type", serviceType);
    if (requestId) params.set("subscription_request_id", requestId);

    router.replace(`/?${params.toString()}`);
  }, [router, searchParams]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#039855] border-t-transparent mb-4" />
      <p className="text-base font-semibold text-gray-700">সাবস্ক্রিপশন সম্পন্ন হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...</p>
    </div>
  );
}

export default function SubscriptionSuccessPage() {
  return (
    <Suspense fallback={null}>
      <SubscriptionSuccessContent />
    </Suspense>
  );
}
