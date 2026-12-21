// Moonlit Rescue: a night search-and-rescue flight game.
// Four sorties over a moonlit archipelago: fly the lit distress-beacon
// gates, parachute supplies to stranded camps, land through a midnight
// storm, or patrol under the moon with no clock. Chase and cockpit views,
// lit instruments, compass tape, minimap, fuel, stall, wind and grades.

import { RescueSound } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = 1280;
const H = 720;
const FOCAL = 760;
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const sound = new RescueSound();

// ---------------------------------------------------------------- world

const ISLANDS = [
  { x: 0, z: 0, r: 560, h: 16, name: "Rescue Isle" },
  { x: -1150, z: 900, r: 620, h: 150, name: "Ember Peak" },
  { x: 1250, z: 1150, r: 540, h: 95, name: "Tern Rock" },
  { x: -500, z: 2100, r: 700, h: 210, name: "Widow's Crown" },
  { x: 900, z: 2400, r: 480, h: 70, name: "Lantern Cay" },
  { x: -1900, z: 2600, r: 580, h: 130, name: "Gullrest" },
  { x: 2100, z: 3100, r: 760, h: 240, name: "Mount Sorrow" },
  { x: -900, z: 3600, r: 520, h: 88, name: "Pale Shoal" },
  { x: 500, z: 4200, r: 640, h: 165, name: "Cinder Isle" },
  { x: -2400, z: 900, r: 500, h: 110, name: "Saltmarsh" },
  { x: 2600, z: 500, r: 560, h: 120, name: "Breaker Head" },
  { x: -300, z: -1500, r: 600, h: 140, name: "Southwatch" },
];

const CAMPS = [
  { x: -1150, z: 900, name: "Ember Peak camp" },
  { x: 1250, z: 1150, name: "Tern Rock camp" },
  { x: 900, z: 2400, name: "Lantern Cay camp" },
  { x: -900, z: 3600, name: "Pale Shoal camp" },
];

const LANDMARKS = [
  { kind: "lighthouse", x: 430, z: 520, name: "Rescue Light" },
  { kind: "tower", x: -1150, z: 900, name: "Ember lookout" },
  { kind: "tower", x: 2100, z: 3100, name: "Sorrow mast" },
  { kind: "windmill", x: -500, z: 2100, name: "Crown mill" },
];

function hashNoise(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function terrainHeight(x, z) {
  let h = -26;
  for (const isle of ISLANDS) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 4) {
      h = Math.max(h, isle.h * Math.exp(-d2 * 1.6) - 8);
    }
  }
  if (h > 2) {
    h += (hashNoise(Math.floor(x / 90), Math.floor(z / 90)) - 0.5) * 14;
    h += Math.sin(x / 210) * Math.cos(z / 260) * 6;
  }
  // Flatten Rescue Field and its approaches.
  const runwayBlend = Math.max(0, 1 - Math.abs(x) / 190) *
    Math.max(0, 1 - Math.abs(z) / 520);
  if (runwayBlend > 0) h = h * (1 - runwayBlend) + 14 * runwayBlend;
  return h;
}

function makeBeacons() {
  const pts = [
    [0, 210, 900], [-700, 300, 1500], [-1150, 420, 2100],
    [-300, 380, 2800], [700, 330, 3200], [1400, 280, 2400],
    [1250, 240, 1500], [500, 200, 800],
  ];
  return pts.map(([x, y, z], i) => ({ x, y, z, r: 62, done: false, index: i }));
}

function makeClouds() {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (hashNoise(i, 3) - 0.5) * 7000,
      y: 520 + hashNoise(i, 7) * 260,
      z: hashNoise(i, 11) * 5600 - 900,
      s: 130 + hashNoise(i, 13) * 240,
    });
  }
  return clouds;
}

function makeBoats() {
  const boats = [];
  for (let i = 0; i < 14; i++) {
    boats.push({
      x: (hashNoise(i, 21) - 0.5) * 5200,
      z: hashNoise(i, 23) * 5000 - 600,
      heading: hashNoise(i, 29) * Math.PI * 2,
      speed: 3 + hashNoise(i, 31) * 4,
    });
  }
  return boats;
}

// ------------------------------------------------------------- missions

const SKIES = {
  moonrise: {
    top: "#050a1e", mid: "#10224a", horizon: "#2b4a73", moon: "#f4f1de",
    moonAzimuth: 0.55, moonHeight: 0.42, sea: "#0d2c46", seaDeep: "#071c30",
    fog: "rgba(43,74,115,", ambient: 0.62,
  },
  deepnight: {
    top: "#07122e", mid: "#16295c", horizon: "#35507e", moon: "#fbf7e4",
    moonAzimuth: 0.9, moonHeight: 0.55, sea: "#10334f", seaDeep: "#0a2238",
    fog: "rgba(53,80,126,", ambient: 0.68,
  },
  storm: {
    top: "#04070f", mid: "#141d2e", horizon: "#334155", moon: "#cbd5e1",
    moonAzimuth: 0.3, moonHeight: 0.34, sea: "#102638", seaDeep: "#081826",
    fog: "rgba(51,65,85,", ambient: 0.55,
  },
  moonset: {
    top: "#0a1030", mid: "#26356b", horizon: "#6b5a7e", moon: "#ffe9c4",
    moonAzimuth: -0.7, moonHeight: 0.3, sea: "#142f4a", seaDeep: "#0c2036",
    fog: "rgba(107,90,126,", ambient: 0.66,
  },
};

const MISSIONS = [
  {
    id: "beacons", name: "1 · Beacon Search", sky: "moonrise",
    brief: "Fly through all 8 lit distress-beacon gates over the dark isles, then land back at Rescue Field. Centre hits build your combo.",
    wind: 2.5, gust: 0.4, fuel: 100, par: 210, goal: "beacons",
    start: { x: 0, y: 190, z: 180, heading: 0, speed: 58 },
  },
  {
    id: "supply", name: "2 · Supply Drop", sky: "deepnight",
    brief: "Drop emergency supply crates to 4 stranded island camps. Press X to drop; the parachute drifts with the wind, so lead your target.",
    wind: 6, gust: 1.2, fuel: 82, par: 300, goal: "supply",
    start: { x: 0, y: 280, z: 120, heading: 0, speed: 62 },
  },
  {
    id: "storm", name: "3 · Midnight Storm Landing", sky: "storm",
    brief: "Midnight rain squalls and a crosswind, runway lights ahead. No beacons, no cargo: bring her home and stop on the strip, gently.",
    wind: 13, gust: 5.5, fuel: 64, par: 150, goal: "land",
    start: { x: -1500, y: 440, z: -2600, heading: 0.5, speed: 66 },
  },
  {
    id: "patrol", name: "4 · Moonlight Patrol", sky: "moonset",
    brief: "The whole moonlit archipelago, no clock. Land anywhere flat, chase the lighthouse beam, learn the aeroplane.",
    wind: 3.5, gust: 0.8, fuel: 100, par: 0, goal: "free",
    start: { x: 0, y: 230, z: 160, heading: 0, speed: 60 },
  },
];

// ---------------------------------------------------------------- state

const state = {
  mode: "title",
  missions: MISSIONS,
  selectedMission: 0,
  mission: MISSIONS[0],
  sky: SKIES.moonrise,
  camera: "chase",
  time: 0,
  elapsed: 0,
  score: 0,
  combo: 1,
  fuel: 100,
  damage: 0,
  message: "",
  messageUntil: 0,
  objective: null,
  objectiveText: "",
  beacons: makeBeacons(),
  nextBeacon: 0,
  camps: CAMPS.map((c) => ({ ...c, done: false })),
  nextCamp: 0,
  crates: [],
  cratesLeft: 0,
  clouds: makeClouds(),
  boats: makeBoats(),
  landed: false,
  touchdown: null,
  result: null,
  best: {},
  plane: freshPlane(MISSIONS[0].start),
};

