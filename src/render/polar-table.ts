// Coach-line polar: best speed through the water (knots) by true wind speed (knots, rows) and true
// wind angle (degrees, columns), baked from the physics node's own polar because computing it in the
// page takes minutes. Regenerate after the sim changes:
//   npm run polar -- --json --tws 4,6,8,10,13,16,20 --twa 30,35,40,45,50,60,75,90,110,130,150,165,180
// (task 2923, sim at main e6dfd5f). Read with polarSpeed from ../sim.
export const COACH_POLAR = {
 tws: [4, 6, 8, 10, 13, 16, 20],
 twa: [30, 35, 40, 45, 50, 60, 75, 90, 110, 130, 150, 165, 180],
 speed: [
  [1.21, 1.86, 2.31, 2.61, 2.83, 3.11, 3.25, 3.23, 2.96, 2.52, 1.89, 1.70, 1.75],
  [1.54, 2.70, 3.30, 3.70, 3.99, 4.27, 4.45, 4.43, 4.16, 3.62, 2.76, 2.51, 2.60],
  [1.70, 3.45, 4.12, 4.56, 4.82, 5.05, 5.22, 5.23, 5.02, 4.57, 3.58, 3.28, 3.41],
  [0.00, 4.05, 4.75, 5.08, 5.31, 5.59, 5.72, 5.76, 5.64, 5.24, 4.32, 4.01, 4.15],
  [0.00, 4.58, 5.17, 5.56, 5.71, 5.95, 6.23, 6.36, 6.29, 5.93, 5.16, 4.91, 5.07],
  [0.00, 4.79, 5.37, 5.69, 5.86, 6.17, 6.53, 6.78, 6.81, 6.52, 5.79, 5.60, 5.75],
  [0.00, 4.73, 5.45, 5.75, 5.95, 6.33, 6.78, 7.26, 7.60, 7.27, 6.46, 6.24, 6.46],
 ],
};
