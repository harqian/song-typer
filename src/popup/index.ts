import {
  bundledMidiTracks,
  loadPopupViewState,
  subscribeToSettings,
  toggleHostMute,
  updatePartialSettings
} from "../lib/ui-state.js";
import type { ExtensionSettings } from "../lib/settings.js";

const popupRoot = document.querySelector<HTMLElement>("[data-popup-root]");

if (!popupRoot) {
  throw new Error("popup root not found");
}

const popupRootElement = popupRoot;

let activeHost: string | null = null;
let currentSettings: ExtensionSettings | null = null;

function statusLabel(settings: ExtensionSettings, host: string | null): string {
  if (!settings.enabled) {
    return "disabled globally";
  }

  if (!host) {
    return "ready on the current tab when a page host is available";
  }

  if (settings.mutedHosts.includes(host)) {
    return `muted on ${host}`;
  }

  return `armed for ${host}`;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string,
  textContent?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);

  if (className) {
    element.className = className;
  }

  if (textContent !== undefined) {
    element.textContent = textContent;
  }

  return element;
}

function render(settings: ExtensionSettings, host: string | null): void {
  const stack = createElement("div", "popup-stack");

  const toggleLabel = createElement("label", "popup-row popup-toggle");
  toggleLabel.append(createElement("span", undefined, "enabled"));
  const enabledInput = createElement("input") as HTMLInputElement;
  enabledInput.dataset.action = "toggle-enabled";
  enabledInput.type = "checkbox";
  enabledInput.checked = settings.enabled;
  toggleLabel.append(enabledInput);
  stack.append(toggleLabel);

  const trackLabel = createElement("label", "popup-field");
  trackLabel.append(createElement("span", undefined, "track"));
  const trackSelect = createElement("select") as HTMLSelectElement;
  trackSelect.dataset.action = "select-track";

  for (const track of bundledMidiTracks) {
    const option = createElement("option") as HTMLOptionElement;
    option.value = track.id;
    option.textContent = track.title;
    option.selected = track.id === settings.selectedTrackId;
    trackSelect.append(option);
  }

  trackLabel.append(trackSelect);
  stack.append(trackLabel);

  const volumeValue = Math.round(settings.volume * 100);
  const volumeLabel = createElement("label", "popup-field");
  const volumeSpan = createElement("span");
  volumeSpan.append("volume ");
  volumeSpan.append(createElement("strong", undefined, `${volumeValue}%`));
  volumeLabel.append(volumeSpan);
  const volumeInput = createElement("input") as HTMLInputElement;
  volumeInput.dataset.action = "set-volume";
  volumeInput.type = "range";
  volumeInput.min = "0";
  volumeInput.max = "100";
  volumeInput.value = String(volumeValue);
  volumeLabel.append(volumeInput);
  stack.append(volumeLabel);

  const hostMuteButton = createElement("button", "popup-button", host && settings.mutedHosts.includes(host) ? "unmute this host" : "mute this host") as HTMLButtonElement;
  hostMuteButton.dataset.action = "toggle-host-mute";
  hostMuteButton.disabled = !host;
  stack.append(hostMuteButton);

  stack.append(createElement("p", "popup-host", host ?? "current tab host unavailable"));
  stack.append(createElement("p", "popup-status", statusLabel(settings, host)));

  popupRootElement.replaceChildren(stack);

  enabledInput?.addEventListener("change", async () => {
    currentSettings = await updatePartialSettings({
      enabled: enabledInput.checked
    });
    render(currentSettings, activeHost);
  });

  trackSelect?.addEventListener("change", async () => {
    currentSettings = await updatePartialSettings({
      selectedTrackId: trackSelect.value
    });
    render(currentSettings, activeHost);
  });

  volumeInput?.addEventListener("input", async () => {
    currentSettings = await updatePartialSettings({
      volume: Number(volumeInput.value) / 100
    });
    render(currentSettings, activeHost);
  });

  hostMuteButton?.addEventListener("click", async () => {
    if (!activeHost || !currentSettings) {
      return;
    }

    currentSettings = await toggleHostMute(
      activeHost,
      !currentSettings.mutedHosts.includes(activeHost)
    );
    render(currentSettings, activeHost);
  });
}

const unsubscribe = subscribeToSettings((settings) => {
  currentSettings = settings;
  render(settings, activeHost);
});

window.addEventListener("unload", unsubscribe);

void loadPopupViewState().then((viewState) => {
  activeHost = viewState.activeHost;
  currentSettings = viewState.settings;
  render(viewState.settings, viewState.activeHost);
});
