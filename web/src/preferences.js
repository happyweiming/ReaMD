import { postNativeMessage } from "./native-bridge.js";

const STORAGE_KEY = "md-reader.preferences.v1";
const THEMES = new Set(["system", "light", "dark", "sepia"]);
const GUTTERS = [32, 70, 120];
export const GUTTER_DEFAULT = 70;

export function clampGutter(value) {
  const gutter = Math.round(Number(value));
  return GUTTERS.includes(gutter) ? gutter : GUTTER_DEFAULT;
}

function migrateGutter(stored) {
  if (stored.readingGutter !== undefined && stored.readingGutter !== null) {
    return clampGutter(stored.readingGutter);
  }
  if (stored.lineWidth === "compact") return 32;
  return GUTTER_DEFAULT;
}
export const SIDEBAR_WIDTH_MIN = 180;
export const SIDEBAR_WIDTH_MAX = 480;
export const SIDEBAR_WIDTH_DEFAULT = 232;

export function clampSidebarWidth(value) {
  if (value === null || value === undefined || value === "") {
    return SIDEBAR_WIDTH_DEFAULT;
  }
  const width = Math.round(Number(value));
  if (!Number.isFinite(width)) return SIDEBAR_WIDTH_DEFAULT;
  return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, width));
}

export function loadPreferences() {
  const defaults = { fontSize: 17, gutter: GUTTER_DEFAULT, theme: "system", sidebarWidth: SIDEBAR_WIDTH_DEFAULT };
  try {
    const stored = window.mdReaderNative?.preferences ?? JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!stored || typeof stored !== "object") {
      return defaults;
    }
    return {
      fontSize: Number.isInteger(stored.fontSize) && stored.fontSize >= 15 && stored.fontSize <= 24
        ? stored.fontSize
        : defaults.fontSize,
      gutter: migrateGutter(stored),
      theme: THEMES.has(stored.theme) ? stored.theme : defaults.theme,
      sidebarWidth: clampSidebarWidth(stored.sidebarWidth),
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
