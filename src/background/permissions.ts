import type { ExtensionSettings } from "../lib/settings.js";

export function isHostMuted(settings: ExtensionSettings, host: string): boolean {
  return settings.mutedHosts.includes(host);
}

export function shouldHonorPlaybackRequest(settings: ExtensionSettings, host: string): boolean {
  return settings.enabled && !isHostMuted(settings, host);
}
