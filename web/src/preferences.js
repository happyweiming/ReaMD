import { postNativeMessage } from "./native-bridge.js";

const STORAGE_KEY = "md-reader.preferences.v1";
const THEMES = new Set(["system", "light", "dark", "sepia"]);
const WIDTHS = new Set(["compact", "comfortable"]);

export function loadPreferences() {
  const defaults = { fontSize: 16, lineWidth: "comfortable", theme: "system" };
  try {
    const stored = window.mdReaderNative?.preferences ?? JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!stored || typeof stored !== "object") {
      return defaults;
    }
    return {
      fontSize: Number.isInteger(stored.fontSize) && stored.fontSize >= 15 && stored.fontSize <= 24
        ? stored.fontSize
        : defaults.fontSize,
      lineWidth: WIDTHS.has(stored.lineWidth) ? stored.lineWidth : defaults.lineWidth,
      theme: THEMES.has(stored.theme) ? stored.theme : defaults.theme,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(preferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    postNativeMessage("preferencesChanged", preferences);
  } catch {
    return false;
  }
  return true;
}
