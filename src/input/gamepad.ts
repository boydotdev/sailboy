import type { Vec2 } from '../core';
export const PAD_STORAGE_KEY = 'sailboy.pad-axes.v1';
interface Mapping { axes: [number, number]; signs: [number, number] }
interface Calibration { offsets: number[]; mapping: Mapping | null; previous: number[]; buttons: number[] }
export interface PadSample { left: Vec2; right: Vec2; buttons: boolean[]; pad: Gamepad | null; changed: boolean; needsPicker: boolean; pickerPrompt: string }
export class Pads {
 private pads = new Map<number, Calibration>();
 private active: number | null = null;
 private mappings: Record<string, Mapping> = {};
 private picking = false;
 private pickedX: { axis: number; sign: number } | null = null;
 private released = false;
 constructor(private storage?: Storage) {
 try { const saved = JSON.parse(storage?.getItem(PAD_STORAGE_KEY) ?? '{}'); if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.mappings = saved; } catch { /* no storage */ }
 }
 pick() { this.picking = true; this.pickedX = null; this.released = false; }
 poll(pads: readonly (Gamepad | null)[]): PadSample {
 let changed = false;
 const live = pads.filter((p): p is Gamepad => !!p && p.connected);
 for (const index of this.pads.keys()) if (!live.some(p => p.index === index)) { this.pads.delete(index); if (this.active === index) { this.active = null; changed = true; } }
 for (const pad of live) {
 let c = this.pads.get(pad.index);
 if (!c) {
 // One resting sample on connection: no running filter or hidden delay. A held stick is not a rest offset.
 const offsets = Array.from(pad.axes, v => Math.abs(v) < 0.25 ? v : 0);
 const stored = this.mappings?.[pad.id];
 const valid = stored && Array.isArray(stored.axes) && stored.axes.length === 2 && stored.axes.every(n => Number.isInteger(n) && n >= 0 && n < pad.axes.length) && Array.isArray(stored.signs) && stored.signs.length === 2 && stored.signs.every(n => n === 1 || n === -1);
 c = { offsets, mapping: pad.mapping === 'standard' ? { axes: [2, 3], signs: [1, 1] } : valid ? stored : null,
 previous: [...pad.axes], buttons: pad.buttons.map(b => b.value) };
 this.pads.set(pad.index, c);
 if (this.active === null) { this.active = pad.index; changed = true; }
 }
 const moved = pad.axes.some((v, i) => Math.abs(v - (c!.previous[i] ?? 0)) > 0.01) || pad.buttons.some((b, i) => Math.abs(b.value - (c!.buttons[i] ?? 0)) > 0.01);
 if (moved && this.active !== pad.index) { this.active = pad.index; changed = true; this.pickedX = null; this.released = false; }
 if (this.picking && this.active === pad.index) {
 const axis = pad.axes.findIndex((v, i) => i !== this.pickedX?.axis && Math.abs(v - c!.offsets[i]) > 0.55);
 if (this.pickedX && Math.abs(pad.axes[this.pickedX.axis] - c.offsets[this.pickedX.axis]) < 0.25) this.released = true;
 if (axis >= 0) {
 const sign = Math.sign(pad.axes[axis] - c.offsets[axis]);
 if (this.pickedX === null) this.pickedX = { axis, sign };
 else if (this.released) {
 c.mapping = { axes: [this.pickedX.axis, axis], signs: [this.pickedX.sign, -sign] }; this.mappings[pad.id] = c.mapping;
 this.picking = false; this.pickedX = null;
 try { this.storage?.setItem(PAD_STORAGE_KEY, JSON.stringify(this.mappings)); } catch { /* no storage */ }
 }
 }
 }
 if (moved) c.previous = [...pad.axes]; c.buttons = pad.buttons.map(b => b.value);
 }
 if (this.active === null && live.length) { this.active = live[0].index; changed = true; }
 const pad = live.find(p => p.index === this.active) ?? null;
 const c = pad ? this.pads.get(pad.index)! : null;
 const axis = (i: number) => pad && c ? Math.max(-1, Math.min(1, (pad.axes[i] ?? 0) - (c.offsets[i] ?? 0))) : 0;
 const map = c?.mapping;
 const leftAxes = map ? Array.from({ length: pad?.axes.length ?? 0 }, (_, i) => i).filter(i => !map.axes.includes(i)) : [0, 1];
 return { left: { x: axis(leftAxes[0] ?? 0), y: -axis(leftAxes[1] ?? 1) }, right: map && !this.picking ? { x: (axis(map.axes[0]) * map.signs[0]) || 0, y: (-axis(map.axes[1]) * map.signs[1]) || 0 } : { x: 0, y: 0 },
 buttons: pad?.buttons.map(b => b.pressed) ?? [], pad, changed, needsPicker: !!pad && (!map || this.picking),
 pickerPrompt: this.picking ? (this.pickedX === null ? 'push right stick right' : 'release, then push right stick up') : 'push the right stick · pick' };
 }
}
