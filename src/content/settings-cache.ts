import {
  deserializeSettingsEnvelope,
  loadSettings,
  type ExtensionSettings
} from "../lib/settings.js";

export type ContentSettingsSnapshot = Pick<ExtensionSettings, "enabled" | "mutedHosts">;
type StorageChangeMap = Record<string, { newValue?: unknown }>;

function toSnapshot(settings: ExtensionSettings): ContentSettingsSnapshot {
  return {
    enabled: settings.enabled,
    mutedHosts: [...settings.mutedHosts]
  };
}

export function createSettingsCache() {
  let snapshot: ContentSettingsSnapshot | null = null;
  let inFlightHydration: Promise<ContentSettingsSnapshot> | null = null;

  async function hydrate(): Promise<ContentSettingsSnapshot> {
    if (inFlightHydration) {
      return inFlightHydration;
    }

    inFlightHydration = loadSettings()
      .then((settings) => {
        snapshot = toSnapshot(settings);
        return snapshot;
      })
      .finally(() => {
        inFlightHydration = null;
      });

    return inFlightHydration;
  }

  function getSnapshot(): ContentSettingsSnapshot | null {
    return snapshot;
  }

  function handleStorageChange(
    changes: StorageChangeMap,
    areaName: string
  ): void {
    if (areaName !== "local" || !changes.settings?.newValue) {
      return;
    }

    snapshot = toSnapshot(deserializeSettingsEnvelope(changes.settings.newValue).data);
  }

  browser.storage.onChanged.addListener(handleStorageChange);

  return {
    getSnapshot,
    hydrate,
    destroy() {
      browser.storage.onChanged.removeListener(handleStorageChange);
    }
  };
}
