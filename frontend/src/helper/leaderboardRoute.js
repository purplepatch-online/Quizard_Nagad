const LEADERBOARD_CATEGORY_BY_EVENT_ID = Object.freeze({
  34: 'islamic',
  75: 'sports',
  149: 'bcs',
  150: 'tournament',
});

export function getLeaderboardRoute(eventId) {
  const category = LEADERBOARD_CATEGORY_BY_EVENT_ID[Number(eventId)];
  return category ? `/leaderboard?category=${category}` : `/leaderboard?category=event-${Number(eventId)}`;
}
