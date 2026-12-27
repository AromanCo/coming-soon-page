import { sharedValue } from "@/lib/shared-value";

/**
 * Speaks to Telegram through its documented web events
 * (https://core.telegram.org/api/web-events). Telegram's own script does the
 * same, but it lives on telegram.org, which does not open for many people in
 * Iran even while their Telegram works.
 */
const WEB_CLIENT = "https://web.telegram.org";
const LINK_HOSTS = ["t.me", "telegram.me"];
const GROUND = "#f0eeef";

/** Asking for the number arrived in this version of Mini Apps. */
const PHONE_SINCE = [6, 9];
const PHONE_WAIT_MS = 8_000;

/** The bot's public name. While it is empty, everything that needs a bot stays off. */
const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT?.trim().replace(/^@/u, "") ?? "";

/** Opens a perfume's card inside Telegram, or null without a bot. */
export const cardInTelegram = (code: string) => (BOT ? `https://t.me/${BOT}?startapp=${code}` : null);

export type TelegramApp = {
  /** Who opened it, signed by Telegram. Leaves the page only when a perfume is kept. */
  launchData: string;
  /** What the link that opened it carried after `startapp=`. */
  startParam: string;
  /** Shows the page at full height, in the site's own colour. */
  start: () => void;
  showBack: (visible: boolean) => void;
  /** Returns a function that stops listening. */
  onBack: (run: () => void) => () => void;
  openLink: (url: string) => void;
  /** Lets the person pick a chat; nothing is sent without them. */
  share: (url: string, text: string) => void;
  /** A small tap in the hand. */
  buzz: (kind: "touch" | "done") => void;
  /**
   * Null when there is no bot, or this Telegram is too old for it. Otherwise asks
   * for the number and answers with Telegram's signed contact, or says why not.
   * `onShared` runs once the person agreed, while the contact is still on its way.
   */
  askPhone: ((onShared: () => void) => Promise<{ contact: string } | "refused" | "lost">) | null;
};

/** Null on the site itself, and when the Mini App is opened in an ordinary browser. */
export const telegramApp = sharedValue<TelegramApp | null>(null);

export const buzz = (kind: "touch" | "done") => telegramApp.get()?.buzz(kind);

type Receive = (event: string, data?: unknown) => void;
type TelegramWindow = Window & {
  TelegramWebviewProxy?: { postEvent: (event: string, data: string) => void };
  Telegram?: { WebView: { receiveEvent: Receive } };
  TelegramGameProxy?: { receiveEvent: Receive };
};

function findPost(app: TelegramWindow) {
  const proxy = app.TelegramWebviewProxy;
  if (proxy) return (event: string, data: object | "" = "") => proxy.postEvent(event, JSON.stringify(data));
  if (app.parent !== app) {
    return (event: string, data: object | "" = "") =>
      app.parent.postMessage(JSON.stringify({ eventType: event, eventData: data }), WEB_CLIENT);
  }
  return null;
}

const field = (data: unknown, name: string) =>
  typeof data === "object" && data !== null ? (data as Record<string, unknown>)[name] : undefined;

function isAtLeast(version: string, [major, minor]: number[]) {
  const [ownMajor = 0, ownMinor = 0] = version.split(".").map(Number);
  return ownMajor > major || (ownMajor === major && ownMinor >= minor);
}

/** Like a form, but with %20 for a space, which every client reads correctly. */
const query = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");

