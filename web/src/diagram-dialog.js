export function createDiagramDialog() {
  const dialog = document.querySelector("#diagram-dialog");
  const viewport = document.querySelector("#diagram-viewport");
  const canvas = document.querySelector("#diagram-canvas");
  let active = null;
  let scale = 1;
  let baseWidth = 1;
  let baseHeight = 1;
  let pan = null;

  function centerDiagram() {
    viewport.scrollLeft = (canvas.scrollWidth - viewport.clientWidth) / 2;
    viewport.scrollTop = (canvas.scrollHeight - viewport.clientHeight) / 2;
  }

  function setScale(nextScale) {
    if (!active) {
      return;
    }
    scale = Math.min(Math.max(nextScale, 0.25), 4);
    document.querySelector("#diagram-zoom-reset").textContent = `${Math.round(scale * 100)}%`;
    active.svg.style.width = `${baseWidth * scale}px`;
    active.svg.style.height = `${baseHeight * scale}px`;
    active.svg.style.maxWidth = "none";
  }

  function fitDiagram() {
    if (!active) {
      return;
    }
    const horizontal = (viewport.clientWidth - 64) / baseWidth;
    const vertical = (viewport.clientHeight - 64) / baseHeight;
    setScale(Math.min(horizontal, vertical, 1));
    centerDiagram();
  }

  function zoomBy(factor) {
    const previousScale = scale;
    const nextScale = Math.min(Math.max(previousScale * factor, 0.25), 4);
    if (nextScale === previousScale) {
      return;
    }
    setScale(nextScale);
    const ratio = nextScale / previousScale;
    viewport.scrollLeft = (viewport.scrollLeft + viewport.clientWidth / 2) * ratio - viewport.clientWidth / 2;
    viewport.scrollTop = (viewport.scrollTop + viewport.clientHeight / 2) * ratio - viewport.clientHeight / 2;
  }

  function restoreSvg() {
    if (!active) {
      return;
    }
    const { svg, placeholder, inlineStyle } = active;
    svg.style.width = inlineStyle.width;
    svg.style.height = inlineStyle.height;
    svg.style.maxWidth = inlineStyle.maxWidth;
    placeholder.replaceWith(svg);
    active = null;
    canvas.replaceChildren();
  }

  function open(svg) {
    if (!svg || dialog.open) {
      return;
    }
    const placeholder = document.createComment("mermaid-diagram");
    const inlineStyle = {
      width: svg.style.width,
      height: svg.style.height,
      maxWidth: svg.style.maxWidth,
    };
    const viewBox = svg.viewBox.baseVal;
    baseWidth = viewBox.width || svg.clientWidth || 800;
    baseHeight = viewBox.height || svg.clientHeight || 600;
    svg.replaceWith(placeholder);
    active = { svg, placeholder, inlineStyle };
    canvas.replaceChildren(svg);
    dialog.showModal();
    fitDiagram();
    viewport.focus({ preventScroll: true });
  }

  function close() {
    if (dialog.open) {
      dialog.close();
    }
    restoreSvg();
  }

  document.querySelector("#diagram-zoom-out").addEventListener("click", () => zoomBy(1 / 1.2));
  document.querySelector("#diagram-zoom-in").addEventListener("click", () => zoomBy(1.2));
  document.querySelector("#diagram-zoom-reset").addEventListener("click", () => {
    setScale(1);
    centerDiagram();
  });
  document.querySelector("#diagram-zoom-fit").addEventListener("click", fitDiagram);
  document.querySelector("#diagram-dialog-close").addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("close", restoreSvg);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      close();
    }
  });

  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !active) {
      return;
    }
    pan = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("is-panning");
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!pan) {
      return;
    }
    viewport.scrollLeft = pan.left - (event.clientX - pan.x);
    viewport.scrollTop = pan.top - (event.clientY - pan.y);
  });

  function stopPanning() {
    if (pan && viewport.hasPointerCapture(pan.pointerId)) {
      viewport.releasePointerCapture(pan.pointerId);
    }
    pan = null;
    viewport.classList.remove("is-panning");
  }

  viewport.addEventListener("pointerup", stopPanning);
  viewport.addEventListener("pointercancel", stopPanning);
  viewport.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    }
  }, { passive: false });

  viewport.addEventListener("keydown", (event) => {
    if (["+", "="].includes(event.key)) {
      event.preventDefault();
      zoomBy(1.2);
    } else if (event.key === "-") {
      event.preventDefault();
      zoomBy(1 / 1.2);
    } else if (event.key === "0") {
      event.preventDefault();
      setScale(1);
      centerDiagram();
    }
  });

  return { open, close, isOpen: () => dialog.open };
}