try {
  state.best = JSON.parse(localStorage.getItem("moonlit-rescue-best") || "{}");
} catch (e) {
  state.best = {};
}

function freshPlane(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, roll: 0,
    speed: start.speed, throttle: 0.62, vy: 0,
    onGround: false, stalled: false,
  };
}

function say(text, seconds) {
  state.message = text;
  state.messageUntil = state.time + (seconds || 3.2);
}

function startMission(index) {
  state.selectedMission = index;
  state.mission = MISSIONS[index];
  state.sky = SKIES[state.mission.sky];
  state.plane = freshPlane(state.mission.start);
  state.beacons = makeBeacons();
  state.nextBeacon = 0;
  state.camps = CAMPS.map((c) => ({ ...c, done: false }));
  state.nextCamp = 0;
  state.crates = [];
  state.cratesLeft = state.mission.goal === "supply" ? state.camps.length + 2 : 0;
  state.score = 0;
  state.combo = 1;
  state.fuel = state.mission.fuel;
  state.damage = 0;
  state.elapsed = 0;
  state.landed = false;
  state.touchdown = null;
  state.result = null;
  state.mode = "flying";
  updateObjective();
  say(state.mission.name + " — good hunting, rescue pilot", 4);
  sound.ensure();
}

function goalDone() {
  const goal = state.mission.goal;
  if (goal === "beacons") return state.nextBeacon >= state.beacons.length;
  if (goal === "supply") return state.nextCamp >= state.camps.length;
  return true;
}

function updateObjective() {
  const goal = state.mission.goal;
  if (goal === "beacons" && state.nextBeacon < state.beacons.length) {
    state.objective = state.beacons[state.nextBeacon];
    state.objectiveText =
      "Fly the beacon gate " + (state.nextBeacon + 1) + " of " + state.beacons.length;
  } else if (goal === "supply" && state.nextCamp < state.camps.length) {
    const camp = state.camps[state.nextCamp];
    state.objective = { x: camp.x, y: terrainHeight(camp.x, camp.z), z: camp.z };
    state.objectiveText =
      "Drop supplies on " + camp.name + " (" + (state.nextCamp + 1) + "/" +
      state.camps.length + ")";
  } else if (goal === "free") {
    state.objective = null;
    state.objectiveText = "Moonlight patrol — land anywhere flat";
  } else {
    state.objective = { x: 0, y: 14, z: 0 };
    state.objectiveText = goal === "land"
      ? "Bring her home: land on Rescue strip and stop"
      : "All camps supplied — land at Rescue Field and stop";
    if (goal === "beacons") {
      state.objectiveText = "Every beacon found — land at Rescue Field and stop";
    }
  }
}

function headingDegrees(plane) {
  let deg = plane.heading * 180 / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

function knots(plane) {
  return plane.speed * 1.94;
}

function feet(plane) {
  return Math.max(0, (plane.y - 14) * 3.28);
}

function bearingTo(plane, tx, tz) {
  const dx = tx - plane.x;
  const dz = tz - plane.z;
  const distance = Math.hypot(dx, dz);
  let rel = Math.atan2(dx, dz) - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { rel, distance };
}

// -------------------------------------------------------------- physics

const keys = new Set();
const mouse = { down: false, x: 0, y: 0 };

function windAt() {
  const m = state.mission;
  const gust = Math.sin(state.time * 0.7) * m.gust +
    Math.sin(state.time * 2.3) * m.gust * 0.4;
  return { x: m.wind + gust, z: m.wind * 0.35 };
}

function stepPlane(dt) {
  const p = state.plane;
  const prev = { x: p.x, y: p.y, z: p.z };

  if (keys.has("KeyW")) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (keys.has("KeyS")) p.throttle = Math.max(0, p.throttle - dt * 0.55);

  let pitchInput = 0;
  let rollInput = 0;
  if (keys.has("ArrowUp")) pitchInput += 1;
  if (keys.has("ArrowDown")) pitchInput -= 1;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) rollInput -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) rollInput += 1;
  if (mouse.down) {
    rollInput += Math.max(-1, Math.min(1, (mouse.x - W / 2) / 320));
    pitchInput += Math.max(-1, Math.min(1, (H / 2 - mouse.y) / 260));
  }
  if (keys.has("KeyQ")) p.heading -= dt * 0.16;
  if (keys.has("KeyE")) p.heading += dt * 0.16;

  const targetRoll = rollInput * 0.85;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2);
  const targetPitch = pitchInput * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);
  if (!p.onGround) p.heading += Math.tan(p.roll) * dt * 0.55;

  const braking = keys.has("KeyB") || keys.has("Space");
  const thrust = state.fuel > 0 ? p.throttle * 34 : 0;
  const drag = 0.0062 * p.speed * p.speed + (braking ? 9 : 0);
  const gravityAlongPath = Math.sin(p.pitch) * 22;
  p.speed += (thrust - drag - gravityAlongPath) * dt;
  p.speed = Math.max(0, Math.min(118, p.speed));

  p.stalled = !p.onGround && p.speed < 34;
  let climb = Math.sin(p.pitch) * p.speed;
  if (p.stalled) climb -= (34 - p.speed) * 0.55;
  if (p.onGround) climb = Math.max(0, climb);
  p.vy = climb;

  const wind = windAt();
  p.x += (Math.sin(p.heading) * p.speed + wind.x * 0.32) * dt;
  p.z += (Math.cos(p.heading) * p.speed + wind.z * 0.32) * dt;
  p.y += climb * dt;
  p.y = Math.min(p.y, 1500);

  if (state.fuel > 0 && !p.onGround) {
    state.fuel = Math.max(0, state.fuel - dt * (0.22 + p.throttle * 0.85));
    if (state.fuel === 0) say("Fuel dry — glide her home, pilot", 5);
  }

  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  if (p.y <= ground + 3) {
    p.y = ground + 3;
    if (!p.onGround) touchdown(ground);
    p.onGround = true;
    p.pitch *= 0.8;
    p.roll *= 0.8;
    const friction = braking ? 26 : 7;
    p.speed = Math.max(0, p.speed - friction * dt);
    if (p.speed > 42 && pitchInput > 0.4 && state.fuel > 0) {
      p.onGround = false;
      p.y += 4;
      state.landed = false;
      state.touchdown = null;
      say("Airborne again", 2);
    }
  } else if (p.y > ground + 9) {
    p.onGround = false;
  }

  checkBeacons(prev);
  stepCrates(dt);
  for (const boat of state.boats) {
    boat.x += Math.sin(boat.heading) * boat.speed * dt;
    boat.z += Math.cos(boat.heading) * boat.speed * dt;
    if (Math.abs(boat.x) > 3200 || boat.z > 5600 || boat.z < -1200) {
      boat.heading += Math.PI;
    }
  }

  if (p.onGround && p.speed < 1.5 && state.touchdown) finishSortie();
  if (state.damage >= 100) finishSortie(true);
}

function touchdown(ground) {
  const p = state.plane;
  const sink = Math.max(0, -p.vy);
  const onStrip = Math.abs(p.x) < 42 && Math.abs(p.z) < 300;
  const inWater = ground <= 1;
  state.touchdown = {
    sink, speedKnots: knots(p), onStrip, inWater,
    centreOffset: Math.abs(p.x),
    headingError: Math.abs(((headingDegrees(p) + 180) % 360) - 180),
  };
  if (sink > 13 || (inWater && p.speed > 46) || (!onStrip && ground > 60 && p.speed > 55)) {
    state.damage = 100;
    sound.thud();
    say("That was not a landing, that was an arrival", 4);
    return;
  }
  if (sink > 7) {
    state.damage = Math.min(90, state.damage + 34);
    sound.thud();
    say("Heavy touchdown — the airframe felt that", 3.5);
  } else if (onStrip) {
    say("Wheels on the strip — brake to a stop", 3);
  } else if (inWater) {
    say("Down on the water — floats earn their keep", 3);
  } else {
    say("Down in the rough — brake gently", 3);
  }
}

