// The renderer: a software 3D chase view on a 2D canvas. A smoothed camera sits
// behind the aircraft, the island is drawn far-to-near as shaded ground cells,
// buildings and rings are projected polygons, and the aircraft itself is drawn
// in screen space so it always reads as a built machine, never a scribble.
import { VIEW, WORLD, PALETTE, degreesToRadians, clamp, lerp, smoothstep } from './config.js';
import { BUILDINGS, CLOUDS, heightAt, groundKind, onRunway } from './terrain.js';
import { forwardVector } from './flight.js';
import { fbm2 } from './random.js';

const CELL = 120;
const VIEW_DISTANCE = 2600;
const FOCAL = (VIEW.height / 2) / Math.tan(degreesToRadians(VIEW.fovDegrees / 2));

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalize(v) {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function createCamera() {
  return {
    position: { x: 850, y: 12, z: 920 },
    forward: { x: -1, y: 0, z: 0 },
    right: { x: 0, y: 0, z: 1 },
    up: { x: 0, y: 1, z: 0 },
  };
}

/** Ease the chase camera toward its ideal spot behind the aircraft. */
export function updateCamera(camera, state, dt) {
  const forward = forwardVector(state);
  const right = normalize({ x: Math.cos(state.heading), y: 0, z: Math.sin(state.heading) });
  const up = cross(right, forward);
  const ideal = {
    x: state.x - forward.x * 15 + up.x * 4.5,
    y: state.y - forward.y * 15 + up.y * 4.5,
    z: state.z - forward.z * 15 + up.z * 4.5,
  };
  const ground = heightAt(ideal.x, ideal.z) + 2.2;
  if (ideal.y < ground) ideal.y = ground;
  const k = 1 - Math.exp(-dt * 7);
  camera.position.x = lerp(camera.position.x, ideal.x, k);
  camera.position.y = lerp(camera.position.y, ideal.y, k);
  camera.position.z = lerp(camera.position.z, ideal.z, k);
  const look = {
    x: state.x + forward.x * 34,
    y: state.y + forward.y * 34 + 1,
    z: state.z + forward.z * 34,
  };
  const fwd = normalize({
    x: look.x - camera.position.x,
    y: look.y - camera.position.y,
    z: look.z - camera.position.z,
  });
  const worldUp = { x: 0, y: 1, z: 0 };
  let rightV = normalize(cross(fwd, worldUp));
  let upV = cross(rightV, fwd);
  // Bank the camera a third as far as the aircraft, so the horizon tilts gently.
  const roll = state.roll * 0.35;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const bankedRight = {
    x: rightV.x * cos + upV.x * sin,
    y: rightV.y * cos + upV.y * sin,
    z: rightV.z * cos + upV.z * sin,
  };
  const bankedUp = {
    x: upV.x * cos - rightV.x * sin,
    y: upV.y * cos - rightV.y * sin,
    z: upV.z * cos - rightV.z * sin,
  };
  camera.forward = fwd;
  camera.right = bankedRight;
  camera.up = bankedUp;
}

function viewSpace(camera, point) {
  const vx = point.x - camera.position.x;
  const vy = point.y - camera.position.y;
  const vz = point.z - camera.position.z;
  return {
    x: vx * camera.right.x + vy * camera.right.y + vz * camera.right.z,
    y: vx * camera.up.x + vy * camera.up.y + vz * camera.up.z,
    depth: vx * camera.forward.x + vy * camera.forward.y + vz * camera.forward.z,
  };
}

function projectView(view) {
  return {
    x: VIEW.width / 2 + (view.x / view.depth) * FOCAL,
    y: VIEW.height / 2 - (view.y / view.depth) * FOCAL,
    depth: view.depth,
  };
}

function intersectNear(a, b, near) {
  const t = (near - a.depth) / (b.depth - a.depth);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, depth: near };
}

/** Clip a view-space polygon to the near plane so quads under the camera still draw. */
function clipPolygonNear(points, near) {
  const result = [];
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const previous = points[(index + points.length - 1) % points.length];
    const currentIn = current.depth >= near;
    const previousIn = previous.depth >= near;
    if (currentIn) {
      if (!previousIn) result.push(intersectNear(previous, current, near));
      result.push(current);
    } else if (previousIn) {
      result.push(intersectNear(previous, current, near));
    }
  }
  return result;
}

