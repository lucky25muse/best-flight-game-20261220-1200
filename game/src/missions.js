// The three sorties of Kestrel Point: each sets its weather, fuel load, beacon course and par time.
// Beacons are listed as [x, y, z]; a y of 0 means "sit 36 m above the terrain there". Altitudes are
// chosen so a straight centre-to-centre line between consecutive beacons clears the hills by 28 m.

import { terrainHeight, RUNWAY } from './terrain.js';
import { mulberry32 } from './random.js';

const BEACON_RADIUS = 17;

export const MISSIONS = [
  {
    id: 'beacon-run',
    number: 1,
    name: 'Beacon Run',
    goal: 'Thread all 8 sky beacons across the bay, then land at Kestrel Point.',
    detail: '8 beacons · calm golden air · full tanks',
    fuel: 100,
    burnRate: 1.0,
    wind: { x: 0, z: 0 },
    gust: 0.12,
    palette: 'golden',
    parTime: 175,
    bestKey: 'beacon-run',
    beacons: [
      [70, 90, 50],
      [200, 140, 480],
      [560, 180, 800],
      [1000, 125, 700],
      [1280, 110, 250],
      [1250, 115, -350],
      [450, 80, -1700],
      [0, 42, -900],
    ],
  },
  {
    id: 'squall-ferry',
    number: 2,
    name: 'Squall Ferry',
    goal: 'A short fuel load, six beacons and a crosswind off the sea. Bring the mail home.',
    detail: '6 beacons · 64 L fuel · crosswind and gusts',
    fuel: 64,
    burnRate: 1.25,
    wind: { x: 8.5, z: -2.5 },
    gust: 0.55,
    palette: 'squall',
    parTime: 155,
    bestKey: 'squall-ferry',
    beacons: [
      [80, 90, 100],
      [300, 160, 540],
      [720, 150, 780],
      [1150, 115, 500],
      [500, 75, -1800],
      [0, 48, -950],
    ],
  },
  {
    id: 'dusk-patrol',
    number: 3,
    name: 'Dusk Patrol',
    goal: 'Skim the ridge line through five low beacons as the light fades, then a dusk landing.',
    detail: '5 low beacons · dusk light · gusty ridge air',
    fuel: 88,
    burnRate: 1.15,
    wind: { x: -3, z: 2 },
    gust: 0.34,
    palette: 'dusk',
    parTime: 150,
    bestKey: 'dusk-patrol',
    beacons: [
      [90, 55, 150],
      [330, 165, 640],
      [760, 135, 900],
      [450, 84, -1650],
      [0, 48, -950],
    ],
  },
];

export function getMission(id) {
  return MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];
}

export function createCourse(mission) {
  const points = mission.beacons.map(([x, y, z]) => ({
    x,
    y: Math.max(y > 0 ? y : 0, terrainHeight(x, z) + 34),
    z,
  }));
  const threshold = { x: RUNWAY.x, y: RUNWAY.y, z: RUNWAY.z - RUNWAY.halfLength };
  return {
    rings: points.map((p, i) => {
      const next = i + 1 < points.length ? points[i + 1] : threshold;
      const dx = next.x - p.x;
      const dz = next.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      return {
        index: i,
        x: p.x,
        y: p.y,
        z: p.z,
        radius: BEACON_RADIUS,
        nx: dx / len,
        nz: dz / len,
        passed: false,
        missed: false,
        prevS: null,
      };
    }),
    threshold,
  };
}

export function buildClouds(seed = 7) {
  const rng = mulberry32(seed);
  const clouds = [];
  for (let i = 0; i < 34; i += 1) {
    const x = -3600 + rng() * 7600;
    const z = -3600 + rng() * 7600;
    const y = 420 + rng() * 460;
    const size = 90 + rng() * 190;
    clouds.push({ x, y, z, size, puffs: 3 + Math.floor(rng() * 3), tone: rng() });
  }
  return clouds.sort((a, b) => b.z - a.z);
}