function checkBeacons(prev) {
  if (state.mission.goal !== "beacons") return;
  const gate = state.beacons[state.nextBeacon];
  if (!gate) return;
  const p = state.plane;
  const next = state.beacons[Math.min(state.nextBeacon + 1, state.beacons.length - 1)];
  const before = state.beacons[Math.max(state.nextBeacon - 1, 0)];
  let dx = next.x - before.x;
  let dz = next.z - before.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  const sidePrev = (prev.x - gate.x) * dx + (prev.z - gate.z) * dz;
  const sideNow = (p.x - gate.x) * dx + (p.z - gate.z) * dz;
  if (sidePrev < 0 && sideNow >= 0) {
    const offPlane = Math.hypot(
      (p.x - gate.x) - dx * sideNow,
      (p.z - gate.z) - dz * sideNow);
    const offset = Math.hypot(offPlane, p.y - gate.y);
    if (offset < gate.r) {
      gate.done = true;
      const centreBonus = Math.round(260 * (1 - offset / gate.r));
      const gained = (300 + centreBonus) * state.combo;
      state.score += gained;
      say(offset < gate.r * 0.32
        ? "Dead centre through beacon gate " + (state.nextBeacon + 1) + " +" + gained
        : "Beacon gate " + (state.nextBeacon + 1) + " threaded +" + gained, 3);
      sound.beacon(state.combo);
      state.combo = Math.min(5, state.combo + (offset < gate.r * 0.45 ? 1 : 0));
      state.nextBeacon++;
      updateObjective();
    } else if (offset < gate.r * 1.7) {
      say("So close — that beacon gate is still waiting", 2.5);
      state.combo = 1;
    }
  }
}

function dropCrate() {
  if (state.mission.goal !== "supply" || state.mode !== "flying") return;
  if (state.cratesLeft <= 0) {
    say("No crates left in the hold", 2.5);
    return;
  }
  const p = state.plane;
  state.cratesLeft--;
  state.crates.push({
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.55,
    vz: Math.cos(p.heading) * p.speed * 0.55,
    vy: -2, landed: false,
  });
  sound.drop();
  say("Crate away — watch the drift", 2);
}

function stepCrates(dt) {
  const wind = windAt();
  for (const crate of state.crates) {
    if (crate.landed) continue;
    crate.vy = Math.max(crate.vy - dt * 7, -13);
    crate.vx += (wind.x * 0.85 - crate.vx) * dt * 0.5;
    crate.vz += (wind.z * 0.85 - crate.vz) * dt * 0.5;
    crate.x += crate.vx * dt;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const ground = Math.max(terrainHeight(crate.x, crate.z), 0);
    if (crate.y <= ground + 2) {
      crate.y = ground + 2;
      crate.landed = true;
      scoreCrate(crate);
    }
  }
}

function scoreCrate(crate) {
  const camp = state.camps[state.nextCamp];
  if (!camp) return;
  const dist = Math.hypot(crate.x - camp.x, crate.z - camp.z);
  if (dist < 190) {
    const bullseye = dist < 70;
    const gained = bullseye ? 900 : Math.round(650 - dist * 1.6);
    state.score += gained;
    camp.done = true;
    state.nextCamp++;
    say(bullseye
      ? "Bullseye at " + camp.name + "! +" + gained
      : "Supplies delivered to " + camp.name + " +" + gained, 3.5);
    sound.delivered(bullseye);
    updateObjective();
  } else {
    say("Crate down " + Math.round(dist) + " m from " + camp.name, 3);
    sound.thud();
  }
}

function gradeLanding(t) {
  let score = 1000;
  score -= Math.max(0, t.sink - 1.2) * 130;
  score -= Math.max(0, t.speedKnots - 62) * 9;
  score -= t.centreOffset * 7;
  score -= t.headingError * 11;
  if (!t.onStrip) score -= 260;
  score = Math.max(60, Math.round(score));
  const word = score >= 880 ? "Butter" : score >= 720 ? "Smooth"
    : score >= 540 ? "Firm" : score >= 340 ? "Heavy" : "Arrival, of a sort";
  return { score, word };
}

function rankFor(score) {
  if (state.mission.goal === "free") return "Night Wanderer";
  if (score >= 5200) return "Rescue Commander";
  if (score >= 4000) return "Senior Rescue Pilot";
  if (score >= 2800) return "Rescue Pilot";
  if (score >= 1600) return "Apprentice";
  return "Ground crew (for now)";
}

function finishSortie(crashed) {
  if (state.mode === "debrief") return;
  const mission = state.mission;
  const lines = [];
  let headline;
  let note;
  let total = state.score;
  if (crashed || state.damage >= 100) {
    headline = "Bent, not broken";
    note = "The supplies are soaked, the aeroplane is bent, and the rescue chief is writing a strongly worded letter. Fly it again.";
    lines.push(["Sortie score", String(state.score)]);
    lines.push(["Airframe damage", Math.round(state.damage) + "%"]);
  } else {
    const grade = gradeLanding(state.touchdown);
    const timeBonus = mission.par > 0
      ? Math.max(0, Math.round((mission.par - state.elapsed) * 6)) : 0;
    const fuelBonus = Math.round(state.fuel * 4);
    const goalBonus = goalDone() ? 700 : 0;
    total = state.score + grade.score + timeBonus + fuelBonus + goalBonus;
    headline = goalDone() ? "Everyone home" : "Home, unfinished";
    note = mission.goal === "land"
      ? "Through the squall and down the lit strip. That is the hardest landing on the board, done."
      : "Camps supplied, aeroplane whole, rescue chief smiling. That is the job.";
    if (mission.goal === "beacons") {
      note = "Every distress beacon answered and the aeroplane home whole. That is the job.";
    }
    lines.push(["Flying score", String(state.score)]);
    lines.push(["Landing — " + grade.word, String(grade.score)]);
    if (goalBonus) lines.push(["Objective complete", String(goalBonus)]);
    lines.push(["Time bonus", String(timeBonus)]);
    lines.push(["Fuel remaining bonus", String(fuelBonus)]);
    lines.push(["Total", String(total)]);
    lines.push(["Rank", rankFor(total)]);
    sound.fanfare();
  }
  const prevBest = state.best[mission.id] || 0;
  if (total > prevBest && !crashed) {
    state.best[mission.id] = total;
    try {
      localStorage.setItem("moonlit-rescue-best", JSON.stringify(state.best));
    } catch (e) { /* private mode */ }
    lines.push(["New personal best", String(total)]);
  } else if (prevBest) {
    lines.push(["Personal best", String(prevBest)]);
  }
  state.result = { title: mission.name, headline, note, lines };
  state.mode = "debrief";
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return m + ":" + s;
}

// ------------------------------------------------------------- rendering

function mix(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return "rgb(" + (r | 0) + "," + (g | 0) + "," + (bl | 0) + ")";
}

