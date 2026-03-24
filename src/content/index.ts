import { createPlayNextNoteMessage, shouldTriggerPlayback } from "./keyboard-filter.js";
import { createSettingsCache } from "./settings-cache.js";

const settingsCache = createSettingsCache();
const docsTextEventIframeSelector = "iframe.docs-texteventtarget-iframe";
const attachedKeydownTargets = new WeakSet<EventTarget>();
const observedDocsIframes = new WeakSet<HTMLIFrameElement>();

function logContent(message: string, details?: unknown): void {
  if (details === undefined) {
    console.log(`[song-typer][content] ${message}`);
    return;
  }

  console.log(`[song-typer][content] ${message}`, details);
}

function resolveEffectiveHost(): string {
  const currentHost = window.location.host;

  if (currentHost) {
    return currentHost;
  }

  try {
    return window.top?.location.host ?? "";
  } catch {
    return currentHost;
  }
}

function shouldSkipWindowListenerForDocsIframe(): boolean {
  try {
    return window.frameElement instanceof HTMLIFrameElement &&
      window.frameElement.classList.contains("docs-texteventtarget-iframe");
  } catch {
    return false;
  }
}

function handleKeydown(event: KeyboardEvent): void {
  const settings = settingsCache.getSnapshot();

  if (!settings) {
    logContent("settings cache empty, hydrating");
    void settingsCache.hydrate();
    return;
  }

  const host = resolveEffectiveHost();

  if (!shouldTriggerPlayback(event, settings, host)) {
    return;
  }

  const message = createPlayNextNoteMessage(host);
  logContent("sending play-next-note", {
    host: message.host,
    key: event.key
  });
  void browser.runtime.sendMessage(message);
}

function attachKeydownListener(target: EventTarget, source: string): void {
  if (attachedKeydownTargets.has(target)) {
    return;
  }

  target.addEventListener("keydown", handleKeydown as EventListener, { capture: true });
  attachedKeydownTargets.add(target);
  logContent("attached keydown listener", { source });
}

function attachDocsIframeListener(iframe: HTMLIFrameElement): void {
  if (observedDocsIframes.has(iframe)) {
    return;
  }

  observedDocsIframes.add(iframe);

  const attachToFrameDocument = () => {
    try {
      const frameDocument = iframe.contentDocument;

      if (!frameDocument) {
        return;
      }

      attachKeydownListener(frameDocument, "google-docs-iframe");
    } catch (error) {
      logContent("failed to attach Docs iframe listener", error);
    }
  };

  iframe.addEventListener("load", attachToFrameDocument);
  attachToFrameDocument();
}

function watchGoogleDocsIframes(): void {
  if (window.top !== window || window.location.host !== "docs.google.com") {
    return;
  }

  const attachExistingIframes = () => {
    const iframes = document.querySelectorAll<HTMLIFrameElement>(docsTextEventIframeSelector);

    iframes.forEach((iframe) => {
      attachDocsIframeListener(iframe);
    });
  };

  attachExistingIframes();

  const observer = new MutationObserver(() => {
    attachExistingIframes();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
}

void settingsCache.hydrate();
logContent("content script ready", {
  host: window.location.host,
  effectiveHost: resolveEffectiveHost()
});

if (!shouldSkipWindowListenerForDocsIframe()) {
  attachKeydownListener(window, "window");
}

watchGoogleDocsIframes();
