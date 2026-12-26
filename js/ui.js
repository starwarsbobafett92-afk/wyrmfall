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

// In-game questions, so nothing falls back to a browser box a controller cannot reach. Resolves to true/false, or to text when `text` is given.
export function ask({ title, body = '', yes = 'Yes', no = 'Cancel', danger = false, text = null, copy = null }) {
  return new Promise(done => {
    const box = $('#ask'), end = v => { box.hidden = true; done(v); }, inp = text == null && copy == null ? null : h('input', { type: 'text', value: copy ?? text, 'aria-label': title, readOnly: copy != null });
    fill(box, h('form.pause', { onsubmit: e => { e.preventDefault(); end(inp ? inp.value : true); } }, h('h2', {}, title), body ? h('p', {}, body) : null, inp, h('button.huge' + (danger ? '.danger' : '.primary'), { type: 'submit' }, yes), copy != null ? null : h('button', { type: 'button', 'data-back': '1', 'data-first': danger ? '1' : null, onclick: () => end(inp ? null : false) }, no))); box.hidden = false; if (inp) { inp.focus(); inp.select(); }
  });
}
// Typing with a controller: a grid of letters that fills in the text box it was opened from.
export function keyboard(inp) {
  const box = $('#osk'), out = h('output', {}, inp.value || ' '), max = inp.maxLength > 0 ? inp.maxLength : 120, put = c => { if (inp.value.length < max) inp.value += c; show(); }, rub = () => { inp.value = inp.value.slice(0, -1); show(); }, show = () => { out.textContent = inp.value || ' '; inp.dispatchEvent(new Event('input', { bubbles: true })); };
  const end = () => { box.hidden = true; box.removeEventListener('rub', rub); inp.dispatchEvent(new Event('change', { bubbles: true })); if (inp.closest('#chat')) inp.form.requestSubmit(); else inp.focus(); }, key = (l, f, c = '') => h('button' + c, { type: 'button', onclick: f }, l);
  fill(box, h('div.osk', {}, out, h('div.keysgrid', {}, [...'1234567890QWERTYUIOPASDFGHJKL\'ZXCVBNM-.!'].map(c => key(c, () => put(inp.value && !/\s$/.test(inp.value) ? c.toLowerCase() : c)))), h('div.row', {}, key('Space', () => put(' '), '.wide'), key('Delete', rub, '.wide'), h('button.primary.wide', { type: 'button', 'data-back': '1', onclick: end }, 'Done')))); box.addEventListener('rub', rub); box.hidden = false; box.querySelector('.keysgrid button:nth-child(11)').focus();
}
