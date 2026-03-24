import { describe, expect, it } from "vitest";

import { createDefaultSettings } from "../../src/lib/settings.js";
import { applySettingsPatch, withHostMute } from "../../src/lib/ui-state.js";

describe("ui state helpers", () => {
  it("applies partial setting updates without dropping existing state", () => {
    const settings = createDefaultSettings();
    const next = applySettingsPatch(settings, {
      enabled: false,
      volume: 0.42
    });

    expect(next).toEqual({
      ...settings,
      enabled: false,
      volume: 0.42
    });
  });

  it("adds and removes muted hosts idempotently", () => {
    const settings = createDefaultSettings();
    const muted = withHostMute(settings, "example.com", true);
    const mutedAgain = withHostMute(muted, "example.com", true);
    const unmuted = withHostMute(mutedAgain, "example.com", false);

    expect(muted.mutedHosts).toEqual(["example.com"]);
    expect(mutedAgain.mutedHosts).toEqual(["example.com"]);
    expect(unmuted.mutedHosts).toEqual([]);
  });
});
