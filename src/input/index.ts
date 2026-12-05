import type { BoatState, InputSource, Settings, Vec2 } from '../core';
import { easySheet, emptySweep, rudderCommand, sweep } from './sweep';
import { PadButtons } from './buttons';
import { Keys } from './keyboard';
import { Pads } from './gamepad';
import { Rumble } from './rumble';
import { loadFeel } from './settings';
import { createTouch } from './touch';
import { createFeel } from './feel';
export { emptySweep, rudderCommand, sweep, easySheet, EASY_DEAD_ZONE } from './sweep';
export type { SweepState, SweepHalf, SweepSettings } from './sweep';
export { feelValues, FEEL_STORAGE_KEY } from './settings';
export { PAD_STORAGE_KEY } from './gamepad';
export interface SailInput extends InputSource {
 readonly leftStick: Vec2;
 readonly tactical: boolean;
 /** Already-polled pad snapshot for shell navigation; no second hardware read. */
 readonly menu: { buttons: readonly boolean[]; left: Vec2; right: Vec2; connected: boolean; restart: number; needsPicker: boolean };
 /** Call after each sim step, including event impulses, before painting. */
 feedback(boat: BoatState): void;
}
export function createInput(target: Window, settings: Settings): SailInput {
 let storage: Storage | undefined; try { storage = target.localStorage; loadFeel(storage, settings); } catch { /* unavailable */ }
 const keys = new Keys(), buttons = new PadButtons(), pads = new Pads(storage), rumble = new Rumble();
 const touch = createTouch(target.document); const panel = createFeel(target.document, settings, storage, () => pads.pick());
 const leftStick = { x: 0, y: 0 }, rightStick = { x: 0, y: 0 };
 let state = emptySweep(), pad: Gamepad | null = null;
 let mapping = '', tactical = false;
 let menuButtons: readonly boolean[] = [], menuNeedsPicker = false;
 const editing = (event: KeyboardEvent) => event.target instanceof Element && !!event.target.closest('input,select,button,textarea');
 const down = (e: KeyboardEvent) => { if (!editing(e) && keys.down(e.code)) e.preventDefault(); };
 const up = (e: KeyboardEvent) => { if (keys.up(e.code) && !editing(e)) e.preventDefault(); };
 const blur = () => { keys.clear(); touch.reset(); state = emptySweep(); buttons.reset(); };
 target.addEventListener('keydown', down); target.addEventListener('keyup', up); target.addEventListener('blur', blur);
 return {
 leftStick, rightStick, get menu() { return {buttons: menuButtons, left: leftStick, right: rightStick, connected: !!pad, restart: buttons.restartProgress, needsPicker: menuNeedsPicker}; }, get tactical() { return tactical; },
 read(dt) {
 const frame = keys.read(dt, settings); touch.update(settings);
 const sample = pads.poll(Array.from(target.navigator.getGamepads?.() ?? [])); pad = sample.pad; menuButtons = sample.buttons; menuNeedsPicker = sample.needsPicker;
 const config = `${settings.swapSticks}:${settings.swapHalves}:${settings.reverseSweep}:${settings.grabRadius}:${settings.releaseRadius}`;
 if (sample.changed || mapping !== config) { state = emptySweep(); buttons.reset(); mapping = config; }
 const touchChanged = touch.consumeTouched();
 const left = touch.active || touchChanged ? touch.left : sample.left;
 const right = touch.active || touchChanged ? touch.right : sample.right;
 Object.assign(leftStick, settings.swapSticks ? right : left); Object.assign(rightStick, settings.swapSticks ? left : right);
 // Keyboard helm owns its ramp through centring; sheets can be worked by either source.
 if (!frame.helm && !keys.held.has('ArrowLeft') && !keys.held.has('ArrowRight')) frame.helm = rudderCommand(leftStick.x, settings);
 if (settings.sheets === 'scoop') { const travel = sweep(state, rightStick, settings); state = travel.state; frame.mainDelta += travel.mainDelta; frame.jibDelta += travel.jibDelta; }
 else { state = emptySweep(); const target = easySheet(rightStick, settings); if (target !== undefined) frame.sheetTarget = target; }
 const commands = buttons.read(sample.buttons, dt); tactical = !!sample.buttons[4];
 frame.pause ||= commands.pause; frame.map ||= commands.map; frame.restart ||= commands.restart; frame.zoom += commands.zoom;
 frame.rudderRate = settings.rudderRate;
 panel.update(leftStick, rightStick, state, sample.needsPicker, sample.pickerPrompt);
 return frame;
 },
 feedback(boat) { rumble.update(boat, pad, settings.rumble); },
 dispose() { target.removeEventListener('keydown', down); target.removeEventListener('keyup', up); target.removeEventListener('blur', blur); touch.dispose(); panel.dispose(); rumble.dispose(); }
 };
}
