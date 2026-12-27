import { createDiagramDialog } from "./diagram-dialog.js";
import { DocumentStore, readMarkdownFile } from "./documents.js";
import { enhanceDocument } from "./enhancements.js";
import {
  FONT_PRESETS,
  GUTTER_DEFAULT,
  fontStackFor,
  clampGutter,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  clampSidebarWidth,
  loadPreferences,
  savePreferences,
} from "./preferences.js";
import { postNativeMessage } from "./native-bridge.js";
import { createOutline, renderMarkdown, resolveHeadingLink } from "./renderer.js";
import { samples } from "./samples.js";
import { applySearch, invalidateSearchIndex, moveSearchResult } from "./search.js";

const store = new DocumentStore();
const diagramDialog = createDiagramDialog();
const preferences = loadPreferences();
const elements = {
  app: document.querySelector("#app"),
  article: document.querySelector("#document-content"),
  dropOverlay: document.querySelector("#drop-overlay"),
  emptyOpenButton: document.querySelector("#empty-open-button"),
  fileInput: document.querySelector("#file-input"),
  findBar: document.querySelector("#find-bar"),
  fontFamilyButton: document.querySelector("#font-family-button"),
  fontFamilyList: document.querySelector("#font-family-list"),
  fontFamilyPopover: document.querySelector("#font-family-popover"),
  fontSizeButton: document.querySelector("#font-size-button"),
  fontSizePopover: document.querySelector("#font-size-popover"),
  fontSizeReset: document.querySelector("#font-size-reset"),
  fontSizeSlider: document.querySelector("#font-size-slider"),
  fontSizeValue: document.querySelector("#font-size-value"),
  headingCount: document.querySelector("#heading-count"),
  newTabButton: document.querySelector("#new-tab-button"),
  outline: document.querySelector("#outline"),
  readerScroll: document.querySelector("#reader-scroll"),
  reloadButton: document.querySelector("#reload-button"),
  sampleList: document.querySelector("#sample-list"),
  searchClose: document.querySelector("#search-close"),
  searchInput: document.querySelector("#search-input"),
  searchNext: document.querySelector("#search-next"),
  searchPrevious: document.querySelector("#search-previous"),
  searchSummary: document.querySelector("#search-summary"),
  sidebar: document.querySelector("#sidebar"),
  sidebarResizer: document.querySelector("#sidebar-resizer"),
  sidebarToggle: document.querySelector("#sidebar-toggle"),
  tabList: document.querySelector("#tab-list"),
  themeButton: document.querySelector("#theme-button"),
  titlebar: document.querySelector(".titlebar"),
  toast: document.querySelector("#toast"),
  widthButton: document.querySelector("#width-button"),
};

let toastTimer;
let dragDepth = 0;
let themeMode = preferences.theme;
let readingFontSize = preferences.fontSize;
let readingGutter = preferences.gutter;
let readingFontFamily = preferences.fontFamily;
let sidebarWidth = preferences.sidebarWidth;
let displayedTab = null;
let displayedHeadingId = null;
let pinnedHeadingTop = null;
let scrollSpyFrame = null;
let searchTimer = null;
let diagramPreferenceTimer = null;
const HEADING_ACTIVATION_OFFSET = 96;
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
const mobileLayout = window.matchMedia("(max-width: 820px)");

function persistReadingPreferences() {
  savePreferences({ theme: themeMode, fontSize: readingFontSize, gutter: readingGutter, sidebarWidth, fontFamily: readingFontFamily });
}

function applySidebarWidth() {
  document.documentElement.style.setProperty("--sidebar-width", `${sidebarWidth}px`);
  elements.sidebarResizer.setAttribute("aria-valuenow", String(sidebarWidth));
  elements.sidebarResizer.title = `目录宽度 ${sidebarWidth}px，拖动调整，双击恢复默认`;
}

