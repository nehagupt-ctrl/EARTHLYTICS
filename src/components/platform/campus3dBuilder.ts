import * as THREE from 'three';
import type { CampusBuilding } from '../../types/earthlytics';

export type TwinLens = 'architecture' | 'xray' | 'electricity' | 'water' | 'waste' | 'anomalies';
export type TwinLighting = 'day' | 'sunset' | 'night';

export interface BuildingLiveMetrics {
  building: CampusBuilding;
  elec: number;
  water: number;
  waste: number;
  elecIntensity: number; // kWh/sqm
  waterPerOcc: number;   // kL/occ
  wastePerOcc: number;   // kg/occ
  elecDeltaPct?: number;
  waterDeltaPct?: number;
  wasteDeltaPct?: number;
  hasAnomaly: boolean;
  anomalySeverity: 'none' | 'low' | 'medium' | 'high';
  healthStatus: 'nominal' | 'watch' | 'alert';
}

export interface BuildingMeshHandle {
  id: string;
  group: THREE.Group;
  hitBox: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  beaconMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  windowMats: THREE.MeshStandardMaterial[];
  baseEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; baseColor: number }>;
  focusPos: THREE.Vector3;
  cameraOffset: THREE.Vector3;
}

export interface FlowHandle {
  type: 'solar' | 'water' | 'waste';
  curve: THREE.CatmullRomCurve3;
  tube: THREE.Mesh;
  pulses: Array<{ mesh: THREE.Mesh; offset: number }>;
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Convert 1600x900 campus map coords to 3D world meters centered at (0,0)
export function mapToWorld(mapX: number, mapY: number): [number, number] {
  return [(mapX - 800) / 14.5, (mapY - 430) / 14.5];
}

function makeCanvasTexture(
  w: number,
  h: number,
  maxAniso: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createGroundTexture(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 1024, maxAniso, (ctx, w, h) => {
    // Rich campus lawn base with subtle mowing stripes & organic noise
    ctx.fillStyle = '#4e7d4a';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(104, 152, 86, 0.22)' : 'rgba(54, 96, 52, 0.16)';
      ctx.fillRect(i * (w / 32), 0, w / 32, h);
    }

    // Subtle organic lawn grain
    for (let i = 0; i < 4500; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 19283.123) % 1;
      const px = Math.abs(x) * w;
      const py = Math.abs(y) * h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(130,178,104,0.18)' : 'rgba(38,68,36,0.14)';
      ctx.fillRect(px, py, 3, 3);
    }

    // Campus inner stone walkways (centered cross + courtyard ring)
    ctx.strokeStyle = '#c8c4b8';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.14);
    ctx.lineTo(w * 0.5, h * 0.88);
    ctx.moveTo(w * 0.14, h * 0.48);
    ctx.lineTo(w * 0.86, h * 0.48);
    ctx.stroke();

    // Central courtyard circular stone plaza around Ratnam OAT
    ctx.fillStyle = '#b9b5a6';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.48, 128, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d3cec0';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.48, 114, 0, Math.PI * 2);
    ctx.fill();

    // Paved curb lines along main road edge (south side)
    ctx.fillStyle = '#3f4548';
    ctx.fillRect(0, h * 0.82, w, h * 0.08);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.86);
    ctx.lineTo(w, h * 0.86);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

export function createSolarTexture(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, maxAniso, (ctx, w, h) => {
    ctx.fillStyle = '#12294b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6ea8fe';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  });
}

export function createCourtTexture(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTexture(256, 512, maxAniso, (ctx, w, h) => {
    // Astro Turf upper pitch
    ctx.fillStyle = '#2d7a47';
    ctx.fillRect(0, 0, w, h * 0.56);
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, w - 36, h * 0.52 - 18);
    ctx.beginPath();
    ctx.moveTo(18, h * 0.28);
    ctx.lineTo(w - 18, h * 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.28, 30, 0, Math.PI * 2);
    ctx.stroke();

    // Terracotta basketball court lower half
    ctx.fillStyle = '#b45338';
    ctx.fillRect(0, h * 0.58, w, h * 0.42);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, h * 0.61, w - 40, h * 0.36);
    ctx.beginPath();
    ctx.moveTo(20, h * 0.79);
    ctx.lineTo(w - 20, h * 0.79);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.79, 26, 0, Math.PI * 2);
    ctx.stroke();
  });
}

