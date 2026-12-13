/**
 * Utility functions for local timezone resolution, date formatting, and Bengali numeral conversion.
 */

/**
 * Resolves the client's local timezone
 */
export function getUserTimeZone() {
  if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  return 'Asia/Dhaka';
}

/**
 * Parses UTC timestamp into client local calendar date (day, month 0-indexed, year)
 * @param {string|Date|number} dateInput 
 */
export function parseUtcToLocalDate(dateInput) {
  const timeZone = getUserTimeZone();
  const d = new Date(dateInput);
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    });
    const parts = formatter.formatToParts(d);
    const day = parseInt(parts.find(p => p.type === 'day')?.value || d.getDate(), 10);
    const month = parseInt(parts.find(p => p.type === 'month')?.value || (d.getMonth() + 1), 10) - 1; // 0-indexed
    const year = parseInt(parts.find(p => p.type === 'year')?.value || d.getFullYear(), 10);
    return { day, month, year, timeZone };
  } catch {
    return { day: d.getDate(), month: d.getMonth(), year: d.getFullYear(), timeZone };
  }
}

/**
 * Alias for parseUtcToLocalDate
 */
export const getLocalDayAndMonth = parseUtcToLocalDate;

/**
 * Calculates number of days in a given month of a year
 * @param {number} year 
 * @param {number} monthIdx (0-11)
 */
export function getDaysInMonth(year, monthIdx) {
  return new Date(year, monthIdx + 1, 0).getDate();
}

/**
 * Converts English number/digits to Bengali digits string
 * @param {number|string} num 
 */
export function toBengaliNumber(num) {
  if (num === null || num === undefined) return "০";
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/[0-9]/g, (d) => bengaliDigits[parseInt(d, 10)]);
}

import { getBandTextColor as getQuizBandTextColor, getPerformanceBand as getQuizPerformanceBand, getBandBadgeStyle as getQuizBandBadgeStyle } from '../config/quizConfig';

export const getBandTextColor = getQuizBandTextColor;
export const getPerformanceBand = getQuizPerformanceBand;
export const getBandBadgeStyle = getQuizBandBadgeStyle;
