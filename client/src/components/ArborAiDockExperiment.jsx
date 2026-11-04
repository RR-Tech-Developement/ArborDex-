/*
  TEMPORARY LOCAL EXPERIMENT - do not commit or deploy until approved.

  Wraps the existing Ask ArborAI page and, on narrow phones only, turns the avatar
  into a small fixed "dock" that snaps to the corners of the visible screen.

  - It does not edit the page, the avatar component, the avatar CSS or the SVG. It finds the
    existing .homeowner-chat-companion element and adds behaviour to it.
  - Dock mode is active when DOCK_QUERY matches. Wider screens keep the normal side-by-side layout.
  - Add ?dock=off to the page address to switch the experiment off for comparison.
  - To revert: delete this file and its .css, and restore client/src/App.jsx.
*/
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ArborAiDockExperiment.css';

// Narrow screens, or a short landscape phone (coarse pointer + little height).
const DOCK_QUERY = '(max-width: 720px), (pointer: coarse) and (max-height: 500px)';
const STORAGE_KEY = 'arborai-dock-experiment-v1';
const DEFAULT_PREFS = { corner: 'br', minimized: false };
const CORNERS = ['br', 'bl', 'tl', 'tr'];
const CORNER_LABEL = { tl: 'top left', tr: 'top right', bl: 'bottom left', br: 'bottom right' };
// Corner to try first, then the fallbacks if that one is blocked.
const CORNER_ORDER = {
  br: ['br', 'bl', 'tr', 'tl'],
  bl: ['bl', 'br', 'tl', 'tr'],
  tr: ['tr', 'tl', 'br', 'bl'],
  tl: ['tl', 'tr', 'bl', 'br'],
};
const TIERS = ['full', 'compact', 'chip'];
const EDGE_GAP = 8; // px kept clear of the screen edge and of essential controls
const ZOOM_HIDE_SCALE = 1.05; // pinch-zoomed in: the dock hides
const MAX_WIDTH_SHARE = 0.45; // the dock may never take more than this share of the width
const DRAG_THRESHOLD = 6; // px of movement before a press turns into a drag

function loadPrefs() {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (stored && CORNERS.includes(stored.corner)) {
      return { corner: stored.corner, minimized: stored.minimized === true };
    }
  } catch {
    // Storage unavailable or unreadable: use the defaults.
  }
  return DEFAULT_PREFS;
}

function readViewport() {
  const vv = window.visualViewport;
  if (vv) {
    return { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height, scale: vv.scale };
  }
  return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, scale: 1 };
}

const intersects = (a, b, pad = 0) =>
  a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;

// "hard" = the composer (textarea, photo buttons, Send): never covered, the dock rides above it.
// "soft" = other essential controls: the dock moves to another corner rather than cover them.
function collectAvoidRects(root) {
  const toRect = (el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? rect : null;
  };
  const composer = root.querySelector('.homeowner-ask-composer');
  const hard = composer ? toRect(composer) : null;
  const soft = [];
  root
    .querySelectorAll('.homeowner-ask-action-row, .homeowner-ask-header-actions')
    .forEach((el) => {
      const rect = toRect(el);
      if (rect) soft.push(rect);
    });
  document.querySelectorAll('.consent-banner').forEach((el) => {
    const rect = toRect(el);
    if (rect) soft.push(rect);
  });
  return { hard, soft };
}

// Measures the real rendered size of each tier, so larger text makes the dock bigger
// and the "does it fit" checks stay honest.
function measureSizes(dockEl) {
  const previous = dockEl.dataset.dockMode || 'hidden';
  const sizes = {};
  TIERS.forEach((tier) => {
    dockEl.dataset.dockMode = tier;
    const rect = dockEl.getBoundingClientRect();
    sizes[tier] = { w: rect.width, h: rect.height };
  });
  dockEl.dataset.dockMode = previous;
  return sizes;
}

function cornerSpot(corner, w, h, area, hard) {
  const x = corner[1] === 'l' ? area.left : area.right - w;
  let y;
  if (corner[0] === 't') {
    y = area.top;
  } else {
    let bottom = area.bottom;
    // Bottom corners ride just above the composer when it is on screen.
    if (hard && hard.top < area.bottom && hard.bottom > area.top) {
      bottom = Math.min(bottom, hard.top - EDGE_GAP);
    }
    y = bottom - h;
  }
  if (x < area.left || x + w > area.right || y < area.top || y + h > area.bottom) return null;
  return { x, y };
}

