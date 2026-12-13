"use client";
import React from 'react';
import { getBandTextColor, getRatingBandStyle } from '@/config/quizConfig';

/**
 * Universal UserName Component
 * Guarantees that any player/user name rendered across the application is bound to
 * the color corresponding to their active rating band (derived from .NET backend enum & latest quiz game rating).
 *
 * Props:
 * - name: string (User's display name or mobile fallback)
 * - rating: number | string (Rating score 0-60)
 * - ratingBand: string (e.g. 'Brainy', 'Thinker', 'Specialist', 'Expert', 'Master', 'Grandmaster')
 * - isDarkBg: boolean (true for dark gradient / purple surfaces, false for light cards / modals)
 * - className: string (Tailwind or custom CSS class)
 * - style: object (Additional inline styles)
 * - showBandBadge: boolean (Optional small band indicator pill next to the name)
 * - as: string (HTML element type: 'span', 'div', 'h2', 'h3', etc. Default: 'span')
 * - fallback: string (Fallback text if name is empty)
 */
export default function UserName({
  name,
  rating,
  ratingBand,
  isDarkBg = false,
  className = '',
  style = {},
  showBandBadge = false,
  as: Component = 'span',
  fallback = 'কুইজার্ড প্লেয়ার',
  children,
  ...rest
}) {
  const displayName = name && String(name).trim() !== '' ? String(name).trim() : fallback;
  const ratingOrBand = ratingBand || rating;
  const color = getBandTextColor(ratingOrBand, isDarkBg);

  const combinedStyle = {
    color,
    ...style,
  };

  return (
    <Component className={className} style={combinedStyle} {...rest}>
      {children || displayName}
      {showBandBadge && ratingOrBand && (
        <span
          className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold leading-none"
          style={getRatingBandStyle(ratingOrBand)}
        >
          {ratingBand || rating}
        </span>
      )}
    </Component>
  );
}
