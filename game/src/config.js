// config.js — sheet geometry, teams and physics constants for Hammer & House.
// The sheet is drawn left-to-right: hack on the left, house on the right.
// All distances are canvas pixels; the house radius stands for 6 feet, so the
// hog line sits 21 feet (3.5 house radii) in front of the tee, as on real ice.

export const VIEW = { width: 1280, height: 800 };

export const SHEET = {
  left: 36, right: 1244, top: 168, bottom: 648, // ice surface
  centerY: 408,                                  // centre line
  sideTop: 258, sideBottom: 558,                 // side lines (playable width)
  hackX: 118,                                    // delivery hack
  hogX: 700,                                     // hog line
  teeX: 1046,                                    // tee line through the button
  backX: 1150,                                   // back line (tee + house radius)
  button: { x: 1046, y: 408 },
  houseR: 104,                                   // 12-foot ring radius
  rings: [104, 70, 38, 14],                      // 12ft, 8ft, 4ft, button
};

export const STONE_R = 15;
export const ENDS_TOTAL = 4;
export const STONES_PER_END = 8; // per team, alternating

export const TEAMS = {
  red:    { id: 'red',    name: 'Red',    handle: '#d7263d', dark: '#8f1626', light: '#ff8fa0' },
  yellow: { id: 'yellow', name: 'Yellow', handle: '#f2b705', dark: '#9a7200', light: '#ffe27a' },
};
export const otherTeam = (team) => (team === 'red' ? 'yellow' : 'red');

// Ice physics. Friction is a constant deceleration; curl is a lateral
// acceleration that grows as the stone slows, which is why a real stone
// bends most at the end of its travel. Sweeping warms the ice: less
// friction (the stone runs farther) and less curl (the line straightens).
export const PHYSICS = {
  friction: 58,          // px/s^2 on unswept ice
  sweptFriction: 33,     // px/s^2 while sweeping
  curlAccel: 7.5,        // max lateral px/s^2 at low speed
  sweptCurlFactor: 0.35, // sweeping keeps only this much curl
  restitution: 0.92,     // stone-on-stone bounciness
  stopSpeed: 4,          // below this a stone is at rest
  minSpeed: 190,         // delivery speed at power 0
  maxSpeed: 520,         // delivery speed at power 1 (take-out weight)
};

export const speedForPower = (power) =>
  PHYSICS.minSpeed + (PHYSICS.maxSpeed - PHYSICS.minSpeed) * power;
export const powerForSpeed = (speed) =>
  (speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed);
