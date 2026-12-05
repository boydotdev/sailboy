// npm run polar [-- --json] [--tws 6,10,16] [--twa 45,60,...] [--bench]
// The speed table from the live model (src/sim), best trim found by search, plus best upwind and
// downwind angles with their VMG, heel and leeway at every point. --json prints a document other
// nodes load (src/sim polarSpeed() interpolates it). --bench times one sim step.
import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const list = (s, d) => (s ? s.split(',').map(Number) : d);
const tws = list(opt('--tws'), [6, 10, 16]);
const twa = list(opt('--twa'), [45, 52, 60, 75, 90, 110, 120, 135, 150, 165, 180]);

const load = async path => (await runnerImport(fileURLToPath(new URL(path, import.meta.url)), { configFile: false, logLevel: 'silent' })).module;
const sim = await load('../src/sim/index.ts');
const core = await load('../src/core/index.ts');

if (args.includes('--bench')) {
  const s = sim.createSim(), e = sim.uniformEnvironment({ from: 0, speed: 10 * core.KNOT });
  let b = sim.createBoat({ heading: -0.8, speed: 2.4, windFrom: 0 });
  const f = core.neutralFrame(), n = 200000;
  for (let i = 0; i < 20000; i++) { f.helm = Math.sin(i / 300) * 0.3; b = s.step(b, f, e, core.FIXED_DT); }
  const t0 = performance.now();
  for (let i = 0; i < n; i++) { f.helm = Math.sin(i / 300) * 0.3; b = s.step(b, f, e, core.FIXED_DT); }
  const us = (performance.now() - t0) * 1000 / n;
  console.log(`${us.toFixed(2)} µs per step, ${Math.round(core.FIXED_DT / (us * 1e-6))}× real time (Node ${process.version})`);
  process.exit(0);
}

const polar = sim.computePolar({ tws, twa });
if (args.includes('--json')) {
  const speed = tws.map((_, i) => twa.map((_, j) => +polar.points[i * twa.length + j].speed.toFixed(3)));
  console.log(JSON.stringify({
    boat: 'Catalina 25, fixed keel, main and 110% jib', units: { speed: 'kn', angle: 'deg', tws: 'kn' },
    note: 'TWA is the track through the water to the true wind; speed is through the water at best trim.',
    tws, twa, speed, points: polar.points, beat: polar.beat, run: polar.run,
  }, null, 1));
} else {
  const pad = (s, n) => String(s).padStart(n);
  console.log('Catalina 25 polar, best trim (kn). TWA is the track to the true wind.\n');
  console.log(pad('TWA', 5) + tws.map(w => pad(`${w} kn`, 22)).join(''));
  console.log(pad('', 5) + tws.map(() => pad('speed heel leeway', 22)).join(''));
  twa.forEach((a, j) => console.log(pad(a + '°', 5) + tws.map((_, i) => {
    const p = polar.points[i * twa.length + j];
    return pad(`${p.speed.toFixed(2)} ${p.heel.toFixed(0).padStart(3)}° ${p.leeway.toFixed(1).padStart(4)}°`, 22);
  }).join('')));
  const row = (label, ps) => console.log(pad(label, 5) + ps.map(p => pad(`${p.twa.toFixed(0)}° ${p.speed.toFixed(2)} vmg ${p.vmg.toFixed(2)}`, 22)).join(''));
  console.log('');
  row('beat', polar.beat); row('run', polar.run);
}
