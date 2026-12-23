// Tiny DOM helper. Text always goes in as text nodes, so names and chat from other players cannot inject markup.
export const $ = s => document.querySelector(s);
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), el = document.createElement(t || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const p in v) p.startsWith('--') ? el.style.setProperty(p, v[p]) : el.style[p] = v[p]; else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c); return el;
}
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(3).filter(k => k != null && k !== false)); return el; };
let tq = 0; export function toast(text, kind = '') { const el = h('div.toast' + (kind ? '.' + kind : ''), {}, text); $('#toasts').append(el); setTimeout(() => el.classList.add('out'), 3400 + tq); setTimeout(() => el.remove(), 3900 + tq); }
export const time = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