function makeProjector() {
  const p = state.plane;
  const chase = state.camera === "chase";
  const back = chase ? 36 : 0;
  const cam = {
    x: p.x - Math.sin(p.heading) * back,
    y: p.y + (chase ? 12 : 2.6),
    z: p.z - Math.cos(p.heading) * back,
  };
  const sinH = Math.sin(p.heading);
  const cosH = Math.cos(p.heading);
  const horizonY = H * (chase ? 0.44 : 0.47) + p.pitch * FOCAL * 0.85;
  const rollVis = p.roll * (chase ? 0.5 : 0.82);
  const cosR = Math.cos(rollVis);
  const sinR = Math.sin(rollVis);
  return function project(wx, wy, wz) {
    const dx = wx - cam.x;
    const dz = wz - cam.z;
    const fwd = dx * sinH + dz * cosH;
    if (fwd < 6) return null;
    const right = dx * cosH - dz * sinH;
    let sx = W / 2 + (right / fwd) * FOCAL;
    let sy = horizonY - ((wy - cam.y) / fwd) * FOCAL;
    const ox = sx - W / 2;
    const oy = sy - H / 2;
    sx = W / 2 + ox * cosR - oy * sinR;
    sy = H / 2 + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, scale: FOCAL / fwd };
  };
}

function drawSky() {
  const sky = state.sky;
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars sliding slowly against the heading, twinkling.
  for (let i = 0; i < 210; i++) {
    const sx = ((i * 173.3 - state.plane.heading * 420) % 1400 + 1400) % 1400 - 60;
    const sy = (i * 97.7) % 340;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.7 + i));
    ctx.fillStyle = "rgba(235,242,255," + (0.8 * tw).toFixed(3) + ")";
    const size = i % 17 === 0 ? 2.4 : 1.4;
    ctx.fillRect(sx, sy, size, size);
  }

  // The moon, with halo and craters.
  let rel = sky.moonAzimuth - state.plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.25) {
    const sx = W / 2 + Math.tan(rel) * FOCAL;
    const sy = H * 0.44 - sky.moonHeight * FOCAL +
      state.plane.pitch * FOCAL * 0.85;
    const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 260);
    halo.addColorStop(0, sky.moon);
    halo.addColorStop(0.18, sky.fog + "0.5)");
    halo.addColorStop(1, sky.fog + "0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 270, sy - 270, 540, 540);
    ctx.fillStyle = sky.moon;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(180,190,205,0.5)";
    ctx.beginPath();
    ctx.arc(sx - 9, sy - 6, 6, 0, Math.PI * 2);
    ctx.arc(sx + 11, sy + 9, 4.5, 0, Math.PI * 2);
    ctx.arc(sx + 4, sy - 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (state.mission.sky === "storm") {
    ctx.fillStyle = "rgba(10,16,28,0.5)";
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 263 + state.time * 22) % 1500) - 110;
      ctx.beginPath();
      ctx.ellipse(cx, 48 + (i % 3) * 36, 250, 46, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function terrainColour(h, slope, sparkle) {
  const sky = state.sky;
  let c;
  if (h < 1.5) {
    c = mix(sky.seaDeep, sky.sea,
      Math.min(1, Math.max(0, (h + 26) / 30)) * 0.85 + sparkle * 0.1);
  } else if (h < 5) c = "#8a7a5c";
  else if (h < 55) c = mix("#274d33", "#38663f", sparkle);
  else if (h < 130) c = mix("#1d3d2c", "#274d33", sparkle);
  else if (h < 215) c = mix("#33413c", "#46534a", sparkle);
  else if (h < 285) c = mix("#454a52", "#5b6068", sparkle);
  else c = "#aebac4";
  if (slope > 0.55 && h > 20) c = mix("#3a3f47", "#4d525a", sparkle);
  return c;
}

function drawTerrain(project) {
  const p = state.plane;
  const sinH = Math.sin(p.heading);
  const cosH = Math.cos(p.heading);
  const rows = [];
  for (let i = 0; i <= 52; i++) rows.push(24 * Math.pow(1.122, i));
  const cols = 54;
  const grid = [];
  for (let r = 0; r < rows.length; r++) {
    const fwd = rows[r];
    const halfWidth = fwd * 1.25 + 60;
    const rowPts = [];
    for (let c = 0; c <= cols; c++) {
      const right = -halfWidth + (2 * halfWidth * c) / cols;
      const wx = p.x + sinH * fwd + cosH * right;
      const wz = p.z + cosH * fwd - sinH * right;
      const h = terrainHeight(wx, wz);
      rowPts.push({ wx, wz, h, pt: project(wx, Math.max(h, 0), wz) });
    }
    grid.push(rowPts);
  }
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c + 1];
      const e = grid[r + 1][c];
      if (!a.pt || !b.pt || !d.pt || !e.pt) continue;
      const hAvg = (a.h + b.h + d.h + e.h) / 4;
      const slope = Math.abs(b.h - a.h) / Math.max(1, rows[r] * 0.07);
      const sparkle = hashNoise(Math.floor(a.wx / 60), Math.floor(a.wz / 60));
      ctx.fillStyle = terrainColour(hAvg, slope, sparkle);
      ctx.beginPath();
      ctx.moveTo(a.pt.x, a.pt.y);
      ctx.lineTo(b.pt.x, b.pt.y);
      ctx.lineTo(d.pt.x, d.pt.y);
      ctx.lineTo(e.pt.x, e.pt.y);
      ctx.closePath();
      ctx.fill();
      const fogT = Math.min(0.8, rows[r] / 9500);
      if (fogT > 0.04) {
        ctx.fillStyle = state.sky.fog + fogT.toFixed(3) + ")";
        ctx.fill();
      }
    }
  }
}

