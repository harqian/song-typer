import type { PlayNextNoteMessage } from "../lib/messages.js";
import type { ContentSettingsSnapshot } from "./settings-cache.js";
import { isBlockedTypingTarget } from "./editable-targets.js";

const modifierOnlyKeys = new Set([
  "Alt",
  "CapsLock",
  "Control",
  "Fn",
  "Hyper",
  "Meta",
  "OS",
  "Shift",
  "Super"
]);

const allowedNonCharacterKeys = new Set(["Backspace", "Delete", "Enter", "Spacebar"]);

export function shouldTriggerPlayback(
  event: KeyboardEvent,
  settings: ContentSettingsSnapshot | null,
  host: string
): boolean {
  if (!settings?.enabled || settings.mutedHosts.includes(host)) {
    return false;
  }

  if (isBlockedTypingTarget(event.target)) {
    return false;
  }

  if (event.defaultPrevented || event.isComposing || event.repeat) {
    return false;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }

  if (modifierOnlyKeys.has(event.key) || event.key === "Dead" || event.key === "Process") {
    return false;
  }

  return event.key.length === 1 || allowedNonCharacterKeys.has(event.key);
}

export function createPlayNextNoteMessage(host: string): PlayNextNoteMessage {
  return {
    type: "play-next-note",
    host
  };
}