function addSolarArray(
  parent: THREE.Group,
  solarMat: THREE.MeshStandardMaterial,
  frameMat: THREE.MeshStandardMaterial,
  y: number,
  w: number,
  d: number,
  rows: number,
  cols: number
) {
  const pw = (w * 0.78) / cols;
  const pd = (d * 0.72) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = -w * 0.39 + pw * (c + 0.5);
      const z = -d * 0.36 + pd * (r + 0.5);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.35, 0.18), frameMat);
      stand.position.set(x, y + 0.17, z);
      parent.add(stand);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.88, 0.08, pd * 0.76), solarMat);
      panel.position.set(x, y + 0.38, z);
      panel.rotation.x = 0.24;
      panel.castShadow = true;
      parent.add(panel);
    }
  }
}

function addWindowBand(
  parent: THREE.Group,
  mat: THREE.MeshStandardMaterial,
  w: number,
  h: number,
  d: number,
  y: number,
  bandH: number
) {
  const front = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, bandH, 0.16), mat);
  front.position.set(0, y, d / 2 + 0.02);
  const back = front.clone();
  back.position.set(0, y, -d / 2 - 0.02);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.16, bandH, d * 0.78), mat);
  left.position.set(-w / 2 - 0.02, y, 0);
  const right = left.clone();
  right.position.set(w / 2 + 0.02, y, 0);
  parent.add(front, back, left, right);
  void h;
}