function applyReadingPreferences(options = {}) {
  document.documentElement.style.setProperty("--reading-font-size", `${readingFontSize}px`);
  document.documentElement.style.setProperty("--code-font-size", `${Math.max(readingFontSize - 2, 13)}px`);
  document.documentElement.style.setProperty("--reading-gutter", `${readingGutter}px`);
  document.documentElement.style.setProperty("--font-reading", fontStackFor(readingFontFamily));
  elements.fontSizeSlider.value = String(readingFontSize);
  elements.fontSizeValue.textContent = `${readingFontSize} px`;
  elements.fontSizeButton.setAttribute("aria-label", `调整正文字号，当前 ${readingFontSize}px`);
  elements.widthButton.setAttribute("aria-label", `当前留白 ${readingGutter}px，点击切换`);
  elements.widthButton.title = elements.widthButton.getAttribute("aria-label");
  persistReadingPreferences();
  if (options.rerender !== false && store.activeTab && elements.article.querySelector(".diagram-block")) {
    if (options.deferDiagrams) {
      clearTimeout(diagramPreferenceTimer);
      diagramPreferenceTimer = setTimeout(renderActiveDocument, 120);
    } else {
      renderActiveDocument();
    }
  }
}

function applyTheme() {
  const resolved = themeMode === "system" ? (systemDark.matches ? "dark" : "light") : themeMode;
  document.documentElement.dataset.theme = resolved;
  const labels = {
    system: "主题：跟随系统；点击切换为浅色",
    light: "主题：浅色；点击切换为深色",
    dark: "主题：深色；点击切换为米黄",
    sepia: "主题：米黄；点击切换为跟随系统",
  };
  elements.themeButton.setAttribute("aria-label", labels[themeMode]);
  elements.themeButton.title = labels[themeMode];
  persistReadingPreferences();
  if (store.activeTab && elements.article.querySelector(".diagram-block")) {
    renderActiveDocument();
  }
}

function updateSidebarState() {
  const isOpen = mobileLayout.matches
    ? elements.app.classList.contains("sidebar-open")
    : !elements.app.classList.contains("sidebar-collapsed");
  elements.sidebarToggle.setAttribute("aria-expanded", String(isOpen));
  elements.sidebarToggle.setAttribute("aria-label", isOpen ? "收起目录" : "展开目录");
  elements.sidebar.inert = !isOpen;
}

function closeMobileSidebar() {
  if (mobileLayout.matches) {
    elements.app.classList.remove("sidebar-open");
    updateSidebarState();
  }
}

function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  toastTimer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 4200);
}

function revealActiveTab() {
  const active = elements.tabList.querySelector(".is-active");
  if (!active) return;
  const strip = elements.tabList.getBoundingClientRect();
  const tab = active.getBoundingClientRect();
  if (tab.left < strip.left) elements.tabList.scrollLeft += tab.left - strip.left;
  else if (tab.right > strip.right) elements.tabList.scrollLeft += tab.right - strip.right;
}

function renderTabs() {
  elements.tabList.replaceChildren();
  for (const tab of store.tabs) {
    const isActive = tab.id === store.activeId;
    const tabElement = document.createElement("div");
    tabElement.className = "document-tab";
    tabElement.classList.toggle("is-active", isActive);
    tabElement.setAttribute("role", "presentation");
    tabElement.dataset.documentId = tab.id;

    const selectButton = document.createElement("button");
    selectButton.className = "tab-select";
    selectButton.type = "button";
    selectButton.id = `tab-${tab.id}`;
    selectButton.dataset.tabId = tab.id;
    selectButton.setAttribute("role", "tab");
    selectButton.setAttribute("aria-selected", String(isActive));
    selectButton.setAttribute("aria-controls", "document-content");
    selectButton.tabIndex = isActive ? 0 : -1;
    const fileIcon = document.createElement("span");
    fileIcon.className = "tab-file-icon";
    fileIcon.setAttribute("aria-hidden", "true");
    const tabTitle = document.createElement("span");
    tabTitle.className = "tab-title";
    tabTitle.textContent = tab.fileName;
    selectButton.append(fileIcon, tabTitle);
    selectButton.title = tab.fileName;
    selectButton.setAttribute("aria-label", `打开标签 ${tab.fileName}`);
    selectButton.addEventListener("click", () => activateDocument(tab.id));
    selectButton.addEventListener("keydown", (event) => {
      const currentIndex = store.tabs.findIndex((item) => item.id === tab.id);
      let nextIndex = null;
      if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + store.tabs.length) % store.tabs.length;
      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % store.tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = store.tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      const nextId = store.tabs[nextIndex].id;
      activateDocument(nextId);
      requestAnimationFrame(() => {
        elements.tabList.querySelector(`[data-tab-id="${nextId}"]`)?.focus();
      });
    });

    const closeButton = document.createElement("button");
    closeButton.className = "tab-close";
    closeButton.type = "button";
    closeButton.textContent = "×";
    closeButton.setAttribute("aria-label", `关闭标签 ${tab.fileName}`);
    closeButton.addEventListener("click", () => closeDocument(tab.id));

    tabElement.append(selectButton, closeButton);
    elements.tabList.append(tabElement);
  }
  if (store.activeTab) {
    elements.article.setAttribute("aria-labelledby", `tab-${store.activeId}`);
    revealActiveTab();
  } else {
    elements.article.removeAttribute("aria-labelledby");
  }
}

