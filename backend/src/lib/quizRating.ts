export function calculateQuizRating(previous: number, score: number) {
 const ratingBefore=Math.max(0,Math.min(60,Number(previous)))
 const roundScore=Math.max(0,Math.min(60,Number(score)))
 const ratingDelta=Math.round(0.6*(roundScore-ratingBefore))
 const ratingAfter=Math.max(0,Math.min(60,ratingBefore+ratingDelta))
 const ratingBand=ratingAfter<=19?1:ratingAfter<=29?2:ratingAfter<=39?3:ratingAfter<=49?4:ratingAfter<=59?5:6
 return {ratingBefore,roundScore,ratingDelta,ratingAfter,ratingBand}
}
