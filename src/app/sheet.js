/**
 * Panel bawah di layar seluler.
 * Tiga posisi: peek (ringkas), half (setengah), full (penuh).
 * Mendukung gestur seret/swipe naik-turun maupun ketuk pegangan, serta memberi
 * offset `--sheet-offset` pada peta supaya kontrol peta tidak tertutup panel.
 */
import { app } from "./store.js";
import { isMobileViewport } from "../lib/viewport.js";

const SHEET_ORDER = ["peek", "half", "full"];

function snapHeights() {
  const vh = window.innerHeight || 844;
  return {
    peek: 148,
    half: Math.round(vh * 0.56),
    full: Math.max(320, vh - 68),
  };
}

export function setSheet(mode) {
  if (!isMobileViewport()) return;
  const panel = app.els.panel;
  panel.classList.remove("is-peek", "is-half", "is-full", "is-dragging");
  panel.style.height = "";
  panel.classList.add(`is-${mode}`);
  window.setTimeout(() => {
    app.map?.updateSize();
    updateSheetOffset();
  }, 340);
}

export function currentSheet() {
  if (app.els.panel.classList.contains("is-peek")) return "peek";
  if (app.els.panel.classList.contains("is-full")) return "full";
  return "half";
}

export function cycleSheet() {
  const index = SHEET_ORDER.indexOf(currentSheet());
  setSheet(SHEET_ORDER[(index + 1) % SHEET_ORDER.length]);
}

/** Pasang gestur drag/swipe sentuh pada pegangan dan header ringkasan panel bawah. */
export function bindSheetDrag() {
  const { panel, sheetHandle, sheetSummary } = app.els;
  const dragTargets = [sheetHandle, sheetSummary].filter(Boolean);
  if (!panel || !dragTargets.length) return;

  let active = false;
  let pointerId = null;
  let startY = 0;
  let lastY = 0;
  let startHeight = 0;
  let startTime = 0;
  let moved = false;
  let suppressNextClick = false;

  const onDown = (event) => {
    if (!isMobileViewport()) return;
    if (event.button && event.button !== 0) return;
    if (event.target.closest("#sheetFilterBtn")) return;

    active = true;
    pointerId = event.pointerId;
    startY = event.clientY;
    lastY = event.clientY;
    startHeight = panel.getBoundingClientRect().height;
    startTime = performance.now();
    moved = false;

    try {
      event.currentTarget.setPointerCapture(pointerId);
    } catch {
      /* abaikan bila perangkat tidak mendukung capture */
    }
  };

  const onMove = (event) => {
    if (!active || event.pointerId !== pointerId) return;
    lastY = event.clientY;
    const delta = startY - lastY;
    if (!moved && Math.abs(delta) < 7) return;

    if (!moved) {
      moved = true;
      panel.classList.add("is-dragging");
    }

    const snaps = snapHeights();
    const nextH = Math.max(snaps.peek - 18, Math.min(snaps.full + 12, startHeight + delta));
    panel.style.height = `${Math.round(nextH)}px`;
  };

  const finish = (event) => {
    if (!active || event.pointerId !== pointerId) return;
    active = false;
    try {
      event.currentTarget.releasePointerCapture(pointerId);
    } catch {
      /* abaikan */
    }
    pointerId = null;

    if (!moved) return;

    suppressNextClick = true;
    window.setTimeout(() => {
      suppressNextClick = false;
    }, 80);

    const endHeight = panel.getBoundingClientRect().height;
    const dt = Math.max(16, performance.now() - startTime);
    const velocity = (startY - lastY) / dt; // px/ms (+ ke atas, - ke bawah)
    const snaps = snapHeights();
    const idx = SHEET_ORDER.indexOf(currentSheet());

    let nextMode;
    if (velocity > 0.35) {
      nextMode = SHEET_ORDER[Math.min(SHEET_ORDER.length - 1, idx + 1)];
    } else if (velocity < -0.35) {
      nextMode = SHEET_ORDER[Math.max(0, idx - 1)];
    } else {
      nextMode = SHEET_ORDER.reduce((best, mode) =>
        Math.abs(snaps[mode] - endHeight) < Math.abs(snaps[best] - endHeight) ? mode : best
      );
    }

    setSheet(nextMode);
  };

  for (const target of dragTargets) {
    target.addEventListener("pointerdown", onDown);
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", finish);
    target.addEventListener("pointercancel", finish);
  }

  sheetHandle?.addEventListener("click", (event) => {
    if (suppressNextClick) {
      event.preventDefault();
      return;
    }
    cycleSheet();
  });

  sheetSummary?.addEventListener("click", (event) => {
    if (suppressNextClick || event.target.closest("#sheetFilterBtn")) return;
    cycleSheet();
  });
}

/** Tinggi panel yang menutupi peta, dalam piksel (0 di desktop). */
export function updateSheetOffset() {
  if (!app.els.mapShell) return;
  const offset = isMobileViewport() ? Math.max(0, app.els.panel.offsetHeight - 10) : 0;
  app.els.mapShell.style.setProperty("--sheet-offset", `${offset}px`);
}