function renderSampleList() {
  elements.sampleList.replaceChildren();
  for (const sample of samples) {
    const button = document.createElement("button");
    button.className = "sample-button";
    button.type = "button";
    button.textContent = sample.fileName;
    button.addEventListener("click", () => openSample(sample.id));
    elements.sampleList.append(button);
  }
}

function showEmptyState() {
  elements.article.replaceChildren();
  const section = document.createElement("section");
  section.className = "empty-state";
  const mark = document.createElement("img");
  mark.className = "empty-logo";
  mark.src = "./assets/logo.svg";
  mark.alt = "";
  const heading = document.createElement("h1");
  heading.textContent = "安静地阅读 Markdown";
  const description = document.createElement("p");
  description.textContent = "打开一个本地 Markdown 文档，开始阅读。";
  const openButton = document.createElement("button");
  openButton.className = "primary-action";
  openButton.id = "empty-open-button";
  openButton.type = "button";
  openButton.textContent = "打开 Markdown 文件";
  openButton.addEventListener("click", openFilePicker);
  const shortcut = document.createElement("p");
  shortcut.className = "empty-shortcut";
  shortcut.textContent = "支持多文件、拖放和 Mermaid · ⌘/Ctrl + O";
  section.append(mark, heading, description, openButton, shortcut);
  elements.article.append(section);
}

function revealOutlineButton(button) {
  const outlineRect = elements.outline.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  if (buttonRect.top >= outlineRect.top && buttonRect.bottom <= outlineRect.bottom) {
    return;
  }
  const buttonTop = elements.outline.scrollTop + buttonRect.top - outlineRect.top;
  elements.outline.scrollTop = buttonTop - elements.outline.clientHeight / 2 + buttonRect.height / 2;
}

function setCurrentHeading(id, options = {}) {
  const tab = store.activeTab;
  if (!tab || !id) {
    return;
  }
  const currentButton = elements.outline.querySelector(`[data-heading-id="${id}"]`);
  if (!currentButton) {
    return;
  }
  if (displayedHeadingId !== id) {
    for (const button of elements.outline.querySelectorAll("[data-heading-id]")) {
      const isCurrent = button.dataset.headingId === id;
      button.classList.toggle("is-current", isCurrent);
      if (isCurrent) {
        button.setAttribute("aria-current", "location");
      } else {
        button.removeAttribute("aria-current");
      }
    }
    displayedHeadingId = id;
  }
  if (options.scrollOutline) {
    revealOutlineButton(currentButton);
  }
}

function headingAtViewport(headings) {
  const reader = elements.readerScroll;
  // Several short sections can share the same clamped scroll position at the end.
  if (pinnedHeadingTop !== null && Math.abs(reader.scrollTop - pinnedHeadingTop) < 1) {
    return headings.find((heading) => heading.id === displayedHeadingId);
  }
  pinnedHeadingTop = null;
  if (reader.scrollTop > 0 && reader.scrollHeight - reader.clientHeight - reader.scrollTop <= 1) {
    return headings.at(-1);
  }
  const activationTop = reader.getBoundingClientRect().top + HEADING_ACTIVATION_OFFSET;
  let currentHeading = headings[0];
  for (const heading of headings) {
    const target = document.getElementById(heading.id);
    if (!target || !elements.article.contains(target)) {
      continue;
    }
    if (target.getBoundingClientRect().top <= activationTop + 1) {
      currentHeading = heading;
    } else {
      break;
    }
  }
  return currentHeading;
}

function updateCurrentHeadingFromScroll() {
  if (!displayedTab) return;
  const heading = headingAtViewport(displayedTab.headings);
  if (heading) setCurrentHeading(heading.id, { scrollOutline: true });
}

