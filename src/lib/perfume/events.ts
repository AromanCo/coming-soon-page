/** Steps the browser may report. The server only adds one to a total per day. */
export const VISIT_EVENTS = [
  "quiz_start",
  "quiz_finish",
  "make_start",
  "card_download",
  "card_share",
  "friend_view",
] as const;

export type VisitEvent = (typeof VISIT_EVENTS)[number];
