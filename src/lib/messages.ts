import type { ExtensionSettings } from "./settings.js";

export type PlayNextNoteMessage = {
  type: "play-next-note";
  host: string;
};

export type LoadSettingsMessage = {
  type: "load-settings";
};

export type SettingsLoadedMessage = {
  type: "settings-loaded";
  settings: ExtensionSettings;
};

export type UpdateSettingsMessage = {
  type: "update-settings";
  settings: ExtensionSettings;
};

export type ResetProgressionMessage = {
  type: "reset-progression";
  trackId?: string;
};

export type PreviewTrackMessage = {
  type: "preview-track";
  trackId?: string;
};

export type ExtensionMessage =
  | LoadSettingsMessage
  | PlayNextNoteMessage
  | PreviewTrackMessage
  | ResetProgressionMessage
  | SettingsLoadedMessage
  | UpdateSettingsMessage;

export function isPlayNextNoteMessage(message: unknown): message is PlayNextNoteMessage {
  if (!message || typeof message !== "object") {
    return false;
  }

  return (
    "type" in message &&
    "host" in message &&
    (message as PlayNextNoteMessage).type === "play-next-note" &&
    typeof (message as PlayNextNoteMessage).host === "string"
  );
}

export function isLoadSettingsMessage(message: unknown): message is LoadSettingsMessage {
  return Boolean(message) && typeof message === "object" && (message as LoadSettingsMessage).type === "load-settings";
}

export function isUpdateSettingsMessage(message: unknown): message is UpdateSettingsMessage {
  return (
    Boolean(message) &&
    typeof message === "object" &&
    (message as UpdateSettingsMessage).type === "update-settings" &&
    typeof (message as UpdateSettingsMessage).settings === "object"
  );
}

export function isResetProgressionMessage(message: unknown): message is ResetProgressionMessage {
  return (
    Boolean(message) &&
    typeof message === "object" &&
    (message as ResetProgressionMessage).type === "reset-progression"
  );
}

export function isPreviewTrackMessage(message: unknown): message is PreviewTrackMessage {
  return (
    Boolean(message) &&
    typeof message === "object" &&
    (message as PreviewTrackMessage).type === "preview-track"
  );
}
