import { PERFORMANCE_BANDS, PERFORMANCE_BANDS_MAP, getPerformanceBand } from "../config/quizConfig";

export const getRatingValue = (source, fallback = 0) =>
  Number(
    source?.maxCurrentRating ??
    source?.rating ??
    source?.current_rating ??
    source?.CurrentRating ??
    fallback
  );

export const resolveUserBand = (source, fallback = 0) => {
  if (!source) return PERFORMANCE_BANDS[0];
  if (typeof source === 'object') {
    if (source.rating_band) {
      const key = String(source.rating_band).trim().toLowerCase();
      if (PERFORMANCE_BANDS_MAP[key]) return PERFORMANCE_BANDS_MAP[key];
      const matched = PERFORMANCE_BANDS.find(
        (b) => b.title.toLowerCase() === key || b.bengaliTitle === key
      );
      if (matched) return matched;
    }
    const val = getRatingValue(source, fallback);
    return getPerformanceBand(val);
  }
  if (typeof source === 'string') {
    const key = source.trim().toLowerCase();
    if (PERFORMANCE_BANDS_MAP[key]) return PERFORMANCE_BANDS_MAP[key];
    const matched = PERFORMANCE_BANDS.find(
      (b) => b.title.toLowerCase() === key || b.bengaliTitle === key
    );
    if (matched) return matched;
    if (!isNaN(Number(key))) return getPerformanceBand(Number(key));
  }
  return getPerformanceBand(Number(source) || fallback);
};

export const getUserRatingBandColor = (source, darkSurface = true, fallback = 0) => {
  const band = resolveUserBand(source, fallback);
  return darkSurface ? band.darkTextColor : band.lightTextColor;
};
