export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function toast(text) {
  const d = document.createElement('div'); d.textContent = text; $('toasts').append(d);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => d.remove(), 3400);
}

/** Dialog: buttons = [{label, primary, danger, action}]. Escape löst den letzten Knopf aus. */
export function openDialog(html, buttons, onOpen) {
  const box = $('dialog'), back = document.activeElement;
  box.innerHTML = html;
  const close = () => { $('modal').hidden = true; removeEventListener('keydown', key, true); back?.focus?.({ preventScroll: true }); };
  for (const b of buttons) {
    const e = document.createElement('button'); e.textContent = b.label; e.className = b.primary ? 'primary' : 'plain' + (b.danger ? ' danger' : '');
    e.onclick = () => { if (!b.keep) close(); b.action?.(); }; box.append(e);
  }
  const key = (e) => {
    if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); box.querySelector('button:last-of-type').click(); }
    else if (e.code === 'Tab') { // Fokus im Dialog halten
      const f = [...box.querySelectorAll('button,select,input')], i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
  };
  addEventListener('keydown', key, true);
  $('modal').hidden = false; onOpen?.(box); (box.querySelector('.primary') || box.querySelector('button')).focus({ preventScroll: true });
  return close;
}
