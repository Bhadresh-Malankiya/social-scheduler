// Movement: press effects, a selection that glides, posts that slide to their new place, and the plane that takes off.
// Everything here runs in the browser's own animation engine, and stays still when the computer asks for less motion.
import { calm, h, useGlide } from './ui.js';
export const SPRING = 'linear(0, .009, .035 2.1%, .141 4.4%, .723 12.9%, .938 16.7%, 1.017 19.4%, 1.062 22.5%, 1.077 26%, 1.06 32%, 1.013 43%, .995 52%, 1)';
const NS = 'http://www.w3.org/2000/svg', el = (n, a, ...c) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; };

// A soft wave from the exact point that was pressed.
if (!calm) document.addEventListener('pointerdown', e => {
  const b = e.target.closest?.('.btn, .acct, .pill, .item, .tiles button, .opt'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = 2 * Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), Math.max(e.clientY - r.top, r.bottom - e.clientY)), w = h('i.wave', { 'aria-hidden': 'true' });
  Object.assign(w.style, { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' }); b.append(w);
  w.animate([{ transform: 'scale(.1)', opacity: .22 }, { transform: 'scale(1)', opacity: 0 }], { duration: 600, easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.finally(() => w.remove());
});

// One highlight that moves from choice to choice instead of blinking on and off.
export function glide(box, now) {
  const mark = h('i.glide', { 'aria-hidden': 'true' }); box.prepend(mark); let was;
  const set = () => { const a = now(); mark.hidden = !a; if (!a || !a.offsetWidth) return; const to = `translate(${a.offsetLeft}px, ${a.offsetTop}px)`; Object.assign(mark.style, { width: a.offsetWidth + 'px', height: a.offsetHeight + 'px', transform: to }); if (was && was !== to && !calm) mark.animate([{ transform: was }, { transform: to }], { duration: 520, easing: SPRING }); was = to; };
  new ResizeObserver(set).observe(box); return set;
}

useGlide(glide);

// Swaps the page. The same post before and after is one thing to the browser, so it slides to where it belongs.
export async function change(root, swap, same) {
  if (calm || !document.startViewTransition) return swap();
  const name = on => { if (!same) return; let n = 0; for (const e of root.querySelectorAll('[data-id]')) { const r = e.getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight; e.style.viewTransitionName = on && seen && n++ < 40 ? (e.matches('.ev') ? 'ev-' : 'post-') + e.dataset.id : ''; } };
  name(true); document.documentElement.classList.toggle('same', !!same);
  const t = document.startViewTransition(() => { swap(); name(true); }); t.ready.catch(() => {}); t.finished.finally(() => { name(false); }); await t.updateCallbackDone;
}

// Numbers that run up to their value.
export function count(e, to) { if (calm || to < 2) { e.textContent = to; return e; } const t0 = performance.now(), f = t => { const x = Math.min(1, (t - t0) / 700); e.textContent = Math.round(to * (1 - (1 - x) ** 3)); if (x < 1) requestAnimationFrame(f); }; e.textContent = 0; requestAnimationFrame(f); return e; }

// The plane of the logo flies in, the clock closes behind it, and it is done.
let gone;
export function takeoff(title, text) {
  document.querySelector('.takeoff')?.remove(); clearTimeout(gone);
  const ring = el('circle', { cx: 60, cy: 60, r: 42, class: 'ring', pathLength: 1 }), tick = el('path', { d: 'M42 61l13 13 25-27', class: 'tickline', pathLength: 1 }), plane = el('path', { d: 'M19-15-19 0l13 5 6 14z', class: 'plane' });
  const dots = Array.from({ length: 12 }, (_, i) => el('circle', { cx: 60, cy: 60, r: i % 3 ? 2.6 : 4, class: i % 2 ? 'a' : 'b' }));
  const p = h('div.takeoff', { popover: 'manual', role: 'status', onclick: () => end() }, el('svg', { viewBox: '-60 -10 240 140', width: 300, 'aria-hidden': 'true' }, ...dots, ring, tick, plane), h('strong', {}, title), text && h('span', {}, text));
  const end = () => { clearTimeout(gone); if (p.matches(':popover-open')) p.hidePopover(); setTimeout(() => p.remove(), 350); };
  document.body.append(p); p.showPopover(); gone = setTimeout(end, calm ? 2200 : 2300); if (calm) { plane.remove(); return; }
  const o = { fill: 'both' }, out = 'cubic-bezier(.2,.8,.2,1)';
  // along a curve: from below left, once over the clock, and away to the upper right
  plane.animate([[-48, 122, 8, .5], [-6, 96, 0, .8], [38, 70, -6, 1], [84, 40, -14, 1], [138, 10, -20, .8], [190, -24, -24, .5]].map(([x, y, r, s], i) => ({ transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`, opacity: i === 0 || i === 5 ? 0 : 1 })), { ...o, duration: 1050, easing: 'cubic-bezier(.45,.05,.35,1)' });
  ring.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { ...o, duration: 720, delay: 260, easing: out });
  tick.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { ...o, duration: 380, delay: 820, easing: out });
  dots.forEach((d, i) => { const a = i / dots.length * Math.PI * 2, r = 58 + i % 3 * 9; d.animate([{ transform: 'none', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(.3)`, opacity: 0 }], { ...o, duration: 800, delay: 850, easing: out }); });
}
