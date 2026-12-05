import type { Settings, Vec2 } from '../core';
export function createTouch(doc: Document) {
 const root = doc.createElement('div'); root.className = 'sailboy-touch';
 const style = doc.createElement('style');
 style.textContent = `.sailboy-touch{position:fixed;inset:0;pointer-events:none;z-index:4}.sailboy-thumb{position:absolute;bottom:max(16px,env(safe-area-inset-bottom));width:clamp(112px,25vh,180px);height:clamp(112px,25vh,180px);border:1.5px solid rgba(36,73,78,.22);border-radius:50%;background:rgba(255,253,246,.16);touch-action:none;user-select:none;pointer-events:auto;color:#24494e;font:650 12px ui-rounded,system-ui,sans-serif;display:grid;place-items:center}.sailboy-thumb>span:first-child{position:absolute;bottom:14%}.sailboy-thumb[aria-label="main / jib"]{background:none}.sailboy-thumb[aria-label="main / jib"]>span,.sailboy-thumb[aria-label="main / jib"]>i{display:none}.sailboy-thumb:first-child{left:max(18px,env(safe-area-inset-left))}.sailboy-thumb:last-child{right:max(18px,env(safe-area-inset-right))}.sailboy-thumb i{position:absolute;width:13px;height:13px;background:#24494e;border-radius:50%;pointer-events:none;box-shadow:inset -2px -2px 0 #ffffff40}@media(hover:hover) and (pointer:fine){.sailboy-touch{display:none}}`;
 doc.head.append(style); doc.body.append(root);
 const left: Vec2 = { x: 0, y: 0 }, right: Vec2 = { x: 0, y: 0 };
 const visuals: { pad: HTMLDivElement; label: HTMLSpanElement; line: HTMLSpanElement }[] = [];
 let visualConfig = '';
 let touched = false; const resets: (() => void)[] = [];
 for (const [name, value] of [['rudder', left], ['main / jib', right]] as const) {
 const pad = doc.createElement('div'); pad.className = 'sailboy-thumb'; pad.setAttribute('aria-label', name); const label = doc.createElement('span'); pad.append(label);
 const line = doc.createElement('span'); line.style.cssText = 'position:absolute;left:0;right:0;top:50%;border-top:1px solid #245d6540;pointer-events:none'; pad.append(line);
 visuals.push({ pad, label, line });
 const dot = doc.createElement('i'); pad.append(dot); root.append(pad); let pointer: number | null = null;
 const update = (e: PointerEvent) => {
 const box = pad.getBoundingClientRect();
 value.x = Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / (box.width / 2)));
 value.y = Math.max(-1, Math.min(1, -(e.clientY - box.top - box.height / 2) / (box.height / 2)));
 dot.style.transform = `translate(${value.x * box.width / 2}px,${-value.y * box.height / 2}px)`; touched = true;
 };
 pad.addEventListener('pointerdown', e => { if (pointer !== null) return; e.preventDefault(); pointer = e.pointerId; pad.setPointerCapture(pointer); update(e); });
 pad.addEventListener('pointermove', e => { if (pointer === e.pointerId) { e.preventDefault(); update(e); } });
 resets.push(() => { if (pointer !== null && pad.hasPointerCapture(pointer)) pad.releasePointerCapture(pointer); pointer = null; value.x = value.y = 0; dot.style.transform = ''; });
 const release = (e: PointerEvent) => { if (pointer === e.pointerId) { pointer = null; value.x = value.y = 0; dot.style.transform = ''; touched = true; } };
 pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release); pad.addEventListener('lostpointercapture', release);
 }
 return { left, right, update(settings: Settings) {
 const config = `${settings.swapSticks}:${settings.swapHalves}`; if (visualConfig === config) return; visualConfig = config;
 visuals.forEach(({ pad, label, line }, i) => {
 const sheet = settings.swapSticks ? i === 0 : i === 1;
 line.hidden = !sheet;
 if (sheet) { label.innerHTML = `<span style="position:absolute;top:20%;left:36%">${settings.swapHalves ? 'main' : 'jib'}</span><span style="position:absolute;bottom:20%;left:34%">${settings.swapHalves ? 'jib' : 'main'}</span>`; }
 else label.textContent = 'rudder';
 pad.setAttribute('aria-label', sheet ? 'main / jib' : 'rudder');
 });
 }, get active() { return !!(left.x || left.y || right.x || right.y); }, consumeTouched() { const v = touched; touched = false; return v; }, reset() { resets.forEach(reset => reset()); touched = true; }, dispose() { root.remove(); style.remove(); } };
}
