// The input path without the DOM, for Node tests and tools: standard-mapping axes in, a ControlFrame
// out, through the same pure recogniser and rudder curve createInput uses (input/index.ts). No
// calibration offset (a scripted pad rests at zero) and no keyboard.
import { neutralFrame } from '../core/index';
import type { ControlFrame, Settings } from '../core/index';
import { easySheet, emptySweep, rudderCommand, sweep } from '../input/index';

export function createHeadlessPad(settings: Settings) {
 let state = emptySweep();
 return {
  /** One poll: axes [lx, ly, rx, ry], Gamepad API (y down-positive). */
  read(axes: readonly number[]): ControlFrame {
   const f = neutralFrame();
   const left = { x: axes[0] ?? 0, y: -(axes[1] ?? 0) || 0 }, right = { x: axes[2] ?? 0, y: -(axes[3] ?? 0) || 0 };
   const [l, r] = settings.swapSticks ? [right, left] : [left, right];
   f.helm = rudderCommand(l.x, settings);
   if (settings.sheets === 'scoop') { const t = sweep(state, r, settings); state = t.state; f.mainDelta = t.mainDelta; f.jibDelta = t.jibDelta; }
   else { state = emptySweep(); const target = easySheet(r, settings); if (target !== undefined) f.sheetTarget = target; }
   f.rudderRate = settings.rudderRate;
   return f;
  },
 };
}