export function buildCampusBuildings(
  buildings: CampusBuilding[],
  solarTex: THREE.CanvasTexture,
  courtTex: THREE.CanvasTexture,
  shadowEnabled: boolean
): BuildingMeshHandle[] {
  const handles: BuildingMeshHandle[] = [];

  const solarMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    roughness: 0.28,
    metalness: 0.72,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.78 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.25 });
  const stonePlinthMat = new THREE.MeshStandardMaterial({ color: 0x9fa39b, roughness: 0.92, metalness: 0.04 });

  for (const b of buildings) {
    const [wx, wz] = mapToWorld(b.mapX, b.mapY);
    const group = new THREE.Group();
    group.position.set(wx, 0, wz);
    group.name = `building_${b.id}`;

    const windowMats: THREE.MeshStandardMaterial[] = [];
    const baseEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; baseColor: number }> = [];

    const makeWallMat = (hex: number, rough = 0.76, metal = 0.05) => {
      const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
      baseEmissiveMats.push({ mat: m, baseColor: hex });
      return m;
    };

    const makeGlassMat = (hex = 0x3b82b6) => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.14,
        metalness: 0.65,
        emissive: 0x0f2d42,
        emissiveIntensity: 0.18,
      });
      windowMats.push(m);
      return m;
    };

    // Default bounding dimensions for hitBox / focus beacon
    let boxW = 9;
    let boxH = 7;
    let boxD = 7;

    if (b.id === 'adm') {
      boxW = 13;
      boxH = 8.4;
      boxD = 8;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.55, 8.8), stonePlinthMat);
      plinth.position.y = 0.275;
      plinth.receiveShadow = true;
      const main = new THREE.Mesh(new THREE.BoxGeometry(12.2, 6.8, 7), makeWallMat(0xf1f0eb, 0.78));
      main.position.y = 3.95;
      main.castShadow = shadowEnabled;
      main.receiveShadow = true;

      // Reflective blue-glass entrance atrium
      const atrium = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.9, 1.4), makeGlassMat(0x286da8));
      atrium.position.set(0, 3.5, 3.7);
      // Cantilevered golden-trimmed portico canopy
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 3.2), darkSlateMat);
      canopy.position.set(0, 3.25, 4.9);
      canopy.castShadow = shadowEnabled;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(7.26, 0.16, 3.26), makeWallMat(0xd99b26, 0.32, 0.68));
      trim.position.set(0, 3.45, 4.9);
      // Flagpole beside portico
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 8.6, 8), metalMat);
      pole.position.set(5.2, 4.3, 4.8);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.08), makeWallMat(0x1b4d3a, 0.82));
      flag.position.set(5.9, 7.9, 4.8);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.55, 7.4), darkSlateMat);
      roof.position.y = 7.6;

      addWindowBand(group, makeGlassMat(0x2d74ad), 12.2, 6.8, 7, 4.6, 1.15);
      addWindowBand(group, makeGlassMat(0x2d74ad), 12.2, 6.8, 7, 2.4, 1.05);
      addSolarArray(group, solarMat, metalMat, 7.88, 10, 5.2, 2, 4);

      group.add(plinth, main, atrium, canopy, trim, pole, flag, roof);
    } else if (b.id === 'ary') {
      boxW = 12;
      boxH = 11.4;
      boxD = 9.5;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.55, 10), stonePlinthMat);
      plinth.position.y = 0.275;
      const body = new THREE.Mesh(new THREE.BoxGeometry(11.4, 9.8, 8.6), makeWallMat(0xebe7de, 0.78));
      body.position.y = 5.45;
      body.castShadow = shadowEnabled;
      body.receiveShadow = true;
      // Warm terracotta brick accent tower
      const brickWing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 10.6, 9.2), makeWallMat(0xa5523b, 0.86));
      brickWing.position.set(-3.1, 5.85, 0);
      brickWing.castShadow = shadowEnabled;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.65, 9.1), makeWallMat(0x3b4852, 0.55, 0.2));
      parapet.position.y = 10.6;
      const glass = makeGlassMat(0x2d79a8);
      [2.1, 4.3, 6.5, 8.7].forEach((wy) => addWindowBand(group, glass, 11.4, 9.8, 8.6, wy, 1.05));
      addSolarArray(group, solarMat, metalMat, 10.95, 9.5, 6.6, 2, 4);
      group.add(plinth, body, brickWing, parapet);
    } else if (b.id === 'chn') {
      boxW = 12;
      boxH = 11.4;
      boxD = 9.5;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.55, 10), stonePlinthMat);
      plinth.position.y = 0.275;
      const body = new THREE.Mesh(new THREE.BoxGeometry(11.4, 9.6, 8.4), makeWallMat(0xeef2f1, 0.74));
      body.position.y = 5.35;
      body.castShadow = shadowEnabled;
      body.receiveShadow = true;
      const sandstone = new THREE.Mesh(new THREE.BoxGeometry(3.2, 10.4, 8.9), makeWallMat(0xc48b58, 0.84));
      sandstone.position.set(3.2, 5.75, 0);
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.6, 8.9), makeWallMat(0x145b68, 0.45, 0.25));
      parapet.position.y = 10.45;
      // Biotech fume-hood exhaust stacks on roof
      [-2.2, -0.4, 1.4].forEach((sx) => {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.1, 10), metalMat);
        stack.position.set(sx, 11.7, -1.6);
        group.add(stack);
      });
      const glass = makeGlassMat(0x1f8a96);
      [2.1, 4.3, 6.5, 8.6].forEach((wy) => addWindowBand(group, glass, 11.4, 9.6, 8.4, wy, 1.05));
      addSolarArray(group, solarMat, metalMat, 10.75, 8.4, 4.2, 1, 3);
      group.add(plinth, body, sandstone, parapet);
    } else if (b.id === 'cpl') {
      boxW = 9.5;
      boxH = 8.4;
      boxD = 12;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.5, 12.6), stonePlinthMat);
      plinth.position.y = 0.25;
      const body = new THREE.Mesh(new THREE.BoxGeometry(8.8, 7.2, 11.2), makeWallMat(0xdce2e8, 0.68, 0.12));
      body.position.y = 4.1;
      body.castShadow = shadowEnabled;
      const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 9.8), makeGlassMat(0x1e5c9e));
      curtain.position.set(4.5, 4.1, 0);
      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.55, 11.6), darkSlateMat);
      roofCap.position.y = 7.95;
      addWindowBand(group, makeGlassMat(0x286da8), 8.8, 7.2, 11.2, 2.4, 1.1);
      addWindowBand(group, makeGlassMat(0x286da8), 8.8, 7.2, 11.2, 5.1, 1.15);
      addSolarArray(group, solarMat, metalMat, 8.22, 6.8, 8.8, 3, 2);
      group.add(plinth, body, curtain, roofCap);
    } else if (b.id === 'lib') {
      boxW = 10.5;
      boxH = 7.6;
      boxD = 9;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.5, 9.6), stonePlinthMat);
      plinth.position.y = 0.25;
      const body = new THREE.Mesh(new THREE.BoxGeometry(9.8, 5.2, 8.2), makeWallMat(0xf4efe3, 0.78));
      body.position.y = 3.1;
      body.castShadow = shadowEnabled;
      // Golden vertical louver fins along front facade
      const goldMat = makeWallMat(0xd9a13b, 0.34, 0.66);
      for (let i = -3.8; i <= 3.8; i += 0.95) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.8, 0.45), goldMat);
        fin.position.set(i, 3.1, 4.25);
        group.add(fin);
      }
      // Pyramidal blue skylight roof
      const skylight = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.6, 4), makeGlassMat(0x2681bf));
      skylight.position.y = 7.0;
      skylight.rotation.y = Math.PI / 4;
      skylight.castShadow = shadowEnabled;
      group.add(plinth, body, skylight);
    } else if (b.id === 'bmr') {
      boxW = 14.5;
      boxH = 8.4;
      boxD = 10.5;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.55, 11.2), stonePlinthMat);
      plinth.position.y = 0.275;
      const hall = new THREE.Mesh(new THREE.BoxGeometry(13.2, 5.6, 8.6), makeWallMat(0xe7e5df, 0.8));
      hall.position.y = 3.35;
      hall.castShadow = shadowEnabled;
      // Signature curved standing-seam metal roof
      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(5.4, 5.4, 13.8, 18, 1, false, 0, Math.PI),
        makeWallMat(0x475569, 0.34, 0.72)
      );
      roof.rotation.z = Math.PI / 2;
      roof.scale.set(1, 0.52, 0.96);
      roof.position.y = 6.0;
      roof.castShadow = shadowEnabled;
      const foyer = new THREE.Mesh(new THREE.BoxGeometry(10.4, 4.2, 1.8), makeGlassMat(0x2574ab));
      foyer.position.set(0, 2.6, 4.8);
      group.add(plinth, hall, roof, foyer);
    } else if (b.id === 'caf') {
      boxW = 9;
      boxH = 5.4;
      boxD = 8;
      // Raised timber deck
      const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.48, 8.6), makeWallMat(0x8a5b38, 0.88));
      deck.position.y = 0.24;
      deck.receiveShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 5.4), makeGlassMat(0x3a6b7c));
      cabin.position.set(0, 2.28, -0.6);
      cabin.castShadow = shadowEnabled;
      // Signature red pitched roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.1, 4), makeWallMat(0xb34032, 0.72));
      roof.position.set(0, 5.1, -0.6);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = shadowEnabled;
      // Colorful patio umbrellas on front deck
      const umbColors = [0xe6ad3a, 0x1b4d3a, 0xa63d32];
      [-2.8, 0, 2.8].forEach((ux, idx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6), metalMat);
        pole.position.set(ux, 1.4, 2.9);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.48, 8), makeWallMat(umbColors[idx], 0.8));
        cap.position.set(ux, 2.45, 2.9);
        group.add(pole, cap);
      });
      group.add(deck, cabin, roof);
    } else if (b.id === 'rat') {
      boxW = 11.5;
      boxH = 2.6;
      boxD = 8.5;
      // Stepped semicircular stone amphitheatre
      const base = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.2, 0.4, 24), stonePlinthMat);
      base.position.y = 0.2;
      base.receiveShadow = true;
      const tierColors = [0xd4d0c3, 0xc4bfb1, 0xb2ad9f];
      tierColors.forEach((hex, idx) => {
        const tier = new THREE.Mesh(
          new THREE.CylinderGeometry(5.2 - idx * 1.15, 5.4 - idx * 1.15, 0.42, 22, 1, false, Math.PI * 0.1, Math.PI * 1.8),
          makeWallMat(hex, 0.9)
        );
        tier.position.y = 0.55 + idx * 0.36;
        group.add(tier);
      });
      const stage = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.5, 20), makeWallMat(0x1b4d3a, 0.78));
      stage.position.y = 0.45;
      group.add(base, stage);
    } else if (b.id === 'spt') {
      boxW = 11;
      boxH = 6.2;
      boxD = 16;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(10.6, 0.24, 15.8),
        new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.86, metalness: 0.04 })
      );
      pad.position.y = 0.12;
      pad.receiveShadow = true;
      // 4 Stadium LED floodlight poles
      [
        [-5.2, -7.6],
        [5.2, -7.6],
        [-5.2, 7.6],
        [5.2, 7.6],
      ].forEach(([fx, fz]) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 8), metalMat);
        p.position.set(fx, 3.1, fz);
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.32, 0.45),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfef08a, emissiveIntensity: 0.4 })
        );
        head.position.set(fx, 6.25, fz);
        group.add(p, head);
      });
      group.add(pad);
    } else if (b.id === 'hst') {
      boxW = 11.5;
      boxH = 10.6;
      boxD = 8.2;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 8.8), stonePlinthMat);
      plinth.position.y = 0.25;
      const body = new THREE.Mesh(new THREE.BoxGeometry(10.8, 9.2, 7.4), makeWallMat(0xefe3ce, 0.82));
      body.position.y = 5.1;
      body.castShadow = shadowEnabled;
      // Balcony ledges
      [2.8, 5.2, 7.6].forEach((by) => {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.24, 0.9), makeWallMat(0x9ca3af, 0.72));
        ledge.position.set(0, by, 3.9);
        group.add(ledge);
      });
      // Rooftop solar water heater drums
      [-2.2, 0.4, 3].forEach((tx) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 10), metalMat);
        tank.rotation.z = Math.PI / 2;
        tank.position.set(tx, 10.2, -1.2);
        group.add(tank);
      });
      addWindowBand(group, makeGlassMat(0x4a7b9d), 10.8, 9.2, 7.4, 3.3, 0.95);
      addWindowBand(group, makeGlassMat(0x4a7b9d), 10.8, 9.2, 7.4, 5.7, 0.95);
      addWindowBand(group, makeGlassMat(0x4a7b9d), 10.8, 9.2, 7.4, 8.1, 0.95);
      group.add(plinth, body);
    } else {
      // Concept Eco Kiosks (ENK, WTK, WSK)
      boxW = 5.6;
      boxH = 4.6;
      boxD = 4.8;
      const accent = b.id === 'enk' ? 0xd99b26 : b.id === 'wtk' ? 0x145b68 : 0x2e7d52;
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 4.4), stonePlinthMat);
      base.position.y = 0.175;
      const posts = [
        [-2.1, -1.7],
        [2.1, -1.7],
        [-2.1, 1.7],
        [2.1, 1.7],
      ];
      posts.forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 8), metalMat);
        post.position.set(px, 1.75, pz);
        group.add(post);
      });
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(5.4, 0.25, 4.6),
        b.id === 'enk' ? solarMat : makeWallMat(accent, 0.48, 0.25)
      );
      canopy.position.y = 3.45;
      canopy.rotation.x = 0.12;
      const coreProp =
        b.id === 'wtk'
          ? new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.8, 16), makeWallMat(0x2589b0, 0.32, 0.3))
          : b.id === 'wsk'
            ? new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 1.4), makeWallMat(0x2e7d52, 0.65))
            : new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.9), makeWallMat(0x1e293b, 0.45, 0.4));
      coreProp.position.y = 1.15;
      group.add(base, canopy, coreProp);
    }

    // Subtle floating diamond/halo status beacon floating above building roof
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.5,
      transparent: true,
      opacity: 0.88,
    });
    const beaconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), beaconMat);
    beaconMesh.position.set(0, boxH + 1.8, 0);
    beaconMesh.name = `beacon_${b.id}`;
    group.add(beaconMesh);

    // Simplified invisible proxy hitbox on layer 1 for fast raycasting
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(boxW + 1.2, boxH + 2.4, boxD + 1.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.y = (boxH + 1.4) / 2;
    hitBox.layers.set(1);
    hitBox.userData = { buildingId: b.id };
    group.add(hitBox);

    // Soft contact shadow decal just above ground (no z-fighting)
    const contactMat = new THREE.MeshBasicMaterial({
      color: 0x0b1612,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(boxW * 1.16, boxD * 1.16), contactMat);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.04;
    group.add(contact);

    // Expanding thermal/pulse ring halo around the building base (visible in X-Ray, Outage, or Live Pulse)
    const haloRadius = Math.max(boxW, boxD) * 0.62 + 1.2;
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(haloRadius - 0.55, haloRadius, 36),
      haloMat
    );
    haloMesh.rotation.x = -Math.PI / 2;
    haloMesh.position.y = 0.16;
    haloMesh.name = `halo_${b.id}`;
    group.add(haloMesh);

    handles.push({
      id: b.id,
      group,
      hitBox,
      beaconMat,
      beaconMesh,
      haloMat,
      haloMesh,
      windowMats,
      baseEmissiveMats,
      focusPos: new THREE.Vector3(wx, boxH * 0.42, wz),
      cameraOffset: new THREE.Vector3(boxW * 1.35 + 8, boxH * 1.1 + 10, boxD * 1.65 + 10),
    });
  }

  return handles;
}

