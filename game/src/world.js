// Emberwing Courier — the island world: seeded terrain, sea, runway and the
// lantern-ring course the courier flies at dawn.

// Small deterministic PRNG so every seed builds the same island.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Value-noise heightfield over a square island, flattened near the runway.
export class Island {
  constructor(seed) {
    this.size = 4200;            // world units across
    this.cells = 84;             // grid resolution
    this.step = this.size / this.cells;
    const rng = makeRng(seed * 7919 + 13);
    const coarse = [];
    const n = 15;
    for (let i = 0; i < n * n; i++) coarse.push(rng());
    this.coarse = coarse;
    this.coarseN = n;
    this.heights = new Float32Array((this.cells + 1) * (this.cells + 1));
    for (let gz = 0; gz <= this.cells; gz++) {
      for (let gx = 0; gx <= this.cells; gx++) {
        const x = -this.size / 2 + gx * this.step;
        const z = -this.size / 2 + gz * this.step;
        this.heights[gz * (this.cells + 1) + gx] = this.shape(x, z);
      }
    }
    // The airstrip: a lit grass strip on the south shore, heading north.
    this.runway = { x: 0, z: 1450, length: 620, width: 46, heading: 0 };
    this.trees = this.scatterTrees(rng);
    this.houses = this.scatterHouses(rng);
  }

  noise(x, z) {
    const n = this.coarseN;
    const fx = Math.max(0, Math.min(n - 1, ((x / this.size) + 0.5) * (n - 1)));
    const fz = Math.max(0, Math.min(n - 1, ((z / this.size) + 0.5) * (n - 1)));
    const ix = Math.max(0, Math.min(n - 2, Math.floor(fx)));
    const iz = Math.max(0, Math.min(n - 2, Math.floor(fz)));
    const tx = fx - ix, tz = fz - iz;
    const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
    const c = this.coarse;
    const a = c[iz * n + ix], b = c[iz * n + ix + 1];
    const d = c[(iz + 1) * n + ix], e = c[(iz + 1) * n + ix + 1];
    return a + (b - a) * sx + (d - a) * sz + (a - b - d + e) * sx * sz;
  }

  shape(x, z) {
    const r = Math.hypot(x, z) / (this.size / 2);
    const falloff = Math.max(0, 1 - Math.pow(r, 2.6));
    let h = (this.noise(x, z) * 0.72 + this.noise(x * 2.7 + 900, z * 2.7 - 400) * 0.28);
    h = Math.pow(h, 1.6) * 340 * falloff - 26 * (1 - falloff);
    // Two named peaks so the island reads from the air.
    h += 150 * Math.exp(-((x + 780) ** 2 + (z + 520) ** 2) / (2 * 420 ** 2));
    h += 105 * Math.exp(-((x - 950) ** 2 + (z - 180) ** 2) / (2 * 360 ** 2));
    // Flatten the airstrip shelf on the south shore.
    const strip = Math.exp(-((x) ** 2) / (2 * 260 ** 2)) *
                  Math.exp(-((z - 1450) ** 2) / (2 * 520 ** 2));
    return h * (1 - strip) + 14 * strip;
  }

  heightAt(x, z) {
    const gx = (x + this.size / 2) / this.step;
    const gz = (z + this.size / 2) / this.step;
    if (gx < 0 || gz < 0 || gx > this.cells || gz > this.cells) return -30;
    const ix = Math.min(this.cells - 1, Math.floor(gx));
    const iz = Math.min(this.cells - 1, Math.floor(gz));
    const tx = gx - ix, tz = gz - iz;
    const w = this.cells + 1, h = this.heights;
    const a = h[iz * w + ix], b = h[iz * w + ix + 1];
    const d = h[(iz + 1) * w + ix], e = h[(iz + 1) * w + ix + 1];
    return a + (b - a) * tx + (d - a) * tz + (a - b - d + e) * tx * tz;
  }

  scatterTrees(rng) {
    const trees = [];
    for (let i = 0; i < 900 && trees.length < 340; i++) {
      const x = (rng() - 0.5) * this.size * 0.92;
      const z = (rng() - 0.5) * this.size * 0.92;
      const h = this.heightAt(x, z);
      if (h > 16 && h < 190 && Math.abs(x) > 130) {
        trees.push({ x, z, h, s: 0.7 + rng() * 0.9, tone: rng() });
      }
    }
    return trees;
  }

  scatterHouses(rng) {
    // A fishing village of lit cottages along the east bay.
    const houses = [];
    for (let i = 0; i < 26; i++) {
      const a = -0.5 + i * 0.055 + rng() * 0.03;
      const x = 1180 + Math.sin(a) * 260 + (rng() - 0.5) * 90;
      const z = 620 + Math.cos(a) * 420 + (rng() - 0.5) * 90;
      const h = this.heightAt(x, z);
      if (h > 6) houses.push({ x, z, h, rot: rng() * Math.PI, warm: 0.6 + rng() * 0.4 });
    }
    return houses;
  }
}

// The courier course: a chain of glowing lantern rings over the island.
export function buildCourse(island, seed) {
  const rng = makeRng(seed * 104729 + 7);
  const rings = [];
  let heading = 0;                       // start north off the strip
  let x = 0, z = 980, y = 150;
  for (let i = 0; i < 14; i++) {
    const turn = (rng() - 0.5) * 1.15;
    heading += turn;
    const leg = 520 + rng() * 260;
    x += Math.sin(heading) * leg;
    z -= Math.cos(heading) * leg;
    // Keep the course over the island.
    const r = Math.hypot(x, z);
    if (r > 1650) { x *= 1650 / r; z *= 1650 / r; heading += Math.PI * 0.7; }
    const ground = island.heightAt(x, z);
    y = Math.max(ground + 95, 120 + rng() * 170);
    rings.push({ x, y, z, heading, radius: 34, done: false, index: i });
  }
  return rings;
}
