// Keep the same drag interaction for inline overflow and the enlarged diagram.
export function enableDiagramPan(viewport) {
  let drag = null;
  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary || event.pointerType === "touch" || event.target.closest("a")) return;
    if (viewport.scrollWidth <= viewport.clientWidth && viewport.scrollHeight <= viewport.clientHeight) return;
    drag = {
      id: event.pointerId,
      x: event.clientX + viewport.scrollLeft,
      y: event.clientY + viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("is-panning");
  });
  viewport.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    viewport.scrollLeft = drag.x - event.clientX;
    viewport.scrollTop = drag.y - event.clientY;
  });
  viewport.addEventListener("lostpointercapture", () => {
    drag = null;
    viewport.classList.remove("is-panning");
  });
}

export function mountDiagram(container, fragment) {
  const svg = fragment.querySelector("svg");
  const width = svg.viewBox.baseVal.width;
  const toolbar = document.querySelector("#diagram-tools").content.firstElementChild.cloneNode(true);
  const fitButton = toolbar.querySelector(".diagram-fit-button");
  const scroll = document.createElement("div");
  scroll.className = "diagram-scroll";
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", "Mermaid 图表");
  scroll.append(fragment);
  container.replaceChildren(toolbar, scroll);

  // Mermaid measures labels in viewBox units. Preserve this geometry at 1:1
  // instead of changing text sizes after it has positioned nodes and edges.
  if (width > 0) {
    svg.style.width = `${width}px`;
    svg.style.maxWidth = "none";
    svg.style.height = "auto";
  }
  enableDiagramPan(scroll);

  let readingLeft = null;
  let readingOffset = 0;
  function updateWidth() {
    const wide = width > scroll.clientWidth + 1;
    if (!wide) readingLeft = null;
    const fit = scroll.classList.contains("fit-width");
    const canPan = wide && !fit;
    fitButton.hidden = !wide;
    fitButton.textContent = fit ? "原始大小" : "适应宽度";
    toolbar.querySelector(".diagram-pan-hint").hidden = !canPan;
    scroll.tabIndex = canPan ? 0 : -1;
    scroll.classList.toggle("can-pan", canPan);
    if (canPan && readingLeft === null) {
      // A top-down chart often starts far from its left edge.
      const start = svg.querySelector(".node")?.getBoundingClientRect();
      if (start) {
        scroll.scrollLeft = start.left + start.width / 2 - scroll.getBoundingClientRect().left - scroll.clientWidth / 2;
      }
      readingLeft = scroll.scrollLeft;
    }
  }

  fitButton.addEventListener("click", () => {
    const reader = document.querySelector("#reader-scroll");
    const readerTop = reader.getBoundingClientRect().top;
    const offset = readerTop - container.getBoundingClientRect().top;
    const left = scroll.scrollLeft;
    const fit = scroll.classList.toggle("fit-width");
    if (fit) {
      readingLeft = left;
      readingOffset = Math.max(0, offset);
    } else {
      scroll.scrollLeft = readingLeft;
    }
    updateWidth();
    // The toolbar can be pinned while the start of a tall diagram is offscreen.
    if (offset > 0 || (!fit && readingOffset > 0)) {
      const top = reader.scrollTop + container.getBoundingClientRect().top - readerTop;
      reader.scrollTo({ top: top + (fit ? 0 : readingOffset), behavior: "instant" });
    }
  });
  updateWidth();
  new ResizeObserver(updateWidth).observe(scroll);
}