function scheduleScrollSpy() {
  if (scrollSpyFrame !== null) {
    return;
  }
  scrollSpyFrame = requestAnimationFrame(() => {
    scrollSpyFrame = null;
    updateCurrentHeadingFromScroll();
  });
}

function saveReadingPosition(tab) {
  const reader = elements.readerScroll;
  const heading = headingAtViewport(tab.headings);
  const target = heading && document.getElementById(heading.id);
  const offset = target ? target.getBoundingClientRect().top - reader.getBoundingClientRect().top : 0;
  const trackHeading = pinnedHeadingTop !== null || (reader.scrollTop > 0 && offset <= HEADING_ACTIVATION_OFFSET + 1);
  tab.readingPosition = {
    anchor: trackHeading ? heading?.anchor : null,
    offset,
    progress: reader.scrollTop / Math.max(1, reader.scrollHeight - reader.clientHeight),
  };
}

function restoreReadingPosition(tab) {
  const reader = elements.readerScroll;
  const position = tab.readingPosition;
  const heading = tab.headings.find((item) => item.anchor === position?.anchor);
  const target = heading && document.getElementById(heading.id);
  if (target) {
    const offset = target.getBoundingClientRect().top - reader.getBoundingClientRect().top;
    reader.scrollTo({ top: reader.scrollTop + offset - position.offset, behavior: "instant" });
    pinnedHeadingTop = reader.scrollTop;
    setCurrentHeading(heading.id, { scrollOutline: true });
  } else {
    const top = (position?.progress ?? 0) * (reader.scrollHeight - reader.clientHeight);
    reader.scrollTo({ top, behavior: "instant" });
    updateCurrentHeadingFromScroll();
  }
}

function navigateToHeading(id) {
  const target = document.getElementById(id);
  if (target && elements.article.contains(target)) {
    target.scrollIntoView({ block: "start", behavior: "instant" });
    pinnedHeadingTop = elements.readerScroll.scrollTop;
    setCurrentHeading(id, { scrollOutline: true });
    closeMobileSidebar();
  }
}

function openSearch() {
  if (!store.activeTab) {
    return;
  }
  elements.findBar.hidden = false;
  requestAnimationFrame(() => {
    elements.searchInput.focus();
    elements.searchInput.select();
  });
}

function closeSearch() {
  clearTimeout(searchTimer);
  searchTimer = null;
  const tab = store.activeTab;
  if (tab) {
    tab.search.query = "";
    tab.search.current = 0;
    elements.searchInput.value = "";
    updateSearch();
  }
  elements.findBar.hidden = true;
}

function presentSearchResult(tab, result) {
  tab.search.current = result.current;
  elements.searchSummary.textContent = tab.search.query
    ? result.count > 0
      ? `${result.current + 1} / ${result.count}`
      : "无结果"
    : "";
  elements.searchPrevious.disabled = result.count === 0;
  elements.searchNext.disabled = result.count === 0;
}

function updateSearch(options = {}) {
  const tab = store.activeTab;
  if (!tab) {
    elements.searchSummary.textContent = "";
    return;
  }
  const result = applySearch(elements.article, tab.search.query, tab.search.current, options);
  presentSearchResult(tab, result);
}

function scheduleSearchUpdate() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchTimer = null;
    updateSearch();
  }, 100);
}

function moveSearch(delta) {
  if (searchTimer !== null) {
    clearTimeout(searchTimer);
    searchTimer = null;
    updateSearch({ scroll: false });
  }
  const tab = store.activeTab;
  if (!tab) {
    return;
  }
  const result = moveSearchResult(elements.article, delta);
  presentSearchResult(tab, result);
}