export function connectTelegram(): TelegramApp | null {
  const app: TelegramWindow = window;
  const post = findPost(app);
  if (!post) return null;

  // Read now: the first change of screen drops it from the address.
  const launch = new URLSearchParams(app.location.hash.slice(1));
  const startParam = new URLSearchParams(app.location.search).get("tgWebAppStartParam") ?? "";

  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const on = (event: string, run: (data: unknown) => void) => {
    const all = listeners.get(event) ?? new Set();
    listeners.set(event, all.add(run));
    return () => void all.delete(run);
  };
  const receive: Receive = (event, data) => [...(listeners.get(event) ?? [])].forEach((run) => run(data));

  // The phone and desktop apps call one of these; the web client sends messages.
  app.Telegram = { WebView: { receiveEvent: receive } };
  app.TelegramGameProxy = { receiveEvent: receive };
  app.addEventListener("message", (message: MessageEvent<unknown>) => {
    if (message.source !== app.parent || message.origin !== WEB_CLIENT) return;
    try {
      const { eventType, eventData } = JSON.parse(String(message.data)) as Record<string, unknown>;
      if (typeof eventType === "string") receive(eventType, eventData);
    } catch {
      // Not an event.
    }
  });

  const edges = { safe_area_changed: 0, content_safe_area_changed: 0 };
  for (const event of Object.keys(edges) as (keyof typeof edges)[]) {
    on(event, (data) => {
      const bottom = field(data, "bottom");
      edges[event] = typeof bottom === "number" && bottom > 0 ? bottom : 0;
      const total = edges.safe_area_changed + edges.content_safe_area_changed;
      document.documentElement.style.setProperty("--app-bottom", `${total}px`);
    });
  }

  /** The next event of this name, or undefined after a while. */
  const next = (event: string, fits: (data: unknown) => boolean = () => true, wait = PHONE_WAIT_MS) =>
    new Promise<unknown>((resolve) => {
      const finish = (data?: unknown) => {
        clearTimeout(timer);
        stop();
        resolve(data);
      };
      const timer = setTimeout(finish, wait);
      const stop = on(event, (data) => fits(data) && finish(data));
    });

  const askPhone = async (onShared: () => void) => {
    // The person may take their time with Telegram's question.
    const answer = next("phone_requested", undefined, 10 * 60_000);
    post("web_app_request_phone");
    if (field(await answer, "status") !== "sent") return "refused" as const;
    onShared();

    // Telegram's servers need a moment before they hand over the signed contact.
    const until = Date.now() + PHONE_WAIT_MS;
    for (let turn = 1; Date.now() < until; turn++) {
      const id = `phone${Date.now()}`;
      const reply = next("custom_method_invoked", (data) => field(data, "req_id") === id, until - Date.now());
      post("web_app_invoke_custom_method", { req_id: id, method: "getRequestedContact", params: {} });
      let contact = field(await reply, "result");
      // Telegram for macOS puts the text in quotes.
      if (typeof contact === "string" && /^".*"$/u.test(contact)) contact = JSON.parse(contact) as unknown;
      if (typeof contact === "string" && contact) return { contact };
      await new Promise((resolve) => setTimeout(resolve, turn * 100));
    }
    return "lost" as const;
  };

  const openLink = (address: string) => {
    const url = new URL(address);
    if (LINK_HOSTS.includes(url.hostname)) {
      post("web_app_open_tg_link", { path_full: url.pathname + url.search });
    } else {
      post("web_app_open_link", { url: url.href });
    }
  };

  return {
    launchData: (BOT && launch.get("tgWebAppData")) || "",
    startParam,
    start() {
      post("web_app_ready");
      post("web_app_expand");
      post("web_app_set_header_color", { color: GROUND });
      post("web_app_set_background_color", { color: GROUND });
      post("web_app_set_bottom_bar_color", { color: GROUND });
      // Pulling the page down must scroll it, not close it.
      post("web_app_setup_swipe_behavior", { allow_vertical_swipe: false });
      post("web_app_request_safe_area");
      post("web_app_request_content_safe_area");
    },
    showBack: (visible) => post("web_app_setup_back_button", { is_visible: visible }),
    onBack: (run) => on("back_button_pressed", run),
    openLink,
    share: (url, text) => openLink(`https://t.me/share/url?${query({ url, text })}`),
    buzz: (kind) =>
      post(
        "web_app_trigger_haptic_feedback",
        kind === "done"
          ? { type: "notification", notification_type: "success" }
          : { type: "impact", impact_style: "light" },
      ),
    askPhone: BOT && isAtLeast(launch.get("tgWebAppVersion") ?? "", PHONE_SINCE) ? askPhone : null,
  };
}
