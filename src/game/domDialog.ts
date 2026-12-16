/**
 * Diálogo con campos de texto reales (HTML sobre el lienzo): el teclado nativo del celular sólo se puede usar con <input> de verdad.
 * Se ancla ARRIBA y con altura acotada para que el teclado de iOS en horizontal no lo tape. Sin librerías. Nunca registra lo escrito.
 */
export interface DialogField { id: string; label: string; type?: 'text' | 'email' | 'password' | 'search'; max?: number; value?: string; auto?: AutoFill; hint?: string }
type AutoFill = 'email' | 'username' | 'current-password' | 'new-password' | 'off';
export interface DialogCheck { id: string; label: string; value: boolean }
export interface DialogLink { label: string; fn: () => void }
export interface DialogOpts {
  title: string; fields: DialogField[]; checks?: DialogCheck[]; ok: string; cancel: string; links?: DialogLink[]; intro?: string;
  /** Devuelve un mensaje de error para mostrar (el diálogo sigue abierto) o null si todo salió bien (el llamador lo cierra). */
  onOk: (v: Record<string, string | boolean>) => Promise<string | null> | string | null;
  onCancel: () => void;
}
export interface DialogHandle { close(): void; setMsg(s: string, kind?: 'err' | 'ok'): void; el: HTMLElement }

const CSS = `
.al-dlg{position:fixed;inset:0;z-index:99999;display:flex;align-items:flex-start;justify-content:center;background:rgba(10,6,2,.72);padding:max(8px,env(safe-area-inset-top)) 8px 8px;overflow:auto;-webkit-overflow-scrolling:touch}
.al-dlg .box{margin-top:2vh;width:min(440px,96vw);background:#2a1d10;border:3px solid #d9b45a;border-radius:12px;padding:14px 16px;color:#f4ead6;font:15px Trebuchet MS,Verdana,sans-serif;box-shadow:0 8px 30px #000}
.al-dlg h2{margin:0 0 6px;font:bold 20px Georgia,serif;color:#ffe49a}
.al-dlg p{margin:4px 0 8px;font-size:13px;color:#d8c9a2}
.al-dlg label{display:block;margin:7px 0 2px;font-size:13px;color:#d9b45a}
.al-dlg input[type=text],.al-dlg input[type=email],.al-dlg input[type=password],.al-dlg input[type=search]{width:100%;box-sizing:border-box;padding:9px 10px;font-size:16px;border-radius:7px;border:2px solid #6b5230;background:#17100a;color:#fff6df}
.al-dlg input:focus{outline:none;border-color:#ffd27a}
.al-dlg .hint{font-size:11px;color:#a89878;margin-top:2px}
.al-dlg .chk{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:13px}
.al-dlg .row{display:flex;gap:10px;margin-top:12px}
.al-dlg button{flex:1;padding:11px 8px;font:bold 15px Trebuchet MS,Verdana,sans-serif;border-radius:8px;border:2px solid #000;cursor:pointer}
.al-dlg .ok{background:#d9b45a;color:#1a0c04}.al-dlg .no{background:#4a3520;color:#f4ead6}
.al-dlg .lnk{background:none;border:none;color:#ffd27a;text-decoration:underline;font-size:13px;flex:none;padding:6px 2px}
.al-dlg .msg{min-height:18px;margin-top:8px;font-size:13px}.al-dlg .msg.err{color:#ff9a8a}.al-dlg .msg.ok{color:#9be59b}
.al-dlg button:disabled{opacity:.55}`;

let styled = false;
export function openDialog(o: DialogOpts): DialogHandle {
  if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
  const root = document.createElement('div'); root.className = 'al-dlg'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  // Phaser escucha el ratón/tacto en la ventana: sin esto, tocar un botón del diálogo también «tocaría» el botón del juego que queda debajo.
  for (const ev of ['mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchend', 'touchmove', 'pointerdown', 'pointerup', 'pointermove', 'click', 'wheel']) root.addEventListener(ev, e => e.stopPropagation());
  const box = document.createElement('div'); box.className = 'box'; root.appendChild(box);
  const h = document.createElement('h2'); h.textContent = o.title; box.appendChild(h);
  if (o.intro) { const p = document.createElement('p'); p.textContent = o.intro; box.appendChild(p); }
  const form = document.createElement('form'); form.noValidate = true; box.appendChild(form);
  const inputs: Record<string, HTMLInputElement> = {};
  for (const f of o.fields) {
    const lab = document.createElement('label'); lab.textContent = f.label; lab.htmlFor = 'al-' + f.id; form.appendChild(lab);
    const inp = document.createElement('input'); inp.id = 'al-' + f.id; inp.type = f.type ?? 'text'; inp.maxLength = f.max ?? 80; inp.value = f.value ?? '';
    inp.autocomplete = f.auto ?? 'off'; inp.autocapitalize = 'off'; inp.spellcheck = false; inp.setAttribute('autocorrect', 'off');
    form.appendChild(inp); inputs[f.id] = inp;
    if (f.hint) { const d = document.createElement('div'); d.className = 'hint'; d.textContent = f.hint; form.appendChild(d); }
  }
  const checks: Record<string, HTMLInputElement> = {};
  for (const c of o.checks ?? []) {
    const w = document.createElement('label'); w.className = 'chk'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = c.value;
    w.appendChild(cb); w.appendChild(document.createTextNode(c.label)); form.appendChild(w); checks[c.id] = cb;
  }
  const msg = document.createElement('div'); msg.className = 'msg'; msg.setAttribute('role', 'status'); form.appendChild(msg);
  const row = document.createElement('div'); row.className = 'row'; form.appendChild(row);
  const no = document.createElement('button'); no.type = 'button'; no.className = 'no'; no.textContent = o.cancel; row.appendChild(no);
  const ok = document.createElement('button'); ok.type = 'submit'; ok.className = 'ok'; ok.textContent = o.ok; row.appendChild(ok);
  if (o.links?.length) { const r2 = document.createElement('div'); r2.className = 'row'; r2.style.flexWrap = 'wrap'; for (const l of o.links) { const b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = l.label; b.onclick = l.fn; r2.appendChild(b); } form.appendChild(r2); }
  const handle: DialogHandle = {
    el: root,
    close: () => { document.removeEventListener('keydown', onKey, true); root.remove(); },
    setMsg: (s, kind = 'err') => { msg.textContent = s; msg.className = 'msg ' + kind; },
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); o.onCancel(); } else e.stopPropagation(); };
  document.addEventListener('keydown', onKey, true);       // el juego no debe reaccionar a lo que se teclea en los campos
  no.onclick = () => o.onCancel();
  let busy = false;
  form.onsubmit = async ev => {
    ev.preventDefault(); if (busy) return; busy = true; ok.disabled = true; handle.setMsg('');
    const v: Record<string, string | boolean> = {};
    for (const [k, i] of Object.entries(inputs)) v[k] = i.value;
    for (const [k, i] of Object.entries(checks)) v[k] = i.checked;
    try { const err = await o.onOk(v); if (err) handle.setMsg(err); } finally { busy = false; ok.disabled = false; }
  };
  document.body.appendChild(root);
  const first = Object.values(inputs).find(i => !i.value) ?? Object.values(inputs)[0];
  setTimeout(() => first?.focus(), 50);
  return handle;
}