async function renderActiveDocument() {
  const tab = store.activeTab;
  clearTimeout(searchTimer);
  searchTimer = null;
  clearTimeout(diagramPreferenceTimer);
  diagramPreferenceTimer = null;
  invalidateSearchIndex(elements.article);
  postNativeMessage("documentChanged", { fileName: tab?.fileName ?? "ReaMD" });
  elements.reloadButton.disabled = !tab?.documentID;
  diagramDialog.close();
  if (displayedTab) saveReadingPosition(displayedTab);
  displayedTab = tab;
  displayedHeadingId = null;
  pinnedHeadingTop = null;
  if (scrollSpyFrame !== null) {
    cancelAnimationFrame(scrollSpyFrame);
    scrollSpyFrame = null;
  }
  renderTabs();
  elements.outline.replaceChildren();
  elements.headingCount.textContent = "0";
  elements.searchSummary.textContent = "";

  if (!tab) {
    showEmptyState();
    elements.findBar.hidden = true;
    elements.searchInput.value = "";
    elements.searchInput.disabled = true;
    elements.searchPrevious.disabled = true;
    elements.searchNext.disabled = true;
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "sidebar-empty";
    emptyMessage.textContent = "打开文档后显示标题";
    elements.outline.append(emptyMessage);
    return;
  }

  tab.renderRevision += 1;
  const revision = tab.renderRevision;
  const isCurrent = () => store.activeId === tab.id && tab.renderRevision === revision;
  let rendered = false;
  try {
    const { fragment, headings } = renderMarkdown(tab.source, { baseURL: tab.baseURL });
    tab.headings = headings;
    elements.article.replaceChildren(fragment);
    if (tab.source.length === 0) {
      const emptyDocument = document.createElement("p");
      emptyDocument.className = "sidebar-empty";
      emptyDocument.textContent = "这是一个空文档。";
      elements.article.append(emptyDocument);
    }
    elements.outline.append(createOutline(headings, navigateToHeading));
    elements.headingCount.textContent = String(headings.length);
    rendered = true;
  } catch (error) {
    const errorMessage = document.createElement("p");
    errorMessage.className = "diagram-error";
    errorMessage.textContent = error.message;
    elements.article.replaceChildren(errorMessage);
  }
  elements.searchInput.disabled = false;
  elements.searchInput.value = tab.search.query;
  elements.findBar.hidden = !tab.search.query;
  if (!rendered) {
    tab.headings = [];
    return;
  }

  restoreReadingPosition(tab);
  const initialTop = elements.readerScroll.scrollTop;
  const initialHeading = displayedHeadingId;
  const errors = await enhanceDocument(elements.article, isCurrent, tab.diagramCache);
  if (!isCurrent()) {
    return;
  }
  if (errors.length > 0) {
    showToast(errors.join("；"));
  }
  updateSearch({ scroll: false });
  // Diagrams can change the page height. Respect any navigation made while they loaded.
  if (elements.readerScroll.scrollTop === initialTop && displayedHeadingId === initialHeading) {
    restoreReadingPosition(tab);
  }
}

function activateDocument(id) {
  if (store.activeId === id) {
    return;
  }
  store.activate(id);
  renderActiveDocument();
}

function closeDocument(id) {
  const tab = store.tabs.find((item) => item.id === id);
  if (tab?.documentID) {
    postNativeMessage("documentClosed", { documentID: tab.documentID });
  }
  store.close(id);
  if (store.activeTab === displayedTab) renderTabs();
  else renderActiveDocument();
}

function openSample(sampleId) {
  closeMobileSidebar();
  const existing = store.tabs.find((tab) => tab.sampleId === sampleId);
  if (existing) {
    activateDocument(existing.id);
    return;
  }
  const sample = samples.find((item) => item.id === sampleId);
  if (!sample) {
    return;
  }
  store.addDocument(sample.fileName, sample.source, { sampleId: sample.id });
  renderActiveDocument();
}

async function openFiles(files) {
  const results = await Promise.allSettled([...files].map(readMarkdownFile));
  let opened = 0;
  const errors = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      store.addDocument(result.value.fileName, result.value.source);
      opened += 1;
    } else {
      errors.push(result.reason.message);
    }
  }
  if (opened > 0) {
    renderActiveDocument();
  }
  if (errors.length > 0) {
    showToast(errors.join("\n"));
  } else if (opened > 0) {
    showToast(`已打开 ${opened} 个 Markdown 文件`);
  }
}

function changeReadingFontSize(delta) {
  if (diagramDialog.isOpen()) {
    diagramDialog.zoomByStep(delta);
    return;
  }
  const nextSize = Math.min(Math.max(readingFontSize + delta, 15), 24);
  if (nextSize === readingFontSize) {
    return;
  }
  readingFontSize = nextSize;
  applyReadingPreferences();
}

