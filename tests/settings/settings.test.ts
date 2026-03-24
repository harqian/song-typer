import { describe, expect, it, vi } from "vitest";

import {
  createDefaultSettings,
  deserializeSettingsEnvelope,
  loadSettings,
  saveSettings,
  serializeSettingsEnvelope,
  settingsSchemaVersion,
  settingsStorageKey
} from "../../src/lib/settings.js";

describe("settings", () => {
  it("creates defaults using the first bundled track", () => {
    const defaults = createDefaultSettings();

    expect(defaults.enabled).toBe(true);
    expect(defaults.volume).toBe(0.7);
    expect(defaults.selectedTrackId).toBeTruthy();
    expect(defaults.mutedHosts).toEqual([]);
  });

  it("hydrates missing storage with schema defaults", () => {
    const hydrated = deserializeSettingsEnvelope(undefined);

    expect(hydrated.schemaVersion).toBe(settingsSchemaVersion);
    expect(hydrated.data).toEqual(createDefaultSettings());
  });

  it("normalizes invalid stored fields back to canonical settings", () => {
    const hydrated = deserializeSettingsEnvelope({
      schemaVersion: "oops",
      data: {
        enabled: "yes",
        volume: 100,
        selectedTrackId: "missing-track",
        mutedHosts: ["example.com", "example.com", 42]
      }
    });

    expect(hydrated.schemaVersion).toBe(settingsSchemaVersion);
    expect(hydrated.data).toEqual({
      ...createDefaultSettings(),
      volume: 1
    });
  });

  it("loads and saves through the storage wrapper", async () => {
    const get = vi.fn(async () => ({
      [settingsStorageKey]: {
        schemaVersion: settingsSchemaVersion,
        data: {
          enabled: false,
          volume: 0.25,
          selectedTrackId: createDefaultSettings().selectedTrackId,
          mutedHosts: ["news.ycombinator.com"]
        }
      }
    }));
    const set = vi.fn(async () => {});
    const storage = { get, set };

    const loaded = await loadSettings(storage);
    const saved = await saveSettings(loaded, storage);

    expect(loaded).toEqual({
      enabled: false,
      volume: 0.25,
      selectedTrackId: createDefaultSettings().selectedTrackId,
      mutedHosts: ["news.ycombinator.com"]
    });
    expect(saved).toEqual(loaded);
    expect(set).toHaveBeenCalledWith({
      [settingsStorageKey]: serializeSettingsEnvelope(loaded)
    });
  });
});
