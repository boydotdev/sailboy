// The Catalina 25 as numbers the force model uses. Hull, rig and sail figures come from BoatParams
// (the owner's manual, PHYSICS.md). Everything else is an estimate, and says how it was made.
import type { BoatParams } from '../core';
import { helmbold, type FoilSpec } from './tables';

export const RHO_AIR = 1.225;   // kg/m³, ISA sea level (PHYSICS.md)
export const RHO_WATER = 1025;  // kg/m³, sea water
export const NU_WATER = 1.19e-6; // m²/s, sea water kinematic viscosity at 15 °C (ITTC)
export const G = 9.81;
const DEG = Math.PI / 180;

export interface BoatModel {
  params: BoatParams;
  mass: number; weight: number;
  /** Surge, sway added mass (kg); yaw and roll inertia including added inertia (kg·m²). */
  massX: number; massY: number; inertiaZ: number; inertiaX: number;
  /** The canoe body's share of the sway added mass: the part that couples surge, sway and yaw as an
   * ideal-flow body (Kirchhoff terms and the Munk moment). The keel's share acts through its lift. */
  massYHull: number;
  gm: number; rollDamping: number;
  wetted: number; formFactor: number;
  // Rig. x forward of the centre of gravity, heights above the waterline (m).
  mastX: number; tackX: number;
  main: SailGeometry; jib: SailGeometry;
  /** Effective rig height base for induced drag: mast top above the water (ORC "b + HBI"). */
  rigHeight: number; spanCorrection: number; kpp: number;
  // Foils.
  keel: FoilGeometry; rudder: FoilGeometry;
  rudderMax: number; rudderRate: number;
  /** Rudder loses grip as heel lifts it: full grip below ventStart, ventFloor of it by ventEnd. */
  ventStart: number; ventEnd: number; ventFloor: number;
  // Hull cross-flow strips (x, lateral area, centre depth) for sideways and yawing motion at low speed.
  strips: Array<{ x: number; area: number; depth: number }>; crossflowCd: number;
  // Windage of hull and bare rig.
  windX: number; windH: number; windageAreaX: number; windageAreaY: number;
  /** By-the-lee angle past which the main's leech folds and the sail goes across. */
  byTheLee: number;
}
export interface SailGeometry {
  area: number;
  /** Pivot (gooseneck or tack) x, and distance from pivot to the centre of effort along the chord. */
  pivotX: number; arm: number;
  /** Centre of effort height above the waterline. */
  height: number;
  /** Sheet limit at trim 0 (flying free / on the shrouds) and trim 1 (block-to-block). */
  outLimit: number; inLimit: number;
  /** Rotational inertia about the pivot including entrained air; mechanical damping. */
  inertia: number; damping: number;
  /** Mass that swings with the sail and the height of its centroid, for the gybe's roll kick. */
  swingMass: number; swingHeight: number;
  luff: number; stall: number;
}
export interface FoilGeometry extends FoilSpec {
  area: number; x: number; depth: number;
  /** Fraction of the hull's leeway the foil does not see because the keel ahead turns the flow. */
  downwash: number;
}

