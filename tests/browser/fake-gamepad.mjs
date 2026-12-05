/** Install before navigation with page.addInitScript(installFakeGamepad).
 * Then page.evaluate(() => window.fakeGamepad.set({ axes: [lx, ly, rx, ry] })).
 * API y axes are down-positive. Each set is a sample; no clocks/timers involved.
 */
export function installFakeGamepad() {
 let connected = true, timestamp = 0;
 const pad = { id: 'sailboy scripted standard pad', index: 0, mapping: 'standard', connected: true,
 timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: null };
 Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [connected ? pad : null, null, null, null] });
 window.fakeGamepad = {
 set({ axes, buttons } = {}) {
 if (axes) pad.axes = [...axes];
 if (buttons) for (const [index, value] of Object.entries(buttons)) pad.buttons[Number(index)] = { pressed: value > 0.5, touched: value > 0, value };
 pad.timestamp = ++timestamp;
 },
 connect(value = true) { connected = value; pad.connected = value; const event = new Event(value ? 'gamepadconnected' : 'gamepaddisconnected'); Object.defineProperty(event, 'gamepad', { value: pad }); window.dispatchEvent(event); },
 snapshot() { return structuredClone(pad); }
 };
}
