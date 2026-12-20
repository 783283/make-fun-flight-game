// Emberwing Courier — renderer. A hand-rolled perspective projector draws the
// dawn island as shaded terrain polygons, a glittering sea, the lit airstrip,
// lantern rings and the courier's little prop plane in chase or cockpit view.

const SUN = { azimuth: -0.85, elevation: 0.16 };   // low in the east: first light

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f);
  const g = Math.min(255, ((n >> 8) & 255) * f);
  const b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function mix(a, b, t) {
  const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
  const r = ((na >> 16) & 255) + (((nb >> 16) & 255) - ((na >> 16) & 255)) * t;
  const g = ((na >> 8) & 255) + (((nb >> 8) & 255) - ((na >> 8) & 255)) * t;
  const bl = (na & 255) + ((nb & 255) - (na & 255)) * t;
  const hex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

// Terrain colour by height and slope: sand, meadow, pine dark, rock, snowcap.
function groundColour(h, slope, warm) {
  let c;
  if (h < 3) c = '#d9b878';
  else if (h < 40) c = mix('#86b356', '#b5bd62', h / 40);
  else if (h < 130) c = mix('#63954e', '#43744a', (h - 40) / 90);
  else if (h < 230) c = mix('#527a54', '#7d7a6e', (h - 130) / 100);
  else c = mix('#8a8578', '#f0eadc', Math.min(1, (h - 230) / 130));
  if (slope > 1.15) c = mix('#7d7a6e', '#9a9484', Math.min(1, slope - 0.4));
  const base = c.startsWith('#') ? c : '#7d9a5e';
  return shade(base, 0.72 + warm * 0.62);
}

export class Renderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width;
    this.H = canvas.height;
    this.focal = this.H * 1.05;
  }

  // Build the camera basis from the plane state each frame.
  setCamera(plane, mode, t) {
    const back = mode === 'cockpit' ? 2 : 34;
    const up = mode === 'cockpit' ? 3.2 : 11;
    const sh = Math.sin(plane.heading), ch = Math.cos(plane.heading);
    this.cam = {
      x: plane.x - sh * back,
      y: plane.y + up,
      z: plane.z + ch * back,
    };
    // Forward follows heading and a softened pitch so the horizon breathes.
    const pitch = plane.pitch * 0.55 - 0.045;
    this.fwd = { x: sh * Math.cos(pitch), y: Math.sin(pitch), z: -ch * Math.cos(pitch) };
    this.right = { x: ch, y: 0, z: sh };
    this.upv = {
      x: this.right.y * this.fwd.z - this.right.z * this.fwd.y,
      y: this.right.z * this.fwd.x - this.right.x * this.fwd.z,
      z: this.right.x * this.fwd.y - this.right.y * this.fwd.x,
    };
    this.roll = plane.roll * (mode === 'cockpit' ? 0.92 : 0.55);
    this.t = t;
    this.mode = mode;
  }

  project(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const cz = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (cz < 4) return null;
    let cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    let cy = dx * this.upv.x + dy * this.upv.y + dz * this.upv.z;
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    const rx = cx * cr - cy * sr, ry = cx * sr + cy * cr;
    cx = rx; cy = ry;
    return {
      x: this.W / 2 + (cx / cz) * this.focal,
      y: this.H / 2 - (cy / cz) * this.focal,
      z: cz,
      s: this.focal / cz,
    };
  }

  drawSky(plane) {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1d2c52');
    g.addColorStop(0.38, '#4a5d8f');
    g.addColorStop(0.62, '#c97e5d');
    g.addColorStop(0.78, '#f2b879');
    g.addColorStop(1, '#f7d9a0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // The sun disc, placed by its true bearing relative to the camera.
    const sunDir = {
      x: Math.sin(SUN.azimuth) * Math.cos(SUN.elevation),
      y: Math.sin(SUN.elevation),
      z: -Math.cos(SUN.azimuth) * Math.cos(SUN.elevation),
    };
    const p = this.project(
      this.cam.x + sunDir.x * 4000,
      this.cam.y + sunDir.y * 4000,
      this.cam.z + sunDir.z * 4000);
    if (p) {
      const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 340);
      glow.addColorStop(0, 'rgba(255,236,190,0.95)');
      glow.addColorStop(0.12, 'rgba(255,196,120,0.55)');
      glow.addColorStop(1, 'rgba(255,170,100,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 340, p.y - 340, 680, 680);
      ctx.fillStyle = '#fff3d0';
      ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, Math.PI * 2); ctx.fill();
    }
    this.drawClouds(plane);
  }

  drawClouds(plane) {
    const { ctx } = this;
    // Fixed dawn cloud banks, parallaxed by projection.
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const r = 1500 + (i % 5) * 420;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const y = 430 + (i % 4) * 90;
      const p = this.project(x, y, z);
      if (!p || p.x < -320 || p.x > this.W + 320) continue;
      const w = Math.min(330, 92 * p.s * 8), h = w * 0.15;
      ctx.fillStyle = 'rgba(250,214,178,0.34)';
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (k - 1.5) * w * 0.24, p.y + Math.sin(i + k) * h * 0.3,
                    w * (0.34 - k * 0.04), h, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(120,110,160,0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + h * 0.55, w * 0.42, h * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawSea(plane) {
    const { ctx, W, H } = this;
    // Sea plane as a projected quad ring around the island, dawn-lit.
    const R = 9000;
    const corners = [[-R, -R], [R, -R], [R, R], [-R, R]]
      .map(([x, z]) => this.project(plane.x + x, 0, plane.z + z));
    if (corners.some(c => !c)) {
      // Looking down steeply: fill the lower frame with sea colour.
      const g = ctx.createLinearGradient(0, H * 0.4, 0, H);
      g.addColorStop(0, '#7d86a8'); g.addColorStop(1, '#33506e');
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.4, W, H * 0.6);
      return;
    }
    const g = ctx.createLinearGradient(0, H * 0.35, 0, H);
    g.addColorStop(0, '#8d94b4');
    g.addColorStop(0.25, '#5d7396');
    g.addColorStop(1, '#2c4a68');
    ctx.fillStyle = g;
    ctx.beginPath();
    corners.forEach((c, i) => i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y));
    ctx.closePath(); ctx.fill();
    // Sun glitter path on the water.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffd9a0';
    for (let i = 0; i < 46; i++) {
      const d = 260 + i * 95;
      const spread = 30 + i * 9;
      const off = Math.sin(i * 12.9898) * spread;
      const x = plane.x + Math.sin(SUN.azimuth) * d + Math.cos(SUN.azimuth) * off;
      const z = plane.z - Math.cos(SUN.azimuth) * d + Math.sin(SUN.azimuth) * off;
      const p = this.project(x, 0.5, z);
      if (!p) continue;
      const w = Math.max(2, 26 * p.s * (1 + Math.sin(this.t * 2.2 + i) * 0.4));
      ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1, 1.6 * p.s));
    }
    ctx.restore();
  }

  drawTerrain(island) {
    const { ctx } = this;
    const cells = island.cells, step = island.step, half = island.size / 2;
    const quads = [];
    for (let gz = 0; gz < cells; gz++) {
      for (let gx = 0; gx < cells; gx++) {
        const x0 = -half + gx * step, z0 = -half + gz * step;
        const h00 = island.heights[gz * (cells + 1) + gx];
        const h10 = island.heights[gz * (cells + 1) + gx + 1];
        const h01 = island.heights[(gz + 1) * (cells + 1) + gx];
        const h11 = island.heights[(gz + 1) * (cells + 1) + gx + 1];
        const cx = x0 + step / 2, cz = z0 + step / 2;
        const dist = Math.hypot(cx - this.cam.x, cz - this.cam.z);
        if (dist > 3600) continue;
        const p00 = this.project(x0, h00, z0);
        const p10 = this.project(x0 + step, h10, z0);
        const p11 = this.project(x0 + step, h11, z0 + step);
        const p01 = this.project(x0, h01, z0 + step);
        if (!p00 || !p10 || !p11 || !p01) continue;
        const hAvg = (h00 + h10 + h01 + h11) / 4;
        if (hAvg < -4) continue;                    // under the sea
        const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
        // Warmth: faces turned toward the dawn sun catch the light.
        const warm = Math.max(0, Math.min(1,
          0.55 + ((h00 - h10) / step) * Math.sin(SUN.azimuth) * 0.9 +
                 ((h01 - h00) / step) * Math.cos(SUN.azimuth) * 0.9));
        const fog = Math.max(0, Math.min(1, (dist - 1400) / 2200));
        quads.push({ p00, p10, p11, p01, z: (p00.z + p11.z) / 2,
                     colour: groundColour(Math.max(0, hAvg), slope, warm), fog });
      }
    }
    quads.sort((a, b) => b.z - a.z);
    for (const q of quads) {
      ctx.fillStyle = q.fog > 0.02 ? mix('#8d94b4', '#8d94b4', 0) : q.colour;
      if (q.fog > 0.02) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = q.colour;
      }
      ctx.beginPath();
      ctx.moveTo(q.p00.x, q.p00.y);
      ctx.lineTo(q.p10.x, q.p10.y);
      ctx.lineTo(q.p11.x, q.p11.y);
      ctx.lineTo(q.p01.x, q.p01.y);
      ctx.closePath();
      ctx.fill();
      if (q.fog > 0.02) {
        ctx.fillStyle = `rgba(165,158,178,${(q.fog * 0.55).toFixed(3)})`;
        ctx.fill();
      }
    }
  }

  drawRunway(island) {
    const { ctx } = this;
    const r = island.runway;
    const y = island.heightAt(r.x, r.z) + 0.6;
    const hw = r.width / 2, hl = r.length / 2;
    const pts = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]
      .map(([dx, dz]) => this.project(r.x + dx, y, r.z + dz));
    if (pts.some(p => !p)) return;
    ctx.fillStyle = '#4c4a44';
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    // Centreline dashes and threshold bars.
    ctx.fillStyle = '#f4ead2';
    for (let i = -5; i <= 5; i++) {
      const a = this.project(r.x, y + 0.2, r.z + i * 52 - 14);
      const b = this.project(r.x, y + 0.2, r.z + i * 52 + 14);
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(1, 2.4 * a.s);
      ctx.strokeStyle = '#f4ead2';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Edge lights, lit amber for the dawn departure.
    for (let i = 0; i <= 12; i++) {
      for (const side of [-1, 1]) {
        const p = this.project(r.x + side * (hw + 4), y + 1.5, r.z - hl + i * (r.length / 12));
        if (!p) continue;
        const rad = Math.max(1.2, 3.2 * p.s);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 4);
        glow.addColorStop(0, 'rgba(255,205,120,0.95)');
        glow.addColorStop(1, 'rgba(255,180,90,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad * 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Windsack and a small hangar beside the strip.
    const sock = this.project(r.x + 70, y + 16, r.z + 120);
    const pole = this.project(r.x + 70, y, r.z + 120);
    if (sock && pole) {
      ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1, 2 * pole.s);
      ctx.beginPath(); ctx.moveTo(pole.x, pole.y); ctx.lineTo(sock.x, sock.y); ctx.stroke();
      ctx.fillStyle = '#e2703a';
      ctx.beginPath();
      ctx.moveTo(sock.x, sock.y);
      ctx.lineTo(sock.x + 26 * sock.s, sock.y + 4 * sock.s);
      ctx.lineTo(sock.x, sock.y + 9 * sock.s);
      ctx.closePath(); ctx.fill();
    }
  }

  drawVillage(island) {
    const { ctx } = this;
    const items = [];
    for (const t of island.trees) {
      const d = Math.hypot(t.x - this.cam.x, t.z - this.cam.z);
      if (d < 1500) items.push({ kind: 'tree', ...t, d });
    }
    for (const h of island.houses) {
      const d = Math.hypot(h.x - this.cam.x, h.z - this.cam.z);
      if (d < 2200) items.push({ kind: 'house', ...h, d });
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      if (it.kind === 'tree') {
        const base = this.project(it.x, it.h, it.z);
        const top = this.project(it.x, it.h + 17 * it.s, it.z);
        if (!base || !top) continue;
        const w = Math.max(1.5, 7 * it.s * base.s);
        ctx.fillStyle = it.tone > 0.5 ? '#2f5638' : '#3c6b42';
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(base.x + w, base.y);
        ctx.lineTo(base.x - w, base.y);
        ctx.closePath(); ctx.fill();
      } else {
        const base = this.project(it.x, it.h, it.z);
        const roof = this.project(it.x, it.h + 13, it.z);
        if (!base || !roof) continue;
        const w = Math.max(2, 15 * base.s);
        ctx.fillStyle = '#e6dbc6';
        ctx.fillRect(base.x - w / 2, roof.y + (base.y - roof.y) * 0.35, w, base.y - roof.y);
        ctx.fillStyle = '#9a4a38';
        ctx.beginPath();
        ctx.moveTo(base.x - w * 0.62, roof.y + (base.y - roof.y) * 0.38);
        ctx.lineTo(base.x, roof.y);
        ctx.lineTo(base.x + w * 0.62, roof.y + (base.y - roof.y) * 0.38);
        ctx.closePath(); ctx.fill();
        // Lit windows: the village is waking up.
        ctx.fillStyle = `rgba(255,196,110,${it.warm})`;
        const wy = base.y - (base.y - roof.y) * 0.32;
        ctx.fillRect(base.x - w * 0.28, wy, Math.max(1, w * 0.16), Math.max(1, w * 0.2));
        ctx.fillRect(base.x + w * 0.12, wy, Math.max(1, w * 0.16), Math.max(1, w * 0.2));
      }
    }
  }

  drawRings(rings, nextIndex) {
    const { ctx } = this;
    const sorted = rings
      .map(r => ({ r, d: Math.hypot(r.x - this.cam.x, r.z - this.cam.z) }))
      .sort((a, b) => b.d - a.d);
    for (const { r } of sorted) {
      if (r.done) continue;
      const isNext = r.index === nextIndex;
      // Ring plane faces its course heading.
      const rx = Math.cos(r.heading), rz = Math.sin(r.heading);
      const pts = [];
      let ok = true;
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const p = this.project(
          r.x + rx * Math.cos(a) * r.radius,
          r.y + Math.sin(a) * r.radius,
          r.z + rz * Math.cos(a) * r.radius);
        if (!p) { ok = false; break; }
        pts.push(p);
      }
      if (!ok) continue;
      const pulse = isNext ? 0.75 + Math.sin(this.t * 4) * 0.25 : 0.4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isNext
        ? `rgba(255,176,72,${pulse})` : 'rgba(255,214,150,0.4)';
      ctx.lineWidth = Math.max(1.5, (isNext ? 7 : 4) * pts[0].s);
      ctx.beginPath();
      pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.stroke();
      ctx.strokeStyle = isNext ? '#fff0c8' : 'rgba(255,240,200,0.55)';
      ctx.lineWidth = Math.max(1, 2.2 * pts[0].s);
      ctx.stroke();
      // Lantern beads around the ring.
      for (let i = 0; i < 8; i++) {
        const p = pts[i * 3];
        const rad = Math.max(1.2, 3.4 * p.s);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 3.4);
        glow.addColorStop(0, 'rgba(255,220,150,0.95)');
        glow.addColorStop(1, 'rgba(255,180,90,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad * 3.4, 0, Math.PI * 2); ctx.fill();
      }
      if (isNext) {
        const c = this.project(r.x, r.y, r.z);
        if (c) {
          ctx.fillStyle = 'rgba(255,240,205,0.95)';
          ctx.font = `600 ${Math.max(11, 15 * c.s)}px Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.fillText(`ring ${r.index + 1}`, c.x, c.y - r.radius * c.s - 12);
        }
      }
    }
  }

  // The courier plane, drawn as a lit vector model in chase view.
  drawPlane(plane) {
    if (this.mode === 'cockpit') return this.drawCockpit(plane);
    const { ctx, W, H } = this;
    const cx = W / 2, cy = H * 0.56;
    const roll = plane.roll, pitch = plane.pitch;
    ctx.save();
    ctx.translate(cx, cy + Math.sin(this.t * 7) * 1.6);
    ctx.rotate(roll * 0.85);
    const lift = -pitch * 46;
    ctx.translate(0, lift * 0.35);
    // Shadow-soft glow of the dawn behind the airframe.
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 230);
    glow.addColorStop(0, 'rgba(255,205,140,0.28)');
    glow.addColorStop(1, 'rgba(255,205,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-230, -230, 460, 460);
    // Tail fin and tailplane.
    ctx.fillStyle = '#b8452e';
    ctx.beginPath();
    ctx.moveTo(-6, -26); ctx.lineTo(4, -58); ctx.lineTo(16, -58); ctx.lineTo(14, -24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e0cc';
    ctx.beginPath();
    ctx.moveTo(-52, -14); ctx.lineTo(52, -14); ctx.lineTo(40, -2); ctx.lineTo(-40, -2);
    ctx.closePath(); ctx.fill();
    // Main wing with dawn-lit top surface and ember tips.
    const wing = ctx.createLinearGradient(-190, 0, 190, 0);
    wing.addColorStop(0, '#8c3a2a');
    wing.addColorStop(0.5, '#e2703a');
    wing.addColorStop(1, '#8c3a2a');
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.moveTo(-196, 16); ctx.lineTo(-34, -4); ctx.lineTo(34, -4); ctx.lineTo(196, 16);
    ctx.lineTo(178, 30); ctx.lineTo(30, 12); ctx.lineTo(-30, 12); ctx.lineTo(-178, 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.85)';
    ctx.fillRect(-196, 14, 26, 5);
    ctx.fillRect(170, 14, 26, 5);
    // Wing struts.
    ctx.strokeStyle = 'rgba(60,40,34,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-24, 26); ctx.lineTo(-118, 12);
    ctx.moveTo(24, 26); ctx.lineTo(118, 12);
    ctx.stroke();
    // Fuselage, cream with an ember cheatline.
    const body = ctx.createLinearGradient(0, -34, 0, 44);
    body.addColorStop(0, '#f6ecd6');
    body.addColorStop(0.55, '#e3d3ae');
    body.addColorStop(1, '#b39a72');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 2, 27, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c4502f';
    ctx.beginPath();
    ctx.ellipse(0, 16, 27, 13, 0, 0, Math.PI);
    ctx.fill();
    // Canopy glass catching the sunrise.
    const glass = ctx.createLinearGradient(-16, -34, 16, 2);
    glass.addColorStop(0, '#ffe9bd');
    glass.addColorStop(0.45, '#7fa6bd');
    glass.addColorStop(1, '#33506e');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, -16, 16, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,32,28,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -37); ctx.lineTo(0, 4); ctx.stroke();
    // Lantern cargo pods under the wings, glowing.
    for (const side of [-1, 1]) {
      const x = side * 92, y = 30;
      const pod = ctx.createRadialGradient(x, y, 1, x, y, 20);
      pod.addColorStop(0, 'rgba(255,226,160,0.98)');
      pod.addColorStop(0.4, 'rgba(255,176,84,0.75)');
      pod.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = pod;
      ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a4a2c';
      ctx.fillRect(x - 5, y - 9, 10, 15);
      ctx.fillStyle = '#ffdf9e';
      ctx.fillRect(x - 3.4, y - 6, 6.8, 9);
    }
    // Navigation lights: red left, green right, white tail strobe.
    const blink = (this.t % 1.4) < 0.12;
    ctx.fillStyle = '#ff4a3a';
    ctx.beginPath(); ctx.arc(-194, 18, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3aff7a';
    ctx.beginPath(); ctx.arc(194, 18, 4, 0, Math.PI * 2); ctx.fill();
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(0, -56, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawCockpit(plane) {
    const { ctx, W, H } = this;
    // Instrument coaming and canopy frame over the projected world.
    ctx.fillStyle = '#241d18';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * 0.82);
    ctx.quadraticCurveTo(W / 2, H * 0.66, W, H * 0.82);
    ctx.lineTo(W, H);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,12,0.9)';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(-10, H * 0.86);
    ctx.quadraticCurveTo(W * 0.16, H * 0.2, W * 0.34, -10);
    ctx.moveTo(W + 10, H * 0.86);
    ctx.quadraticCurveTo(W * 0.84, H * 0.2, W * 0.66, -10);
    ctx.stroke();
    // Spinning prop blur at the nose.
    ctx.save();
    ctx.translate(W / 2, H * 0.72);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#2c2620';
    ctx.beginPath(); ctx.ellipse(0, 0, 210, 210, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.rotate(this.t * 40);
    ctx.fillRect(-6, -205, 12, 410);
    ctx.restore();
  }
}