export interface CampusTreeInstance {
  x: number;
  z: number;
  baseScale: number;
  type: number;
  nearestBuildingId: string;
}

export interface CampusTreesHandle {
  canopies: THREE.InstancedMesh;
  blossoms: THREE.InstancedMesh;
  instances: CampusTreeInstance[];
}

export function buildCampusTrees(
  scene: THREE.Scene,
  shadowEnabled: boolean,
  buildings: CampusBuilding[] = []
): CampusTreesHandle {
  const treeSpots: Array<[number, number, number, number]> = [
    // [x, z, scale, tintType (0=neem green, 1=jacaranda purple, 2=deep emerald)]
    [-46, -24, 1.15, 0],
    [-49, -6, 0.95, 1],
    [-45, 14, 1.05, 0],
    [-34, 24, 1.1, 2],
    [-16, 22, 0.9, 1],
    [18, 22, 1.0, 0],
    [34, 21, 1.12, 2],
    [48, -2, 1.08, 1],
    [48, 18, 0.96, 0],
    [24, -26, 1.1, 0],
    [-8, -28, 1.02, 2],
    [-26, -27, 1.05, 1],
    [-28, 12, 0.85, 0],
    [26, 10, 0.92, 0],
    [-18, -8, 0.8, 2],
    [16, -9, 0.84, 1],
    [4, -22, 0.88, 0],
    [-54, -18, 1.25, 2],
    [-56, 2, 1.15, 0],
    [54, -14, 1.2, 2],
    [55, 8, 1.08, 0],
    [-38, -32, 1.18, 0],
    [14, -33, 1.16, 2],
    [38, -31, 1.22, 1],
    [-22, 30, 0.95, 0],
    [4, 29, 0.92, 2],
    [28, 30, 1.0, 1],
    [-42, 30, 1.1, 2],
  ];

  const findNearestBuildingId = (tx: number, tz: number): string => {
    if (buildings.length === 0) return 'rat';
    let bestId = buildings[0].id;
    let bestDist = Infinity;
    for (const b of buildings) {
      const [bx, bz] = mapToWorld(b.mapX, b.mapY);
      const d = (tx - bx) ** 2 + (tz - bz) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestId = b.id;
      }
    }
    return bestId;
  };

  const count = treeSpots.length;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.8, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d442f, roughness: 0.92 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunks.castShadow = shadowEnabled;

  const canopyGeo = new THREE.IcosahedronGeometry(2.15, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02 });
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, count);
  canopies.castShadow = shadowEnabled;

  // Blossom crown spheres shown only on blooming trees
  const blossomGeo = new THREE.IcosahedronGeometry(0.55, 0);
  const blossomMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.05,
    emissive: 0x2b0a20,
    emissiveIntensity: 0.12,
  });
  const blossoms = new THREE.InstancedMesh(blossomGeo, blossomMat, count);

  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const instances: CampusTreeInstance[] = [];

  treeSpots.forEach(([x, z, s, type], i) => {
    const nearestBuildingId = findNearestBuildingId(x, z);
    instances.push({ x, z, baseScale: s, type, nearestBuildingId });

    pos.set(x, 1.4 * s, z);
    quat.setFromEuler(new THREE.Euler(0, i * 0.7, 0));
    scale.set(s, s, s);
    mat4.compose(pos, quat, scale);
    trunks.setMatrixAt(i, mat4);

    pos.set(x, 3.6 * s, z);
    scale.set(s * 1.12, s * 0.88, s * 1.06);
    mat4.compose(pos, quat, scale);
    canopies.setMatrixAt(i, mat4);

    pos.set(x + 0.55 * s, 4.9 * s, z + 0.45 * s);
    scale.setScalar(s * 0.9);
    mat4.compose(pos, quat, scale);
    blossoms.setMatrixAt(i, mat4);

    if (type === 1) color.setHex(0x8b6fd1); // Bengaluru purple jacaranda
    else if (type === 2) color.setHex(0x285f3b);
    else color.setHex(0x3f8448);
    canopies.setColorAt(i, color);
    blossoms.setColorAt(i, new THREE.Color(type === 1 ? 0xd8b4fe : 0xf472b6));
  });

  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  blossoms.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  blossoms.computeBoundingSphere();

  scene.add(trunks, canopies, blossoms);
  return { canopies, blossoms, instances };
}

