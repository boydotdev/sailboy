// Coefficient tables for the sails, foils, hull and stability. Sources and every guess are in README.md.
// All tables are resampled once, at module load, onto a fixed grid so a lookup is two reads and a lerp.

const DEG = Math.PI / 180;

/** Piecewise-linear resample of sparse (x, y) points onto a uniform grid from x0 in steps of dx. */
function resample(points: ReadonlyArray<readonly [number, number]>, x0: number, dx: number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * dx;
    let j = 0;
    while (j < points.length - 2 && x > points[j + 1][0]) j++;
    const [xa, ya] = points[j], [xb, yb] = points[j + 1];
    const t = Math.max(0, Math.min(1, (x - xa) / (xb - xa)));
    out[i] = ya + (yb - ya) * t;
  }
  return out;
}

const lookup = (grid: Float64Array, x0: number, dx: number, x: number) => {
  let f = (x - x0) / dx;
  if (f <= 0) return grid[0];
  const last = grid.length - 1;
  if (f >= last) return grid[last];
  const i = f | 0; f -= i;
  return grid[i] + (grid[i + 1] - grid[i]) * f;
};

// ---------------------------------------------------------------------------------------------
// Sails: lift and parasitic/separated drag against ATTACK ANGLE (flow to the sail's chord), 0–180°.
//
// The attached-flow rise and the lift plateau are ORC VPP Documentation 2023, Table 5.1 (mainsail,
// "low" set: fixed forestay, backstay only, which is the Catalina 25 rig) and Table 5.4 (jib, "low"
// set). ORC tabulates them against apparent wind angle at optimum trim; we read them as attack
// angle = AWA − the sheeting angle (main 3°, jib 10°: PHYSICS.md), shifted for the luff (below). From
// the plateau to 50° we interpolate (our guess at a soft sail's gentle stall). From 50° the sail is a
// flat plate with normal-force coefficient C_N: 1.34 for the main, which reproduces ORC's
// downwind rows (β 120–180) when the boom is on its stop, and 1.0 for the boomless jib, which
// reproduces ORC's jib rows (β 100–180). Past 90° the flow comes from the leech: same plate, lift
// reversed, fading to a sail streaming backwards near 180°.
// ---------------------------------------------------------------------------------------------
const plate = (cn: number, aDeg: number, cd0: number): [number, number] => {
  const a = aDeg * DEG;
  return [cn * Math.sin(a) * Math.cos(a), cn * Math.sin(a) * Math.sin(a) + cd0];
};
function sailTable(head: Array<[number, number, number]>, cn: number, cd0: number) {
  const pts: Array<[number, number, number]> = [...head];
  for (let a = 50; a <= 150; a += 10) { const [cl, cd] = plate(cn, a, cd0); pts.push([a, cl, cd]); }
  pts.push([165, -0.3 * cn / 1.34, 0.12], [180, 0, 0.06]);
  return {
    cl: resample(pts.map(p => [p[0], p[1]] as const), 0, 1, 181),
    cd: resample(pts.map(p => [p[0], p[2]] as const), 0, 1, 181),
  };
}
// Where ORC's β meets our α: a cloth sail does not fill the moment its chord meets the wind. Its luff
// is cut to the camber (about 25° to the chord for a 12 % camber) and backs until the flow has some
// incidence (Marchaj's cloth-versus-rigid sail curves show the cloth sail lifting only from 5–10°).
// We take the jib's lift to start 5° later than the β − sheeting reading, the main's 1° later
// (the main sits in the jib's slot flow). That is our estimate, and it is what makes the no-go zone;
// tuned between 0 and 2° (main) and 3 and 5° (jib) to put the best VMG angle inside 42–48°.
//                              α°   C_L    C_D0
export const MAIN = sailTable([[0, 0.00, 0.043],  // ORC β 0: luffing main
                               [1, 0.05, 0.040],  // luff backing: our guess
                               [3, 0.30, 0.030],  // our guess
                               [5, 0.86, 0.026],  // ORC β 7
                               [7, 1.05, 0.023],  // ORC β 9
                               [10, 1.16, 0.023], // ORC β 12
                               [21, 1.35, 0.033], // ORC β 28 value; plateau moved 5° earlier than β−3°+1° (estimate)
                               [26, 1.37, 0.060], // ORC plateau (β 28–60 at optimum trim); drag onset is our guess
                               [31, 1.23, 0.21],  // interpolated stall to the flat plate at 50°, guess
                               [36, 1.09, 0.36],
                               [41, 0.95, 0.51],
                               [46, 0.80, 0.66]], 1.34, 0.02);
export const JIB = sailTable([[0, 0.00, 0.050],   // ORC β 7: jib luffing
                              [4, 0.05, 0.050],   // luff backing: our guess
                              [7, 0.30, 0.040],   // our guess
                              [10, 1.00, 0.032],  // ORC β 15
                              [15, 1.375, 0.031], // ORC β 20
                              [22, 1.45, 0.037],  // ORC β 27
                              [28, 1.45, 0.08],   // ORC plateau to β 50; drag onset guess
                              [34, 1.25, 0.20],   // ORC β 60 lift; interpolated stall, guess
                              [38, 1.07, 0.32],
                              [42, 0.88, 0.44],
                              [46, 0.69, 0.56]], 1.0, 0.02);