function setFontSizePopoverOpen(open) {
  elements.fontSizePopover.hidden = !open;
  elements.fontSizeButton.setAttribute("aria-expanded", String(open));
  if (open) {
    requestAnimationFrame(() => elements.fontSizeSlider.focus());
  }
}

elements.fontSizeButton.addEventListener("click", () => {
  setFontSizePopoverOpen(elements.fontSizePopover.hidden);
});
elements.fontSizeSlider.addEventListener("input", () => {
  readingFontSize = Number(elements.fontSizeSlider.value);
  applyReadingPreferences({ deferDiagrams: true });
});
elements.fontSizeReset.addEventListener("click", () => {
  readingFontSize = 17;
  applyReadingPreferences();
  elements.fontSizeSlider.focus();
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".font-size-control")) {
    setFontSizePopoverOpen(false);
  }
  if (!event.target.closest(".font-family-control")) {
    setFontFamilyPopoverOpen(false);
  }
});

function renderFontFamilyOptions() {
  elements.fontFamilyList.replaceChildren();
  for (const preset of FONT_PRESETS) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "font-family-option";
    option.setAttribute("role", "radio");
    option.setAttribute("aria-checked", String(preset.id === readingFontFamily));
    option.dataset.fontId = preset.id;
    const name = document.createElement("span");
    name.className = "font-family-option-name";
    name.textContent = preset.name;
    const sample = document.createElement("span");
    sample.className = "font-family-option-sample";
    sample.style.fontFamily = preset.stack;
    sample.textContent = "安静地阅读 Markdown";
    option.append(name, sample);
    option.addEventListener("click", () => {
      readingFontFamily = preset.id;
      applyReadingPreferences({ deferDiagrams: true });
      renderFontFamilyOptions();
    });
    elements.fontFamilyList.append(option);
  }
}

function setFontFamilyPopoverOpen(open) {
  elements.fontFamilyPopover.hidden = !open;
  elements.fontFamilyButton.setAttribute("aria-expanded", String(open));
  if (open) {
    renderFontFamilyOptions();
    requestAnimationFrame(() => {
      elements.fontFamilyList.querySelector('[aria-checked="true"]')?.focus();
    });
  }
}

elements.fontFamilyButton.addEventListener("click", () => {
  setFontFamilyPopoverOpen(elements.fontFamilyPopover.hidden);
});

const GUTTER_STEPS = [32, 70, 120];

elements.widthButton.addEventListener("click", () => {
  const index = GUTTER_STEPS.indexOf(readingGutter);
  readingGutter = GUTTER_STEPS[(index + 1) % GUTTER_STEPS.length];
  applyReadingPreferences({ rerender: false });
});

elements.themeButton.addEventListener("click", () => {
  const modes = ["system", "light", "dark", "sepia"];
  themeMode = modes[(modes.indexOf(themeMode) + 1) % modes.length];
  applyTheme();
});

systemDark.addEventListener("change", applyTheme);
mobileLayout.addEventListener("change", () => {
  elements.app.classList.remove("sidebar-open");
  updateSidebarState();
});

elements.sidebarToggle.addEventListener("click", () => {
  if (mobileLayout.matches) {
    elements.app.classList.toggle("sidebar-open");
  } else {
    elements.app.classList.toggle("sidebar-collapsed");
  }
  updateSidebarState();
});

elements.readerScroll.addEventListener("click", closeMobileSidebar);
let resizeStartX = 0;
let resizeStartWidth = 0;

function setSidebarWidth(value, { persist = true } = {}) {
  const next = clampSidebarWidth(value);
  if (next === sidebarWidth) {
    return;
  }
  sidebarWidth = next;
  applySidebarWidth();
  if (persist) {
    persistReadingPreferences();
  }
}

elements.sidebarResizer.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || mobileLayout.matches) {
    return;
  }
  resizeStartX = event.clientX;
  resizeStartWidth = sidebarWidth;
  elements.sidebarResizer.setPointerCapture(event.pointerId);
  elements.sidebarResizer.classList.add("is-active");
  elements.app.classList.add("is-resizing");
  event.preventDefault();
});

elements.sidebarResizer.addEventListener("pointermove", (event) => {
  if (!elements.sidebarResizer.hasPointerCapture(event.pointerId)) {
    return;
  }
  setSidebarWidth(resizeStartWidth + (event.clientX - resizeStartX), { persist: false });
});

