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
    htmlLabels: true,
    theme: "base",
    darkMode: dark,
    flowchart: {
      useMaxWidth: true,
      htmlLabels: true,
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
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin",
  "opacity", "color", "font-family", "font-size", "font-weight", "font-style",
  "text-anchor", "dominant-baseline", "visibility", "display", "marker-end", "marker-start",
  "marker-width", "marker-height", "refx", "refy", "orient", "overflow", "vector-effect",
  "paint-order", "rx", "ry", "letter-spacing", "line-height", "white-space", "text-align",
  "max-width", "min-width", "width", "height", "padding", "margin", "background-color",
  "vertical-align", "overflow-wrap", "word-break", "box-sizing", "border-radius",
]);

function isSafeDiagramStyleValue(value) {
  const normalized = value.replace(/\s/g, "").toLocaleLowerCase();
  if (normalized.includes("url(") && !/^url\(["']?#[^)"']+["']?\)$/.test(normalized)) {
    return false;
  }
  return !/(expression|javascript:|@import|behavior:|-moz-binding|var\()/.test(normalized);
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
      if (rule.type !== CSSRule.STYLE_RULE) continue;
      const selectors = rule.selectorText.split(",");
      if (!selectors.every((selector) => selector.includes(`#${rootId}`))) continue;
      const declarations = [];
      for (const property of rule.style) {
        const value = rule.style.getPropertyValue(property);
        if (DIAGRAM_STYLE_PROPERTIES.has(property) && isSafeDiagramStyleValue(value)) {
          declarations.push(`${property}:${value}`);
        }
      }
      if (declarations.length > 0) {
        safeRules.push(`${rule.selectorText}{${declarations.join(";")}}`);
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

async function renderDiagrams(root, isCurrent, cache = null) {
  const diagrams = [...root.querySelectorAll("pre.mermaid")];
  if (diagrams.length === 0) {
    return null;
  }

  const supported = [];
  for (const pre of diagrams) {
    const source = pre.textContent;
    if (/^\s*(flowchart|graph)\b/i.test(source)) {
      supported.push(pre);
    } else {
      showDiagramError(pre, "暂不支持此 Mermaid 图表类型；Web 0.1 仅支持流程图");
    }
  }
  if (supported.length === 0) {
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
  for (const [index, pre] of supported.entries()) {
    const container = pre.closest(".diagram-block") ?? pre;
    const cached = cache?.fragments.get(index);
    if (cached) {
      container.replaceChildren(cached.cloneNode(true));
      addDiagramExpandButton(container);
    } else {
      pending.push({ index, pre, container });
    }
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
    for (const { index, pre, container } of pending) {
      const source = pre.textContent;
      try {
        const result = await window.mermaid.render(`diagram-${createId()}`, source);
        if (!isCurrent()) {
          return null;
        }
        const fragment = sanitizeDiagramSvg(result.svg);
        cache?.fragments.set(index, fragment.cloneNode(true));
        container.replaceChildren(fragment);
        addDiagramExpandButton(container);
      } catch (error) {
        showDiagramError(pre, "Mermaid 流程图解析失败", error.message);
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
