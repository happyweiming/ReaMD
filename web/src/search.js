const searchCache = new WeakMap();
const blockBoundary = "p, div, section, article, header, footer, aside, h1, h2, h3, h4, h5, h6, pre, blockquote, li, th, td, dt, dd, figure, figcaption, details, summary";
const excluded = "script, style, svg, .mermaid, .diagram-expand-button, br, hr, img, input";

function escapeRegExp(value) {
  return value.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
}

// Inline emphasis, links and syntax highlighting may split a single match across nodes.
function forEachTextRun(root, visit) {
  let nodes = [];
  function flush() {
    if (nodes.length) {
      visit(nodes);
      nodes = [];
    }
  }

  function walk(parent) {
    for (const child of [...parent.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.length) nodes.push(child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.matches(excluded)) {
          flush();
          continue;
        }
        const boundary = child.matches(blockBoundary);
        if (boundary) flush();
        walk(child);
        if (boundary) flush();
      }
    }
  }

  walk(root);
  flush();
}

function highlightRun(nodes, expression, hits) {
  const text = nodes.map((node) => node.data).join("");
  expression.lastIndex = 0;
  let match = expression.exec(text);
  let start = 0;
  let parts = [];
  for (const node of nodes) {
    if (!match) break;
    const end = start + node.length;
    if (match.index < end) {
      const fragment = document.createDocumentFragment();
      let offset = 0;
      while (match && match.index < end) {
        const from = Math.max(match.index - start, 0);
        const to = Math.min(expression.lastIndex, end) - start;
        if (from > offset) fragment.append(node.data.slice(offset, from));
        const mark = document.createElement("mark");
        mark.className = "search-hit";
        mark.textContent = node.data.slice(from, to);
        fragment.append(mark);
        parts.push(mark);
        offset = to;
        if (expression.lastIndex > end) break;
        hits.push(parts);
        parts = [];
        match = expression.exec(text);
      }
      if (offset < node.length) fragment.append(node.data.slice(offset));
      node.replaceWith(fragment);
    }
    start = end;
  }
}

function selectHit(state, index, scroll) {
  const { hits, current } = state;
  for (const part of hits[current] ?? []) part.classList.remove("is-current");
  state.current = Math.max(0, Math.min(index, hits.length - 1));
  const parts = hits[state.current] ?? [];
  for (const part of parts) part.classList.add("is-current");
  if (scroll) parts[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
  return { count: hits.length, current: state.current };
}

export function invalidateSearchIndex(root) {
  searchCache.delete(root);
}

export function clearSearchHighlights(root) {
  invalidateSearchIndex(root);
  for (const hit of root.querySelectorAll("mark.search-hit")) {
    hit.replaceWith(...hit.childNodes);
  }
  root.normalize();
}

export function applySearch(root, query, current = 0, options = {}) {
  clearSearchHighlights(root);
  if (!query) return { count: 0, current: 0 };

  const expression = new RegExp(escapeRegExp(query), "giu");
  const state = { hits: [], current: 0 };
  forEachTextRun(root, (nodes) => highlightRun(nodes, expression, state.hits));
  searchCache.set(root, state);
  return selectHit(state, current, options.scroll !== false);
}

export function moveSearchResult(root, delta) {
  const state = searchCache.get(root);
  if (!state?.hits.length) return { count: 0, current: 0 };
  const count = state.hits.length;
  return selectHit(state, (state.current + delta + count) % count, true);
}
