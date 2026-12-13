export function getBkashOfferPresentation(path, qcid) {
  const campaignId = String(qcid);
  if (path === 'campaign' && campaignId === '301') return {
    image: '/banners/campaign/starcom-301.png', loginRevealDelayMs: 3000,
    eventId: 150, serviceType: 'Tournament', price: 40, width: 720, height: 1080,
  };
  // QCID 302 GG_NewQuizTournament: same flow as 177 (login after 3 s, Quiz Tournament ৳40),
  // on /campaign or its own slug URL, with the Golden Goose Style A poster.
  if (campaignId === '302') return {
    image: '/banners/campaign/gg_quiz_tournament_302.jpg', loginRevealDelayMs: 3000,
    eventId: 150, serviceType: 'Tournament', price: 40, width: 1080, height: 2160,
  };
  const goldenGooseLanding = (path === 'campaign3' && ['177', '288'].includes(campaignId))
    || (path === 'campaign' && campaignId === '281');
  return goldenGooseLanding
    ? { image: '/banners/campaign/bkash_offer.jpeg', loginRevealDelayMs: 3000, eventId: 150, serviceType: 'Tournament', price: 40 }
    : path === 'campaign3' && campaignId === '46'
      ? { image: '/banners/campaign/bkash_offer_46_redmi.jpg', loginRevealDelayMs: 3000, width: 720, height: 1080 }
    : null;
}