function endSidebarResize(event) {
  if (!elements.sidebarResizer.hasPointerCapture(event.pointerId)) {
    return;
  }
  elements.sidebarResizer.releasePointerCapture(event.pointerId);
  elements.sidebarResizer.classList.remove("is-active");
  elements.app.classList.remove("is-resizing");
  persistReadingPreferences();
}

elements.sidebarResizer.addEventListener("pointerup", endSidebarResize);
elements.sidebarResizer.addEventListener("pointercancel", endSidebarResize);

elements.sidebarResizer.addEventListener("dblclick", () => {
  setSidebarWidth(SIDEBAR_WIDTH_DEFAULT);
});

elements.sidebarResizer.addEventListener("keydown", (event) => {
  const step = event.shiftKey ? 32 : 8;
  if (event.key === "ArrowLeft") {
    setSidebarWidth(sidebarWidth - step);
  } else if (event.key === "ArrowRight") {
    setSidebarWidth(sidebarWidth + step);
  } else if (event.key === "Home") {
    setSidebarWidth(SIDEBAR_WIDTH_MIN);
  } else if (event.key === "End") {
    setSidebarWidth(SIDEBAR_WIDTH_MAX);
  } else {
    return;
  }
  event.preventDefault();
});


elements.searchInput.addEventListener("input", () => {
  const tab = store.activeTab;
  if (!tab) {
    return;
  }
  tab.search.query = elements.searchInput.value;
  tab.search.current = 0;
  scheduleSearchUpdate();
});

elements.searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    moveSearch(event.shiftKey ? -1 : 1);
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeSearch();
    elements.readerScroll.focus({ preventScroll: true });
  }
});

elements.searchNext.addEventListener("click", () => moveSearch(1));
elements.searchPrevious.addEventListener("click", () => moveSearch(-1));
elements.searchClose.addEventListener("click", closeSearch);

window.addEventListener("keydown", (event) => {
  if (diagramDialog.isOpen()) return;
  if (event.key === "Escape" && !elements.fontFamilyPopover.hidden) {
    event.preventDefault();
    setFontFamilyPopoverOpen(false);
    elements.fontFamilyButton.focus();
    return;
  }
  if (event.key === "Escape" && !elements.fontSizePopover.hidden) {
    event.preventDefault();
    setFontSizePopoverOpen(false);
    elements.fontSizeButton.focus();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && ["=", "+"].includes(event.key)) {
    event.preventDefault();
    changeReadingFontSize(1);
  } else if ((event.metaKey || event.ctrlKey) && event.key === "-") {
    event.preventDefault();
    changeReadingFontSize(-1);
  } else if ((event.metaKey || event.ctrlKey) && event.key === "0") {
    event.preventDefault();
    readingFontSize = 17;
    applyReadingPreferences();
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "r" && store.activeTab?.documentID) {
    event.preventDefault();
    reloadActiveDocument();
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "f" && store.activeTab) {
    event.preventDefault();
    openSearch();
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "b") {
    event.preventDefault();
    elements.sidebarToggle.click();
  } else if (event.key === "Escape") {
    if (!elements.findBar.hidden) {
      closeSearch();
    }
    closeMobileSidebar();
  }
});

elements.article.addEventListener("dblclick", (event) => {
  const scroll = event.target.closest(".diagram-scroll");
  if (scroll && !event.target.closest("a")) {
    diagramDialog.open(scroll.querySelector("svg.mermaid-svg"), event);
  }
});

elements.article.addEventListener("click", (event) => {
  const expandButton = event.target.closest(".diagram-expand-button");
  if (expandButton) {
    const svg = expandButton.closest(".diagram-block")?.querySelector("svg.mermaid-svg");
    if (svg) {
      diagramDialog.open(svg);
    }
    return;
  }
  const anchor = event.target.closest("a");
  if (!anchor) {
    return;
  }
  const href = anchor.getAttribute("href") ?? "";
  if (anchor.dataset.externalLink === "true") {
    event.preventDefault();
    if (window.mdReaderNative) {
      postNativeMessage("openExternalURL", { href });
    } else if (window.confirm(`即将在系统浏览器中打开：\n\n${href}`)) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  } else if (href.startsWith("#")) {
    event.preventDefault();
    const heading = resolveHeadingLink(store.activeTab.headings, href.slice(1));
    if (heading) navigateToHeading(heading.id);
  }
});

