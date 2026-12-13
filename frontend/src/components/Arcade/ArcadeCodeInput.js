'use client';

import { useRef, useState } from 'react';
import '@/styles/arcade.css';

/**
 * Six glowing digit boxes drawn over ONE real input, so typing, paste and SMS autofill
 * (autocomplete="one-time-code") all work. Calls onComplete when the 6th digit arrives.
 */
export default function ArcadeCodeInput({ name = 'otp', value, onChange, onComplete, disabled, error, id = 'arcade-code', describedBy }) {
  const inputRef = useRef(null);
  const [focused, setFocused] = useState(false);
  const digits = value.split('');

  function handle(event) {
    const next = event.target.value.replace(/\D/g, '').slice(0, 6);
    onChange(next);
    if (next.length === 6 && value.length !== 6) onComplete?.(next);
  }

  return (
    <div className={`arc-code${error ? ' is-error' : ''}`} onClick={() => inputRef.current?.focus()}>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        value={value}
        onChange={handle}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        autoFocus
        required
        aria-label="৬ সংখ্যার কোড"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
      />
      {Array.from({ length: 6 }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`arc-box${digits[index] ? ' is-filled' : ''}${focused && index === Math.min(value.length, 5) && !digits[index] ? ' is-active' : ''}`}
        >
          {digits[index] || ''}
        </span>
      ))}
    </div>
  );
}

/** 0:30 style countdown text. */
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
