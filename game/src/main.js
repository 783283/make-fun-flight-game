// Emberwing Courier — game logic. You are the dawn courier of a small island:
// take off from the lit grass strip, thread fourteen lantern rings over the
// peaks and the fishing village, and land before the light is full.

import { Island, buildCourse } from './world.js';
import { Renderer } from './render.js';
import { drawHud, drawTitle, drawPause, drawDebrief } from './hud.js';
import { SoundBank } from './audio.js';

const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '19', 10) || 19;
const SHOT = params.get('shot');

const canvas = document.getElementById('sky');
const renderer = new Renderer(canvas);
const sound = new SoundBank();

const game = {
  state: 'title',            // title | flying | paused | over
  t: 0,
  island: new Island(SEED),
  rings: [],
  nextRing: 0,
  score: 0,
  ringPoints: 0,
  landingBonus: 0,
  timeBonus: 0,
  timeLeft: 150,
  message: '',
  messageT: 0,
  crashed: false,
  landed: false,
  camera: 'chase',
  plane: null,
};
game.rings = buildCourse(game.island, SEED);
window.__game = game;

function freshPlane() {
  return {
    x: 0, y: game.island.heightAt(0, 1680) + 4, z: 1680,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vy: 0,
    stalled: false, grounded: true,
  };
}
game.plane = freshPlane();

const keys = new Set();
const mouse = { x: 0.5, y: 0.5, seen: false };

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Enter') {
    if (game.state === 'title' || game.state === 'over') startRun();
  }
  if (e.code === 'KeyP') {
    if (game.state === 'flying') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'flying';
  }
  if (e.code === 'KeyR' && game.state !== 'title') startRun();
  if (e.code === 'KeyC') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyM') say(sound.toggleMute() ? 'Sound off' : 'Sound on');
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - rect.left) / rect.width;
  mouse.y = (e.clientY - rect.top) / rect.height;
  mouse.seen = true;
});
canvas.addEventListener('click', () => {
  sound.start();
  if (game.state === 'title' || game.state === 'over') startRun();
});

function say(text) {
  game.message = text;
  game.messageT = 2.6;
}

function startRun() {
  sound.start();
  game.island = new Island(SEED);
  game.rings = buildCourse(game.island, SEED);
  game.nextRing = 0;
  game.score = 0;
  game.ringPoints = 0;
  game.landingBonus = 0;
  game.timeBonus = 0;
  game.timeLeft = 150;
  game.crashed = false;
  game.landed = false;
  game.plane = freshPlane();
  game.state = 'flying';
  say('Throttle up with W — the strip is yours');
}