function drawRunway(project) {
  const corners = [
    project(-24, 14, -300), project(24, 14, -300),
    project(24, 14, 300), project(-24, 14, 300),
  ];
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = "#1c2431";
  ctx.beginPath();
  corners.forEach((c, i) => i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y));
  ctx.closePath();
  ctx.fill();
  // Centreline dashes.
  ctx.strokeStyle = "rgba(240,240,220,0.75)";
  for (let z = -280; z < 290; z += 46) {
    const a = project(0, 14.4, z);
    const b = project(0, 14.4, z + 24);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 1.6);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Edge lights, amber, pulsing gently; threshold greens.
  for (let z = -300; z <= 300; z += 50) {
    for (const side of [-27, 27]) {
      const pt = project(side, 15, z);
      if (!pt) continue;
      const pulse = 0.7 + 0.3 * Math.sin(state.time * 3 + z / 50);
      ctx.fillStyle = "rgba(255,183,71," + pulse.toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.6, pt.scale * 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const side of [-18, -6, 6, 18]) {
    const pt = project(side, 15, -302);
    if (!pt) continue;
    ctx.fillStyle = "#4ade80";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(2, pt.scale * 1.8), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBeacons(project) {
  state.beacons.forEach((gate, idx) => {
    const centre = project(gate.x, gate.y, gate.z);
    if (!centre) return;
    const next = state.beacons[Math.min(idx + 1, state.beacons.length - 1)];
    const prev = state.beacons[Math.max(idx - 1, 0)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const isNext = idx === state.nextBeacon && state.mission.goal === "beacons";
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const px = gate.x + (-dz) * Math.cos(a) * gate.r;
      const pz = gate.z + dx * Math.cos(a) * gate.r;
      const py = gate.y + Math.sin(a) * gate.r;
      const pt = project(px, py, pz);
      if (!pt) continue;
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(state.time * 5) : 1;
    ctx.strokeStyle = gate.done
      ? "rgba(120,220,150,0.45)"
      : isNext
        ? "rgba(255,215,94," + pulse.toFixed(2) + ")"
        : "rgba(255,150,80,0.8)";
    ctx.lineWidth = isNext ? 5 : 3;
    ctx.shadowColor = isNext ? "#ffd75e" : "transparent";
    ctx.shadowBlur = isNext ? 18 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Distress flare under the gate: a rising column of light.
    const ground = project(gate.x, Math.max(terrainHeight(gate.x, gate.z), 0), gate.z);
    if (ground && !gate.done) {
      const grad = ctx.createLinearGradient(ground.x, ground.y, centre.x, centre.y);
      grad.addColorStop(0, "rgba(255,120,60,0.5)");
      grad.addColorStop(1, "rgba(255,120,60,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, centre.scale * 3);
      ctx.beginPath();
      ctx.moveTo(ground.x, ground.y);
      ctx.lineTo(centre.x, centre.y);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff8e6";
    ctx.font = "800 " + Math.max(11, Math.min(30, centre.scale * 16)) + "px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(String(idx + 1), centre.x, centre.y + 8);
  });
}

function drawCamps(project) {
  state.camps.forEach((camp, idx) => {
    const groundH = Math.max(terrainHeight(camp.x, camp.z), 0);
    const centre = project(camp.x, groundH + 2, camp.z);
    if (!centre) return;
    const isNext = idx === state.nextCamp && state.mission.goal === "supply";
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const pt = project(camp.x + Math.cos(a) * 120, groundH + 2,
        camp.z + Math.sin(a) * 120);
      if (!pt) continue;
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = camp.done ? "rgba(120,220,150,0.6)"
      : isNext ? "#ffd75e" : "rgba(255,150,80,0.85)";
    ctx.lineWidth = isNext ? 4 : 2.5;
    ctx.stroke();
    // Campfire glow and tent silhouettes.
    const glow = ctx.createRadialGradient(centre.x, centre.y, 2,
      centre.x, centre.y, Math.max(18, centre.scale * 90));
    glow.addColorStop(0, "rgba(255,170,70,0.85)");
    glow.addColorStop(1, "rgba(255,170,70,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, Math.max(18, centre.scale * 90), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3cf";
    ctx.font = "700 " + Math.max(10, Math.min(17, centre.scale * 11)) + "px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(camp.name, centre.x, centre.y - Math.max(12, centre.scale * 26));
  });
}

function drawCrates(project) {
  for (const crate of state.crates) {
    const pt = project(crate.x, crate.y, crate.z);
    if (!pt) continue;
    const s = Math.max(3, pt.scale * 7);
    if (!crate.landed) {
      ctx.strokeStyle = "rgba(255,248,230,0.9)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - s * 1.7, s * 1.5, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pt.x - s * 1.5, pt.y - s * 1.7);
      ctx.lineTo(pt.x, pt.y);
      ctx.moveTo(pt.x + s * 1.5, pt.y - s * 1.7);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    ctx.fillStyle = "#b45309";
    ctx.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
    ctx.strokeStyle = "#fff3cf";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - s / 2);
    ctx.lineTo(pt.x, pt.y + s / 2);
    ctx.moveTo(pt.x - s / 2, pt.y);
    ctx.lineTo(pt.x + s / 2, pt.y);
    ctx.stroke();
  }
}

function drawLandmarks(project) {
  for (const mark of LANDMARKS) {
    const base = Math.max(terrainHeight(mark.x, mark.z), 0);
    const top = project(mark.x, base + 95, mark.z);
    const foot = project(mark.x, base, mark.z);
    if (!top || !foot) continue;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = Math.max(3, top.scale * 9);
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    if (mark.kind === "lighthouse") {
      const sweep = state.time * 0.55;
      const beamEnd = project(
        mark.x + Math.sin(sweep) * 1500, base + 60,
        mark.z + Math.cos(sweep) * 1500);
      if (beamEnd) {
        const grad = ctx.createLinearGradient(top.x, top.y, beamEnd.x, beamEnd.y);
        grad.addColorStop(0, "rgba(255,240,190,0.55)");
        grad.addColorStop(1, "rgba(255,240,190,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(6, top.scale * 26);
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(beamEnd.x, beamEnd.y);
        ctx.stroke();
      }
      ctx.fillStyle = "#fff7d6";
      ctx.beginPath();
      ctx.arc(top.x, top.y, Math.max(3, top.scale * 6), 0, Math.PI * 2);
      ctx.fill();
    } else if (mark.kind === "windmill") {
      ctx.strokeStyle = "rgba(226,232,240,0.85)";
      ctx.lineWidth = Math.max(1.6, top.scale * 3);
      for (let i = 0; i < 4; i++) {
        const a = state.time * 0.9 + i * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + Math.cos(a) * top.scale * 34,
          top.y + Math.sin(a) * top.scale * 34);
        ctx.stroke();
      }
    } else {
      const blink = Math.sin(state.time * 2.4) > 0.4;
      ctx.fillStyle = blink ? "#f87171" : "rgba(248,113,113,0.25)";
      ctx.beginPath();
      ctx.arc(top.x, top.y, Math.max(2.4, top.scale * 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Boats: hull shadows with masthead lights on the dark water.
  for (const boat of state.boats) {
    const pt = project(boat.x, 2, boat.z);
    if (!pt) continue;
    ctx.fillStyle = "rgba(255,220,150,0.9)";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - pt.scale * 7, Math.max(1.4, pt.scale * 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, Math.max(4, pt.scale * 16),
      Math.max(1.6, pt.scale * 4), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(project) {
  const sorted = [...state.clouds].sort((a, b) => {
    const da = Math.hypot(a.x - state.plane.x, a.z - state.plane.z);
    const db = Math.hypot(b.x - state.plane.x, b.z - state.plane.z);
    return db - da;
  });
  for (const cloud of sorted) {
    const pt = project(cloud.x, cloud.y, cloud.z);
    if (!pt) continue;
    const w = cloud.s * pt.scale;
    if (w < 14 || w > 900) continue;
    const alpha = state.mission.sky === "storm" ? 0.34 : 0.2;
    ctx.fillStyle = "rgba(203,213,235," + alpha + ")";
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * w * 0.32;
      const lift = Math.sin(i * 2.1 + cloud.x) * w * 0.06;
      ctx.beginPath();
      ctx.ellipse(pt.x + off, pt.y + lift, w * 0.34, w * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRain() {
  if (state.mission.sky !== "storm") return;
  ctx.strokeStyle = "rgba(186,220,255,0.4)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = ((i * 137.5 + state.time * 620) % 1400) - 60;
    const y = ((i * 211.3 + state.time * 980) % 760) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

// ------------------------------------------------------------ aeroplane

function drawPlane() {
  const p = state.plane;
  if (state.camera === "cockpit") {
    drawCockpit();
    return;
  }
  const cx = W / 2;
  const cy = H * 0.62 + p.pitch * 90;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.55);
  const bob = Math.sin(state.time * 7) * 1.6;
  ctx.translate(0, bob);

  // Wings with rescue-red tips and navigation lights.
  const wingGrad = ctx.createLinearGradient(-330, 0, 330, 0);
  wingGrad.addColorStop(0, "#7f1d1d");
  wingGrad.addColorStop(0.18, "#e8e3d8");
  wingGrad.addColorStop(0.5, "#f5f0e6");
  wingGrad.addColorStop(0.82, "#e8e3d8");
  wingGrad.addColorStop(1, "#7f1d1d");
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-330, 26);
  ctx.quadraticCurveTo(-160, -6, -34, 4);
  ctx.lineTo(34, 4);
  ctx.quadraticCurveTo(160, -6, 330, 26);
  ctx.quadraticCurveTo(160, 34, 30, 30);
  ctx.lineTo(-30, 30);
  ctx.quadraticCurveTo(-160, 34, -330, 26);
  ctx.fill();
  const blink = Math.sin(state.time * 4.5) > 0.55;
  ctx.fillStyle = "#ef4444";
  ctx.beginPath(); ctx.arc(-326, 25, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#22c55e";
  ctx.beginPath(); ctx.arc(326, 25, 5, 0, Math.PI * 2); ctx.fill();
  if (blink) {
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath(); ctx.arc(0, -118, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Tailplane and fin with the rescue cross.
  ctx.fillStyle = "#ddd6c8";
  ctx.beginPath();
  ctx.moveTo(-118, 96);
  ctx.quadraticCurveTo(0, 78, 118, 96);
  ctx.quadraticCurveTo(0, 112, -118, 96);
  ctx.fill();
  ctx.fillStyle = "#b91c1c";
  ctx.beginPath();
  ctx.moveTo(-7, 96);
  ctx.lineTo(0, 34);
  ctx.lineTo(10, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-2.5, 58, 6, 20);
  ctx.fillRect(-7, 64, 15, 6);

  // Fuselage tapering to the nose, seen from behind and above.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, "#b8b0a0");
  bodyGrad.addColorStop(0.5, "#f7f2e7");
  bodyGrad.addColorStop(1, "#a89f8e");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-42, 92);
  ctx.quadraticCurveTo(-48, -30, -20, -96);
  ctx.quadraticCurveTo(0, -122, 20, -96);
  ctx.quadraticCurveTo(48, -30, 42, 92);
  ctx.quadraticCurveTo(0, 110, -42, 92);
  ctx.fill();
  // Rescue cheatline.
  ctx.strokeStyle = "#b91c1c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-40, 58);
  ctx.quadraticCurveTo(0, 70, 40, 58);
  ctx.stroke();

  // Canopy glass catching the moon.
  const glass = ctx.createLinearGradient(-24, -84, 24, -10);
  glass.addColorStop(0, "#7dd3fc");
  glass.addColorStop(0.55, "#1e4a73");
  glass.addColorStop(1, "#0c2745");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -46, 25, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(-9, -62, 7, 18, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Supply packs strapped behind the canopy on the supply sortie.
  if (state.mission.goal === "supply") {
    ctx.fillStyle = "#92400e";
    ctx.fillRect(-26, 6, 22, 18);
    ctx.fillRect(5, 6, 22, 18);
    ctx.strokeStyle = "#fff3cf";
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, 6, 22, 18);
    ctx.strokeRect(5, 6, 22, 18);
  }

  // Floats on struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#57534e";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 26, 66);
    ctx.lineTo(side * 62, 118);
    ctx.moveTo(side * 20, 20);
    ctx.lineTo(side * 58, 112);
    ctx.stroke();
    const floatGrad = ctx.createLinearGradient(side * 40, 0, side * 84, 0);
    floatGrad.addColorStop(0, "#991b1b");
    floatGrad.addColorStop(1, "#dc2626");
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.ellipse(side * 62, 128, 17, 46, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  // Propeller disc, blurred by speed.
  const propAlpha = 0.1 + p.throttle * 0.22;
  ctx.fillStyle = "rgba(226,232,240," + propAlpha.toFixed(2) + ")";
  ctx.beginPath();
  ctx.ellipse(0, -116, 86, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#292524";
  ctx.beginPath();
  ctx.arc(0, -116, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCockpit() {
  const p = state.plane;
  // Nose cowling.
  ctx.fillStyle = "#e7e0d2";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 190, H);
  ctx.quadraticCurveTo(W / 2 - 120, H - 190, W / 2, H - 205);
  ctx.quadraticCurveTo(W / 2 + 120, H - 190, W / 2 + 190, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#b91c1c";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(W / 2, H - 205);
  ctx.lineTo(W / 2, H - 60);
  ctx.stroke();
  // Propeller arc.
  ctx.strokeStyle = "rgba(226,232,240," + (0.14 + p.throttle * 0.2).toFixed(2) + ")";
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(W / 2, H - 210, 190, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  // Windscreen frame.
  ctx.strokeStyle = "rgba(15,23,42,0.9)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(70, H);
  ctx.quadraticCurveTo(120, 130, 430, 66);
  ctx.moveTo(W - 70, H);
  ctx.quadraticCurveTo(W - 120, 130, W - 430, 66);
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(W / 2, 54);
  ctx.lineTo(W / 2, 190);
  ctx.stroke();
  // Glareshield.
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.moveTo(120, H);
  ctx.quadraticCurveTo(W / 2, H - 250, W - 120, H);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------------ HUD

function panel(x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function wrapText(text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function gauge(cx, cy, r, label, value, frac, colour) {
  ctx.fillStyle = "rgba(8,16,28,0.88)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,215,94,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = "rgba(246,239,220,0.7)";
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const clamped = Math.max(0, Math.min(1, frac));
  const a = Math.PI * 0.75 + clamped * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
  ctx.stroke();
  ctx.fillStyle = "#fff8e6";
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(246,239,220,0.85)";
  ctx.font = "700 10px system-ui";
  ctx.fillText(label, cx, cy - r * 0.34);
  ctx.fillStyle = "#fff3cf";
  ctx.font = "800 19px system-ui";
  ctx.fillText(value, cx, cy + r * 0.56);
}

function drawCompass() {
  const p = state.plane;
  const heading = headingDegrees(p);
  panel(W / 2 - 215, 16, 430, 40, 14, "rgba(8,16,28,0.82)");
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 10) {
    let label = Math.round((heading + d) / 10) * 10;
    const offset = label - heading;
    label = ((label % 360) + 360) % 360;
    const x = W / 2 + offset * 3.4;
    if (x < W / 2 - 200 || x > W / 2 + 200) continue;
    const text = label === 0 ? "N" : label === 90 ? "E"
      : label === 180 ? "S" : label === 270 ? "W"
        : String(label / 10).padStart(2, "0");
    ctx.fillStyle = label === 0 ? "#ffd75e" : "rgba(246,239,220,0.9)";
    ctx.font = label % 90 === 0 ? "800 17px system-ui" : "700 13px system-ui";
    ctx.fillText(text, x, 42);
  }
  ctx.fillStyle = "#ffd75e";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 18);
  ctx.lineTo(W / 2 + 8, 18);
  ctx.lineTo(W / 2, 30);
  ctx.closePath();
  ctx.fill();
}

function drawMinimap() {
  const x = W - 196;
  const y = 70;
  const w = 172;
  const h = 172;
  panel(x, y, w, h, 16, "rgba(8,26,44,0.88)");
  ctx.strokeStyle = "rgba(124,231,255,0.4)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.stroke();
  const mx = (wx) => x + w / 2 + wx / 34;
  const mz = (wz) => y + h - 18 - wz / 34;
  for (const isle of ISLANDS) {
    ctx.fillStyle = "rgba(74,124,89,0.85)";
    ctx.beginPath();
    ctx.arc(mx(isle.x), mz(isle.z), Math.max(3, isle.r / 34), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(mx(0), mz(-300));
  ctx.lineTo(mx(0), mz(300));
  ctx.stroke();
  if (state.mission.goal === "beacons") {
    state.beacons.forEach((gate, i) => {
      ctx.strokeStyle = gate.done ? "#78dc96"
        : i === state.nextBeacon ? "#ffd75e" : "#ff9650";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx(gate.x), mz(gate.z), 5, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  if (state.mission.goal === "supply") {
    state.camps.forEach((camp, i) => {
      ctx.fillStyle = camp.done ? "#78dc96"
        : i === state.nextCamp ? "#ffd75e" : "#ff9650";
      ctx.beginPath();
      ctx.arc(mx(camp.x), mz(camp.z), 4.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  const p = state.plane;
  ctx.save();
  ctx.translate(mx(p.x), mz(p.z));
  ctx.rotate(p.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(246,239,220,0.9)";
  ctx.font = "800 11px system-ui";
  ctx.textAlign = "left";
  ctx.fillText("ARCHIPELAGO", x + 12, y + 20);
}

function drawHud() {
  const p = state.plane;
  drawCompass();
  drawMinimap();

  panel(18, 70, 324, 104, 16, "rgba(8,16,28,0.84)");
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 15px system-ui";
  ctx.fillText(state.mission.name.toUpperCase(), 36, 98);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "600 16px system-ui";
  wrapText(state.objectiveText, 36, 124, 238, 20, 2);
  ctx.font = "700 13px system-ui";
  ctx.fillStyle = "rgba(246,239,220,0.9)";
  ctx.fillText("SCORE " + state.score + "   TIME " + formatTime(state.elapsed) +
    (state.mission.goal === "beacons" ? "   COMBO ×" + state.combo : ""), 36, 160);
  if (state.objective) {
    const { rel, distance } = bearingTo(p, state.objective.x, state.objective.z);
    const ax = 306;
    const ay = 112;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(9, 12);
    ctx.lineTo(0, 5);
    ctx.lineTo(-9, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff3cf";
    ctx.font = "700 12px system-ui";
    ctx.fillText(Math.round(distance) + " m", ax, ay + 34);
  }

  // Warnings.
  const notes = [];
  if (p.stalled) notes.push(["STALL — NOSE DOWN", "#f87171"]);
  if (state.fuel <= 0) notes.push(["FUEL DRY", "#f87171"]);
  else if (state.fuel < 18) notes.push(["LOW FUEL", "#fbbf24"]);
  if (state.damage > 45) notes.push(["AIRFRAME DAMAGE " + Math.round(state.damage) + "%", "#f87171"]);
  if (state.mission.sky === "storm") notes.push(["CROSSWIND GUSTS", "#7ce7ff"]);
  if (state.mission.goal === "supply") {
    notes.push(["CRATES " + state.cratesLeft, "#fff3cf"]);
  }
  notes.forEach(([text, colour], i) => {
    const y = 190 + i * 34;
    panel(18, y, 228, 28, 9, "rgba(8,16,28,0.78)");
    ctx.fillStyle = colour;
    ctx.font = "800 13px system-ui";
    ctx.textAlign = "left";
    ctx.fillText(text, 32, y + 19);
  });

  // Bottom instrument cluster.
  panel(0, H - 118, W, 118, 0, "rgba(6,12,22,0.88)");
  ctx.strokeStyle = "rgba(255,215,94,0.35)";
  ctx.beginPath();
  ctx.moveTo(0, H - 118);
  ctx.lineTo(W, H - 118);
  ctx.stroke();
  const gy = H - 59;
  gauge(452, gy, 50, "SPEED kt", String(Math.round(knots(p))), knots(p) / 230, "#ffd75e");
  // Attitude ball.
  ctx.save();
  ctx.beginPath();
  ctx.arc(572, gy, 50, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(572, gy);
  ctx.rotate(-p.roll);
  ctx.translate(0, p.pitch * 90);
  ctx.fillStyle = "#1d4e79";
  ctx.fillRect(-70, -90, 140, 90);
  ctx.fillStyle = "#5b4632";
  ctx.fillRect(-70, 0, 140, 90);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-70, 0);
  ctx.lineTo(70, 0);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,215,94,0.55)";
  ctx.beginPath();
  ctx.arc(572, gy, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ffd75e";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(540, gy);
  ctx.lineTo(564, gy);
  ctx.lineTo(572, gy + 7);
  ctx.lineTo(580, gy);
  ctx.lineTo(604, gy);
  ctx.stroke();
  gauge(692, gy, 50, "ALTITUDE ft", String(Math.round(feet(p))), feet(p) / 4200, "#7ce7ff");
  gauge(812, gy, 50, "HEADING °", String(Math.round(headingDegrees(p))).padStart(3, "0"),
    headingDegrees(p) / 360, "#a7f3d0");
  const climbFpm = Math.round(p.vy * 197);
  gauge(932, gy, 50, "CLIMB ft/m", String(climbFpm), 0.5 + climbFpm / 4200, "#fda4af");

  // Fuel, throttle, airframe bars.
  function bar(x, y, w, label, frac, colour) {
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(246,239,220,0.9)";
    ctx.font = "800 11px system-ui";
    ctx.fillText(label, x, y - 6);
    panel(x, y, w, 11, 6, "rgba(255,255,255,0.16)");
    panel(x, y, w * Math.max(0, Math.min(1, frac)), 11, 6, colour);
  }
  bar(34, H - 84, 196, "FUEL", state.fuel / 100,
    state.fuel < 18 ? "#f87171" : "#ffd75e");
  bar(34, H - 40, 196, "THROTTLE", p.throttle, "#7ce7ff");
  bar(W - 230, H - 84, 196, "AIRFRAME", 1 - state.damage / 100,
    state.damage > 45 ? "#f87171" : "#a7f3d0");
  bar(W - 230, H - 40, 196, "CARGO",
    state.mission.goal === "supply" ? state.cratesLeft / 6 : 0, "#fda4af");

  if (state.message && state.time < state.messageUntil) {
    ctx.font = "700 20px system-ui";
    const w = Math.min(760, ctx.measureText(state.message).width + 90);
    panel(W / 2 - w / 2, 148, w, 46, 14, "rgba(10,20,34,0.8)");
    ctx.fillStyle = "#fff3cf";
    ctx.textAlign = "center";
    ctx.fillText(state.message, W / 2, 178);
  }
}

// --------------------------------------------------------------- screens

function drawTitle() {
  ctx.fillStyle = "rgba(5,10,22,0.44)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 21px system-ui";
  ctx.fillText("NIGHT SEARCH AND RESCUE OVER THE ISLES", W / 2, 92);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "900 84px Georgia, serif";
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 18;
  ctx.fillText("Moonlit Rescue", W / 2, 172);
  ctx.shadowBlur = 0;
  ctx.font = "600 19px system-ui";
  ctx.fillStyle = "#f0e4c8";
  ctx.fillText("Follow the distress beacons, drop supplies, and bring everyone home.",
    W / 2, 208);
  state.missions.forEach((mission, i) => {
    const w = 560;
    const h = 74;
    const x = W / 2 - w / 2;
    const y = 238 + i * 86;
    const selected = i === state.selectedMission;
    panel(x, y, w, h, 16, selected ? "rgba(66,42,18,0.92)" : "rgba(10,20,34,0.8)");
    if (selected) {
      ctx.strokeStyle = "#ffd75e";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 16);
      ctx.stroke();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = selected ? "#ffd75e" : "#f6efdc";
    ctx.font = "800 20px system-ui";
    ctx.fillText(mission.name, x + 22, y + 30);
    const best = state.best[mission.id];
    if (best) {
      ctx.textAlign = "right";
      ctx.font = "700 13px system-ui";
      ctx.fillStyle = "rgba(255,243,207,0.85)";
      ctx.fillText("BEST " + best, x + w - 22, y + 30);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = "rgba(246,239,220,0.88)";
    ctx.font = "500 13.5px system-ui";
    wrapText(mission.brief, x + 22, y + 50, w - 44, 17, 2);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff3cf";
  ctx.font = "700 16px system-ui";
  ctx.fillText("Press 1–4 or click a sortie · Enter to take off · H for controls",
    W / 2, 606);
  ctx.fillStyle = "rgba(246,239,220,0.82)";
  ctx.font = "600 14px system-ui";
  ctx.fillText("W/S throttle · Arrows or A/D pitch and bank · Q/E rudder · B brake · X drop crate · C camera",
    W / 2, 634);
}

function drawHelp() {
  panel(W / 2 - 330, 96, 660, 520, 20, "rgba(8,16,28,0.94)");
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 26px system-ui";
  ctx.fillText("Flying the rescue plane", W / 2 - 290, 148);
  const rows = [
    ["W / S", "Throttle up and down. Watch fuel: full power drinks it."],
    ["↑ ↓ or mouse", "Pitch. Climbing bleeds speed; dive to recover from a stall."],
    ["← → or A / D", "Bank. The turn follows the bank, so roll first, then wait."],
    ["Q / E", "Rudder nudge for lining up the strip in a crosswind."],
    ["B or Space", "Air brake in the air, wheel brake on the ground."],
    ["X", "Drop a supply crate. It drifts downwind under its parachute."],
    ["C", "Chase view or cockpit view with the full instrument panel."],
    ["P · R · M", "Pause, restart the sortie, mute the engine."],
    ["Landing", "Slow, wings level, gentle sink, on the centreline. Then brake to a stop."],
    ["Scoring", "Beacon gates and centre hits, delivered supplies, time under par, landing grade, fuel left."],
  ];
  rows.forEach(([key, text], i) => {
    const y = 192 + i * 40;
    ctx.fillStyle = "#7ce7ff";
    ctx.font = "800 16px system-ui";
    ctx.fillText(key, W / 2 - 290, y);
    ctx.fillStyle = "#f6efdc";
    ctx.font = "500 15.5px system-ui";
    wrapText(text, W / 2 - 130, y, 420, 19, 2);
  });
  ctx.fillStyle = "#fff3cf";
  ctx.font = "700 15px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("Press H or Esc to close", W / 2, 592);
}

function drawDebrief() {
  ctx.fillStyle = "rgba(5,10,22,0.48)";
  ctx.fillRect(0, 0, W, H);
  const w = 620;
  const h = 470;
  const x = W / 2 - w / 2;
  const y = 92;
  panel(x, y, w, h, 22, "rgba(12,22,38,0.95)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 19px system-ui";
  ctx.fillText(state.result.title.toUpperCase(), W / 2, y + 52);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "900 54px Georgia, serif";
  ctx.fillText(state.result.headline, W / 2, y + 112);
  ctx.font = "600 17px system-ui";
  ctx.fillStyle = "#f0e4c8";
  wrapText(state.result.note, W / 2 - 250, y + 148, 500, 23, 2);
  state.result.lines.forEach(([label, value], i) => {
    const ly = y + 212 + i * 34;
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(246,239,220,0.88)";
    ctx.font = "600 16px system-ui";
    ctx.fillText(label, x + 64, ly);
    ctx.fillStyle = "#fff3cf";
    ctx.font = "800 16px system-ui";
    ctx.textAlign = "right";
    ctx.fillText(value, x + w - 64, ly);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 17px system-ui";
  ctx.fillText("Enter: fly it again · Esc: sortie board", W / 2, y + h - 30);
}

function drawPaused() {
  ctx.fillStyle = "rgba(5,10,22,0.52)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "900 54px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Paused", W / 2, 330);
  ctx.font = "600 17px system-ui";
  ctx.fillStyle = "#f0e4c8";
  ctx.fillText("P to resume · R to restart · Esc for the sortie board", W / 2, 372);
}

function render() {
  drawSky();
  const project = makeProjector();
  drawTerrain(project);
  drawRunway(project);
  if (state.mission.goal === "beacons") drawBeacons(project);
  if (state.mission.goal === "supply") drawCamps(project);
  drawLandmarks(project);
  drawCrates(project);
  drawClouds(project);
  drawPlane();
  drawRain();
  if (state.mode === "title") {
    drawTitle();
  } else {
    drawHud();
    if (state.mode === "help") drawHelp();
    if (state.mode === "debrief") drawDebrief();
    if (state.mode === "paused") drawPaused();
  }
}

// ----------------------------------------------------------------- input

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
  sound.ensure();
  if (event.repeat) return;

  if (state.mode === "title") {
    if (event.code.startsWith("Digit")) {
      const n = Number(event.code.slice(5));
      if (n >= 1 && n <= 4) state.selectedMission = n - 1;
    }
    if (event.code === "ArrowDown") {
      state.selectedMission = (state.selectedMission + 1) % 4;
    }
    if (event.code === "ArrowUp") {
      state.selectedMission = (state.selectedMission + 3) % 4;
    }
    if (event.code === "Enter") startMission(state.selectedMission);
    if (event.code === "KeyH") state.mode = "help";
    return;
  }
  if (state.mode === "help") {
    if (event.code === "KeyH" || event.code === "Escape") {
      state.mode = state.result ? "debrief" : "title";
      if (state.elapsed > 0 && !state.result) state.mode = "flying";
    }
    return;
  }
  if (state.mode === "debrief") {
    if (event.code === "Enter") startMission(state.selectedMission);
    if (event.code === "Escape") state.mode = "title";
    return;
  }
  if (event.code === "KeyP") {
    state.mode = state.mode === "paused" ? "flying" : "paused";
  }
  if (event.code === "KeyR") startMission(state.selectedMission);
  if (event.code === "KeyC") {
    state.camera = state.camera === "chase" ? "cockpit" : "chase";
    say(state.camera === "cockpit" ? "Cockpit view" : "Chase view", 1.6);
  }
  if (event.code === "KeyX") dropCrate();
  if (event.code === "KeyM") {
    say(sound.toggleMute() ? "Sound off" : "Sound on", 1.6);
  }
  if (event.code === "KeyH" && state.mode === "flying") state.mode = "help";
  if (event.code === "Escape") state.mode = "title";
});

window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {
  keys.clear();
  mouse.down = false;
});

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * W,
    y: (event.clientY - rect.top) / rect.height * H,
  };
}

canvas.addEventListener("pointerdown", (event) => {
  sound.ensure();
  const pos = canvasPos(event);
  mouse.down = true;
  mouse.x = pos.x;
  mouse.y = pos.y;
  if (state.mode === "title") {
    for (let i = 0; i < 4; i++) {
      const y = 238 + i * 86;
      if (pos.x > W / 2 - 280 && pos.x < W / 2 + 280 &&
          pos.y > y && pos.y < y + 74) {
        if (state.selectedMission === i) startMission(i);
        else state.selectedMission = i;
      }
    }
  }
});
canvas.addEventListener("pointermove", (event) => {
  const pos = canvasPos(event);
  mouse.x = pos.x;
  mouse.y = pos.y;
});
window.addEventListener("pointerup", () => {
  mouse.down = false;
});

// ------------------------------------------------------- screenshot stage

function stageShot(kind) {
  if (kind === "board") {
    state.mode = "title";
    state.selectedMission = 0;
    state.mission = MISSIONS[0];
    state.sky = SKIES.moonrise;
    state.plane = freshPlane({ x: 0, y: 230, z: 160, heading: 0, speed: 60 });
    state.plane.roll = 0.22;
    return;
  }
  if (kind === "cockpit") {
    startMission(2);
    state.camera = "cockpit";
    state.plane = freshPlane({ x: 30, y: 190, z: -1500, heading: 0.02, speed: 58 });
    state.plane.throttle = 0.42;
    state.elapsed = 96;
    say("Runway lights in sight — steady now", 99);
    return;
  }
  if (kind === "landing") {
    startMission(2);
    state.camera = "chase";
    state.plane = freshPlane({ x: -90, y: 150, z: -1050, heading: 0.06, speed: 60 });
    state.plane.roll = -0.18;
    state.plane.throttle = 0.45;
    state.elapsed = 118;
    say("Squall on final — crab into the wind", 99);
    return;
  }
  // cover: beacon search, first gate just threaded
  startMission(0);
  state.camera = "chase";
  state.plane = freshPlane({ x: -330, y: 288, z: 1020, heading: -0.65, speed: 64 });
  state.plane.roll = -0.34;
  state.beacons[0].done = true;
  state.nextBeacon = 1;
  state.combo = 2;
  state.score = 920;
  state.elapsed = 47;
  updateObjective();
  say("Beacon gate 1 threaded — Ember Peak ahead", 99);
}

// ------------------------------------------------------------------ loop

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.mode === "flying") {
    state.elapsed += dt;
    stepPlane(dt);
  }
  sound.update(state.plane.throttle, knots(state.plane),
    state.mode === "flying");
  render();
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
render();
requestAnimationFrame(frame);
