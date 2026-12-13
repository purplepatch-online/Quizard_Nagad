export const EVENT_ID = {
  DAILY_EVENT: 34,
  WEEKLY_EVENT: 75,
  TOURNAMENT_EVENT: 150,
  KANAN_TO_GAZA_EVENT: 157,
  BCS_EVENT: 149,
};

export const EventId_to_ServiceType = {
    80: 'NewYearTournament',
    [EVENT_ID.DAILY_EVENT]: 'Daily',
    [EVENT_ID.WEEKLY_EVENT]: 'Sports',
    [EVENT_ID.TOURNAMENT_EVENT]: 'Tournament',
    [EVENT_ID.KANAN_TO_GAZA_EVENT]: 'KananTournament',
    [EVENT_ID.BCS_EVENT]: 'BCS',
};
