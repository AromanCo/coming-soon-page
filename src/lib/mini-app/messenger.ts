import { sharedValue } from "@/lib/shared-value";
import { connectBale } from "./bale";
import type { Messenger } from "./names";
import { connectTelegram } from "./telegram";

/** What the Mini App needs from the messenger around it. */
export type MessengerApp = {
  /** Shows the page at full height, in the site's own colour. */
  start: () => void;
  showBack: (visible: boolean) => void;
  /** Returns a function that stops listening. */
  onBack: (run: () => void) => () => void;
  openLink: (url: string) => void;
  /** Lets the person pick a chat; nothing is sent without them. */
  share: (url: string, text: string) => void;
};

/** Null on the site itself, and when a Mini App address is opened in an ordinary browser. */
export const messengerApp = sharedValue<MessengerApp | null>(null);

export const connect = (messenger: Messenger): MessengerApp | null =>
  messenger === "telegram" ? connectTelegram() : connectBale();
