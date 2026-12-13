// Price override is restricted to the validated Starcom tournament attribution.
export function starcomOfferAmount(attribution: any, eventId: number, catalogAmount: number) {
  return Number(attribution?.campaign_id) === 301 && eventId === 150 ? 40 : catalogAmount
}
