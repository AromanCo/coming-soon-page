import type { MessengerApp } from "./messenger";
import { query } from "./telegram";

/** Bale asks for its own script (https://docs.bale.ai/miniapp); only its address is ours to keep. */
export const BALE_SCRIPT = "https://tapi.bale.ai/miniapp.js";

type BaleWebApp = {
  /** False in an ordinary browser and in versions of Bale without Mini Apps. */
  isMiniAppSupported: boolean;
  ready: () => void;
  expand: () => void;
  setHeaderColor: (color: string) => void;
  openLink: (url: string) => void;
  BackButton: {
    show: () => void;
    hide: () => void;
    onClick: (run: () => void) => void;
    offClick: (run: () => void) => void;
  };
};

export function connectBale(): MessengerApp | null {
  const bale = (window as Window & { Bale?: { WebApp?: BaleWebApp } }).Bale?.WebApp;
  if (!bale?.isMiniAppSupported) return null;

  return {
    start() {
      bale.ready();
      bale.expand();
      bale.setHeaderColor("#f0eeef");
    },
    showBack: (visible) => (visible ? bale.BackButton.show() : bale.BackButton.hide()),
    onBack(run) {
      bale.BackButton.onClick(run);
      return () => bale.BackButton.offClick(run);
    },
    openLink: (url) => bale.openLink(url),
    share: (url, text) => bale.openLink(`https://ble.ir/share?${query({ url, text })}`),
  };
}