function planPlacement({ viewport, prefs, sizes, hard, soft }) {
  const area = {
    left: viewport.left + EDGE_GAP,
    top: viewport.top + EDGE_GAP,
    right: viewport.left + viewport.width - EDGE_GAP,
    bottom: viewport.top + viewport.height - EDGE_GAP,
  };
  const hidden = { mode: 'hidden', corner: prefs.corner, x: 0, y: 0, w: 0, h: 0, area };
  if (viewport.scale > ZOOM_HIDE_SCALE) return hidden;

  const tiers = prefs.minimized ? ['chip'] : TIERS;
  for (const tier of tiers) {
    const { w, h } = sizes[tier];
    if (tier !== 'chip' && w > viewport.width * MAX_WIDTH_SHARE) continue;
    for (const corner of CORNER_ORDER[prefs.corner]) {
      const spot = cornerSpot(corner, w, h, area, hard);
      if (!spot) continue;
      const rect = { left: spot.x, top: spot.y, right: spot.x + w, bottom: spot.y + h };
      if (hard && intersects(rect, hard, EDGE_GAP / 2)) continue;
      if (soft.some((other) => intersects(rect, other, 4))) continue;
      return { mode: tier, corner, x: spot.x, y: spot.y, w, h, area };
    }
  }
  // Nothing fits (for example landscape with the keyboard open): get out of the way.
  return hidden;
}

function applyFocusRequest(dockEl, focusRequestRef) {
  const want = focusRequestRef.current;
  focusRequestRef.current = null;
  if (!want) return;
  const mode = dockEl.dataset.dockMode;
  const toolbarVisible = mode === 'full' || mode === 'compact';
  if (want === 'chip' && mode === 'chip') {
    dockEl.querySelector('.arborai-dock-chip')?.focus({ preventScroll: true });
  } else if (want !== 'chip' && toolbarVisible) {
    dockEl.querySelector(`[data-dock-action="${want}"]`)?.focus({ preventScroll: true });
  }
}