export type SailTable = typeof MAIN;

/** Attack angle (rad, signed) → [C_L (odd), C_D0 (even)] into out[0], out[1]. */
export function sailCoefficients(t: SailTable, alpha: number, out: Float64Array) {
  const a = Math.abs(alpha) / DEG;
  const cl = lookup(t.cl, 0, 1, a);
  out[0] = alpha < 0 ? -cl : cl;
  out[1] = lookup(t.cd, 0, 1, a);
}

/** ORC Fig. 5.14, k_heff against AWA (read off the plot): the gap between jib, main and deck
 * seals upwind and the rig's effective span shrinks as the sails are eased. */
const KHEFF = resample([[0, 1.0], [10, 1.32], [20, 1.45], [30, 1.27], [40, 1.05], [50, 0.92], [60, 0.86], [70, 0.82], [80, 0.8], [180, 0.8]], 0, 1, 181);
export const kheff = (awaRad: number) => lookup(KHEFF, 0, 1, Math.abs(awaRad) / DEG);

// ---------------------------------------------------------------------------------------------
// Underwater foils (keel and rudder): attached lift from the finite-wing slope, stall, then a flat
// plate (C_N 1.2, Hoerner's value for low-aspect plates); reversed flow is the same foil run
// backwards with 60 % of the lift (blunt trailing edge leading, a guess). Induced drag is added by
// the caller from the foil's effective aspect ratio.
// ---------------------------------------------------------------------------------------------
export interface FoilSpec { slope: number; stall: number; cd0: number; aspect: number }
/** Helmbold's low-aspect-ratio lift slope per radian. */
export const helmbold = (ar: number) => 2 * Math.PI * ar / (2 + Math.sqrt(ar * ar + 4));

export function foilCoefficients(f: FoilSpec, alpha: number, out: Float64Array) {
  let a = Math.abs(alpha), sign = alpha < 0 ? -1 : 1, k = 1;
  if (a > Math.PI / 2) { a = Math.PI - a; sign = -sign; k = 0.6; }
  const s = f.stall, blend = 10 * DEG;
  let cl: number, cd: number;
  const sa = Math.sin(a), ca = Math.cos(a);
  const plateCl = 1.2 * sa * ca, plateCd = f.cd0 + 1.2 * sa * sa;
  if (a <= s) {
    cl = k * f.slope * a;
    cd = f.cd0 + cl * cl / (Math.PI * f.aspect * 0.9);
  } else {
    const clS = k * f.slope * s, cdS = f.cd0 + clS * clS / (Math.PI * f.aspect * 0.9);
    // Lift drops by a quarter over the first few degrees past stall, then joins the plate.
    const t = Math.min(1, (a - s) / blend);
    cl = clS * (1 - 0.25 * t) * (1 - t) + plateCl * t;
    cd = cdS * (1 - t) + Math.max(plateCd, cdS) * t;
    if (t >= 1) { cl = plateCl; cd = plateCd; }
  }
  out[0] = sign * cl; out[1] = cd;
}

// ---------------------------------------------------------------------------------------------
// Hull residuary (wave-making) resistance per unit weight against Froude number. Shape after the
// Delft Systematic Yacht Hull Series for a heavy, short-waterline hull (L/∇^⅓ ≈ 5.4, this boat);
// the magnitude is our estimate, tuned once against the speed table (README says by how much).
// ---------------------------------------------------------------------------------------------
const RR = resample([[0, 0], [0.10, 0.0000], [0.15, 0.0002], [0.20, 0.0008], [0.25, 0.0020], [0.30, 0.0045],
  [0.35, 0.0110], [0.40, 0.0280], [0.45, 0.0560], [0.50, 0.0850], [0.55, 0.1050], [0.60, 0.1150], [0.80, 0.1250], [2.0, 0.13]], 0, 0.005, 401);
export const residuaryPerWeight = (fn: number) => lookup(RR, 0, 0.005, Math.abs(fn));

// ---------------------------------------------------------------------------------------------
// Righting arm as a fraction of GM·sin(φ) would give at small angles: the usual shape for a
// ballasted keelboat (form stability fades, ballast keeps working), vanishing stability near 120°.
// Our estimate: no stability curve for the Catalina 25 is in our sources.
// ---------------------------------------------------------------------------------------------
const GZ = resample([[0, 0], [10, 0.174], [20, 0.335], [30, 0.47], [45, 0.60], [60, 0.62], [75, 0.55], [90, 0.42], [110, 0.18], [120, 0.05], [150, -0.125], [180, 0]], 0, 1, 181);
/** Righting arm over GM, signed with φ. */
export const gzOverGm = (phi: number) => {
  // Roll is an orientation: a full turn cannot leave a permanent capsizing torque. A symmetric
  // hull has zero righting arm exactly inverted, with negative stability on either side of it.
  const angle = Math.abs(phi) <= Math.PI ? phi : ((phi % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  const v = lookup(GZ, 0, 1, Math.abs(angle) / DEG);
  return angle < 0 ? -v : v;
};
