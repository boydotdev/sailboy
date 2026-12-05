import type { Settings, Vec2 } from '../core';
import type { SweepState } from './sweep';
import { feelValues, saveFeel } from './settings';
export function createFeel(doc: Document, settings: Settings, storage: Storage | undefined, pick: () => void) {
 const style = doc.createElement('style');
 style.textContent = `.sailboy-feel{position:fixed;right:12px;top:12px;z-index:8;color:#183f47;font:13px system-ui;max-width:calc(100vw - 24px)}.sailboy-feel summary{cursor:pointer;text-align:right;padding:8px;background:#f1f5e9;border-radius:12px}.sailboy-feel section{margin-top:6px;background:#f1f5e9f5;border:1px solid #547b75;border-radius:12px;padding:12px;width:300px;max-width:calc(100vw - 50px);max-height:calc(100dvh - 90px);overflow:auto;touch-action:pan-y;box-shadow:0 4px 20px #163f4720}.sailboy-feel label{display:flex;align-items:center;gap:8px;justify-content:space-between;margin:7px 0}.sailboy-feel input[type=range]{width:130px}.sailboy-feel output{min-width:36px;text-align:right}.sailboy-feel button,.sailboy-feel select{font:inherit;color:inherit;background:#fffdf5;border:1px solid #8aa39b;border-radius:6px;padding:4px 8px}.sailboy-feel canvas{width:300px;height:132px}.sailboy-feel .picker{margin:8px 0}`;
 doc.head.append(style);
 const root = doc.createElement('details'); root.className = 'sailboy-feel'; root.innerHTML = '<summary>feel</summary><section><canvas width="600" height="264" aria-label="live sticks and sweep"></canvas></section>';
 const section = root.querySelector('section')!; const canvas = root.querySelector('canvas')!;
 const refresh: (() => void)[] = [];
 const changed = () => { if (settings.releaseRadius >= settings.grabRadius) settings.releaseRadius = settings.grabRadius - 0.01; if (storage) saveFeel(storage, settings); refresh.forEach(update => update()); };
 const select = (key: 'steering' | 'assist' | 'sheets', title: string, choices: string[]) => {
 const label = doc.createElement('label'); label.append(title); const input = doc.createElement('select'); input.setAttribute('aria-label', title);
 choices.forEach(value => { const o = doc.createElement('option'); o.value = o.textContent = value; input.append(o); }); input.value = settings[key];
 input.onchange = () => { Object.assign(settings, { [key]: input.value }); changed(); }; label.append(input); section.append(label);
 };
 select('sheets', 'right stick', ['easy', 'scoop']);
 select('steering', 'steering', ['wheel', 'tiller']);
 for (const [key, title, min, max, step, scale] of [
 ['sweepGain', 'sweep gain', 0.05, 1, 0.01, 1], ['grabRadius', 'grab radius', 0.2, 1, 0.01, 1],
 ['releaseRadius', 'release radius', 0.05, 0.9, 0.01, 1], ['rudderExponent', 'rudder curve', 0.5, 3, 0.05, 1],
 ['rudderRate', 'rudder °/s', 35, 280, 5, 180 / Math.PI]
 ] as const) {
 const label = doc.createElement('label'); label.append(title); const input = doc.createElement('input'); input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(settings[key] * scale); input.setAttribute('aria-label', title);
 const output = doc.createElement('output'); const update = () => { input.value = String(settings[key] * scale); output.value = (settings[key] * scale).toFixed(scale === 1 ? 2 : 0); }; refresh.push(update); update();
 input.oninput = () => { settings[key] = Number(input.value) / scale; changed(); input.value = String(settings[key] * scale); update(); };
 label.append(input, output); section.append(label);
 }
 for (const [key, title] of [['reverseSweep', 'reverse sweep'], ['swapHalves', 'swap halves'], ['swapSticks', 'swap sticks'], ['rumble', 'rumble']] as const) {
 const label = doc.createElement('label'); label.append(title); const input = doc.createElement('input'); input.type = 'checkbox'; input.checked = settings[key]; input.onchange = () => { settings[key] = input.checked; changed(); }; label.append(input); section.append(label);
 }
 select('assist', 'crew trims', ['off', 'jib', 'both']);
 const picker = doc.createElement('button'); picker.className = 'picker'; picker.textContent = 'pick right stick'; picker.onclick = () => { pick(); picker.textContent = 'push right stick right'; }; section.append(picker);
 const copy = doc.createElement('button'); copy.textContent = 'copy'; copy.onclick = async () => { try { await doc.defaultView?.navigator.clipboard.writeText(JSON.stringify(feelValues(settings))); copy.textContent = 'copied'; } catch { copy.textContent = 'copy unavailable'; } }; section.append(' ', copy); doc.body.append(root);
 return {
 update(left: Vec2, right: Vec2, sweep: SweepState, needsPicker: boolean, pickerPrompt: string) {
 if (needsPicker) { root.open = true; picker.textContent = pickerPrompt; }
 else picker.textContent = 'pick right stick';
 if (!root.open) return;
 const ctx = canvas.getContext('2d')!; ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, 300, 132);
 for (const [cx, stick, title] of [[72, left, 'rudder'], [225, right, (sweep.half ? (settings.swapHalves ? (sweep.half === 'main' ? 'jib' : 'main') : sweep.half) : 'sheets')]] as const) {
 ctx.strokeStyle = '#829c94'; ctx.lineWidth = 1;
 for (const r of [48, 48 * settings.grabRadius, 48 * settings.releaseRadius]) { ctx.beginPath(); ctx.arc(cx, 58, r, 0, 2 * Math.PI); ctx.stroke(); }
 ctx.beginPath(); ctx.moveTo(cx - 48, 58); ctx.lineTo(cx + 48, 58); ctx.stroke();
 if (cx === 225 && sweep.half) { ctx.strokeStyle = '#d48c45'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, 58, 48, 0, (sweep.half === 'main' ? 1 : -1) * Math.max(0, Math.min(Math.PI, sweep.position)), sweep.half === 'jib'); ctx.stroke(); }
 ctx.fillStyle = '#245a62'; ctx.beginPath(); ctx.arc(cx + 48 * stick.x, 58 - 48 * stick.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(title, cx, 124);
 }
 }, dispose() { root.remove(); style.remove(); }
 };
}
