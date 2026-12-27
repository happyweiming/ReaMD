import { createId } from "./ids.js";

const scriptLoaders = new Map();

function loadScript(source, globalName) {
  if (window[globalName]) {
    return Promise.resolve();
  }
  if (scriptLoaders.has(source)) {
    return scriptLoaders.get(source);
  }

  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = source;
    script.async = true;
    script.addEventListener("load", resolve, { once: true });
    script.addEventListener("error", () => {
      scriptLoaders.delete(source);
      script.remove();
      reject(new Error("本地渲染资源加载失败"));
    }, { once: true });
    document.head.append(script);
  });
  scriptLoaders.set(source, promise);
  return promise;
}

function showDiagramError(pre, title, detail = "") {
  const source = pre.textContent;
  const container = pre.closest(".diagram-block") ?? pre;
  const error = document.createElement("div");
  error.className = "diagram-error";
  const heading = document.createElement("strong");
  heading.textContent = title;
  error.append(heading);
  if (detail) {
    const description = document.createElement("p");
    description.textContent = detail;
    error.append(description);
  }
  const original = document.createElement("pre");
  original.textContent = source;
  error.append(original);
  container.replaceChildren(error);
}

function readingFontFamily() {
  return getComputedStyle(document.documentElement).getPropertyValue("--font-reading").trim()
    || "-apple-system, BlinkMacSystemFont, sans-serif";
}

function mermaidConfig() {
  const mode = document.documentElement.dataset.theme;
  const dark = mode === "dark";
  const readingFontSize = Number.parseFloat(document.documentElement.style.getPropertyValue("--reading-font-size")) || 17;
  const palette = mode === "sepia" ? {
    background: "#f5eedf",
    primaryColor: "#fbf7ee",
    primaryTextColor: "#3d372c",
    primaryBorderColor: "#d8ccb4",
    secondaryColor: "#f3ecdd",
    secondaryTextColor: "#3d372c",
    tertiaryColor: "#f5eedf",
    tertiaryTextColor: "#3d372c",
    mainBkg: "#fbf7ee",
    textColor: "#3d372c",
    nodeTextColor: "#3d372c",
    nodeBorder: "#d8ccb4",
    lineColor: "#9a8f7a",
    defaultLinkColor: "#9a8f7a",
    clusterBkg: "#f1e9d8",
    clusterBorder: "#e0d5bd",
    edgeLabelBackground: "#f5eedf",
    titleColor: "#3d372c",
  } : {
    background: dark ? "#20242a" : "#f7fafc",
    primaryColor: dark ? "#262b32" : "#ffffff",
    primaryTextColor: dark ? "#e6edf3" : "#2b3440",
    primaryBorderColor: dark ? "#3d444d" : "#d6dde5",
    secondaryColor: dark ? "#22262c" : "#f6f8fa",
    secondaryTextColor: dark ? "#e6edf3" : "#2b3440",
    tertiaryColor: dark ? "#20242a" : "#f6f8fa",
    tertiaryTextColor: dark ? "#e6edf3" : "#2b3440",
    mainBkg: dark ? "#262b32" : "#ffffff",
    textColor: dark ? "#e6edf3" : "#2b3440",
    nodeTextColor: dark ? "#e6edf3" : "#2b3440",
    nodeBorder: dark ? "#3d444d" : "#d6dde5",
    lineColor: dark ? "#7d8590" : "#98a2ad",
    defaultLinkColor: dark ? "#7d8590" : "#98a2ad",
    clusterBkg: dark ? "#1c2026" : "#f2f5f8",
    clusterBorder: dark ? "#30363d" : "#e3e8ee",
    edgeLabelBackground: dark ? "#20242a" : "#f7fafc",
    titleColor: dark ? "#e6edf3" : "#2b3440",
  };
  return {
    startOnLoad: false,
    securityLevel: "strict",
    // SVG text labels: foreignObject HTML labels get clipped when the app's
    // post-mount styles differ from mermaid's measurement styles, and mermaid
    // 11.12.0's wrap switch (width === wrappingWidth) misses fractional widths.
    // SVG labels wrap via splitLineToFitWidth (CJK included) and measure with getBBox.
    htmlLabels: false,
    suppressErrorRendering: true,
    theme: "base",
    darkMode: dark,
    flowchart: {
      useMaxWidth: true,
      htmlLabels: false,
      curve: "basis",
      nodeSpacing: 56,
      rankSpacing: 64,
      padding: 18,
    },
    themeVariables: {
      fontFamily: readingFontFamily(),
      fontSize: `${Math.max(readingFontSize - 1, 13)}px`,
      ...palette,
    },
  };
}

const DIAGRAM_STYLE_PROPERTIES = new Set([
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin",
  "opacity", "color", "font-family", "font-size", "font-weight", "font-style",
  "text-anchor", "dominant-baseline", "visibility", "display", "marker-end", "marker-start",
  "marker-width", "marker-height", "refx", "refy", "orient", "overflow", "vector-effect",
  "paint-order", "rx", "ry", "letter-spacing", "line-height", "white-space", "text-align",
  "max-width", "min-width", "width", "height", "padding", "margin", "background-color",
  "vertical-align", "overflow-wrap", "word-break", "box-sizing", "border-radius",
  "animation",
]);

