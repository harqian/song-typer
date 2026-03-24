import { bundledMidiTracks } from "./midi/library.js";
import { deserializeSettingsEnvelope, settingsStorageKey, type ExtensionSettings } from "./settings.js";

type SettingsResponse = {
  type: "settings-loaded";
  settings: ExtensionSettings;
};

export type PopupViewState = {
  activeHost: string | null;
  settings: ExtensionSettings;
};

export function applySettingsPatch(
  currentSettings: ExtensionSettings,
  patch: Partial<ExtensionSettings>
): ExtensionSettings {
  return {
    ...currentSettings,
    ...patch
  };
}

export function withHostMute(
  currentSettings: ExtensionSettings,
  host: string,
  muted: boolean
): ExtensionSettings {
  const nextMutedHosts = muted
    ? [...new Set([...currentSettings.mutedHosts, host])]
    : currentSettings.mutedHosts.filter((candidate) => candidate !== host);

  return {
    ...currentSettings,
    mutedHosts: nextMutedHosts
  };
}

export async function requestSettings(): Promise<ExtensionSettings> {
  const response = (await browser.runtime.sendMessage({
    type: "load-settings"
  })) as SettingsResponse | undefined;

  if (!response || response.type !== "settings-loaded") {
    throw new Error("failed to load extension settings");
  }

  return response.settings;
}

export async function updateSettings(settings: ExtensionSettings): Promise<ExtensionSettings> {
  const response = (await browser.runtime.sendMessage({
    type: "update-settings",
    settings
  })) as SettingsResponse | undefined;

  if (!response || response.type !== "settings-loaded") {
    throw new Error("failed to update extension settings");
  }

  return response.settings;
}

export async function updatePartialSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const currentSettings = await requestSettings();
  return updateSettings(applySettingsPatch(currentSettings, patch));
}

export async function toggleHostMute(host: string, muted: boolean): Promise<ExtensionSettings> {
  const currentSettings = await requestSettings();
  return updateSettings(withHostMute(currentSettings, host, muted));
}

export async function resetProgression(trackId?: string): Promise<void> {
  await browser.runtime.sendMessage({
    type: "reset-progression",
    trackId
  });
}

export async function previewTrack(trackId?: string): Promise<void> {
  await browser.runtime.sendMessage({
    type: "preview-track",
    trackId
  });
}

export function subscribeToSettings(listener: (settings: ExtensionSettings) => void): () => void {
  const handleStorageChange = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string
  ): void => {
    if (areaName !== "local" || !changes[settingsStorageKey]?.newValue) {
      return;
    }

    listener(deserializeSettingsEnvelope(changes[settingsStorageKey].newValue).data);
  };

  browser.storage.onChanged.addListener(handleStorageChange);

  return () => {
    browser.storage.onChanged.removeListener(handleStorageChange);
  };
}

export async function getActiveHost(): Promise<string | null> {
  const [activeTab] = await browser.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!activeTab?.url) {
    return null;
  }

  try {
    const url = new URL(activeTab.url);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.host;
  } catch {
    return null;
  }
}

export async function loadPopupViewState(): Promise<PopupViewState> {
  const [settings, activeHost] = await Promise.all([requestSettings(), getActiveHost()]);

  return {
    activeHost,
    settings
  };
}

export { bundledMidiTracks };
