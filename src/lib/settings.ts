import { bundledMidiTracks } from "./midi/library.js";

export const settingsStorageKey = "settings";
export const settingsSchemaVersion = 1;

export type ExtensionSettings = {
  enabled: boolean;
  volume: number;
  selectedTrackId: string;
  mutedHosts: string[];
};

export type PersistedSettingsEnvelope = {
  schemaVersion: number;
  data: ExtensionSettings;
};

export type StorageAreaLike = {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

function resolveStorage(): StorageAreaLike {
  if (typeof browser === "undefined" || !browser.storage?.local) {
    throw new Error("browser.storage.local is not available");
  }

  return browser.storage.local as StorageAreaLike;
}

export function createDefaultSettings(): ExtensionSettings {
  const [firstTrack] = bundledMidiTracks;

  if (!firstTrack) {
    throw new Error("expected at least one bundled MIDI track");
  }

  return {
    enabled: true,
    volume: 0.7,
    selectedTrackId: firstTrack.id,
    mutedHosts: []
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

export function normalizeSettings(candidate: unknown): ExtensionSettings {
  const defaults = createDefaultSettings();

  if (!candidate || typeof candidate !== "object") {
    return defaults;
  }

  const data = candidate as Partial<ExtensionSettings>;

  return {
    enabled: typeof data.enabled === "boolean" ? data.enabled : defaults.enabled,
    volume:
      typeof data.volume === "number" && Number.isFinite(data.volume)
        ? Math.min(Math.max(data.volume, 0), 1)
        : defaults.volume,
    selectedTrackId:
      typeof data.selectedTrackId === "string" && bundledMidiTracks.some((track) => track.id === data.selectedTrackId)
        ? data.selectedTrackId
        : defaults.selectedTrackId,
    mutedHosts: isStringArray(data.mutedHosts) ? [...new Set(data.mutedHosts)] : defaults.mutedHosts
  };
}

export function deserializeSettingsEnvelope(candidate: unknown): PersistedSettingsEnvelope {
  if (!candidate || typeof candidate !== "object") {
    return {
      schemaVersion: settingsSchemaVersion,
      data: createDefaultSettings()
    };
  }

  const envelope = candidate as Partial<PersistedSettingsEnvelope>;

  return {
    schemaVersion:
      typeof envelope.schemaVersion === "number" ? envelope.schemaVersion : settingsSchemaVersion,
    data: normalizeSettings(envelope.data)
  };
}

export function serializeSettingsEnvelope(settings: ExtensionSettings): PersistedSettingsEnvelope {
  return {
    schemaVersion: settingsSchemaVersion,
    data: normalizeSettings(settings)
  };
}

export async function loadSettings(storage: StorageAreaLike = resolveStorage()): Promise<ExtensionSettings> {
  const stored = await storage.get(settingsStorageKey);
  return deserializeSettingsEnvelope(stored[settingsStorageKey]).data;
}

export async function saveSettings(
  settings: ExtensionSettings,
  storage: StorageAreaLike = resolveStorage()
): Promise<ExtensionSettings> {
  const normalized = normalizeSettings(settings);

  await storage.set({
    [settingsStorageKey]: serializeSettingsEnvelope(normalized)
  });

  return normalized;
}