function endRun(crashed) {
  game.crashed = crashed;
  game.state = 'over';
  if (!crashed) {
    game.timeBonus = Math.round(game.timeLeft) * 4;
    game.score += game.timeBonus;
    sound.fanfare();
  } else {
    sound.thud();
  }
  sound.update(0, 0, false);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function stepPlane(dt) {
  const p = game.plane;
  // Throttle: W/S nudge, Shift boosts while held.
  if (keys.has('KeyW')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('KeyS')) p.throttle = clamp(p.throttle - dt * 0.7, 0, 1);
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.35 : 0;

  // Steering: mouse offset from centre, arrows override.
  let bankInput = 0, pitchInput = 0;
  if (mouse.seen) {
    bankInput = clamp((mouse.x - 0.5) * 2.4, -1, 1);
    pitchInput = clamp((0.5 - mouse.y) * 2.0, -1, 1);
  }
  if (keys.has('ArrowLeft') || keys.has('KeyA')) bankInput = -1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) bankInput = 1;
  if (keys.has('ArrowUp')) pitchInput = 1;
  if (keys.has('ArrowDown')) pitchInput = -1;

  const targetRoll = bankInput * 0.95;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2);
  const targetPitch = pitchInput * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);

  // Airspeed: engine pulls toward throttle speed, gravity trades in dives.
  const cruise = 26 + (p.throttle + boost) * 74;
  p.speed += (cruise - p.speed) * dt * 0.55;
  p.speed -= Math.sin(p.pitch) * 26 * dt;
  p.speed = clamp(p.speed, 0, 118);

  p.stalled = !p.grounded && p.speed < 34;
  if (p.stalled) p.pitch += (-0.34 - p.pitch) * dt * 1.8;

  if (p.grounded) {
    // Rolling on the strip: steer with rudder, lift off past flying speed.
    p.heading += bankInput * dt * 0.35 * (p.speed / 40);
    p.roll *= 0.8;
    p.pitch = 0;
    const groundY = game.island.heightAt(p.x, p.z) + 4;
    p.y = groundY;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z -= Math.cos(p.heading) * p.speed * dt;
    if (p.speed > 42 && pitchInput > 0.15) {
      p.grounded = false;
      p.pitch = 0.16;
      say('Airborne — follow the amber arrow');
    }
    if (Math.abs(p.x) > 90 && p.speed > 30) return endRun(true); // off the strip
    return;
  }

  // Turn rate from bank, the way a real wing does it.
  p.heading += Math.tan(p.roll) * 9.8 / Math.max(24, p.speed) * dt * 2.1;
  const lift = clamp((p.speed - 30) / 46, 0, 1.25);
  p.vy = Math.sin(p.pitch) * p.speed * lift - (p.stalled ? 15 : 2.2);
  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.z -= Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 900);

  // Soft world edge: a gentle headwind turns you back to the island.
  const r = Math.hypot(p.x, p.z);
  if (r > 2600) {
    const home = Math.atan2(-p.x, p.z);
    let diff = home - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += clamp(diff, -1, 1) * dt * 0.5;
    if (game.messageT <= 0) say('Open sea — turn back to the island');
  }

  checkRing();
  checkGround();
}

function checkRing() {
  const ring = game.rings[game.nextRing];
  if (!ring) return;
  const p = game.plane;
  // Signed distance through the ring plane, and offset from its centre.
  const nx = Math.sin(ring.heading), nz = -Math.cos(ring.heading);
  const along = (p.x - ring.x) * nx + (p.z - ring.z) * nz;
  const prev = game.prevAlong ?? along;
  game.prevAlong = along;
  if (prev < 0 && along >= 0) {
    const off = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (off < ring.radius) {
      ring.done = true;
      const centred = Math.max(0, 1 - off / ring.radius);
      const points = 250 + Math.round(centred * 250);
      game.ringPoints += points;
      game.score += points;
      game.nextRing++;
      game.prevAlong = undefined;
      sound.ring(ring.index);
      if (game.nextRing >= game.rings.length) {
        say('Every lantern lit — bring her home to the strip');
      } else {
        say(`Lantern ${ring.index + 1} lit  +${points}`);
      }
    }
  }
}

function checkGround() {
  const p = game.plane;
  const groundY = game.island.heightAt(p.x, p.z);
  if (p.y > groundY + 3.4) return;
  const onStrip = Math.abs(p.x) < 40 && Math.abs(p.z - 1450) < 330;
  const gentle = p.vy > -9 && Math.abs(p.roll) < 0.34 && p.speed < 62;
  if (onStrip && gentle) {
    p.grounded = true;
    p.y = groundY + 4;
    p.pitch = 0;
    p.roll = 0;
    if (game.nextRing >= game.rings.length && !game.landed) {
      game.landed = true;
      game.landingBonus = 600;
      game.score += 600;
      say('Touchdown — dawn delivered');
      setTimeout(() => { if (game.state === 'flying') endRun(false); }, 1600);
    } else if (!game.landed) {
      say('Down safe — throttle up to go again');
    }
  } else {
    endRun(true);
  }
}

