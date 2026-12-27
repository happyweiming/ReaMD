import { enableDiagramPan } from "./diagram-view.js";

const READING_SCALE = 1.25;
const MAX_SCALE = 4;

function relativePoint(rect, x, y) {
  return {
    x: Math.min(1, Math.max(0, (x - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (y - rect.top) / rect.height)),
  };
}

export function createDiagramDialog() {
  const dialog = document.querySelector("#diagram-dialog");
  const viewport = document.querySelector("#diagram-viewport");
  const canvas = document.querySelector("#diagram-canvas");
  const resetButton = document.querySelector("#diagram-zoom-reset");
  const fitButton = document.querySelector("#diagram-zoom-fit");
  let active = null;
  let scale = 1;
  let fitting = false;
  let pinchStart = null;

  function fitScale() {
    const style = getComputedStyle(canvas);
    const width = viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    return Math.min(width / active.width, height / active.height, 1);
  }

  function setScale(value) {
    scale = value;
    resetButton.textContent = Math.round(scale * 100) + "%";
    fitButton.textContent = fitting ? "清晰阅读" : "适应全图";
    active.svg.style.width = active.width * scale + "px";
    active.svg.style.height = active.height * scale + "px";
    active.svg.style.maxWidth = "none";
  }

  function positionPoint(point, x, y) {
    const rect = active.svg.getBoundingClientRect();
    viewport.scrollLeft += rect.left + point.x * rect.width - x;
    viewport.scrollTop += rect.top + point.y * rect.height - y;
  }

  function showReadingView() {
    fitting = false;
    setScale(active.readingScale);
    const rect = viewport.getBoundingClientRect();
    positionPoint(active.focus, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function fitDiagram() {
    if (!fitting) {
      const bounds = viewport.getBoundingClientRect();
      active.focus = relativePoint(active.svg.getBoundingClientRect(),
        bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
      active.readingScale = Math.max(READING_SCALE, scale);
    }
    fitting = true;
    setScale(fitScale());
    viewport.scrollTo(0, 0);
  }

  function zoomTo(value, event) {
    if (!active) return;
    const minimum = Math.min(0.25, fitScale());
    const nextScale = Math.min(MAX_SCALE, Math.max(minimum, value));
    if (scale === nextScale) return;
    const bounds = viewport.getBoundingClientRect();
    const x = event?.clientX ?? bounds.left + bounds.width / 2;
    const y = event?.clientY ?? bounds.top + bounds.height / 2;
    // Anchor the same point even when a centered diagram grows past the viewport.
    const point = relativePoint(active.svg.getBoundingClientRect(), x, y);
    fitting = false;
    setScale(nextScale);
    positionPoint(point, x, y);
  }

  function zoomByStep(direction) {
    zoomTo(direction === 0 ? 1 : scale * Math.pow(1.2, direction));
  }

  function restoreSvg() {
    if (!active) return;
    const { svg, placeholder, inlineStyle, scrollLeft } = active;
    Object.assign(svg.style, inlineStyle);
    const scroll = placeholder.parentElement;
    placeholder.replaceWith(svg);
    scroll.scrollLeft = scrollLeft;
    active = null;
    pinchStart = null;
  }

  function open(svg, event) {
    if (!svg || dialog.open) return;
    const scroll = svg.parentElement;
    const rect = svg.getBoundingClientRect();
    const bounds = scroll.getBoundingClientRect();
    const readerTop = document.querySelector("#reader-scroll").getBoundingClientRect().top;
    const viewBox = svg.viewBox.baseVal;
    const { width, height, maxWidth } = svg.style;
    const placeholder = document.createElement("div");
    placeholder.style.width = rect.width + "px";
    placeholder.style.height = rect.height + "px";
    active = {
      svg, placeholder,
      readingScale: READING_SCALE,
      width: viewBox.width || rect.width,
      height: viewBox.height || rect.height,
      inlineStyle: { width, height, maxWidth },
      scrollLeft: scroll.scrollLeft,
      focus: relativePoint(rect,
        event?.clientX ?? bounds.left + bounds.width / 2,
        event?.clientY ?? (rect.top >= readerTop ? rect.top : readerTop + window.innerHeight / 2)
      ),
    };
    svg.replaceWith(placeholder);
    canvas.replaceChildren(svg);
    dialog.showModal();
    viewport.focus({ preventScroll: true });
    showReadingView();
  }

  function close() {
    if (dialog.open) dialog.close();
    restoreSvg();
  }

  document.querySelector("#diagram-zoom-out").addEventListener("click", () => zoomByStep(-1));
  document.querySelector("#diagram-zoom-in").addEventListener("click", () => zoomByStep(1));
  resetButton.addEventListener("click", () => zoomByStep(0));
  fitButton.addEventListener("click", () => fitting ? showReadingView() : fitDiagram());
  document.querySelector("#diagram-dialog-close").addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) restoreSvg();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  window.addEventListener("resize", () => {
    if (active && fitting) fitDiagram();
  });

  enableDiagramPan(viewport);
  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    if (pinchStart === null) zoomTo(scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1), event);
  }, { passive: false });

  // WKWebView sends trackpad pinch as gesture events rather than Ctrl+wheel.
  viewport.addEventListener("gesturestart", (event) => {
    event.preventDefault();
    pinchStart = scale;
  });
  viewport.addEventListener("gesturechange", (event) => {
    event.preventDefault();
    if (pinchStart !== null) zoomTo(pinchStart * event.scale, event);
  });
  viewport.addEventListener("gestureend", () => {
    pinchStart = null;
  });

  dialog.addEventListener("keydown", (event) => {
    if (!["+", "=", "-", "0"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "0") zoomByStep(0);
    else zoomByStep(event.key === "-" ? -1 : 1);
  });

  return { open, close, zoomByStep, isOpen: () => dialog.open };
}
