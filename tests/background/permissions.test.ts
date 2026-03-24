import { describe, expect, it } from "vitest";

import { isHostMuted, shouldHonorPlaybackRequest } from "../../src/background/permissions.js";
import { createDefaultSettings } from "../../src/lib/settings.js";

describe("playback permissions", () => {
  it("allows enabled hosts and blocks muted hosts", () => {
    const settings = createDefaultSettings();

    expect(shouldHonorPlaybackRequest(settings, "example.com")).toBe(true);
    expect(isHostMuted(settings, "example.com")).toBe(false);

    const mutedSettings = {
      ...settings,
      mutedHosts: ["example.com"]
    };

    expect(isHostMuted(mutedSettings, "example.com")).toBe(true);
    expect(shouldHonorPlaybackRequest(mutedSettings, "example.com")).toBe(false);
  });

  it("blocks playback when the extension is globally disabled", () => {
    const settings = {
      ...createDefaultSettings(),
      enabled: false
    };

    expect(shouldHonorPlaybackRequest(settings, "example.com")).toBe(false);
  });
});