export default function ArborAiDockExperiment({ children }) {
  const rootRef = useRef(null);
  const dockRef = useRef(null);
  const placementRef = useRef(null);
  const draggingRef = useRef(false);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const focusRequestRef = useRef(null);
  const scheduleRef = useRef(null);

  const [dockEl, setDockEl] = useState(null);
  const [mediaMatches, setMediaMatches] = useState(() => window.matchMedia(DOCK_QUERY).matches);
  const [prefs, setPrefs] = useState(loadPrefs);
  const [announcement, setAnnouncement] = useState('');

  const disabled = new URLSearchParams(window.location.search).get('dock') === 'off';
  const active = mediaMatches && !disabled;

  const setRoot = useCallback((node) => {
    rootRef.current = node;
    const companion = node ? node.querySelector('.homeowner-chat-companion') : null;
    dockRef.current = companion;
    setDockEl(companion);
  }, []);

  useEffect(() => {
    const query = window.matchMedia(DOCK_QUERY);
    const onChange = () => setMediaMatches(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Not persisted; the experiment still works for this page view.
    }
  }, [prefs]);

  // Remove everything the experiment added when it switches off or unmounts.
  useEffect(() => {
    if (!active || !dockEl) return undefined;
    return () => {
      delete dockEl.dataset.dockMode;
      delete dockEl.dataset.dockCorner;
      delete dockEl.dataset.dockInstant;
      delete dockEl.dataset.dockDragging;
      dockEl.style.removeProperty('--dock-x');
      dockEl.style.removeProperty('--dock-y');
    };
  }, [active, dockEl]);

  // The placement engine: decides tier (full / compact / chip / hidden) and corner on every
  // scroll, resize, rotation, keyboard change, text-size change and new message.
  useEffect(() => {
    const root = rootRef.current;
    if (!active || !dockEl || !root) return undefined;

    let frame = 0;
    let sizes = null;

    const run = () => {
      frame = 0;
      if (draggingRef.current) return;
      if (!sizes) sizes = measureSizes(dockEl);
      const plan = planPlacement({ viewport: readViewport(), prefs, sizes, ...collectAvoidRects(root) });
      const wasHidden = !dockEl.dataset.dockMode || dockEl.dataset.dockMode === 'hidden';
      dockEl.dataset.dockInstant = wasHidden ? 'true' : 'false';
      dockEl.dataset.dockMode = plan.mode;
      dockEl.dataset.dockCorner = plan.corner;
      if (plan.mode !== 'hidden') {
        dockEl.style.setProperty('--dock-x', `${Math.round(plan.x)}px`);
        dockEl.style.setProperty('--dock-y', `${Math.round(plan.y)}px`);
      }
      placementRef.current = plan;
      applyFocusRequest(dockEl, focusRequestRef);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(run);
    };
    const invalidate = () => {
      sizes = null;
      schedule();
    };
    scheduleRef.current = schedule;

    const vv = window.visualViewport;
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    vv?.addEventListener('resize', invalidate);
    vv?.addEventListener('scroll', schedule);

    const observer = new ResizeObserver(invalidate);
    observer.observe(dockEl);
    const shell = root.querySelector('.homeowner-ask-shell');
    if (shell) observer.observe(shell);

    invalidate();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      draggingRef.current = false;
      scheduleRef.current = null;
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('orientationchange', invalidate);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
      vv?.removeEventListener('resize', invalidate);
      vv?.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [active, dockEl, prefs]);

  const updatePrefs = (next, message, focusTarget) => {
    focusRequestRef.current = focusTarget;
    setAnnouncement(message);
    setPrefs(next);
    scheduleRef.current?.();
  };

  const currentCorner = () => placementRef.current?.corner ?? prefs.corner;

  const moveToCorner = (corner) =>
    updatePrefs({ ...prefs, corner }, `ArborAI avatar moved to the ${CORNER_LABEL[corner]}.`, 'move');

  const onHandlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const placement = placementRef.current;
    if (!placement || (placement.mode !== 'full' && placement.mode !== 'compact')) return;
    suppressClickRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: placement.x,
      originY: placement.y,
      x: placement.x,
      y: placement.y,
      moved: false,
    };
  };

  const onHandlePointerMove = (event) => {
    const drag = dragRef.current;
    const placement = placementRef.current;
    if (!drag || drag.id !== event.pointerId || !placement) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      draggingRef.current = true;
      dockRef.current.dataset.dockDragging = 'true';
    }
    const { area, w, h } = placement;
    drag.x = Math.min(Math.max(drag.originX + dx, area.left), area.right - w);
    drag.y = Math.min(Math.max(drag.originY + dy, area.top), area.bottom - h);
    dockRef.current.style.setProperty('--dock-x', `${Math.round(drag.x)}px`);
    dockRef.current.style.setProperty('--dock-y', `${Math.round(drag.y)}px`);
  };

  // Dragging only chooses a corner: on release the dock snaps to the nearest safe one.
  const finishDrag = (event, commit) => {
    const drag = dragRef.current;
    const placement = placementRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    draggingRef.current = false;
    if (dockRef.current) delete dockRef.current.dataset.dockDragging;
    suppressClickRef.current = drag.moved;
    if (drag.moved && commit && placement) {
      const { area, w, h } = placement;
      const centerX = drag.x + w / 2;
      const centerY = drag.y + h / 2;
      const vertical = centerY < (area.top + area.bottom) / 2 ? 't' : 'b';
      const horizontal = centerX < (area.left + area.right) / 2 ? 'l' : 'r';
      moveToCorner(`${vertical}${horizontal}`);
    } else {
      scheduleRef.current?.();
    }
  };

  const onHandleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const next = CORNERS[(CORNERS.indexOf(currentCorner()) + 1) % CORNERS.length];
    moveToCorner(next);
  };

  const onHandleKeyDown = (event) => {
    suppressClickRef.current = false;
    const base = currentCorner();
    let vertical = base[0];
    let horizontal = base[1];
    if (event.key === 'ArrowUp') vertical = 't';
    else if (event.key === 'ArrowDown') vertical = 'b';
    else if (event.key === 'ArrowLeft') horizontal = 'l';
    else if (event.key === 'ArrowRight') horizontal = 'r';
    else return;
    event.preventDefault();
    moveToCorner(`${vertical}${horizontal}`);
  };

  const minimize = () =>
    updatePrefs({ ...prefs, minimized: true }, 'ArborAI avatar hidden. Use the ArborAI button to show it again.', 'chip');
  const restore = () =>
    updatePrefs({ ...prefs, minimized: false }, 'ArborAI avatar shown.', 'minimize');
  const reset = () =>
    updatePrefs(DEFAULT_PREFS, 'ArborAI avatar position reset.', 'move');

  const customized = prefs.corner !== DEFAULT_PREFS.corner || prefs.minimized;

  return (
    <div ref={setRoot} className="arborai-dock-root" data-dock={active ? 'on' : 'off'}>
      {children}
      <p className="arborai-dock-sr" role="status" aria-live="polite">{announcement}</p>
      {active && dockEl && createPortal(
        <>
          <div className="arborai-dock-toolbar" role="group" aria-label="ArborAI avatar controls">
            <button
              type="button"
              className="arborai-dock-btn arborai-dock-handle"
              data-dock-action="move"
              aria-label="Move ArborAI avatar"
              title="Drag to a corner, or press to jump to the next corner"
              onPointerDown={onHandlePointerDown}
              onPointerMove={onHandlePointerMove}
              onPointerUp={(event) => finishDrag(event, true)}
              onPointerCancel={(event) => finishDrag(event, false)}
              onClick={onHandleClick}
              onKeyDown={onHandleKeyDown}
            >
              Move
            </button>
            <button
              type="button"
              className="arborai-dock-btn"
              data-dock-action="minimize"
              aria-label="Hide ArborAI avatar"
              onClick={minimize}
            >
              Hide
            </button>
            {customized && (
              <button
                type="button"
                className="arborai-dock-btn"
                data-dock-action="reset"
                aria-label="Reset ArborAI avatar position"
                onClick={reset}
              >
                Reset
              </button>
            )}
          </div>
          <button
            type="button"
            className="arborai-dock-chip"
            aria-label="Show ArborAI avatar"
            onClick={restore}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
              <path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14Z" fill="currentColor" />
              <path d="M5 19 14 10" stroke="#1d411d" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            </svg>
          </button>
        </>,
        dockEl,
      )}
    </div>
  );
}
