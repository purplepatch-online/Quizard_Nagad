'use client';

import '@/styles/arcade.css';

/**
 * Payment result screens in the arcade style.
 * - failed: red neon GAME OVER with Try again / Home.
 * - cancelled: the player stopped on Nagad's page; no money was taken.
 * - pending: Nagad has not confirmed yet; "Check again".
 */
export default function GameOver({ variant = 'failed', onRetry, onHome, onCheckAgain, checking, overlay = true }) {
  const card = variant === 'pending' ? (
    <div className="arc-cabinet">
      <p className="arc-eyebrow">PLEASE WAIT</p>
      <h2 className="arc-title">LOADING...</h2>
      <p className="arc-text">নগদ থেকে আপনার পেমেন্ট এখনো নিশ্চিত হয়নি। কিছুক্ষণ পর আবার দেখুন।</p>
      <button type="button" className="arc-btn" onClick={onCheckAgain} disabled={checking}>
        {checking ? 'Checking…' : '↻ Check again'}
      </button>
      <button type="button" className="arc-ghost" onClick={onHome}>Home</button>
    </div>
  ) : variant === 'cancelled' ? (
    <div className="arc-cabinet">
      <p className="arc-eyebrow">PAUSED</p>
      <h2 className="arc-title">PAYMENT CANCELLED</h2>
      <p className="arc-text">আপনি নগদের পেজে পেমেন্ট বাতিল করেছেন। <strong>কোনো টাকা কাটা হয়নি।</strong></p>
      <div className="arc-row">
        <button type="button" className="arc-btn" onClick={onRetry}>Try again</button>
        <button type="button" className="arc-ghost" onClick={onHome}>Home</button>
      </div>
    </div>
  ) : (
    <div className="arc-cabinet is-red">
      <p className="arc-eyebrow">PAYMENT FAILED</p>
      <h2 className="arc-gameover" data-text="GAME OVER">GAME OVER</h2>
      <p className="arc-text">
        Your payment was unsuccessful. Keep enough balance in your Nagad account and try again.
        <br />
        আপনার পেমেন্ট সফল হয়নি। নগদ অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স রেখে আবার চেষ্টা করুন।
      </p>
      <div className="arc-row">
        <button type="button" className="arc-btn" onClick={onRetry}>Try again</button>
        <button type="button" className="arc-ghost" onClick={onHome}>Home</button>
      </div>
    </div>
  );

  return overlay
    ? <div className="arc-overlay" role="dialog" aria-modal="true">{card}</div>
    : <div className="arc-page">{card}</div>;
}
