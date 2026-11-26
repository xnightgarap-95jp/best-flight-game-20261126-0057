// The HUD and the screens: altitude, speed and heading readouts, the compass
// strip, the artificial horizon, throttle and fuel, the mission panel and the
// warnings — plus the title, pause and end screens. All of it is drawn on the
// same canvas, so a screenshot always shows the game as the player sees it.
import { VIEW, PALETTE, clamp, degreesToRadians } from './config.js';
import { objectiveDistance, stageLabel } from './missions.js';

function panel(ctx, x, y, width, height, alpha) {
  ctx.fillStyle = `rgba(10,18,28,${alpha ?? 0.55})`;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(234,246,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function labelValue(ctx, x, y, label, value, accent) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = accent ?? PALETTE.hudInk;
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(value, x, y + 26);
}

export function drawCompass(ctx, headingDegrees) {
  const centreX = VIEW.width / 2;
  const top = 14;
  panel(ctx, centreX - 190, top, 380, 44, 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.rect(centreX - 190, top, 380, 44);
  ctx.clip();
  const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let offset = -90; offset <= 90; offset += 5) {
    const degrees = Math.round(((headingDegrees + offset) % 360 + 360) % 360);
    const x = centreX + offset * 2;
    const isCardinal = cardinals[degrees] !== undefined;
    const isTen = degrees % 10 === 0;
    ctx.strokeStyle = isCardinal ? PALETTE.hudInk : 'rgba(234,246,255,0.5)';
    ctx.lineWidth = isCardinal ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, top + (isCardinal ? 10 : 16));
    ctx.lineTo(x, top + 26);
    ctx.stroke();
    if (isCardinal) {
      ctx.fillStyle = PALETTE.hudInk;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cardinals[degrees], x, top + 40);
    } else if (isTen && Math.abs(offset) < 80) {
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(degrees).padStart(3, '0'), x, top + 38);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(centreX - 6, top + 2);
  ctx.lineTo(centreX + 6, top + 2);
  ctx.lineTo(centreX, top + 10);
  ctx.closePath();
  ctx.fill();
}

function drawArtificialHorizon(ctx, state) {
  const cx = 92;
  const cy = VIEW.height - 92;
  const radius = 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll);
  const pitchOffset = clamp(state.pitch, -0.5, 0.5) * 110;
  ctx.fillStyle = '#3f7fc4';
  ctx.fillRect(-radius, -radius - pitchOffset, radius * 2, radius + pitchOffset);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-radius, -pitchOffset, radius * 2, radius + pitchOffset);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1;
  for (let line = -2; line <= 2; line += 1) {
    const y = -pitchOffset + line * 22;
    ctx.beginPath();
    ctx.moveTo(-26, y);
    ctx.lineTo(26, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.hudInk;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed wings marker.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.lineTo(cx - 8, cy + 4);
  ctx.lineTo(cx - 26, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 26, cy);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx + 8, cy + 4);
  ctx.lineTo(cx + 26, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + radius + 16);
}

function drawGauges(ctx, state) {
  const x = VIEW.width - 216;
  const y = VIEW.height - 148;
  panel(ctx, x, y, 196, 128, 0.55);
  // Throttle bar.
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('THR', x + 14, y + 22);
  ctx.fillStyle = 'rgba(234,246,255,0.18)';
  ctx.fillRect(x + 58, y + 10, 110, 12);
  ctx.fillStyle = state.throttle > 0.85 ? PALETTE.hudAmber : PALETTE.hudGreen;
  ctx.fillRect(x + 58, y + 10, 110 * state.throttle, 12);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, x + 174, y + 22);
  // Fuel bar.
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('FUEL', x + 14, y + 50);
  ctx.fillStyle = 'rgba(234,246,255,0.18)';
  ctx.fillRect(x + 58, y + 38, 110, 12);
  ctx.fillStyle = state.fuel < 20 ? PALETTE.hudRed : PALETTE.hudGreen;
  ctx.fillRect(x + 58, y + 38, 110 * (state.fuel / 100), 12);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.fillText(`${Math.round(state.fuel)}`, x + 174, y + 50);
  // Damage bar.
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('DMG', x + 14, y + 78);
  ctx.fillStyle = 'rgba(234,246,255,0.18)';
  ctx.fillRect(x + 58, y + 66, 110, 12);
  ctx.fillStyle = state.damage > 60 ? PALETTE.hudRed : PALETTE.hudAmber;
  ctx.fillRect(x + 58, y + 66, 110 * (state.damage / 100), 12);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.fillText(`${Math.round(state.damage)}%`, x + 174, y + 78);
  // Gear light.
  ctx.fillStyle = state.gearDown ? PALETTE.hudGreen : PALETTE.hudDim;
  ctx.beginPath();
  ctx.arc(x + 20, y + 108, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(state.gearDown ? 'GEAR DOWN' : 'GEAR UP  (G)', x + 34, y + 112);
}

