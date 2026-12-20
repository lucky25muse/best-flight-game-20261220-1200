// KESTREL — Sundown Sortie: every tunable number, colour and layout measure in one place.
// Rendering logic and simulation logic read from here so the game's feel and look stay consistent.

export const VIEW = {
  width: 1280,
  height: 720,
  fovDegrees: 72,
  nearPlane: 0.15,
  maxPitch: 0.92,
  minPitch: -0.82,
  maxRoll: 1.02,
};

export const FLIGHT = {
  gravity: 9.81,
  maxSpeed: 122,
  minSpeed: 17,
  liftOffSpeed: 58,
  cruiseSpeed: 56,
  maxThrust: 11.6,
  boostThrust: 6.4,
  dragLinear: 0.018,
  dragQuadratic: 0.00082,
  rollRate: 2.9,
  pitchRate: 0.72,
  turnFactor: 2.1,
  fuelIdleBurn: 0.26,
  fuelThrottleBurn: 0.44,
  fuelBoostBurn: 0.55,
  overspeedLimit: 113,
  touchdownSinkLimit: 4.6,
  touchdownRollLimit: 0.32,
  brakeDecel: 8.5,
  ceiling: 1700,
};

export const CHASE_CAMERA = {
  distance: 26,
  height: 4.6,
  lookAhead: 30,
  lookUp: 0.6,
  pitchOffset: -0.02,
};

export const COCKPIT_CAMERA = {
  eyeUp: 1.08,
  eyeForward: 0.35,
  lookDown: 0.035,
};

export const PALETTES = {
  golden: {
    skyTop: [22, 42, 92],
    skyMid: [102, 63, 122],
    skyLow: [214, 108, 96],
    horizon: [255, 184, 108],
    sunColor: [255, 226, 168],
    sunGlow: [255, 156, 78],
    seaNear: [12, 62, 84],
    seaFar: [38, 86, 108],
    haze: [238, 166, 118],
    fogStrength: 0.86,
    cloudLit: [255, 214, 176],
    cloudShade: [150, 104, 128],
    sunPitch: 0.015,
    sunYaw: 0.45,
    ambient: 0.42,
    ringColor: [122, 250, 255],
    ringNext: [255, 208, 110],
  },
  squall: {
    skyTop: [26, 40, 68],
    skyMid: [70, 86, 112],
    skyLow: [136, 142, 148],
    horizon: [206, 196, 168],
    sunColor: [236, 226, 198],
    sunGlow: [176, 162, 136],
    seaNear: [16, 52, 64],
    seaFar: [64, 88, 96],
    haze: [188, 182, 162],
    fogStrength: 0.92,
    cloudLit: [232, 226, 214],
    cloudShade: [106, 112, 126],
    sunPitch: 0.12,
    sunYaw: 1.5,
    ambient: 0.46,
    ringColor: [132, 244, 255],
    ringNext: [255, 196, 96],
  },
  dusk: {
    skyTop: [14, 18, 52],
    skyMid: [62, 36, 92],
    skyLow: [186, 74, 100],
    horizon: [252, 138, 84],
    sunColor: [255, 190, 126],
    sunGlow: [240, 96, 68],
    seaNear: [10, 36, 64],
    seaFar: [54, 58, 96],
    haze: [196, 112, 108],
    fogStrength: 0.88,
    cloudLit: [236, 148, 132],
    cloudShade: [92, 62, 104],
    sunPitch: -0.04,
    sunYaw: -0.3,
    ambient: 0.36,
    ringColor: [128, 250, 255],
    ringNext: [255, 198, 104],
  },
};

export const AIRCRAFT_COLORS = {
  upper: [240, 232, 212],
  lower: [58, 132, 138],
  accent: [232, 98, 56],
  nose: [34, 40, 48],
  canopy: [128, 214, 226],
  outline: [26, 30, 38],
  gear: [30, 32, 38],
  wingtipLeft: [255, 74, 62],
  wingtipRight: [86, 255, 148],
};

export const PANEL = {
  backdrop: [12, 18, 26],
  bezel: [38, 46, 58],
  bezelLight: [78, 92, 110],
  ink: [255, 190, 96],
  inkCool: [112, 238, 198],
  inkRed: [255, 92, 78],
  inkDim: [150, 132, 102],
  glass: [8, 14, 20],
  label: [214, 190, 150],
};

export const COURSE = {
  ringRadius: 17,
  ringPassBonus: 100,
  ringFuelBonus: 4.0,
  landingBase: 150,
  hullBonusMax: 120,
  timeBonusPerSecond: 2.5,
};

export const STORAGE_KEY = 'kestrel-sundown-best-v1';
