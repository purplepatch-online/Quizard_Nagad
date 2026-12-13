export function getMetaAdPresentation(path, qcid) {
  return path === 'tournament/BCS' && ['289', '295'].includes(String(qcid))
    ? { image: '/banners/campaign/Meta_Ads.jpeg', serviceType: 'BCS', eventId: 149, presentationQcid: '295' }
    : null;
}