export function drawHud(ctx, state, sortie, time) {
  const headingDegrees = Math.round(((state.heading * 180) / Math.PI % 360 + 360) % 360);
  const altitudeFeet = Math.max(0, Math.round(state.y * 3.28084));
  const speedKnots = Math.round(state.speed * 1.94384);

  // Mission panel, top left.
  panel(ctx, 16, 14, 268, 84, 0.55);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`SORTIE ${sortie.number} — ${stageLabel(sortie)}`, 30, 36);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '600 13px system-ui, sans-serif';
  const objective =
    sortie.stage === 'rings'
      ? `Next ring ${Math.round(objectiveDistance(state, sortie))} m`
      : sortie.stage === 'drop'
        ? `Drop zone ${Math.round(objectiveDistance(state, sortie))} m — SPACE to drop`
        : sortie.stage === 'landing'
          ? `Runway 27 ${Math.round(objectiveDistance(state, sortie))} m — gear down`
          : 'All jobs done — fly home and land';
  ctx.fillText(objective, 30, 58);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(`SCORE ${sortie.score}`, 30, 80);

  drawCompass(ctx, headingDegrees);

  // Digital readouts, top right.
  panel(ctx, VIEW.width - 300, 14, 284, 64, 0.55);
  labelValue(ctx, VIEW.width - 284, 32, 'ALTITUDE FT', altitudeFeet.toLocaleString('en-US'));
  labelValue(ctx, VIEW.width - 184, 32, 'SPEED KT', String(speedKnots));
  labelValue(ctx, VIEW.width - 84, 32, 'HDG', String(headingDegrees).padStart(3, '0') + '°');

  drawArtificialHorizon(ctx, state);
  drawGauges(ctx, state);

  // Centre flight-path marker.
  const markerX = VIEW.width / 2;
  const markerY = VIEW.height * 0.44;
  ctx.strokeStyle = 'rgba(234,246,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(markerX, markerY, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(markerX, markerY - 20);
  ctx.lineTo(markerX, markerY - 12);
  ctx.moveTo(markerX, markerY + 12);
  ctx.lineTo(markerX, markerY + 20);
  ctx.moveTo(markerX - 20, markerY);
  ctx.lineTo(markerX - 12, markerY);
  ctx.moveTo(markerX + 12, markerY);
  ctx.lineTo(markerX + 20, markerY);
  ctx.stroke();

  // Transient mission message.
  if (sortie.message && state.time < sortie.messageUntil) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(sortie.message, VIEW.width / 2, 96);
  }

  // Warnings, flashing.
  const warnings = [];
  if (state.stalled) warnings.push('STALL — NOSE DOWN, THROTTLE UP');
  if (state.fuel > 0 && state.fuel < 20) warnings.push('LOW FUEL');
  if (state.fuel === 0) warnings.push('FUEL EMPTY — GLIDING');
  if (sortie.stage === 'landing' && state.airborne && state.y < 120 && !state.gearDown) {
    warnings.push('GEAR UP — PRESS G');
  }
  if (warnings.length > 0 && Math.sin(time * 8) > -0.2) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudRed;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(warnings.join('   •   '), VIEW.width / 2, 128);
  }

  // Controls hint.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(234,246,255,0.65)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('↑↓ pitch   ←→ bank   W/S throttle   G gear   SPACE drop   P pause   M sound', VIEW.width / 2, VIEW.height - 12);
}

function centredText(ctx, lines) {
  const centreX = VIEW.width / 2;
  let y = VIEW.height / 2 - (lines.length - 1) * 26;
  for (const line of lines) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = line.colour ?? PALETTE.hudInk;
    ctx.font = line.font;
    ctx.fillText(line.text, centreX, y);
    y += 52;
  }
}

export function drawTitleScreen(ctx, bestScore) {
  ctx.fillStyle = 'rgba(8,16,26,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  centredText(ctx, [
    { text: 'SKY COURIER', font: '700 64px system-ui, sans-serif', colour: '#ffffff' },
    { text: '— HARBOUR RUN —', font: '700 24px system-ui, sans-serif', colour: PALETTE.hudAmber },
    { text: 'Fly the ring course, drop the crate, land on runway 27.', font: '600 19px system-ui, sans-serif' },
    { text: '↑↓ pitch    ←→ bank    W/S throttle    G gear    SPACE drop the crate', font: '600 16px system-ui, sans-serif', colour: PALETTE.hudDim },
    { text: bestScore > 0 ? `Best score ${bestScore}` : 'One island, three jobs, one tank of fuel.', font: '600 16px system-ui, sans-serif', colour: PALETTE.hudDim },
    { text: 'Press SPACE or click to fly', font: '700 22px system-ui, sans-serif', colour: PALETTE.hudAmber },
  ]);
}

export function drawPauseScreen(ctx) {
  ctx.fillStyle = 'rgba(8,16,26,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  centredText(ctx, [
    { text: 'PAUSED', font: '700 48px system-ui, sans-serif' },
    { text: 'Press P to keep flying — R to restart the sortie', font: '600 18px system-ui, sans-serif', colour: PALETTE.hudDim },
  ]);
}

export function drawEndScreen(ctx, state, sortie, crashed) {
  ctx.fillStyle = 'rgba(8,16,26,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (crashed) {
    centredText(ctx, [
      { text: 'CRASHED', font: '700 52px system-ui, sans-serif', colour: PALETTE.hudRed },
      { text: state.crashReason, font: '600 19px system-ui, sans-serif' },
      { text: `Score ${sortie.score}`, font: '600 18px system-ui, sans-serif', colour: PALETTE.hudDim },
      { text: 'Press R to fly again', font: '700 20px system-ui, sans-serif', colour: PALETTE.hudAmber },
    ]);
  } else {
    centredText(ctx, [
      { text: 'SORTIE COMPLETE', font: '700 52px system-ui, sans-serif', colour: PALETTE.hudGreen },
      { text: `All three jobs done — score ${sortie.score}`, font: '600 19px system-ui, sans-serif' },
      { text: 'Press SPACE for the next sortie, R to restart', font: '700 20px system-ui, sans-serif', colour: PALETTE.hudAmber },
    ]);
  }
}