function step(dt) {
  game.t += dt;
  if (game.messageT > 0) game.messageT -= dt;
  if (game.state === 'flying') {
    game.timeLeft -= dt;
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      endRun(false);
    } else {
      stepPlane(dt);
    }
    sound.update(game.plane.throttle, game.plane.speed, true);
  } else if (game.state === 'title') {
    // Attract mode: the courier circles the island behind the title.
    const p = game.plane;
    const a = game.t * 0.045;
    p.x = Math.sin(a) * 1250;
    p.z = Math.cos(a) * 1250;
    p.y = 330 + Math.sin(game.t * 0.24) * 36;
    p.heading = a + Math.PI / 2 + Math.PI;
    p.roll = 0.34;
    p.pitch = 0.02;
    p.speed = 64;
    p.throttle = 0.62;
  }
}

function draw() {
  const { ctx, W, H } = renderer;
  renderer.setCamera(game.plane, game.camera, game.t);
  renderer.drawSky(game.plane);
  renderer.drawSea(game.plane);
  renderer.drawTerrain(game.island);
  renderer.drawRunway(game.island);
  renderer.drawVillage(game.island);
  renderer.drawRings(game.rings, game.nextRing);
  renderer.drawPlane(game.plane);
  if (game.state === 'title') drawTitle(ctx, W, H, game);
  else {
    drawHud(ctx, W, H, game);
    if (game.state === 'paused') drawPause(ctx, W, H);
    if (game.state === 'over') drawDebrief(ctx, W, H, game);
  }
}

// Screenshot staging: ?shot=cover|rings|village|debrief parks the plane in a
// composed moment of the real game so the maker can photograph it.
function stageShot(name) {
  const p = game.plane;
  game.state = 'flying';
  game.timeLeft = 96;
  if (name === 'cover') {
    // Chase view on final approach to ring 3, runway and peaks ahead.
    game.rings.forEach((r, i) => { r.done = i < 2; });
    game.nextRing = 2;
    game.score = 940; game.ringPoints = 940;
    const ring = game.rings[2];
    p.x = ring.x - Math.sin(ring.heading) * 300;
    p.z = ring.z + Math.cos(ring.heading) * 300;
    p.y = ring.y + 26;
    p.heading = ring.heading;
    p.pitch = 0.03; p.roll = 0.18; p.speed = 71; p.throttle = 0.68;
    say('Lantern 2 lit  +470');
  } else if (name === 'rings') {
    game.rings.forEach((r, i) => { r.done = i < 6; });
    game.nextRing = 6;
    game.score = 2980; game.ringPoints = 2980;
    const ring = game.rings[6];
    p.x = ring.x - Math.sin(ring.heading) * 240;
    p.z = ring.z + Math.cos(ring.heading) * 240;
    p.y = ring.y + 12;
    p.heading = ring.heading + 0.12;
    p.pitch = 0.05; p.roll = -0.3; p.speed = 78; p.throttle = 0.74;
    say('Lantern 6 lit  +495');
  } else if (name === 'village') {
    game.camera = 'cockpit';
    game.rings.forEach((r, i) => { r.done = i < 9; });
    game.nextRing = 9;
    game.score = 4410; game.ringPoints = 4410;
    p.x = 880; p.z = 1080; p.y = 240;
    p.heading = 0.5; p.pitch = -0.04; p.roll = 0.22;
    p.speed = 66; p.throttle = 0.6;
  } else if (name === 'debrief') {
    game.rings.forEach(r => { r.done = true; });
    game.nextRing = game.rings.length;
    game.ringPoints = 6420;
    game.landingBonus = 600;
    game.timeBonus = 384;
    game.score = 7404;
    game.timeLeft = 96;
    p.x = 0; p.z = 1620; p.y = game.island.heightAt(0, 1620) + 26;
    p.heading = 0; p.pitch = 0.02; p.roll = 0; p.speed = 48; p.throttle = 0.3;
    game.state = 'over';
  }
  game.t = 12.4;
  draw();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}

if (SHOT) stageShot(SHOT);
else requestAnimationFrame(frame);