function isSafeDiagramStyleValue(value) {
  const normalized = value.replace(/\s/g, "").toLocaleLowerCase();
  if (normalized.includes("url(") && !/^url\(["']?#[^)"']+["']?\)$/.test(normalized)) {
    return false;
  }
  return !/(expression|javascript:|@import|behavior:|-moz-binding|var\()/.test(normalized);
}

function safeStyleDeclarations(style) {
  const declarations = [];
  for (const property of style) {
    const value = style.getPropertyValue(property);
    if (DIAGRAM_STYLE_PROPERTIES.has(property) && isSafeDiagramStyleValue(value)) {
      declarations.push(`${property}:${value}`);
    }
  }
  // `animation` is a shorthand: CSSOM iteration yields its longhands (none of
  // which are whitelisted), so emit the shorthand explicitly to keep mermaid's
  // edge animations (`animation: dash …`) alive alongside their @keyframes.
  const animation = style.getPropertyValue("animation");
  if (animation && isSafeDiagramStyleValue(animation)) {
    declarations.push(`animation:${animation}`);
  }
  return declarations;
}

// Nested style rules inherit their parent's #rootId scope, so they are kept
// when the ancestor selector passed the scope check (mermaid 11.12 emits
// nested rules such as `.edgeLabel { p {…} rect {…} }`).
function sanitizeDiagramRule(rule, rootId, scoped) {
  if (rule.type === CSSRule.STYLE_RULE) {
    if (!scoped) {
      const selectors = rule.selectorText.split(",");
      if (!selectors.every((selector) => selector.includes(`#${rootId}`))) return "";
    }
    const declarations = safeStyleDeclarations(rule.style);
    let nested = "";
    for (const child of rule.cssRules ?? []) {
      nested += sanitizeDiagramRule(child, rootId, true);
    }
    if (declarations.length === 0 && nested.length === 0) return "";
    return `${rule.selectorText}{${declarations.join(";")}${nested}}`;
  }
  if (rule.type === CSSRule.KEYFRAMES_RULE) {
    const frames = [];
    for (const frame of rule.cssRules) {
      const declarations = safeStyleDeclarations(frame.style);
      if (declarations.length > 0) {
        frames.push(`${frame.keyText}{${declarations.join(";")}}`);
      }
    }
    return frames.length > 0 ? `@keyframes ${rule.name}{${frames.join("")}}` : "";
  }
  return "";
}

function sanitizeDiagramStyles(fragment, rootId) {
  for (const style of fragment.querySelectorAll("style")) {
    if (!rootId) {
      style.remove();
      continue;
    }
    const inspectionDocument = document.implementation.createHTMLDocument("");
    const inspectionStyle = inspectionDocument.createElement("style");
    inspectionStyle.textContent = style.textContent;
    inspectionDocument.head.append(inspectionStyle);
    const sheet = inspectionStyle.sheet;
    if (!sheet) {
      style.remove();
      continue;
    }

    const safeRules = [];
    for (const rule of sheet.cssRules) {
      const serialized = sanitizeDiagramRule(rule, rootId, false);
      if (serialized) {
        safeRules.push(serialized);
      }
    }
    if (safeRules.length === 0) {
      style.remove();
    } else {
      style.textContent = safeRules.join("\n");
    }
  }
}

function sanitizeDiagramStyleAttributes(fragment) {
  for (const element of fragment.querySelectorAll("[style]")) {
    const declarations = [];
    for (const property of element.style) {
      const value = element.style.getPropertyValue(property);
      if (DIAGRAM_STYLE_PROPERTIES.has(property) && isSafeDiagramStyleValue(value)) {
        declarations.push(`${property}:${value}`);
      }
    }
    const serialized = declarations.join(";");
    if (serialized) {
      element.setAttribute("style", serialized);
    } else {
      element.removeAttribute("style");
    }
  }
}

function sanitizeDiagramSvg(svg) {
  const fragment = window.DOMPurify.sanitize(svg, {
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    ADD_TAGS: ["style", "foreignObject"],
    HTML_INTEGRATION_POINTS: { foreignobject: true },
    FORBID_TAGS: ["script"],
    RETURN_DOM_FRAGMENT: true,
  });
  const svgElement = fragment.querySelector("svg");
  sanitizeDiagramStyles(fragment, svgElement?.id ?? "");
  sanitizeDiagramStyleAttributes(fragment);
  svgElement?.classList.add("mermaid-svg");
  for (const image of fragment.querySelectorAll("image")) {
    image.remove();
  }
  return fragment;
}

function addDiagramExpandButton(container) {
  const button = document.createElement("button");
  button.className = "diagram-expand-button";
  button.type = "button";
  button.textContent = "⛶";
  button.setAttribute("aria-label", "放大 Mermaid 图表");
  button.title = "放大图表";
  container.append(button);
}

// FNV-1a over the diagram source (plus its length) so the cache survives
// diagram reordering/insertion on reload; index keys could serve stale diagrams.
function diagramSourceKey(source) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16)}:${source.length}`;
}

function quoteFlowchartLabels(source) {
  // Only retry plain node and edge labels. Preserve quotes, comments and shape delimiters.
  const tokens = /%%[^\n]*|"[^"\n]*"|\[[^[\]"\n]*\]|\{[^{}"\n]*\}|\|[^|"\n]*\|/g;
  return source.replace(tokens, (token, index) => {
    const open = token[0];
    if (open === '"' || open === "%" || source[index - 1] === open) return token;
    const text = token.slice(1, -1);
    if (!/[(){}|:;=]/.test(text)) return token;
    if (open === "[" && (/^\(.*\)$/.test(text) || /^[/\\]|[/\\]$/.test(text))) return token;
    return open + '"' + text + '"' + token.at(-1);
  });
}

async function renderDiagram(source) {
  const mermaid = window.mermaid;
  try {
    return await mermaid.render("diagram-" + createId(), source);
  } catch (error) {
    if (!/parse error|lexical error/i.test(error.message)) throw error;
    if (!mermaid.detectType(source).startsWith("flowchart")) throw error;
    const quoted = quoteFlowchartLabels(source);
    if (quoted === source) throw error;
    // Keep the first diagnostic aligned with the original source if the retry also fails.
    try {
      return await mermaid.render("diagram-" + createId(), quoted);
    } catch {
      throw error;
    }
  }
}

async function renderDiagrams(root, isCurrent, cache = null) {
  const diagrams = [...root.querySelectorAll("pre.mermaid")];
  if (diagrams.length === 0) {
    cache?.fragments.clear();
    return null;
  }

  const mode = document.documentElement.dataset.theme;
  const fontSize = Number.parseFloat(document.documentElement.style.getPropertyValue("--reading-font-size")) || 17;
  const cacheKey = `${mode}:${fontSize}:${readingFontFamily()}`;
  if (cache && cache.key !== cacheKey) {
    cache.key = cacheKey;
    cache.fragments.clear();
  }

  const pending = [];
  const occurrences = new Map();
  const usedKeys = new Set();
  for (const pre of diagrams) {
    const container = pre.closest(".diagram-block") ?? pre;
    // Identical diagrams still need distinct SVG IDs for markers and styles.
    const hash = diagramSourceKey(pre.textContent);
    const occurrence = occurrences.get(hash) ?? 0;
    occurrences.set(hash, occurrence + 1);
    const sourceKey = hash + ":" + occurrence;
    usedKeys.add(sourceKey);
    const cached = cache?.fragments.get(sourceKey);
    if (cached) {
      container.replaceChildren(cached.cloneNode(true));
      addDiagramExpandButton(container);
    } else {
      pending.push({ sourceKey, pre, container });
    }
  }
  for (const key of cache?.fragments.keys() ?? []) {
    if (!usedKeys.has(key)) cache.fragments.delete(key);
  }
  if (pending.length === 0) {
    return null;
  }

  try {
    await loadScript("./vendor/mermaid/mermaid.min.js", "mermaid");
    if (!isCurrent()) {
      return null;
    }
    window.mermaid.initialize(mermaidConfig());
    // The app shows its own error block; keep mermaid from logging/handling
    // parse errors itself. render() still rejects, so the catch below runs.
    window.mermaid.setParseErrorHandler(() => {});
    // No diagram-type gate: mermaid detects the type itself (including
    // frontmatter and %%{init}%% directives); unsupported or invalid input
    // falls into the per-diagram error block below.
    for (const { sourceKey, pre, container } of pending) {
      const source = pre.textContent;
      try {
        const result = await renderDiagram(source);
        if (!isCurrent()) {
          return null;
        }
        const fragment = sanitizeDiagramSvg(result.svg);
        cache?.fragments.set(sourceKey, fragment.cloneNode(true));
        container.replaceChildren(fragment);
        addDiagramExpandButton(container);
      } catch (error) {
        if (!isCurrent()) return null;
        showDiagramError(pre, "Mermaid 图表解析失败", error.message);
      }
    }
  } catch (error) {
    if (isCurrent()) {
      for (const { pre } of pending) {
        if (pre.isConnected) {
          showDiagramError(pre, error.message);
        }
      }
      return error.message;
    }
  }
  return null;
}

async function highlightCode(root, isCurrent) {
  const blocks = [...root.querySelectorAll("pre code")];
  if (blocks.length === 0) {
    return null;
  }

  try {
    await loadScript("./vendor/highlight.js/highlight.min.js", "hljs");
    if (!isCurrent()) {
      return null;
    }
    for (const block of blocks) {
      window.hljs.highlightElement(block);
    }
  } catch (error) {
    return isCurrent() ? `代码高亮：${error.message}` : null;
  }
  return null;
}

export async function enhanceDocument(root, isCurrent, diagramCache = null) {
  const errors = await Promise.all([
    renderDiagrams(root, isCurrent, diagramCache),
    highlightCode(root, isCurrent),
  ]);
  return errors.filter(Boolean);
}
