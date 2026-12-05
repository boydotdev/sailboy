import { expect, it } from 'vitest';
import { defaultSettings } from '../../../src/core';
import { Keys } from '../../../src/input/keyboard';
import { Pads } from '../../../src/input/gamepad';
import { loadFeel, FEEL_STORAGE_KEY } from '../../../src/input/settings';
function pad(index = 0, axes = [0, 0, 0, 0], mapping = 'standard') {
 return { index, id: `pad-${index}`, axes, mapping: mapping as GamepadMappingType, timestamp: 0, vibrationActuator: null!, connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
}
it('keyboard ramps at 70°/s, centres at 140°/s, gentle helm is 12°', () => {
 const keys = new Keys(); keys.down('ArrowRight');
 expect(keys.read(0.25, defaultSettings).helm).toBeCloseTo(0.5);
 keys.up('ArrowRight'); expect(keys.read(0.125, defaultSettings).helm).toBeCloseTo(0);
 keys.down('ArrowRight'); keys.down('ShiftLeft'); expect(keys.read(1, defaultSettings).helm).toBeCloseTo(12 / 35);
});
it('keyboard tap is 2%, held sheet is 0.6/s and edges consume once', () => {
 const keys = new Keys(); keys.down('KeyZ'); keys.up('KeyZ');
 expect(keys.read(0, defaultSettings).mainDelta).toBe(0.02); expect(keys.read(0, defaultSettings).mainDelta).toBe(0);
 keys.down('KeyZ'); let travel = 0; for (let i = 0; i < 120; i++) travel += keys.read(1 / 120, defaultSettings).mainDelta;
 expect(travel).toBeCloseTo(0.6, 12);
 keys.down('Escape'); expect(keys.read(0, defaultSettings).pause).toBe(true); expect(keys.read(0, defaultSettings).pause).toBe(false);
});
it('calibrates resting offsets, uses last touched pad and handles reconnect', () => {
 const pads = new Pads(); const a = pad(0, [0.03, -0.02, 0.07, -0.04]), b = pad(1);
 expect(pads.poll([a, b]).right).toEqual({ x: 0, y: 0 });
 b.axes = [0.5, 0, 0, 0]; expect(pads.poll([a, b]).pad?.index).toBe(1);
 a.axes = [0.6, -0.02, 0.07, -0.04]; expect(pads.poll([a, b]).left.x).toBeCloseTo(0.57);
 b.buttons[6].value = 0.2; expect(pads.poll([a, b]).pad?.index).toBe(1);
 expect(pads.poll([null, b]).pad?.index).toBe(1);
 expect(pads.poll([]).pad).toBeNull(); expect(pads.poll([a]).pad?.index).toBe(0);
});
it('picks arbitrary right-stick axes, then remembers them by pad id', () => {
 const store = new Map<string, string>(); const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } as Storage;
 const pads = new Pads(storage), a = pad(0, [0, 0, 0, 0, 0, 0], '');
 expect(pads.poll([a]).needsPicker).toBe(true); pads.pick();
 a.axes = [0, 0, 0, 0, -1, 0]; expect(pads.poll([a]).pickerPrompt).toContain('up');
 a.axes = [0, 0, 1, 0, 0, 0]; expect(pads.poll([a]).right).toEqual({ x: 0, y: 1 });
 const remembered = new Pads(storage); expect(remembered.poll([a]).needsPicker).toBe(false);
});
it('ignores corrupt persisted feel values and enforces hysteresis', () => {
 const settings = { ...defaultSettings }; const storage = { getItem: (key: string) => key === FEEL_STORAGE_KEY ? JSON.stringify({ grabRadius: 0.4, releaseRadius: 0.8, steering: 'bad', sweepGain: 0.7 }) : null } as Storage;
 loadFeel(storage, settings); expect(settings.steering).toBe('wheel'); expect(settings.sweepGain).toBe(0.7); expect(settings.releaseRadius).toBeCloseTo(0.39);
});
