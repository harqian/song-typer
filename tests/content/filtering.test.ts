// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { isBlockedTypingTarget } from "../../src/content/editable-targets.js";
import {
  createPlayNextNoteMessage,
  shouldTriggerPlayback
} from "../../src/content/keyboard-filter.js";

function createKeyboardEvent(
  target: EventTarget,
  init: KeyboardEventInit = {}
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    ...init
  });

  Object.defineProperty(event, "target", {
    configurable: true,
    value: target
  });

  return event;
}

describe("typing target filtering", () => {
  it("does not block normal inputs, textareas, or generic elements", () => {
    const input = document.createElement("input");
    input.type = "text";
    const textarea = document.createElement("textarea");
    const div = document.createElement("div");

    expect(isBlockedTypingTarget(input)).toBe(false);
    expect(isBlockedTypingTarget(textarea)).toBe(false);
    expect(isBlockedTypingTarget(div)).toBe(false);
  });

  it("blocks password inputs", () => {
    const password = document.createElement("input");
    password.type = "password";

    expect(isBlockedTypingTarget(password)).toBe(true);
  });
});

describe("keyboard filtering", () => {
  const settings = {
    enabled: true,
    mutedHosts: []
  };

  it("accepts direct typing from any non-blocked target", () => {
    const div = document.createElement("div");
    const event = createKeyboardEvent(div, { key: "a" });

    expect(shouldTriggerPlayback(event, settings, "example.com")).toBe(true);
    expect(createPlayNextNoteMessage("example.com")).toEqual({
      type: "play-next-note",
      host: "example.com"
    });
  });

  it("rejects shortcuts, repeated keydowns, and composition events", () => {
    const input = document.createElement("input");
    input.type = "text";

    expect(
      shouldTriggerPlayback(
        createKeyboardEvent(input, { key: "l", metaKey: true }),
        settings,
        "example.com"
      )
    ).toBe(false);
    expect(
      shouldTriggerPlayback(
        createKeyboardEvent(input, { key: "c", ctrlKey: true }),
        settings,
        "example.com"
      )
    ).toBe(false);
    expect(
      shouldTriggerPlayback(
        createKeyboardEvent(input, { key: "a", repeat: true }),
        settings,
        "example.com"
      )
    ).toBe(false);

    const composingEvent = createKeyboardEvent(input, { key: "a" });
    Object.defineProperty(composingEvent, "isComposing", {
      configurable: true,
      value: true
    });

    expect(shouldTriggerPlayback(composingEvent, settings, "example.com")).toBe(false);
  });

  it("rejects muted hosts and blocked targets", () => {
    const input = document.createElement("input");
    input.type = "password";
    const event = createKeyboardEvent(input, { key: "a" });

    expect(
      shouldTriggerPlayback(event, { enabled: true, mutedHosts: ["example.com"] }, "example.com")
    ).toBe(false);
    expect(shouldTriggerPlayback(event, settings, "example.com")).toBe(false);
    expect(shouldTriggerPlayback(event, null, "example.com")).toBe(false);
  });
});
