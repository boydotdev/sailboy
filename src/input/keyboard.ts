import { clamp, degToRad, neutralFrame } from '../core';
import type { Settings } from '../core';
const keys = new Set(['ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyZ', 'KeyX', 'KeyA', 'KeyS', 'Escape', 'KeyR', 'KeyM', 'Minus', 'Equal']);
export class Keys {
 held = new Set<string>(); private edges = new Set<string>(); private rudder = 0;
 private travel = new Map<string, { total: number; sent: number }>();
 down(code: string) { if (!keys.has(code)) return false; if (!this.held.has(code)) { this.edges.add(code); this.travel.set(code, { total: 0, sent: 0 }); } this.held.add(code); return true; }
 up(code: string) { this.held.delete(code); return keys.has(code); }
 clear() { this.held.clear(); this.edges.clear(); this.travel.clear(); this.rudder = 0; }
 read(dt: number, settings: Settings) {
 const frame = neutralFrame(); const dir = Number(this.held.has('ArrowRight')) - Number(this.held.has('ArrowLeft'));
 const limit = this.held.has('ShiftLeft') || this.held.has('ShiftRight') ? degToRad(12) : degToRad(35);
 this.rudder += clamp(dir * limit - this.rudder, -degToRad(dir ? 70 : 140) * dt, degToRad(dir ? 70 : 140) * dt);
 frame.helm = this.rudder / degToRad(35) * (settings.steering === 'tiller' ? -1 : 1);
 const travel = (code: string) => {
 const v = this.travel.get(code); if (!v) return 0;
 if (this.held.has(code)) v.total += 0.6 * dt;
 const desired = Math.max(0.02, v.total), delta = desired - v.sent; v.sent = desired;
 if (!this.held.has(code)) this.travel.delete(code);
 return delta;
 };
 frame.mainDelta = travel('KeyZ') - travel('KeyX'); frame.jibDelta = travel('KeyA') - travel('KeyS');
 frame.pause = this.edges.has('Escape'); frame.restart = this.edges.has('KeyR'); frame.map = this.edges.has('KeyM');
 frame.zoom = Number(this.held.has('Equal')) - Number(this.held.has('Minus'));
 this.edges.clear(); return frame;
 }
}
