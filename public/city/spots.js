/** Where each place is, where the agents stand there, and where the camera goes to look at it. */
export const SPOTS = {
  home: { p: [0, 5.4], cam: [0, 1.75, 9.6], look: [0, 1.35, 0] }, line: { p: [2.9, -15.6], cam: [-0.6, 2.1, -9.4], look: [4.2, 1.9, -19], tag: [5.4, 4.6, -19.4] },
  jack: { p: [-3.5, -3.2], face: [-7, -5], tag: [-6.9, 5.4, -5.4] }, poker: { p: [-3.4, -12], face: [-5.9, -13.6], tag: [-5.9, 4.3, -13.6] }, market: { p: [-4.0, -23], face: [-7.4, -26.4], tag: [-7.2, 6.9, -26.4] }, wheel: { p: [4.4, -28], face: [8.2, -33], tag: [8.2, 7.2, -33] },
};
export const CAST = ['Scar', 'Vulture', 'Fallout', 'Geiger', 'Leech'], near = (x, z) => ['jack', 'poker', 'market', 'wheel'].find((k) => Math.hypot(SPOTS[k].p[0] - x, SPOTS[k].p[1] - z) < 1.5);
