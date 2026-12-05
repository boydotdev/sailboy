// The look's palette and sizes: flat pastels with soft ink outlines. The shell reuses these for
// menus so the game and its cards read as one thing (see README.md, "For the shell").
export const palette = {
 // Water, deep to keel-touching, and the haze at the edge of the world.
 deep: '#68aebf', sea: '#7cbfca', mid: '#93cfd1', shallow: '#addcd3', shoal: '#c7e9d6', touch: '#e6ebc6',
 haze: '#e3f1ee', foam: '#ffffff', gustDark: '32,82,112', lullLight: '255,255,255',
 // Land.
 sand: '#f3e3b5', sandShade: '#e4cf98', grass: '#acd391', grassShade: '#93c27f',
 tree: '#72b37a', treeShade: '#55966a', treeLight: '#94cc8c', rock: '#c2bcb4', rockShade: '#9d968e',
 wall: '#fff7e8', roofs: ['#ec9a84', '#f3bd84', '#8fb9dd', '#c7a2d6'], wood: '#c99b6d', woodShade: '#a77a52',
 lightRed: '#e86a5e', lamp: '#fff2a8',
 // Ink: every outline and every word.
 ink: '#24494e', inkSoft: 'rgba(36,73,78,0.55)', inkFaint: 'rgba(36,73,78,0.25)',
 // Boat.
 hull: '#fffaf0', deck: '#f4e6c8', cabin: '#fdfdf9', cockpit: '#dcb98c', sail: '#fffef8', sailShade: '#ebe7da',
 sailLuff: '#ffbfae', telltale: '#ec5b54', jacket: '#ffcf4d', skin: '#f6c9a6', rudder: '#4d7f86',
 // Racing furniture.
 port: '#e8686b', starboard: '#5cbb8c', pin: '#f5c95b', line: '#fffdf2', next: '#fff3a0',
 // HUD.
 panel: 'rgba(255,253,246,0.78)', panelEdge: 'rgba(36,73,78,0.18)',
 good: '#45b38a', luff: '#ee8a74', stall: '#9d86d6', trueWind: '#24494e', apparent: '#fffdf2',
} as const;

/** Rounded, friendly type at the sizes the HUD uses (CSS px). */
export const font = (px: number, weight = 600) => `${weight} ${px}px ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif`;

export const sizes = {
 /** Screen margin inside the safe area, CSS px. */
 margin: 14,
 /** The drawn boat is at least this fraction of the screen's short side long (and 64–100 CSS px),
  * so trim reads at phone size. */
 boatMinShare: 0.12, boatMinPx: 64, boatMaxPx: 100,
 /** Never draw her smaller than true size, nor more than this many times larger. */
 boatMaxScale: 3,
 /** HUD ring radii (CSS px) at the reference height of 800 px; scaled down on short screens. */
 windRing: 34, trimRing: 44, corner: 12,
} as const;
