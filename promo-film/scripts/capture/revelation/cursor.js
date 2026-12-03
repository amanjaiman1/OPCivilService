/*
 * PROJECT REVELATION — a pointer drawn into the page for the film.
 *
 * Playwright's mouse leaves no trace in a screenshot, so a viewer couldn't
 * see what was pressed. This draws a soft round pointer that glides to each
 * control before Playwright clicks it, and a ring on each press. It sits
 * above everything with pointer-events: none, so it never takes a click:
 * the app is operated by the real mouse and keyboard. Every movement is a
 * tween on the recorder's paused clock (window.__film), so it is stepped
 * exactly one frame at a time like the rest of the page.
 */
(() => {
  if (window.__cursor) return;
  const film = window.__film;
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.setAttribute("data-film-cursor", "");
  root.style.cssText = [
    "position:fixed", "left:0", "top:0", "width:0", "height:0", "z-index:2147483647",
    "pointer-events:none", "opacity:0", "will-change:transform,opacity",
  ].join(";");
  const dot = document.createElement("div");
  dot.style.cssText = [
    "position:absolute", "left:-13px", "top:-13px", "width:26px", "height:26px", "border-radius:50%",
    "background:rgba(255,255,255,0.72)", "border:1.5px solid rgba(20,18,40,0.55)",
    "box-shadow:0 2px 10px rgba(10,8,30,0.28), 0 0 0 4px rgba(255,255,255,0.18)",
    "backdrop-filter:blur(2px)", "-webkit-backdrop-filter:blur(2px)",
  ].join(";");
  const ring = document.createElement("div");
  ring.style.cssText = [
    "position:absolute", "left:-22px", "top:-22px", "width:44px", "height:44px", "border-radius:50%",
    "border:2px solid rgba(124,108,240,0.85)", "opacity:0",
  ].join(";");
  root.append(ring, dot);
  document.documentElement.append(root);

  const state = { x: window.innerWidth * 0.62, y: window.innerHeight * 0.7, shown: 0 };
  const place = () => {
    root.style.transform = `translate3d(${state.x}px, ${state.y}px, 0)`;
    root.style.opacity = String(state.shown);
  };
  place();

  window.__cursor = {
    /** Glide to (x, y) in CSS px over `ms`; fades in on its first move. */
    move(x, y, ms = 500) {
      const fx = state.x;
      const fy = state.y;
      const fo = state.shown;
      film.custom(0, Math.max(1, ms), (e) => {
        state.x = fx + (x - fx) * e;
        state.y = fy + (y - fy) * e;
        state.shown = fo + (1 - fo) * Math.min(1, e * 3);
        place();
      }, "inOutCubic");
    },
    /** A press: the dot dips, a ring opens out. */
    press() {
      film.custom(0, 260, (e, p) => {
        const dip = p < 0.35 ? 1 - 0.18 * (p / 0.35) : 0.82 + 0.18 * ((p - 0.35) / 0.65);
        dot.style.transform = `scale(${dip})`;
      }, "outCubic");
      film.custom(0, 520, (e) => {
        ring.style.opacity = String(0.9 * (1 - e));
        ring.style.transform = `scale(${0.55 + e * 0.9})`;
      }, "outCubic");
    },
    hide(ms = 260) {
      const fo = state.shown;
      film.custom(0, ms, (e) => {
        state.shown = fo * (1 - e);
        place();
      }, "outCubic");
    },
    /** Put it somewhere without a glide (still hidden until it moves). */
    at(x, y) {
      state.x = x;
      state.y = y;
      place();
    },
  };
})();
