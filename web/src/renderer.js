import { createId } from "./ids.js";

const parser = window.markdownit({
  html: true,
  linkify: true,
  breaks: false,
})
  .use(window.markdownitMark)
  .use(window.markdownitTaskLists, { enabled: false, label: true });

const defaultFence = parser.renderer.rules.fence;
parser.renderer.rules.fence = (tokens, index, options, environment, self) => {
  const token = tokens[index];
  if (/^(?:mermaid(?:\s|$)|\{\.?mermaid(?:\s|\}))/i.test(token.info.trim())) {
    const source = parser.utils.escapeHtml(token.content);
    return `<div class="diagram-block"><pre class="mermaid">${source}</pre></div>`;
  }
  return defaultFence(tokens, index, options, environment, self);
};

function inlineText(token) {
  if (!token.children) {
    return token.content;
  }
  return token.children
    .map((child) => {
      if (["text", "code_inline", "emoji"].includes(child.type)) {
        return child.content;
      }
      if (["softbreak", "hardbreak"].includes(child.type)) {
        return " ";
      }
      if (child.type === "image") {
        return inlineText(child);
      }
      return "";
    })
    .join("")
    .trim();
}

function headingId(text, index) {
  const base = text
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{Letter}\p{Number}-]/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "section"}-${index + 1}`;
}

// Keep public Markdown anchors independent of the numbered DOM IDs used by the outline.
function anchorBase(text) {
  return text.trim().toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\p{Mark}_\s-]/gu, "")
    .replace(/\s/g, "-");
}

function uniqueAnchor(text, counts) {
  const base = anchorBase(text) || "section";
  let suffix = counts.get(base) ?? 0;
  let anchor = base;
  while (counts.has(anchor)) {
    suffix += 1;
    anchor = `${base}-${suffix}`;
  }
  counts.set(base, suffix);
  counts.set(anchor, 0);
  return anchor;
}

export function resolveHeadingLink(headings, fragment) {
  let name;
  try {
    name = decodeURIComponent(fragment);
  } catch {
    return null;
  }
  const anchor = anchorBase(name);
  return headings.find((heading) => heading.anchor === anchor)
    ?? headings.find((heading) => heading.id === name);
}

function collectHeadings(tokens, renderKey) {
  const headings = [];
  const counts = new Map();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type !== "heading_open") {
      continue;
    }
    const text = inlineText(tokens[index + 1]);
    const heading = {
      id: headingId(text, headings.length),
      anchor: uniqueAnchor(text, counts),
      level: Number(token.tag.slice(1)),
      text: text || "未命名标题",
    };
    token.attrSet("data-heading-index", String(headings.length));
    token.attrSet("data-render-key", renderKey);
    headings.push(heading);
  }
  return headings;
}

function sanitizeStyles(fragment) {
  for (const element of fragment.querySelectorAll("[style]")) {
    const color = element.style.getPropertyValue("color");
    const backgroundColor = element.style.getPropertyValue("background-color");
    element.removeAttribute("style");
    if (color) {
      element.style.setProperty("color", color);
    }
    if (backgroundColor) {
      element.style.setProperty("background-color", backgroundColor);
    }
  }
}

function sanitizeLinks(fragment) {
  for (const anchor of fragment.querySelectorAll("a")) {
    anchor.removeAttribute("target");
    const href = anchor.getAttribute("href")?.trim() ?? "";
    if (/^https?:\/\//i.test(href)) {
      anchor.dataset.externalLink = "true";
      anchor.setAttribute("rel", "noopener noreferrer");
    } else if (!href.startsWith("#")) {
      anchor.removeAttribute("href");
      anchor.removeAttribute("rel");
      delete anchor.dataset.externalLink;
    }
  }
}

function sanitizeImages(fragment, baseURL) {
  for (const image of fragment.querySelectorAll("img")) {
    image.removeAttribute("srcset");
    image.removeAttribute("loading");
    const source = image.getAttribute("src")?.trim() ?? "";
    const isDataImage = /^data:image\//i.test(source);
    const isBlobImage = /^blob:/i.test(source);
    let isLocalImage = false;
    let resolvedSource = null;
    if (source && !isDataImage && !isBlobImage) {
      try {
        const url = new URL(source, baseURL || document.baseURI);
        resolvedSource = url.href;
        if (url.protocol === "mdreader:") {
          const root = new URL(baseURL || document.baseURI);
          isLocalImage = url.host === root.host && (!baseURL || url.pathname.startsWith(root.pathname));
        } else {
          isLocalImage = ["http:", "https:", "file:"].includes(url.protocol) && url.origin === window.location.origin;
        }
      } catch {
        isLocalImage = false;
      }
    }
    if (isLocalImage && resolvedSource) {
      image.setAttribute("src", resolvedSource);
    }
    if (!isDataImage && !isBlobImage && !isLocalImage) {
      image.removeAttribute("src");
      image.dataset.blockedImage = "true";
      image.setAttribute("role", "img");
      image.setAttribute("aria-label", `${image.alt || "图片"}（已阻止远程资源）`);
    }
  }
}

function sanitizeInputs(fragment) {
  for (const input of fragment.querySelectorAll("input")) {
    if (input.type === "checkbox" && input.classList.contains("task-list-item-checkbox")) {
      input.disabled = true;
    } else {
      input.remove();
    }
  }
}

function assignHeadingIds(fragment, headings, renderKey) {
  const assigned = new Set();
  for (const element of fragment.querySelectorAll("[data-heading-index]")) {
    const index = Number(element.dataset.headingIndex);
    const heading = headings[index];
    const isGeneratedHeading = element.dataset.renderKey === renderKey && !assigned.has(index);
    if (heading && isGeneratedHeading && element.tagName === `H${heading.level}`) {
      element.id = heading.id;
      assigned.add(index);
    }
    element.removeAttribute("data-heading-index");
    element.removeAttribute("data-render-key");
  }
}

export function renderMarkdown(source, options = {}) {
  if (!window.DOMPurify?.isSupported) {
    throw new Error("当前浏览器不支持安全 HTML 清理，文档未渲染");
  }

  const renderKey = createId();
  const tokens = parser.parse(source, {});
  const headings = collectHeadings(tokens, renderKey);
  const rendered = parser.renderer.render(tokens, parser.options, {});
  const clean = window.DOMPurify.sanitize(rendered, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "button", "select", "textarea", "iframe", "object", "embed"],
    FORBID_ATTR: ["id", "name", "srcset", "formaction"],
    ALLOW_DATA_ATTR: true,
    ALLOW_ARIA_ATTR: true,
  });

  const template = document.createElement("template");
  template.innerHTML = clean;
  const fragment = template.content;
  sanitizeStyles(fragment);
  sanitizeLinks(fragment);
  sanitizeImages(fragment, options.baseURL);
  sanitizeInputs(fragment);
  assignHeadingIds(fragment, headings, renderKey);
  return { fragment, headings };
}

export function createOutline(headings, onNavigate) {
  const fragment = document.createDocumentFragment();
  if (headings.length === 0) {
    const message = document.createElement("p");
    message.className = "sidebar-empty";
    message.textContent = "本文档没有标题";
    fragment.append(message);
    return fragment;
  }

  for (const heading of headings) {
    const button = document.createElement("button");
    button.className = "outline-link";
    button.type = "button";
    button.dataset.headingId = heading.id;
    button.dataset.level = String(heading.level);
    button.textContent = heading.text;
    button.title = heading.text;
    button.addEventListener("click", () => onNavigate(heading.id));
    fragment.append(button);
  }
  return fragment;
}