/** Fill a 3D polygon after near-plane clipping. Returns false when invisible. */
function fillProjectedPolygon(ctx, camera, points, fillStyle) {
  const clipped = clipPolygonNear(points.map((point) => viewSpace(camera, point)), 0.5);
  if (clipped.length < 3) return false;
  const projected = clipped.map(projectView);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(projected[0].x, projected[0].y);
  for (let index = 1; index < projected.length; index += 1) ctx.lineTo(projected[index].x, projected[index].y);
  ctx.closePath();
  ctx.fill();
  return true;
}

function project(camera, point) {
  const view = viewSpace(camera, point);
  if (view.depth < 2) return null;
  return projectView(view);
}

function shadeFor(x, z) {
  // Low-frequency variation only: adjacent 120 m cells must share nearly the
  // same tint, or the island reads as a checkerboard.
  return 0.94 + 0.12 * fbm2(77, x * 0.0015, z * 0.0015, 2);
}

function tinted(rgb, shade) {
  return `rgb(${Math.round(rgb[0] * shade)},${Math.round(rgb[1] * shade)},${Math.round(rgb[2] * shade)})`;
}

function groundColour(kind, height, x, z) {
  const shade = shadeFor(x, z);
  switch (kind) {
    case 'water':
      return '#2e6f9e';
    case 'sand':
      return tinted([217, 192, 138], shade);
    case 'city':
      return tinted([154, 163, 143], shade);
    case 'snow':
      return tinted([238, 242, 244], shade);
    case 'rock':
      return tinted([138, 125, 109], shade);
    case 'forest':
      return tinted([58, 107, 50], shade);
    default:
      return tinted([93, 155, 74], shade);
  }
}

function drawSky(ctx, camera) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, PALETTE.skyTop);
  gradient.addColorStop(0.55, PALETTE.skyMid);
  gradient.addColorStop(0.78, PALETTE.skyHorizon);
  gradient.addColorStop(1, PALETTE.seaNear);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sun, fixed in the west so the golden light stays put.
  const sun = project(camera, { x: camera.position.x - 6000, y: 1500, z: camera.position.z - 2500 });
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 90);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.25, 'rgba(255,226,150,0.55)');
    glow.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 90, sun.y - 90, 180, 180);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sea below the horizon line.
  const horizonPoint = project(camera, {
    x: camera.position.x + camera.forward.x * 9000,
    y: 0,
    z: camera.position.z + camera.forward.z * 9000,
  });
  const horizonY = horizonPoint ? horizonPoint.y : VIEW.height * 0.55;
  const sea = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
  sea.addColorStop(0, PALETTE.seaFar);
  sea.addColorStop(1, '#1d4f78');
  ctx.fillStyle = sea;
  ctx.fillRect(0, Math.max(0, horizonY), VIEW.width, VIEW.height);
}

function drawTerrain(ctx, camera) {
  const cells = [];
  const camX = camera.position.x;
  const camZ = camera.position.z;
  const minI = Math.max(-17, Math.floor((camX - VIEW_DISTANCE) / CELL));
  const maxI = Math.min(17, Math.ceil((camX + VIEW_DISTANCE) / CELL));
  const minJ = Math.max(-17, Math.floor((camZ - VIEW_DISTANCE) / CELL));
  const maxJ = Math.min(17, Math.ceil((camZ + VIEW_DISTANCE) / CELL));
  for (let i = minI; i < maxI; i += 1) {
    for (let j = minJ; j < maxJ; j += 1) {
      const x0 = i * CELL;
      const z0 = j * CELL;
      const cx = x0 + CELL / 2;
      const cz = z0 + CELL / 2;
      const dx = cx - camX;
      const dz = cz - camZ;
      const distance = Math.hypot(dx, dz);
      if (distance > VIEW_DISTANCE) continue;
      // Cull only cells behind the camera — but keep one cell of slack: the
      // frame's bottom edge shows ground just behind the forward plane.
      const ahead = dx * camera.forward.x + dz * camera.forward.z;
      if (ahead < -CELL) continue;
      const corners = [
        { x: x0, y: Math.max(heightAt(x0, z0), 0.05), z: z0 },
        { x: x0 + CELL, y: Math.max(heightAt(x0 + CELL, z0), 0.05), z: z0 },
        { x: x0 + CELL, y: Math.max(heightAt(x0 + CELL, z0 + CELL), 0.05), z: z0 + CELL },
        { x: x0, y: Math.max(heightAt(x0, z0 + CELL), 0.05), z: z0 + CELL },
      ];
      cells.push({ corners, distance });
    }
  }
  cells.sort((a, b) => b.distance - a.distance);
  for (const cell of cells) {
    const cx = cell.corners[0].x + CELL / 2;
    const cz = cell.corners[0].z + CELL / 2;
    const kind = groundKind(cx, cz);
    fillProjectedPolygon(ctx, camera, cell.corners, groundColour(kind, heightAt(cx, cz), cx, cz));
  }
}

