/** The messengers that can open the site as a Mini App, as they appear in its address. */
export const MESSENGERS = ["telegram", "bale"] as const;
export type Messenger = (typeof MESSENGERS)[number];
