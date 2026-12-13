"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QuizPage from "@/views/QuizPage/QuizPage";
import { FaGamepad } from "react-icons/fa6";

export default function QuizPageClient() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get("eventId");
  const router = useRouter();

  if (!eventId || isNaN(parseInt(eventId))) {
    return (
      <div
        className="quizPageBody"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100dvh",
          fontFamily: "'Noto Sans Bengali', sans-serif",
          padding: "20px",
          textAlign: "center"
        }}
      >
        <div style={{ 
          background: "rgba(255, 255, 255, 0.9)",
          backdropFilter: "blur(10px)",
          padding: "40px 30px",
          borderRadius: "24px",
          boxShadow: "0 15px 35px rgba(0,0,0,0.15)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          maxWidth: "400px",
          width: "100%",
          border: "1px solid rgba(255, 255, 255, 0.2)"
        }}>
          <div style={{
            background: "linear-gradient(135deg, #FF0066 0%, #FF66AA 100%)",
            padding: "20px",
            borderRadius: "50%",
            marginBottom: "24px",
            boxShadow: "0 8px 16px rgba(255, 0, 102, 0.2)"
          }}>
            <FaGamepad size={60} color="white" />
          </div>
          
          <h2 style={{ 
            color: "#333", 
            fontSize: "24px", 
            fontWeight: "700",
            marginBottom: "12px",
            lineHeight: "1.4"
          }}>
            একটি কুইজ নির্বাচন করুন
          </h2>
          
          <p style={{ 
            color: "#666", 
            marginBottom: "32px", 
            fontSize: "16px",
            lineHeight: "1.6"
          }}>
            আপনি আমাদের সরাসরি কুইজ পাতায় এসেছেন। খেলার জন্য অনুগ্রহ করে কুইজ তালিকা থেকে একটি কুইজ বেছে নিন।
          </p>
          
          <button
            onClick={() => router.push("/tournaments")}
            style={{
              padding: "14px 40px",
              background: "#FF0066",
              color: "white",
              border: "none",
              borderRadius: "50px",
              fontSize: "18px",
              fontWeight: "700",
              cursor: "pointer",
              transition: "all 0.3s ease",
              boxShadow: "0 6px 20px rgba(255, 0, 102, 0.3)",
              width: "100%"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-2px)";
              e.currentTarget.style.boxShadow = "0 8px 25px rgba(255, 0, 102, 0.4)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "0 6px 20px rgba(255, 0, 102, 0.3)";
            }}
          >
            কুইজ তালিকা
          </button>
        </div>
      </div>
    );
  }

  return <QuizPage />;
}