function reloadActiveDocument() {
  const documentID = store.activeTab?.documentID;
  if (!documentID) {
    return;
  }
  postNativeMessage("reloadDocument", { documentID });
}

function openFilePicker() {
  if (window.mdReaderNative) {
    postNativeMessage("openFiles", {});
  } else {
    elements.fileInput.click();
  }
}

elements.newTabButton.addEventListener("click", openFilePicker);
elements.reloadButton.addEventListener("click", reloadActiveDocument);
elements.emptyOpenButton.addEventListener("click", openFilePicker);
elements.titlebar.addEventListener("dblclick", (event) => {
  if (event.target.closest("button, .document-tab")) {
    return;
  }
  postNativeMessage("toggleZoom", {});
});
elements.titlebar.addEventListener("mousedown", (event) => {
  if (!window.mdReaderNative || event.button !== 0 || event.detail > 1 || event.target.closest("button, .document-tab")) {
    return;
  }
  postNativeMessage("startWindowDrag", {});
});
elements.fileInput.addEventListener("change", async () => {
  await openFiles(elements.fileInput.files);
  elements.fileInput.value = "";
});

window.addEventListener("resize", revealActiveTab);
elements.readerScroll.addEventListener("scroll", scheduleScrollSpy);

window.addEventListener("contextmenu", (event) => {
  if (window.mdReaderNative) {
    event.preventDefault();
  }
});

window.addEventListener("dragenter", (event) => {
  event.preventDefault();
  dragDepth += 1;
  elements.dropOverlay.hidden = false;
});

window.addEventListener("dragover", (event) => {
  event.preventDefault();
});

window.addEventListener("dragleave", (event) => {
  event.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    elements.dropOverlay.hidden = true;
  }
});

window.addEventListener("drop", async (event) => {
  event.preventDefault();
  dragDepth = 0;
  elements.dropOverlay.hidden = true;
  await openFiles(event.dataTransfer.files);
});

window.mdReaderOpenDocuments = (documents) => {
  if (!Array.isArray(documents)) {
    throw new TypeError("documents must be an array");
  }
  let reloadedTab = null;
  let openedDocument = false;
  for (const document of documents) {
    if (typeof document.fileName !== "string" || typeof document.source !== "string") {
      throw new TypeError("Invalid native document");
    }
    const tab = store.addDocument(document.fileName, document.source, {
      documentID: typeof document.documentID === "string" ? document.documentID : null,
      baseURL: typeof document.baseURL === "string" ? document.baseURL : null,
      activate: !document.isReload,
    });
    if (document.isReload) {
      if (tab === displayedTab) reloadedTab = tab;
    } else {
      openedDocument = true;
    }
  }
  if (openedDocument || reloadedTab) renderActiveDocument();
  if (reloadedTab && reloadedTab === store.activeTab) showToast("已重新读取当前文档");
};

window.mdReaderOpenSearch = openSearch;
window.mdReaderMoveSearch = moveSearch;
window.mdReaderToggleSidebar = () => elements.sidebarToggle.click();
window.mdReaderReloadDocument = reloadActiveDocument;
window.mdReaderChangeFontSize = changeReadingFontSize;
window.mdReaderResetFontSize = () => {
  if (diagramDialog.isOpen()) {
    diagramDialog.zoomByStep(0);
    return;
  }
  readingFontSize = 17;
  applyReadingPreferences();
};
window.mdReaderCloseTab = () => {
  if (!store.activeTab) {
    return false;
  }
  closeDocument(store.activeId);
  return store.tabs.length > 0;
};

applySidebarWidth();
applyReadingPreferences({ rerender: false });
applyTheme();
elements.reloadButton.hidden = !window.mdReaderNative;
updateSidebarState();
renderSampleList();
if (!window.mdReaderNative) {
  for (const sample of samples) {
    store.addDocument(sample.fileName, sample.source, {
      activate: false,
      sampleId: sample.id,
    });
  }
  store.activate(store.tabs[0].id);
}
renderActiveDocument();
if (!window.mdReaderNative?.suppressReady) {
  postNativeMessage("ready", { generation: window.mdReaderNative?.generation });
}
