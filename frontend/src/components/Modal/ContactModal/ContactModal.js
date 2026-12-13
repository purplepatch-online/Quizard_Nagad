'use client';
import React, { useContext, useEffect, useState } from 'react'
import { dataContext } from '../../../context/DataContext.js';
import activityLogSubmission from '../../../helper/activitylog';
import analyticEvent from '../../../helper/gaEvent';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FaFacebook, FaWhatsapp, FaFacebookMessenger, FaInstagram, FaStar } from "react-icons/fa";
import helpImage from './help.png';

const ContactModal = () => {
  const { playerData } = useContext(dataContext);


  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [feedbackType, setFeedbackType] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const feedbackOptions = [
    "কুইজের মান ভালো",
    "কুইজ কঠিন মনে হচ্ছে",
    "কুইজ সহজ মনে হয়েছে",
    "প্রশ্ন বুঝতে সমস্যা হচ্ছে",
    "সময় কম/বেশি দরকার",
    "উইনার সংখ্যা বাড়াতে অনুরোধ",
    "নতুন ক্যাটাগরি যোগ করা হোক",
    "প্রাইজ বাড়াতে অনুরোধ",
    "আইডিয়া দিন,ক্যাশব্যাক জিতুন",
    "টেকনিক্যাল সমস্যা আছে",
    "অন্যান্য"
  ];

  useEffect(() => {
    let msisdn = null;

    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("contacts", msisdn);
    analyticEvent('contact', 'contact-view')

  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating === 0 && feedbackType !== 'আইডিয়া দিন,ক্যাশব্যাক জিতুন') {
      alert("Please provide a rating.");
      return;
    }

    if (!feedbackType) {
      alert("অনুগ্রহ করে একটি বিষয় নির্বাচন করুন।");
      return;
    }

    setIsSubmitting(true);

    const formUrl = "https://docs.google.com/forms/u/0/d/e/1FAIpQLSckqo3K4149xbMxlpKTx6yrP1CbfZr7oE7NrfXWv9BbAnGUjQ/formResponse";
    const formData = new FormData();

    formData.append("entry.421594502", "Quizard");
    formData.append("entry.1977365583", playerData?.msisdn || "Anonymous");
    formData.append("entry.128970577", rating);
    formData.append("entry.1641694471", feedbackType);
    formData.append("entry.1796519877", feedback);
    formData.append("entry.1987765361", "HELP Page");

    try {
      await fetch(formUrl, {
        method: "POST",
        mode: "no-cors",
        body: formData
      });
      setSubmitted(true);
      setRating(0);
      setFeedbackType("");
      setFeedback("");
    } catch (error) {
      console.error("Error submitting feedback:", error);
      alert("Something went wrong. Please try again later.");
    } finally {
      setIsSubmitting(false);
    }
  };


  const faq = [
    { question: 'হেল্পলাইন নাম্বারটা কি?', answer: <a href="tel:+8801988117755">৮৮০১৯৮৮১১৭৭৫৫</a> },
    { question: 'হেল্পলাইন ফোন করার সময়সূচী?', answer: 'রবিবার থেকে বৃহস্পতিবার সকাল ১০টা থেকে বিকাল ৬ টা পর্যন্ত।' },
    { question: 'সাপোর্ট ইমেইল আইডি কি?', answer: <a href="mailto:quizard.live@gmail.com">quizard.live@gmail.com</a> },
    { question: 'Quizard লিংকটি কি?', answer: <a href="https://www.quizard.live/" target="_blank" rel="noopener noreferrer">https://www.quizard.live/</a> },
    { question: 'Quizard এর ফেসবুক লিংকটি কি?', answer: <a href="https://www.facebook.com/quizard2024" target="_blank" rel="noopener noreferrer">www.fb.com/quizard2024</a> },
  ];

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 pb-24 pt-5">
      <header className="flex flex-col items-center gap-2 rounded-3xl bg-gradient-to-br from-[#2a0b63] to-[#6d28d9] p-5 text-white shadow-[0_12px_24px_-10px_rgba(77,28,145,0.5),inset_0_1px_2px_rgba(255,255,255,0.2)]">
        <img src={helpImage.src || helpImage.default?.src || helpImage.default || helpImage} className="h-14 w-14" alt="" />
        <h1 className="font-ador text-xl font-bold">কুইজার্ড হেল্প</h1>
      </header>
      {faq.map(({ question, answer }) => (
        <Card key={question} variant="clayWhite" className="space-y-1.5 rounded-2xl border border-violet-100 p-4">
          <h2 className="text-sm font-bold text-slate-900">{question}</h2>
          <p className="break-words text-sm leading-6 text-slate-600 [&_a]:text-violet-700 [&_a]:underline-offset-2 hover:[&_a]:underline">{answer}</p>
        </Card>
      ))}
      <Card variant="clayWhite" className="rounded-2xl border border-violet-100 p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-900">আমাদের সাথে সরাসরি যোগাযোগ করুন</h2>
        <div className="flex items-center gap-4 text-2xl text-violet-700">
          <a href="https://www.facebook.com/quizard2024/" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><FaFacebook /></a>
          <a href="https://www.messenger.com/t/quizard2024" target="_blank" rel="noopener noreferrer" aria-label="Messenger"><FaFacebookMessenger /></a>
          <a href="whatsapp://send?phone=+8801988117755" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><FaWhatsapp /></a>
          <a href="https://www.instagram.com/quizard.live" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><FaInstagram /></a>
        </div>
      </Card>
      <Card variant="clayWhite" className="rounded-2xl border border-violet-100 p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-900">আপনার মতামত দিন</h2>
        {submitted ? <p role="status" className="rounded-xl bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-700">মতামত প্রদানের জন্য ধন্যবাদ!</p> : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <fieldset>
              <legend className="mb-1 text-xs font-semibold text-slate-600">রেটিং</legend>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onMouseEnter={() => setHoverRating(star)} onMouseLeave={() => setHoverRating(0)} onFocus={() => setHoverRating(star)} onBlur={() => setHoverRating(0)} onClick={() => setRating(star)} aria-label={`${star} / 5`} aria-pressed={rating === star} className="rounded-md p-0.5 text-2xl transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                    <FaStar color={(hoverRating || rating) >= star ? '#fbbf24' : '#cbd5e1'} />
                  </button>
                ))}
                <span className="ml-2 text-sm text-slate-500">{rating > 0 ? `${rating} / 5` : 'রেটিং দিন'}</span>
              </div>
            </fieldset>
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>মতামতের বিষয়</span>
              <select value={feedbackType} onChange={(event) => setFeedbackType(event.target.value)} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                <option value="">মতামতের বিষয় নির্বাচন করুন</option>
                {feedbackOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>বিস্তারিত</span>
              <textarea placeholder="বিস্তারিত লিখুন..." value={feedback} onChange={(event) => setFeedback(event.target.value)} required={['আইডিয়া দিন,ক্যাশব্যাক জিতুন', 'টেকনিক্যাল সমস্যা আছে', 'অন্যান্য'].includes(feedbackType)} className="min-h-24 w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" />
            </label>
            <Button type="submit" disabled={isSubmitting} className="w-full bg-violet-600 text-white hover:bg-violet-700">{isSubmitting ? 'পাঠানো হচ্ছে...' : 'জমা দিন'}</Button>
          </form>
        )}
      </Card>
    </main>
  );
};

export default ContactModal;