export function createModel(p: BoatParams): BoatModel {
  const mass = p.mass;
  const freeboard = 0.7;               // Catalina 25 sheer ≈ 2′3″–2′6″ above the waterline, from the profile drawing
  const bas = p.rigI - p.rigP;         // masthead rig: boom gooseneck sits I − P above the deck (1.32 m)
  const tackX = p.length / 2 - 0.1;    // forestay chainplate just abaft the stem; origin at the centre of gravity, taken at mid-LOA
  const mastX = tackX - p.rigJ;        // mast is J abaft the forestay
  const swing = p.keelType === 'swing';
  return {
    params: p, mass, weight: mass * G,
    // Surge added mass ≈ 5 % of displacement, the usual figure for a yacht hull.
    massX: 0.05 * mass,
    // Sway added mass: keel plate ρπc²/4 per span (c 1.35 m, 0.82 m span, ×1.5 for the hull's mirror)
    // ≈ 1200 kg, plus the canoe body as a half-body section ρπT²/2 over 70 % of LWL (T 0.40 m) ≈ 1200 kg.
    massY: 1.1 * mass,
    massYHull: 600,
    // Yaw: k_zz ≈ 0.25·LOA (1.9 m) gives 7450 kg·m²; plus the canoe body's added inertia ≈ 1200 kg·(LWL/4)².
    inertiaZ: mass * (0.25 * p.length) ** 2 + 1200 * (p.waterlineLength / 4) ** 2,
    // Roll: k_xx ≈ 1.0 m for a ballasted keelboat with a 9 m mast (keel 862 kg ~0.8 m down, mast and
    // rigging aloft), plus 20 % added inertia. Gives a roll period near 2.2 s at GM 1.0 m.
    inertiaX: 1.2 * mass * 1.0 * 1.0,
    // PHYSICS.md: start near 1.0 m. Tuned to 1.3 m (heel close-hauled in 10 kn 17°, in band 12–18;
    // 1.0 m gave 22°). 1.3 m is ordinary for a 25-foot keelboat with 42 % ballast. The swing keel boat
    // carries 0.79 of the ballast (680 vs 862 kg) lower down; we take it as 0.92 of the fixed keel's GM.
    gm: swing ? 0.92 * 1.3 : 1.3,
    // Hydrodynamic roll damping ≈ 10 % of critical (2·√(I·W·GM)); the sails and keel add their own.
    rollDamping: 0.2 * Math.sqrt(1.2 * mass * mass * G * 1.3),
    // Wetted area: canoe body by Larsson & Eliasson's formula (1.97 + 0.171·B/T)·√(∇·LWL)·(0.65/C_m)^⅓
    // with B_wl 2.1 m, T_c 0.40 m, C_m 0.72 → 10.3 m²; keel both sides 2.4 m²; rudder 0.6 m².
    wetted: 13.3, formFactor: 1.10,
    mastX, tackX,
    main: {
      area: p.mainArea, pivotX: mastX,
      arm: p.rigE / 3,                          // centroid of the main's triangle is E/3 abaft the mast
      height: freeboard + bas + 0.40 * p.rigP,  // ORC: CEH = 0.40·P above the boom
      outLimit: 85 * DEG, inLimit: 3 * DEG,     // PHYSICS.md
      // Boom ≈ 12 kg over E (I = mE²/3 ≈ 34) + cloth 3.5 kg at E/3 (≈ 3.5) + entrained air ≈ 15 (plate
      // added inertia ρπ(c/2)⁴·9/8·span plus its parallel-axis term at mean chord 1.4 m, span 7.5 m).
      inertia: 52, damping: 6,
      swingMass: 30, swingHeight: freeboard + bas + 0.3 * p.rigP, // boom, cloth and ~14 kg of entrained air
      luff: 4 * DEG, stall: 29 * DEG,
    },
    jib: {
      area: p.jibArea,
      // The jib swings about its luff. At the CE height (0.39·I) the luff is J·0.39 abaft the tack.
      pivotX: tackX - 0.39 * p.rigJ,
      arm: 0.4 * 1.1 * p.rigJ * (1 - 0.39),     // 40 % of the chord there (110 % jib: LP = 1.1·J)
      height: freeboard + 0.39 * p.rigI,
      outLimit: 85 * DEG, inLimit: 10 * DEG,    // PHYSICS.md: flying free to a 10° sheeting angle
      // Cloth 4.4 kg, clew hardware and sheets ≈ 2 kg at the clew, entrained air ≈ 15 kg·m².
      inertia: 30, damping: 4,
      swingMass: 12, swingHeight: freeboard + 0.3 * p.rigI,
      luff: 7 * DEG, stall: 30 * DEG,
    },
    rigHeight: freeboard + p.rigI,
    // ORC eq. 5.42 with roach 0 (this main is a plain triangle), masthead (fractionality 1), overlap 1.1.
    spanCorrection: 1.1 + 0.08 * (0 - 0.2) + 0.5 * (0.68 + 0.31 * 1 + 0.075 * 1.1 - 1.1),
    // ORC quadratic parasite drag: area-weighted kpmm 0.01379 and kpj 0.016.
    kpp: (0.01379 * p.mainArea + 0.016 * p.jibArea) / (p.mainArea + p.jibArea),
    keel: swing
      // Swing keel: a thin plate 0.9 m² hanging 1.1 m below a 0.42 m canoe body; AR_e ≈ 2.5 with the hull end plate.
      ? { area: 0.9 + 0.25, x: 0.25, depth: 0.42 + 0.55, slope: helmbold(2.5), stall: 13 * DEG, cd0: 0.003, aspect: 2.5, downwash: 0 }
      // Fixed fin: 0.82 m span below the canoe body, mean chord 1.35 m (from the profile drawing) → 1.1 m².
      // The canoe body adds lift of its own (Gerritsma's hull-keel tests put hull + keel at 1.3–1.5× the
      // keel alone): we fold it in as 1.6 m² of lifting area. Effective aspect ratio the VPP way, the
      // full draft doubled by the hull/free-surface image: 2·T²/A = 2·1.22²/1.6 ≈ 1.9. First pass was
      // 1.35 m² at AR 1.5, which gave 7–8° of leeway close-hauled in 10 kn (band 3–6). Stall 15°: PHYSICS.md.
      // x: the fin's quarter chord sits just abaft the mast (≈ 47 % of LWL from the bow, a typical fin
      // position; profile drawing); depth: centre of lateral resistance, 0.40 m canoe body + 45 % of the fin.
      : { area: 1.6, x: 0.25, depth: 0.77, slope: helmbold(1.9), stall: 15 * DEG, cd0: 0.003, aspect: 1.9, downwash: 0 },
    // Transom-hung rudder: 0.90 m below the hull, chord 0.33 m → 0.30 m²; AR_e 3 with the hull above it.
    // Downwash: lifting-line theory gives dε/dα = 2a/(πA) ≈ 0.75 behind this keel; the rudder is 2.7
    // keel chords aft and partly below the wake, so we take half the leeway as turned away. Estimate.
    rudder: { area: 0.30, x: -p.length / 2 + 0.3, depth: 0.55, slope: helmbold(3), stall: 20 * DEG, cd0: 0.006, aspect: 3, downwash: 0.5 },
    rudderMax: 35 * DEG, rudderRate: 140 * DEG, // CONTROLS.md
    // PHYSICS.md: past about 35° the rudder lifts and loses grip. Gone to a quarter by 50°.
    ventStart: 35 * DEG, ventEnd: 50 * DEG, ventFloor: 0.25,
    // Canoe body in four strips, draft tapering to the ends (0.40 m amidships, 0.30 m at the ends).
    strips: [-2.5, -0.85, 0.85, 2.5].map((x, i) => ({ x, area: (i === 0 || i === 3 ? 0.30 : 0.40) * p.waterlineLength / 4, depth: 0.2 })),
    crossflowCd: 0.8, // cross-flow drag of a rounded hull section (Hoerner)
    // Windage: hull side 7.3 m² (7.6 m × 0.75 m + cabin 3.5 m × 0.45 m) at C_D 1.0; frontal: hull and
    // cabin 2.6 m², mast 0.9 m², rigging 0.3 m² at C_D 0.8. Centre a little forward (high bow, mast at +0.5 m).
    windX: 0.4, windH: 1.1, windageAreaX: 3.0, windageAreaY: 7.3,
    // Dinghy sailors carry the boom 20–30° by the lee; a cruising main on its shrouds folds sooner. Guess.
    byTheLee: 20 * DEG,
  };
}
