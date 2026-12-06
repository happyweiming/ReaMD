const nodeCache = new WeakMap();
const hitCache = new WeakMap();
const currentHitCache = new WeakMap();

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function searchableTextNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue.trim()) {
        return NodeFilter.FILTER_REJECT;
      }
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, svg, .mermaid, mark.search-hit")) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes = [];
  let node = walker.nextNode();
  while (node) {
    nodes.push(node);
    node = walker.nextNode();
  }
  return nodes;
}

function setCurrentHit(root, hits, index, scroll) {
  currentHitCache.get(root)?.classList.remove("is-current");
  if (hits.length === 0) {
    currentHitCache.delete(root);
    return 0;
  }
  const current = Math.min(Math.max(index, 0), hits.length - 1);
  const currentHit = hits[current];
  currentHit.classList.add("is-current");
  currentHitCache.set(root, currentHit);
  if (scroll) {
    currentHit.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  return current;
}

export function invalidateSearchIndex(root) {
  nodeCache.delete(root);
  hitCache.delete(root);
  currentHitCache.delete(root);
}

export function clearSearchHighlights(root) {
  hitCache.delete(root);
  currentHitCache.delete(root);
  for (const hit of root.querySelectorAll("mark.search-hit")) {
    hit.replaceWith(...hit.childNodes);
  }
  root.normalize();
}

export function applySearch(root, query, current = 0, options = {}) {
  clearSearchHighlights(root);
  if (!query) {
    return { count: 0, current: 0 };
  }

  let nodes = nodeCache.get(root);
  if (!nodes) {
    nodes = searchableTextNodes(root);
    nodeCache.set(root, nodes);
  }

  const expression = new RegExp(escapeRegExp(query), "giu");
  for (const node of nodes) {
    expression.lastIndex = 0;
    const text = node.nodeValue;
    let match = expression.exec(text);
    if (!match) {
      continue;
    }

    const fragment = document.createDocumentFragment();
    let offset = 0;
    while (match) {
      fragment.append(document.createTextNode(text.slice(offset, match.index)));
      const hit = document.createElement("mark");
      hit.className = "search-hit";
      hit.textContent = match[0];
      fragment.append(hit);
      offset = match.index + match[0].length;
      expression.lastIndex = offset;
      match = expression.exec(text);
    }
    fragment.append(document.createTextNode(text.slice(offset)));
    node.replaceWith(fragment);
  }

  const hits = [...root.querySelectorAll("mark.search-hit")];
  hitCache.set(root, hits);
  return {
    count: hits.length,
    current: setCurrentHit(root, hits, current, options.scroll !== false),
  };
}

export function moveSearchResult(root, delta) {
  const hits = hitCache.get(root) ?? [...root.querySelectorAll("mark.search-hit")];
  if (hits.length === 0) {
    return { count: 0, current: 0 };
  }
  const current = hits.findIndex((hit) => hit.classList.contains("is-current"));
  const next = (Math.max(current, 0) + delta + hits.length) % hits.length;
  return {
    count: hits.length,
    current: setCurrentHit(root, hits, next, true),
  };
}