export function buildResourceFlows(scene: THREE.Scene, handles: BuildingMeshHandle[]): FlowHandle[] {
  const byId = new Map(handles.map((h) => [h.id, h]));
  const flows: FlowHandle[] = [];

  const addFlow = (fromId: string, toId: string, type: FlowHandle['type'], arcH: number, colorHex: number) => {
    const a = byId.get(fromId);
    const b = byId.get(toId);
    if (!a || !b) return;
    const mid = new THREE.Vector3().addVectors(a.focusPos, b.focusPos).multiplyScalar(0.5);
    mid.y = Math.max(a.focusPos.y, b.focusPos.y) + arcH;
    const start = new THREE.Vector3(a.focusPos.x, a.focusPos.y + 2.8, a.focusPos.z);
    const end = new THREE.Vector3(b.focusPos.x, b.focusPos.y + 2.8, b.focusPos.z);
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);

    const tubeMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.48,
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.14, 6, false), tubeMat);
    scene.add(tube);

    const pulses: FlowHandle['pulses'] = [];
    const pulseGeo = new THREE.SphereGeometry(0.42, 10, 10);
    const pulseMat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(pulseGeo, pulseMat);
      scene.add(m);
      pulses.push({ mesh: m, offset: i / 3 });
    }

    flows.push({ type, curve, tube, pulses });
  };

  // Solar Energy Grid arcs
  addFlow('enk', 'ary', 'solar', 9, 0xfacc15);
  addFlow('ary', 'adm', 'solar', 8, 0xfacc15);
  addFlow('ary', 'cpl', 'solar', 7, 0xfacc15);
  addFlow('chn', 'hst', 'solar', 9, 0xfacc15);

  // Water & Rainwater Recharge arcs
  addFlow('wtk', 'chn', 'water', 6, 0x38bdf8);
  addFlow('wtk', 'rat', 'water', 5, 0x38bdf8);
  addFlow('wtk', 'hst', 'water', 8, 0x38bdf8);

  // Waste / Composting Recovery arcs
  addFlow('caf', 'wsk', 'waste', 7, 0x4ade80);
  addFlow('wsk', 'rat', 'waste', 5, 0x4ade80);

  return flows;
}

