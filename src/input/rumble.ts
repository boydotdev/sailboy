import type { BoatState } from '../core';
interface Actuator { playEffect(type: string, params: { duration: number; strongMagnitude: number; weakMagnitude: number }): Promise<unknown>; reset?(): Promise<unknown> }
export class Rumble {
 private last: BoatState | null = null; private mainTravel = 0; private jibTravel = 0; private boomCrossed = -Infinity;
 private actuator: Actuator | null = null;
 update(boat: BoatState, pad: Gamepad | null, enabled: boolean) {
 const actuator = (pad as unknown as { vibrationActuator?: Actuator } | null)?.vibrationActuator ?? null;
 if (!enabled) {
 if (this.actuator) void this.actuator.reset?.().catch(() => {});
 this.actuator = null; this.last = boat; this.mainTravel = this.jibTravel = 0; return;
 }
 this.actuator = actuator;
 let tick = false; let load = 0; let thump = false;
 if (this.last) {
 this.mainTravel += Math.abs(boat.mainTrim - this.last.mainTrim); this.jibTravel += Math.abs(boat.jibTrim - this.last.jibTrim);
 if (this.mainTravel >= 0.05 - 1e-9) { this.mainTravel = Math.max(0, this.mainTravel - Math.floor((this.mainTravel + 1e-9) / 0.05) * 0.05); tick = true; load = boat.main.load; }
 if (this.jibTravel >= 0.05 - 1e-9) { this.jibTravel = Math.max(0, this.jibTravel - Math.floor((this.jibTravel + 1e-9) / 0.05) * 0.05); tick = true; load = Math.max(load, boat.jib.load); }
 // The boom landing after it comes across, not every haul against the sail's swing (task 2922:
 // gybeImpulse also rises when the main is hauled briskly, which made each haul thump).
 if (Math.sign(boat.boomAngle) !== Math.sign(this.last.boomAngle) && boat.boomAngle !== 0 && this.last.boomAngle !== 0) this.boomCrossed = boat.time;
 const landed = boat.gybeImpulse > 1 && this.last.gybeImpulse <= 1 && boat.time - this.boomCrossed < 5;
 if (landed) this.boomCrossed = -Infinity;
 thump = (boat.grounded && !this.last.grounded) || (boat.collisionImpulse > 0 && this.last.collisionImpulse === 0) || landed;
 }
 this.last = boat;
 if (actuator?.playEffect && (tick || thump)) {
 const strength = thump ? 0.8 : 0.12 + 0.48 * Math.max(0, Math.min(1, load / 2000));
 try { void actuator.playEffect('dual-rumble', { duration: thump ? 100 : 18, strongMagnitude: thump ? strength : strength * 0.4, weakMagnitude: strength }).catch(() => {}); } catch { /* Unsupported effect. */ }
 }
 }
 dispose() { void this.actuator?.reset?.().catch(() => {}); }
}
