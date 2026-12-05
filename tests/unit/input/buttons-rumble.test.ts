import { expect, it } from 'vitest';
import { PadButtons } from '../../../src/input/buttons';
import { Rumble } from '../../../src/input/rumble';
import { createBoat, createSim } from '../../../src/sim';
import { neutralFrame } from '../../../src/core';
import { createEnvironment } from '../../../src/world';
it('pad pause/map edges consume once; restart is 0.6 seconds and requires release to rearm', () => {
 const source = new PadButtons(), buttons = Array.from({ length: 17 }, () => false);
 buttons[9] = buttons[8] = true;
 expect(source.read(buttons, 0)).toMatchObject({ pause: true, map: true });
 expect(source.read(buttons, 0)).toMatchObject({ pause: false, map: false });
 buttons[3] = true;
 for (let i = 0; i < 71; i++) expect(source.read(buttons, 1 / 120).restart).toBe(false);
 expect(source.read(buttons, 1 / 120).restart).toBe(true);
 expect(source.read(buttons, 1).restart).toBe(false);
 buttons[3] = false; source.read(buttons, 0); buttons[3] = true;
 expect(source.read(buttons, 0.6).restart).toBe(true);
});
it('ratchet thresholds do not retrigger on the next tiny change; load, thumps and off switch work', () => {
 const effects: { duration: number; weakMagnitude: number }[] = []; let resets = 0;
 const pad = { vibrationActuator: { playEffect(_kind: string, options: { duration: number; weakMagnitude: number }) { effects.push(options); return Promise.resolve(); }, reset() { resets++; return Promise.resolve(); } } } as unknown as Gamepad;
 const rumble = new Rumble(); let boat = createBoat();
 rumble.update(boat, pad, true);
 boat = { ...boat, mainTrim: 0.55 }; rumble.update(boat, pad, true); expect(effects).toHaveLength(1);
 boat = { ...boat, mainTrim: 0.551 }; rumble.update(boat, pad, true); expect(effects).toHaveLength(1);
 boat = { ...boat, mainTrim: 0.6, main: { ...boat.main, load: 2000 } }; rumble.update(boat, pad, true);
 expect(effects[1].weakMagnitude).toBeGreaterThan(effects[0].weakMagnitude);
 boat = { ...boat, grounded: true }; rumble.update(boat, pad, true); expect(effects.at(-1)?.duration).toBe(100);
 rumble.update({ ...boat, mainTrim: 0.9 }, pad, false); expect(resets).toBe(1); expect(effects).toHaveLength(3);
 rumble.update(boat, null, true);
});

it('the command is instant and the blade rate remains inside the sim', () => {
 const boat = createBoat();
 const next = createSim().step(boat, { ...neutralFrame(), helm: 1, rudderRate: 0.5 }, createEnvironment(), 1 / 120);
 expect(next.rudderAngle).toBeCloseTo(0.5 / 120, 12);
 expect(boat.rudderAngle).toBe(0);
});
