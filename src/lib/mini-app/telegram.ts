import type { MessengerApp } from "./messenger";

/**
 * Speaks to Telegram through its documented web events
 * (https://core.telegram.org/api/web-events). Telegram's own script does the
 * same, but it lives on telegram.org, which does not open for many people in
 * Iran even while their Telegram works.
 */
const WEB_CLIENT = "https://web.telegram.org";
const LINK_HOSTS = ["t.me", "telegram.me"];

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

export function connectTelegram(): MessengerApp | null {
  const app: TelegramWindow = window;
  const post = findPost(app);
  if (!post) return null;

  const backs = new Set<() => void>();
  const insets = { safe_area_changed: 0, content_safe_area_changed: 0 };

  const receive: Receive = (event, data) => {
    if (event === "back_button_pressed") backs.forEach((run) => run());
    if (event === "safe_area_changed" || event === "content_safe_area_changed") {
      const bottom = (data as { bottom?: unknown } | null)?.bottom;
      insets[event] = typeof bottom === "number" && bottom > 0 ? bottom : 0;
      const total = insets.safe_area_changed + insets.content_safe_area_changed;
      document.documentElement.style.setProperty("--app-bottom", `${total}px`);
    }
  };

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

  const openLink = (address: string) => {
    const url = new URL(address);
    if (LINK_HOSTS.includes(url.hostname)) {
      post("web_app_open_tg_link", { path_full: url.pathname + url.search });
    } else {
      post("web_app_open_link", { url: url.href });
    }
  };

  return {
    start() {
      const color = "#f0eeef";
      post("web_app_ready");
      post("web_app_expand");
      post("web_app_set_header_color", { color });
      post("web_app_set_background_color", { color });
      post("web_app_set_bottom_bar_color", { color });
      // Pulling the page down must scroll it, not close it.
      post("web_app_setup_swipe_behavior", { allow_vertical_swipe: false });
      post("web_app_request_safe_area");
      post("web_app_request_content_safe_area");
    },
    showBack: (visible) => post("web_app_setup_back_button", { is_visible: visible }),
    onBack(run) {
      backs.add(run);
      return () => void backs.delete(run);
    },
    openLink,
    share: (url, text) => openLink(`https://t.me/share/url?${query({ url, text })}`),
  };
}

/** Like a form, but with %20 for a space, which every client reads correctly. */
export const query = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
