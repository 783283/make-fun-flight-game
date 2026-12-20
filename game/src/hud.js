// Emberwing Courier — HUD: lit flight instruments, compass tape, island
// minimap, course guidance and the title / pause / debrief screens.

function gauge(ctx, x, y, r, label, value, min, max, unit, redFrom) {
  ctx.save();
  ctx.translate(x, y);
  const face = ctx.createRadialGradient(0, -r * 0.3, r * 0.2, 0, 0, r);
  face.addColorStop(0, '#2e3444');
  face.addColorStop(1, '#141926');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 2.4; ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    const inner = i % 5 === 0 ? r * 0.74 : r * 0.82;
    ctx.strokeStyle = redFrom !== undefined && min + (max - min) * (i / 10) >= redFrom
      ? '#ff6a4a' : '#e8dfc8';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    ctx.stroke();
  }
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#ffb048'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(na) * -r * 0.18, Math.sin(na) * -r * 0.18);
  ctx.lineTo(Math.cos(na) * r * 0.8, Math.sin(na) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#e8dfc8';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `700 ${r * 0.34}px Georgia, serif`;
  ctx.fillText(String(Math.round(value)), 0, r * 0.52);
  ctx.fillStyle = 'rgba(232,223,200,0.75)';
  ctx.font = `${r * 0.2}px Georgia, serif`;
  ctx.fillText(`${label} ${unit}`, 0, r * 0.76);
  ctx.restore();
}