export interface CampusLampHandle {
  bulbMat: THREE.MeshStandardMaterial;
  poolMat: THREE.MeshBasicMaterial;
  pointLights: THREE.PointLight[];
}

export function buildCampusStreetLamps(scene: THREE.Scene): CampusLampHandle {
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.65,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0,
    roughness: 0.2,
    metalness: 0.0,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const positions: Array<[number, number]> = [
    [-22, 16],
    [-12, 16],
    [-2, 16],
    [8, 16],
    [18, 16],
    [-18, 4],
    [-6, 4],
    [6, 4],
    [18, 4],
    [-18, -8],
    [-6, -8],
    [6, -8],
    [18, -8],
    [-28, -2],
    [28, 10],
    [0, 26],
  ];

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 4.6, 6);
  const capGeo = new THREE.CylinderGeometry(0.45, 0.28, 0.24, 8);
  const bulbGeo = new THREE.SphereGeometry(0.28, 10, 10);
  const poolGeo = new THREE.CircleGeometry(4.4, 20);

  const group = new THREE.Group();
  positions.forEach(([x, z]) => {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(x, 2.3, z);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(x, 4.65, z);

    const cap = new THREE.Mesh(capGeo, poleMat);
    cap.position.set(x, 4.92, z);

    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.08, z);

    group.add(pole, bulb, cap, pool);
  });
  scene.add(group);

  // 4 warm local pools across the main campus zones (active at night/sunset)
  const lightSpots: Array<[number, number, number]> = [
    [-14, 6.2, 10],
    [10, 6.2, 10],
    [-10, 6.2, -6],
    [14, 6.2, -6],
  ];
  const pointLights = lightSpots.map(([x, y, z]) => {
    const pl = new THREE.PointLight(0xffd27d, 0, 38, 1.5);
    pl.position.set(x, y, z);
    scene.add(pl);
    return pl;
  });

  return { bulbMat, poolMat, pointLights };
}

