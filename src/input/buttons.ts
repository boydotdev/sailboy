export class PadButtons {
 private previous: boolean[] = []; private held = 0; private restarted = false;
 get restartProgress() { return Math.min(1, this.held / 0.6); }
 reset() { this.previous = []; this.held = 0; this.restarted = false; }
 read(buttons: boolean[], dt: number) {
 const edge = (i: number) => !!buttons[i] && !this.previous[i];
 let restart = false;
 if (buttons[3]) { this.held += Math.max(0, dt); if (this.held >= 0.6 - 1e-9 && !this.restarted) { restart = true; this.restarted = true; } }
 else { this.held = 0; this.restarted = false; }
 const result = { pause: edge(9), map: edge(8), restart, zoom: Number(!!buttons[5]) - Number(!!buttons[4]) };
 this.previous = [...buttons]; return result;
 }
}