function horizon(ctx, x, y, r, pitch, roll) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
  ctx.rotate(-roll);
  const off = pitch * r * 1.5;
  ctx.fillStyle = '#5d84b4';
  ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, off); ctx.lineTo(r * 1.6, off); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,208,0.6)'; ctx.lineWidth = 1.2;
  for (const d of [-0.5, -0.25, 0.25, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, off + d * r);
    ctx.lineTo(r * 0.34, off + d * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffb048'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, 0); ctx.lineTo(-r * 0.2, 0); ctx.lineTo(-r * 0.2, r * 0.14);
  ctx.moveTo(r * 0.62, 0); ctx.lineTo(r * 0.2, 0); ctx.lineTo(r * 0.2, r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffb048';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawHud(ctx, W, H, game) {
  const p = game.plane;
  const altFt = Math.max(0, Math.round(p.y * 3.2));
  const speedKt = Math.round(p.speed * 1.9);
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;

  // Instrument cluster, bottom-left, backlit amber.
  const baseY = H - 86;
  gauge(ctx, 92, baseY, 62, 'ALT', altFt, 0, 3000, 'ft');
  gauge(ctx, 222, baseY, 62, 'SPD', speedKt, 0, 220, 'kt', 185);
  horizon(ctx, 352, baseY, 62, p.pitch, p.roll);
  gauge(ctx, 482, baseY, 62, 'THR', Math.round(p.throttle * 100), 0, 100, '%');

  // Compass tape across the top.
  const tapeW = 460, tapeX = W / 2 - tapeW / 2, tapeY = 26;
  ctx.fillStyle = 'rgba(16,20,34,0.72)';
  roundRect(ctx, tapeX, tapeY, tapeW, 44, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(200,168,106,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.rect(tapeX + 4, tapeY + 2, tapeW - 8, 40); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round((headingDeg + d) / 5) * 5;
    const x = W / 2 + (deg - headingDeg) * 3.4;
    const norm = ((deg % 360) + 360) % 360;
    const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[norm];
    ctx.strokeStyle = 'rgba(232,223,200,0.8)';
    ctx.lineWidth = norm % 45 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, tapeY + 30);
    ctx.lineTo(x, tapeY + (norm % 45 === 0 ? 18 : 24));
    ctx.stroke();
    if (card) {
      ctx.fillStyle = card === 'N' ? '#ffb048' : '#f2e8d0';
      ctx.font = '700 17px Georgia, serif';
      ctx.fillText(card, x, tapeY + 16);
    } else if (norm % 30 === 0) {
      ctx.fillStyle = 'rgba(242,232,208,0.75)';
      ctx.font = '12px Georgia, serif';
      ctx.fillText(String(norm / 10), x, tapeY + 15);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb048';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, tapeY + 46);
  ctx.lineTo(W / 2 + 7, tapeY + 46);
  ctx.lineTo(W / 2, tapeY + 36);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 19px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, W / 2, tapeY + 68);

  // Course panel, top-left: rings, score, clock.
  ctx.fillStyle = 'rgba(16,20,34,0.72)';
  roundRect(ctx, 22, 22, 252, 104, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(200,168,106,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('EMBERWING COURIER', 40, 52);
  ctx.fillStyle = '#f2e8d0';
  ctx.font = '17px Georgia, serif';
  const done = game.rings.filter(r => r.done).length;
  ctx.fillText(`Lantern rings  ${done} / ${game.rings.length}`, 40, 80);
  ctx.fillText(`Score  ${game.score}`, 40, 104);
  const t = Math.max(0, game.timeLeft);
  ctx.fillStyle = t < 20 ? '#ff8a6a' : '#f2e8d0';
  ctx.textAlign = 'right';
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, 256, 104);

  drawMinimap(ctx, W, H, game);
  drawGuideArrow(ctx, W, H, game);

  // Centre reticle and flight-path marker.
  ctx.strokeStyle = 'rgba(255,240,205,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 30, H * 0.46); ctx.lineTo(W / 2 - 21, H * 0.46);
  ctx.moveTo(W / 2 + 21, H * 0.46); ctx.lineTo(W / 2 + 30, H * 0.46);
  ctx.stroke();

  if (game.message && game.messageT > 0) {
    ctx.globalAlpha = Math.min(1, game.messageT);
    ctx.textAlign = 'center';
    ctx.font = '700 34px Georgia, serif';
    ctx.fillStyle = 'rgba(20,16,10,0.55)';
    ctx.fillText(game.message, W / 2 + 2, H * 0.3 + 2);
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(game.message, W / 2, H * 0.3);
    ctx.globalAlpha = 1;
  }
  if (p.stalled) {
    ctx.textAlign = 'center';
    ctx.font = '700 30px Georgia, serif';
    ctx.fillStyle = Math.sin(game.t * 9) > 0 ? '#ff6a4a' : '#ffd9a0';
    ctx.fillText('STALL — nose down, add throttle', W / 2, H * 0.38);
  }
}

function drawMinimap(ctx, W, H, game) {
  const size = 168, x0 = W - size - 24, y0 = H - size - 24;
  ctx.fillStyle = 'rgba(16,24,40,0.78)';
  roundRect(ctx, x0, y0, size, size, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(200,168,106,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  const toMap = (x, z) => [
    x0 + size / 2 + (x / 4200) * size,
    y0 + size / 2 + (z / 4200) * size,
  ];
  // Island silhouette from the heightfield, sampled coarse.
  const island = game.island;
  for (let gz = 0; gz < 42; gz++) {
    for (let gx = 0; gx < 42; gx++) {
      const wx = -2100 + gx * 100, wz = -2100 + gz * 100;
      const h = island.heightAt(wx, wz);
      if (h < 0) continue;
      const [mx, my] = toMap(wx, wz);
      ctx.fillStyle = h > 180 ? '#a89a7c' : h > 60 ? '#5d8a4c' : '#8fae5e';
      ctx.fillRect(mx - 2, my - 2, 4.4, 4.4);
    }
  }
  // Runway tick.
  const [rx, ry] = toMap(0, 1450);
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(rx - 1.6, ry - 9, 3.2, 18);
  // Rings: done dim, next pulsing amber, rest pale.
  game.rings.forEach((r, i) => {
    const [mx, my] = toMap(r.x, r.z);
    ctx.fillStyle = r.done ? 'rgba(160,160,150,0.5)'
      : i === game.nextRing ? '#ffb048' : 'rgba(255,230,180,0.85)';
    ctx.beginPath();
    ctx.arc(mx, my, i === game.nextRing ? 4.6 : 3, 0, Math.PI * 2);
    ctx.fill();
  });
  // Plane arrow.
  const [px, py] = toMap(game.plane.x, game.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = '#fff3d0';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(242,232,208,0.85)';
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('N', x0 + 8, y0 + 17);
}

function drawGuideArrow(ctx, W, H, game) {
  const ring = game.rings[game.nextRing];
  if (!ring) return;
  const p = game.plane;
  const want = Math.atan2(ring.x - p.x, -(ring.z - p.z));
  let diff = want - p.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const dist = Math.hypot(ring.x - p.x, ring.z - p.z, ring.y - p.y);
  // Arrow on a ring around the reticle pointing toward the next lantern ring.
  const cx = W / 2, cy = H * 0.46, rad = 86;
  const ax = cx + Math.sin(diff) * rad;
  const ay = cy - Math.cos(diff) * rad * 0.72;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(diff);
  ctx.fillStyle = 'rgba(255,176,72,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,240,205,0.92)';
  ctx.font = '600 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(dist)} m`, cx, cy + rad * 0.72 + 26);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTitle(ctx, W, H, game) {
  ctx.fillStyle = 'rgba(12,16,30,0.34)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,14,8,0.6)';
  ctx.font = '700 74px Georgia, serif';
  ctx.fillText('EMBERWING COURIER', W / 2 + 3, 168);
  const title = ctx.createLinearGradient(0, 100, 0, 175);
  title.addColorStop(0, '#fff3d0');
  title.addColorStop(1, '#f2a65a');
  ctx.fillStyle = title;
  ctx.fillText('EMBERWING COURIER', W / 2, 165);
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('Carry the dawn lanterns through every ring before the light is full', W / 2, 208);

  const panelW = 640, panelX = W / 2 - panelW / 2, panelY = 448;
  ctx.fillStyle = 'rgba(14,18,32,0.82)';
  roundRect(ctx, panelX, panelY, panelW, 196, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(200,168,106,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#f2e8d0';
  ctx.font = '19px Georgia, serif';
  const lines = [
    'Mouse steers · W / S throttle · ↑ ↓ pitch · ← → bank',
    'Shift boost · C cockpit / chase · P pause · M mute',
    'Thread each glowing ring in order. Mind the stall,',
    'the peaks and the sea. Land back on the strip for a bonus.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, panelY + 44 + i * 30));
  const pulse = 0.72 + Math.sin(game.t * 3.2) * 0.28;
  ctx.fillStyle = `rgba(255,190,96,${pulse})`;
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText('Click or press Enter to take off', W / 2, panelY + 176);
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(12,16,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '700 54px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = '#f2e8d0';
  ctx.fillText('Press P to keep flying · R to restart the run', W / 2, H / 2 + 34);
}

export function drawDebrief(ctx, W, H, game) {
  ctx.fillStyle = 'rgba(12,16,30,0.52)';
  ctx.fillRect(0, 0, W, H);
  const done = game.rings.filter(r => r.done).length;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '700 56px Georgia, serif';
  ctx.fillText(game.crashed ? 'INTO THE SEA MIST' : 'DAWN DELIVERED', W / 2, 196);
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillStyle = '#f2e8d0';
  ctx.fillText(game.crashed
    ? 'The lanterns are damp, but the island forgives. Fly again.'
    : done === game.rings.length
      ? 'Every lantern lit. The village wakes to your light.'
      : 'The light is full — the rest of the course keeps till tomorrow.', W / 2, 240);
  const panelW = 520, panelX = W / 2 - panelW / 2, panelY = 292;
  ctx.fillStyle = 'rgba(14,18,32,0.86)';
  roundRect(ctx, panelX, panelY, panelW, 218, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(200,168,106,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = '#f2e8d0';
  const rows = [
    ['Lantern rings', `${done} / ${game.rings.length}`],
    ['Ring points', String(game.ringPoints)],
    ['Landing bonus', String(game.landingBonus)],
    ['Time bonus', String(game.timeBonus)],
  ];
  rows.forEach(([k, v], i) => {
    ctx.textAlign = 'left';
    ctx.fillText(k, panelX + 48, panelY + 52 + i * 36);
    ctx.textAlign = 'right';
    ctx.fillText(v, panelX + panelW - 48, panelY + 52 + i * 36);
  });
  ctx.strokeStyle = 'rgba(200,168,106,0.6)';
  ctx.beginPath();
  ctx.moveTo(panelX + 40, panelY + 188);
  ctx.lineTo(panelX + panelW - 40, panelY + 188);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('Final score', panelX + 48, panelY + 218 - 6);
  ctx.textAlign = 'right';
  ctx.fillText(String(game.score), panelX + panelW - 48, panelY + 218 - 6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffbe60';
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText('Press Enter to fly the dawn again', W / 2, panelY + 272);
}