function drawRunway(ctx, camera) {
  const { runway } = WORLD;
  for (let x = runway.x0; x < runway.x1; x += 60) {
    const segment = [
      { x, z: runway.z - runway.halfWidth },
      { x: x + 60, z: runway.z - runway.halfWidth },
      { x: x + 60, z: runway.z + runway.halfWidth },
      { x, z: runway.z + runway.halfWidth },
    ];
    fillProjectedPolygon(ctx, camera, segment.map((corner) => ({ x: corner.x, y: runway.ground + 0.15, z: corner.z })), PALETTE.asphalt);
    // Centreline dash.
    const dashA = project(camera, { x: x + 12, y: runway.ground + 0.25, z: runway.z - 0.9 });
    const dashB = project(camera, { x: x + 48, y: runway.ground + 0.25, z: runway.z + 0.9 });
    if (dashA && dashB) {
      ctx.strokeStyle = PALETTE.runwayLine;
      ctx.lineWidth = Math.max(1, 900 / dashA.depth);
      ctx.beginPath();
      ctx.moveTo(dashA.x, dashA.y);
      ctx.lineTo(dashB.x, dashB.y);
      ctx.stroke();
    }
  }
  // Threshold bars at the 27 end and the runway number.
  const threshold = [
    { x: runway.x1 - 26, z: runway.z - 11 },
    { x: runway.x1 - 6, z: runway.z - 11 },
    { x: runway.x1 - 6, z: runway.z + 11 },
    { x: runway.x1 - 26, z: runway.z + 11 },
  ];
  const projectedThreshold = threshold.map((corner) => project(camera, { x: corner.x, y: runway.ground + 0.25, z: corner.z }));
  if (projectedThreshold.every((point) => point !== null)) {
    fillProjectedPolygon(ctx, camera, threshold.map((corner) => ({ x: corner.x, y: runway.ground + 0.25, z: corner.z })), 'rgba(242,242,232,0.9)');
    const label = project(camera, { x: runway.x1 - 60, y: runway.ground + 0.3, z: runway.z });
    if (label && label.depth < 900) {
      const size = clamp(5200 / label.depth, 12, 72);
      ctx.fillStyle = '#f2f2e8';
      ctx.font = `700 ${size.toFixed(0)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('27', label.x, label.y);
    }
  }
}

function drawBuildings(ctx, camera) {
  const visible = [];
  for (const building of BUILDINGS) {
    const dx = building.x - camera.position.x;
    const dz = building.z - camera.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 2400) continue;
    if (dx * camera.forward.x + dz * camera.forward.z < -40) continue;
    visible.push({ building, distance });
  }
  visible.sort((a, b) => b.distance - a.distance);
  for (const { building } of visible) {
    const hw = building.width / 2;
    const hd = building.depth / 2;
    const ground = heightAt(building.x, building.z);
    const top = ground + building.height;
    const corners = [
      { x: building.x - hw, y: ground, z: building.z - hd },
      { x: building.x + hw, y: ground, z: building.z - hd },
      { x: building.x + hw, y: ground, z: building.z + hd },
      { x: building.x - hw, y: ground, z: building.z + hd },
    ];
    const tops = corners.map((corner) => ({ x: corner.x, y: top, z: corner.z }));
    const projectedTops = tops.map((corner) => project(camera, corner));
    if (projectedTops.some((point) => point === null)) continue;
    const projectedBases = corners.map((corner) => project(camera, corner));
    const shade = building.shade;
    // Two side faces: the ones whose outward normal faces the camera.
    const faces = [
      { base: [0, 1], normal: { x: 0, y: 0, z: -1 } },
      { base: [1, 2], normal: { x: 1, y: 0, z: 0 } },
      { base: [2, 3], normal: { x: 0, y: 0, z: 1 } },
      { base: [3, 0], normal: { x: -1, y: 0, z: 0 } },
    ];
    for (const face of faces) {
      const centre = {
        x: (corners[face.base[0]].x + corners[face.base[1]].x) / 2 - camera.position.x,
        y: 0,
        z: (corners[face.base[0]].z + corners[face.base[1]].z) / 2 - camera.position.z,
      };
      if (dot(face.normal, centre) > 0) continue;
      const [a, b] = face.base;
      if (!projectedBases[a] || !projectedBases[b]) continue;
      fillProjectedPolygon(
        ctx,
        camera,
        [corners[a], corners[b], tops[b], tops[a]],
        `rgb(${Math.round(126 * shade)},${Math.round(136 * shade)},${Math.round(148 * shade)})`,
      );
    }
    fillProjectedPolygon(ctx, camera, tops, PALETTE.buildingTop);
  }
}

function drawDropZone(ctx, camera) {
  const { dropZone } = WORLD;
  const centre = project(camera, { x: dropZone.x, y: dropZone.ground + 0.3, z: dropZone.z });
  if (!centre) return;
  const edge = project(camera, { x: dropZone.x + dropZone.radius, y: dropZone.ground + 0.3, z: dropZone.z });
  if (!edge) return;
  const radius = Math.hypot(edge.x - centre.x, edge.y - centre.y);
  if (radius < 2) return;
  ctx.strokeStyle = 'rgba(255,194,61,0.95)';
  ctx.lineWidth = Math.max(2, radius / 18);
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,194,61,0.22)';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc23d';
  ctx.font = `700 ${Math.max(11, Math.min(22, radius / 2.4)).toFixed(0)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DROP', centre.x, centre.y);
}

function drawRings(ctx, camera, sortie) {
  if (!sortie || sortie.stage !== 'rings') return;
  for (let index = sortie.ringIndex; index < sortie.rings.length; index += 1) {
    const ring = sortie.rings[index];
    const isNext = index === sortie.ringIndex;
    const face = { x: ring.faceX, y: ring.faceY, z: ring.faceZ };
    const upHint = Math.abs(face.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
    const u = normalize(cross(face, upHint));
    const v = cross(face, u);
    const points = [];
    for (let step = 0; step <= 28; step += 1) {
      const angle = (step / 28) * Math.PI * 2;
      const point = project(camera, {
        x: ring.x + (u.x * Math.cos(angle) + v.x * Math.sin(angle)) * 24,
        y: ring.y + (u.y * Math.cos(angle) + v.y * Math.sin(angle)) * 24,
        z: ring.z + (u.z * Math.cos(angle) + v.z * Math.sin(angle)) * 24,
      });
      if (point) points.push(point);
    }
    if (points.length < 8) continue;
    const depth = points[0].depth;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isNext ? PALETTE.ringGlow : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(3, 5200 / depth);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let index2 = 1; index2 < points.length; index2 += 1) ctx.lineTo(points[index2].x, points[index2].y);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = isNext ? PALETTE.ring : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1.5, 2200 / depth);
    ctx.stroke();
    if (isNext) {
      const centre = project(camera, { x: ring.x, y: ring.y, z: ring.z });
      if (centre) {
        ctx.fillStyle = '#ffd9a0';
        ctx.font = `700 ${Math.max(12, Math.min(26, 3400 / depth)).toFixed(0)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`RING ${index + 1}`, centre.x, centre.y - 30);
      }
    }
  }
}

function drawClouds(ctx, camera) {
  const drawn = [];
  for (const cloud of CLOUDS) {
    const centre = project(camera, { x: cloud.x, y: cloud.y, z: cloud.z });
    if (!centre || centre.depth > 4200) continue;
    drawn.push({ cloud, centre });
  }
  drawn.sort((a, b) => b.centre.depth - a.centre.depth);
  for (const { cloud, centre } of drawn) {
    if (centre.depth < 350) continue; // A cloud on the lens is a white wall.
    const scale = (cloud.scale * FOCAL) / centre.depth;
    if (scale > 220) continue; // Too close to read as a cloud any more.
    if (scale < 6) continue;
    for (let puff = 0; puff < cloud.puffs; puff += 1) {
      const offset = fbm2(cloud.seed, puff * 3.7, 1.3, 2) - 0.5;
      const px = centre.x + offset * scale * 1.6;
      const py = centre.y + (fbm2(cloud.seed, puff * 1.9, 8.8, 2) - 0.5) * scale * 0.4;
      const radius = scale * (0.42 + 0.2 * fbm2(cloud.seed, puff * 5.1, 4.4, 2));
      const gradient = ctx.createRadialGradient(px, py, radius * 0.1, px, py, radius);
      gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The aircraft, drawn in screen space at the chase-view anchor. */
export function drawPlane(ctx, state, time, options = {}) {
  const anchorX = options.anchorX ?? VIEW.width / 2;
  const anchorY = options.anchorY ?? VIEW.height * 0.6;
  const baseScale = options.scale ?? 1;
  const scale = baseScale * (1 + clamp(-state.pitch * 0.35, -0.08, 0.1));
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(-state.roll * 0.85);
  ctx.scale(scale, scale);
  const blink = Math.sin(time * 6) > 0;

  // Propeller blur disc at the nose (bottom of the chase view).
  ctx.fillStyle = 'rgba(40,44,52,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 118, 46, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(200,205,212,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 118, 30, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main wings, swept slightly back, with panel lines and tip lights.
  const wingGradient = ctx.createLinearGradient(0, -30, 0, 30);
  wingGradient.addColorStop(0, '#e8edf2');
  wingGradient.addColorStop(0.5, '#c3ccd6');
  wingGradient.addColorStop(1, '#9aa6b2');
  ctx.fillStyle = wingGradient;
  ctx.beginPath();
  ctx.moveTo(-196, 6);
  ctx.lineTo(-34, -26);
  ctx.lineTo(34, -26);
  ctx.lineTo(196, 6);
  ctx.lineTo(176, 26);
  ctx.lineTo(30, 22);
  ctx.lineTo(-30, 22);
  ctx.lineTo(-176, 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,84,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(60,70,84,0.35)';
  ctx.beginPath();
  ctx.moveTo(-150, 2);
  ctx.lineTo(-40, -16);
  ctx.moveTo(150, 2);
  ctx.lineTo(40, -16);
  ctx.stroke();
  if (blink) {
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(-194, 14, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7be495';
    ctx.beginPath();
    ctx.arc(194, 14, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tailplane and fin.
  ctx.fillStyle = '#aeb8c4';
  ctx.beginPath();
  ctx.moveTo(-78, -96);
  ctx.lineTo(-16, -108);
  ctx.lineTo(16, -108);
  ctx.lineTo(78, -96);
  ctx.lineTo(64, -82);
  ctx.lineTo(-64, -82);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,84,0.55)';
  ctx.stroke();
  const finGradient = ctx.createLinearGradient(0, -150, 0, -80);
  finGradient.addColorStop(0, '#ff8c1a');
  finGradient.addColorStop(1, '#e86a00');
  ctx.fillStyle = finGradient;
  ctx.beginPath();
  ctx.moveTo(-14, -82);
  ctx.lineTo(-6, -152);
  ctx.lineTo(10, -152);
  ctx.lineTo(16, -82);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,84,0.5)';
  ctx.stroke();

  // Fuselage: tapered body with livery stripe, windows and registration.
  const bodyGradient = ctx.createLinearGradient(-26, 0, 26, 0);
  bodyGradient.addColorStop(0, '#f4f7fa');
  bodyGradient.addColorStop(0.5, '#ffffff');
  bodyGradient.addColorStop(1, '#d4dce3');
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.quadraticCurveTo(24, 96, 26, 40);
  ctx.quadraticCurveTo(27, -30, 18, -92);
  ctx.quadraticCurveTo(14, -118, 0, -122);
  ctx.quadraticCurveTo(-14, -118, -18, -92);
  ctx.quadraticCurveTo(-27, -30, -26, 40);
  ctx.quadraticCurveTo(-24, 96, 0, 128);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,84,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Teal cheatline and orange tail band.
  ctx.fillStyle = '#1f7a8c';
  ctx.fillRect(-26, -58, 52, 7);
  ctx.fillStyle = '#ff8c1a';
  ctx.fillRect(-22, -88, 44, 6);
  // Cabin windows.
  ctx.fillStyle = '#274b63';
  for (let index = 0; index < 4; index += 1) {
    const y = -44 + index * 13;
    ctx.beginPath();
    ctx.ellipse(0, y, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Registration on the rear fuselage.
  ctx.fillStyle = '#33414f';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PK-SKY', 0, 66);
  // Spinner.
  ctx.fillStyle = '#e86a00';
  ctx.beginPath();
  ctx.arc(0, 120, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,84,0.6)';
  ctx.stroke();

  // Landing gear when down.
  if (state.gearDown) {
    ctx.strokeStyle = '#3c4654';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-18, 96);
    ctx.lineTo(-30, 128);
    ctx.moveTo(18, 96);
    ctx.lineTo(30, 128);
    ctx.stroke();
    ctx.fillStyle = '#22282f';
    ctx.beginPath();
    ctx.arc(-32, 130, 8, 0, Math.PI * 2);
    ctx.arc(32, 130, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Draw the whole 3D scene for one frame (no HUD). */
export function drawWorld(ctx, camera, state, sortie, time, options = {}) {
  drawSky(ctx, camera);
  drawTerrain(ctx, camera);
  drawRunway(ctx, camera);
  drawDropZone(ctx, camera);
  drawBuildings(ctx, camera);
  drawClouds(ctx, camera);
  drawRings(ctx, camera, sortie);
  drawPlane(ctx, state, time, options.plane ?? {});
}

export { onRunway };
