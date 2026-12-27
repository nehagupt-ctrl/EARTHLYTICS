import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  Droplets,
  ExternalLink,
  Flame,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  PowerOff,
  Radio,
  Recycle,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Sunset,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeAllBuildingHealth, type BuildingHealthResult } from '../../lib/livingCampus';
import { PULSE_META, type LivePulseEntry } from '../../lib/livePulse';
import { LivePulsePanel } from '../LivePulsePanel';
import {
  buildCampusBuildings,
  buildCampusStreetLamps,
  buildCampusTrees,
  buildResourceFlows,
  createCourtTexture,
  createGroundTexture,
  createSolarTexture,
  detectSoftwareWebGL,
  type BuildingLiveMetrics,
  type BuildingMeshHandle,
  type CampusTreesHandle,
  type FlowHandle,
  type TwinLighting,
  type TwinLens,
} from './campus3dBuilder';

type CameraPresetId = 'overview' | 'academic' | 'courtyard' | 'top';

const CAMERA_PRESETS: Record<CameraPresetId, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { label: 'Overview', pos: [0, 44, 68], target: [0, 3, -2] },
  academic: { label: 'Academic', pos: [-26, 22, 26], target: [-10, 4, 0] },
  courtyard: { label: 'Courtyard', pos: [14, 15, 24], target: [0, 2, -2] },
  top: { label: 'Top Down', pos: [0, 86, 12], target: [0, 0, -2] },
};

// Reusable scratch vectors (zero GC in render loop)
const _tmpVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _ndc = new THREE.Vector2();

function formatHourIst(hourFloat: number): string {
  const h = Math.floor(hourFloat);
  const m = Math.round((hourFloat - h) * 60);
  const hh = h === 0 ? 12 : h > 12 ? h - 12 : h;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${hh}:${String(m === 60 ? 0 : m).padStart(2, '0')} ${suffix}`;
}

function getSolarProfileAtHour(hourFloat: number, capacityKw = 50): {
  solarKw: number;
  coolingPct: number;
  isPhantomWindow: boolean;
  sunElevation: number;
} {
  // Daylight roughly 6:00 -> 18:30 in Bengaluru
  const norm = (hourFloat - 6) / 12.5;
  const sunElevation = norm > 0 && norm < 1 ? Math.sin(norm * Math.PI) : 0;
  const solarKw = Number((capacityKw * Math.pow(sunElevation, 1.25) * 0.88).toFixed(1));
  // AC cooling load peaks around 2:30 PM (14.5)
  const coolRaw = Math.exp(-Math.pow((hourFloat - 14.5) / 4.2, 2));
  const coolingPct = Math.round(Math.max(18, Math.min(98, 22 + coolRaw * 74)));
  const isPhantomWindow = hourFloat >= 18.5;
  return { solarKw, coolingPct, isPhantomWindow, sunElevation };
}

const CRITICAL_OUTAGE_CODES = new Set(['ADM', 'ARY', 'CHN', 'LIB', 'HSTL', 'HSTG', 'HSTB', 'LAB']);

function getLensColor(lens: TwinLens, m: BuildingLiveMetrics, isPhantomWindow: boolean): number {
  if (lens === 'xray') {
    const score =
      (m.anomalySeverity === 'high' ? 3 : m.anomalySeverity === 'medium' ? 2 : m.hasAnomaly ? 1 : 0) +
      (m.elecIntensity > 4.2 ? 3 : m.elecIntensity > 2.8 ? 1.5 : 0) +
      (isPhantomWindow && m.elecIntensity > 3.0 ? 1.5 : 0);
    if (score >= 3) return 0xff2d55; // thermal red
    if (score >= 1.5) return 0xff9f0a; // thermal amber
    return 0x22d3ee; // cool efficient cyan-green
  }
  if (lens === 'architecture') {
    if (m.hasAnomaly) return 0xd97706;
    if (m.building.isConcept) return 0x38bdf8;
    return 0x22c55e;
  }
  if (lens === 'anomalies') {
    if (m.anomalySeverity === 'high') return 0xdc2626;
    if (m.anomalySeverity === 'medium') return 0xf59e0b;
    if (m.anomalySeverity === 'low') return 0xeab308;
    return 0x22c55e;
  }
  if (lens === 'electricity') {
    if (m.elecIntensity > 4.2) return 0xdc2626;
    if (m.elecIntensity > 2.6) return 0xf59e0b;
    return 0x16a34a;
  }
  if (lens === 'water') {
    if (m.waterPerOcc > 1.35) return 0xdc2626;
    if (m.waterPerOcc > 0.72) return 0x0ea5e9;
    return 0x14b8a6;
  }
  // waste
  if (m.wastePerOcc > 2.2) return 0xdc2626;
  if (m.wastePerOcc > 1.0) return 0xd99b26;
  return 0x22c55e;
}

export function CampusTwin3DView() {
  const {
    buildings,
    logs,
    anomalies,
    interventions,
    tasks,
    settings,
    setSelectedBuildingId,
    navigateToModule,
    themeMode,
  } = useEarthlytics();

  const [lens, setLens] = useState<TwinLens>('architecture');
  const [lighting, setLighting] = useState<TwinLighting>(themeMode === 'dark' ? 'night' : 'day');
  const [sunHour, setSunHour] = useState<number>(themeMode === 'dark' ? 20.5 : 13.0);
  const [sunPlaying, setSunPlaying] = useState(false);
  const [outageMode, setOutageMode] = useState(false);
  const [outageSetbackOn, setOutageSetbackOn] = useState(true);
  const [pulseDockOpen, setPulseDockOpen] = useState(false);
  const [liveBanner, setLiveBanner] = useState<LivePulseEntry | null>(null);
  const [showFlows, setShowFlows] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [hudOpen, setHudOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs synced to live React state so Three.js loop reads fresh values without re-mounting
  const lensRef = useRef<TwinLens>(lens);
  const lightingRef = useRef<TwinLighting>(lighting);
  const sunHourRef = useRef<number>(sunHour);
  const outageModeRef = useRef<boolean>(outageMode);
  const outageSetbackRef = useRef<boolean>(outageSetbackOn);
  const activePulsesRef = useRef<Map<string, { startedAt: number; hex: number }>>(new Map());
  const showFlowsRef = useRef(showFlows);
  const autoOrbitRef = useRef(autoOrbit);
  const selectedIdRef = useRef<string | null>(selectedId);
  const metricsRef = useRef<Map<string, BuildingLiveMetrics>>(new Map());
  const healthMapRef = useRef<Record<string, BuildingHealthResult>>({});
  const treesHandleRef = useRef<CampusTreesHandle | null>(null);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const handlesRef = useRef<BuildingMeshHandle[]>([]);

  const { latestMonth, prevMonth } = useMemo(() => {
    const months = [...new Set(logs.map((l) => l.month))].sort();
    return {
      latestMonth: months[months.length - 1] || '2026-12',
      prevMonth: months.length > 1 ? months[months.length - 2] : months[0] || '2026-11',
    };
  }, [logs]);

  const metricsMap = useMemo(() => {
    const map = new Map<string, BuildingLiveMetrics>();
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const prevLogs = logs.filter((l) => l.month === prevMonth);
    const pctDelta = (cur: number, prev: number) =>
      prev > 0 ? Number((((cur - prev) / prev) * 100).toFixed(1)) : 0;

    for (const b of buildings) {
      const e = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? b.baselineElectricityKwh;
      const w = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? b.baselineWaterKl;
      const s = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? b.baselineWasteKg;
      const pe = prevLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? b.baselineElectricityKwh;
      const pw = prevLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? b.baselineWaterKl;
      const ps = prevLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? b.baselineWasteKg;
      const bAnom = anomalies.find((a) => a.buildingId === b.id && a.status !== 'resolved');
      const elecIntensity = e / Math.max(1, b.floorAreaSqm);
      const waterPerOcc = w / Math.max(1, b.occupancy);
      const wastePerOcc = s / Math.max(1, b.occupancy);
      const anomalySeverity: BuildingLiveMetrics['anomalySeverity'] = bAnom ? bAnom.severity : 'none';
      const healthStatus: BuildingLiveMetrics['healthStatus'] =
        bAnom?.severity === 'high' || elecIntensity > 4.8
          ? 'alert'
          : bAnom || elecIntensity > 3.1
            ? 'watch'
            : 'nominal';
      map.set(b.id, {
        building: b,
        elec: e,
        water: w,
        waste: s,
        elecIntensity,
        waterPerOcc,
        wastePerOcc,
        elecDeltaPct: pctDelta(e, pe),
        waterDeltaPct: pctDelta(w, pw),
        wasteDeltaPct: pctDelta(s, ps),
        hasAnomaly: Boolean(bAnom),
        anomalySeverity,
        healthStatus,
      });
    }
    return map;
  }, [anomalies, buildings, latestMonth, logs, prevMonth]);

  useEffect(() => {
    lensRef.current = lens;
  }, [lens]);
  useEffect(() => {
    const nextMood: TwinLighting = themeMode === 'dark' ? 'night' : 'day';
    setLighting(nextMood);
    setSunHour(nextMood === 'night' ? 20.5 : 13.0);
  }, [themeMode]);
  useEffect(() => {
    lightingRef.current = lighting;
  }, [lighting]);
  useEffect(() => {
    sunHourRef.current = sunHour;
    if (sunHour >= 19 || sunHour < 6.5) setLighting('night');
    else if (sunHour >= 17 || sunHour <= 7.5) setLighting('sunset');
    else setLighting('day');
  }, [sunHour]);
  useEffect(() => {
    outageModeRef.current = outageMode;
  }, [outageMode]);
  useEffect(() => {
    outageSetbackRef.current = outageSetbackOn;
  }, [outageSetbackOn]);
  useEffect(() => {
    if (!sunPlaying) return;
    const id = window.setInterval(() => {
      setSunHour((prev) => (prev >= 22 ? 6 : Number((prev + 0.2).toFixed(2))));
    }, 110);
    return () => window.clearInterval(id);
  }, [sunPlaying]);
  useEffect(() => {
    showFlowsRef.current = showFlows;
  }, [showFlows]);
  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);
  const healthMap = useMemo(
    () => computeAllBuildingHealth(buildings, logs, anomalies, interventions, tasks),
    [buildings, logs, anomalies, interventions, tasks]
  );

  const treeSummary = useMemo(() => {
    const vals = Object.values(healthMap);
    return {
      blooming: vals.filter((h) => h.state === 'blooming').length,
      healthy: vals.filter((h) => h.state === 'healthy').length,
      stressed: vals.filter((h) => h.state === 'stressed' || h.state === 'wilting').length,
    };
  }, [healthMap]);

  useEffect(() => {
    metricsRef.current = metricsMap;
  }, [metricsMap]);
  useEffect(() => {
    healthMapRef.current = healthMap;
  }, [healthMap]);

  // Keyboard shortcut 'H' to hide/show bottom control dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') setHudOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const flyToPreset = (presetId: CameraPresetId) => {
    const p = CAMERA_PRESETS[presetId];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  };

  const flyToBuilding = (id: string) => {
    const h = handlesRef.current.find((x) => x.id === id);
    if (!h) return;
    setSelectedId(id);
    cameraGoalRef.current = {
      pos: h.focusPos.clone().add(h.cameraOffset),
      target: h.focusPos.clone(),
    };
  };

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('3D WebGL view is unavailable in this browser environment.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd6e8df);
    scene.fog = new THREE.Fog(0xd6e8df, 100, 235);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 420);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 14;
    controls.maxDistance = 145;
    controls.update();

    // Cancel automatic camera glide if user grabs the scene manually
    const onControlStart = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xcce7f5, 0x3f5e3e, 0.9);
    const sunKey = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sunKey.position.set(48, 66, 38);
    if (!isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(2048, 2048);
      sunKey.shadow.camera.left = -72;
      sunKey.shadow.camera.right = 72;
      sunKey.shadow.camera.top = 72;
      sunKey.shadow.camera.bottom = -72;
      sunKey.shadow.camera.near = 10;
      sunKey.shadow.camera.far = 190;
      sunKey.shadow.bias = -0.0005;
      sunKey.shadow.normalBias = 0.025;
    }
    const rimLight = new THREE.DirectionalLight(0x8ec5fc, 0.55);
    rimLight.position.set(-44, 28, -46);
    scene.add(hemiLight, sunKey, rimLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const groundTex = createGroundTexture(maxAniso);
    const solarTex = createSolarTexture(maxAniso);
    const courtTex = createCourtTexture(maxAniso);

    // Extended natural perimeter ground so campus never floats in a cut-off box
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshStandardMaterial({ color: 0x3d633b, roughness: 0.96, metalness: 0.0 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    outerGround.receiveShadow = !isSoftwareGl;
    scene.add(outerGround);

    const campusLawn = new THREE.Mesh(
      new THREE.PlaneGeometry(132, 84),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.9, metalness: 0.02 })
    );
    campusLawn.rotation.x = -Math.PI / 2;
    campusLawn.receiveShadow = !isSoftwareGl;
    scene.add(campusLawn);

    // Decorative eco courtyard pond beside Water Kiosk
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 7.2, 0.14, 28),
      new THREE.MeshStandardMaterial({
        color: 0x2282a6,
        roughness: 0.14,
        metalness: 0.42,
        emissive: 0x0b3a4d,
        emissiveIntensity: 0.12,
      })
    );
    pond.position.set(27, 0.03, 18);
    scene.add(pond);

    // Composite ABBS buildings + Instanced trees + Animated flow arcs
    const handles = buildCampusBuildings(buildings, solarTex, courtTex, !isSoftwareGl);
    handles.forEach((h) => scene.add(h.group));
    handlesRef.current = handles;

    treesHandleRef.current = buildCampusTrees(scene, !isSoftwareGl, buildings);
    const streetLamps = buildCampusStreetLamps(scene);
    const flows: FlowHandle[] = buildResourceFlows(scene, handles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting setup strictly on layer 1 (simplified building hitBoxes)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const hitBoxes = handles.map((h) => h.hitBox);
    let pointerDownPos = { x: 0, y: 0 };
    let lastMoveTime = 0;

    const getCanvasNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = Math.abs(e.clientX - pointerDownPos.x);
      const dy = Math.abs(e.clientY - pointerDownPos.y);
      if (dx > 6 || dy > 6) return; // drag orbit, not click
      getCanvasNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(hitBoxes, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.buildingId as string;
        flyToBuilding(bId);
      } else {
        setSelectedId(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTime < 60) return;
      lastMoveTime = now;
      getCanvasNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(hitBoxes, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.buildingId as string;
        const m = metricsRef.current.get(bId);
        setHoveredName(m ? `${m.building.shortName} · ${m.building.code}` : bId.toUpperCase());
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredName(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // Resize observer
    const onResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    // Animation loop (paced via afterDraw on software WebGL)
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      // Continuous solar arc + Energy X-Ray / Outage mood blending
      const hour = sunHourRef.current;
      const isXray = lensRef.current === 'xray';
      const isOutage = outageModeRef.current;
      const setbackActive = outageSetbackRef.current;
      const solarInfo = getSolarProfileAtHour(hour, 50);
      const mood = lightingRef.current;

      // Move directional sun along east -> zenith -> west Bengaluru sky arc
      const arcNorm = THREE.MathUtils.clamp((hour - 6) / 12.5, 0, 1);
      const sunAngle = arcNorm * Math.PI;
      const targetSunX = Math.cos(sunAngle) * 72;
      const targetSunY = Math.max(12, Math.sin(sunAngle) * 76);
      const targetSunZ = 34 + Math.sin(sunAngle * 0.5) * 14;
      sunKey.position.x = THREE.MathUtils.damp(sunKey.position.x, targetSunX, 4, dt);
      sunKey.position.y = THREE.MathUtils.damp(sunKey.position.y, targetSunY, 4, dt);
      sunKey.position.z = THREE.MathUtils.damp(sunKey.position.z, targetSunZ, 4, dt);

      const targetBg = isXray
        ? 0x050b14
        : isOutage
          ? 0x160c0e
          : mood === 'day'
            ? 0xa9d7f5
            : mood === 'sunset'
              ? 0xf2b98a
              : 0x071226;
      _tmpColor.setHex(targetBg);
      if (scene.background instanceof THREE.Color) scene.background.lerp(_tmpColor, 1 - Math.exp(-3 * dt));
      if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(scene.background as THREE.Color);

      const sunTargetInt = isXray
        ? 0.65
        : isOutage
          ? 0.52
          : mood === 'day'
            ? 2.55
            : mood === 'sunset'
              ? 1.85
              : 0.4;
      sunKey.intensity = THREE.MathUtils.damp(sunKey.intensity, sunTargetInt, 3, dt);
      sunKey.color.lerp(
        _tmpColor.setHex(
          isXray ? 0x67e8f9 : isOutage ? 0xff7b54 : mood === 'day' ? 0xfff5dc : mood === 'sunset' ? 0xffa65c : 0x8bb4f0
        ),
        1 - Math.exp(-3 * dt)
      );
      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        isXray || isOutage ? 0.25 : mood === 'night' ? 0.22 : mood === 'sunset' ? 0.72 : 1.08,
        3,
        dt
      );
      rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, isXray ? 0.7 : mood === 'night' ? 0.38 : 0.55, 3, dt);

      // Streetlamps, ground pools, and warm courtyard PointLights
      const lightsOn = isXray || mood === 'night' || isOutage;
      const lampBulbTarget = isOutage ? 1.4 : lightsOn ? 2.2 : mood === 'sunset' ? 0.85 : 0;
      const lampPoolTarget = lightsOn ? 0.34 : mood === 'sunset' ? 0.12 : 0;
      const pointTarget = isOutage ? 16 : mood === 'night' ? 28 : mood === 'sunset' ? 8 : 0;
      streetLamps.bulbMat.emissiveIntensity = THREE.MathUtils.damp(streetLamps.bulbMat.emissiveIntensity, lampBulbTarget, 3, dt);
      streetLamps.poolMat.opacity = THREE.MathUtils.damp(streetLamps.poolMat.opacity, lampPoolTarget, 3, dt);
      for (const pl of streetLamps.pointLights) {
        pl.intensity = THREE.MathUtils.damp(pl.intensity, pointTarget, 3, dt);
      }

      // Update lens coloring + beacons + expanding halo rings + night/outage windows
      const activeLens = lensRef.current;
      const curSelected = selectedIdRef.current;
      const mMap = metricsRef.current;
      const nowMs = Date.now();

      for (const h of handles) {
        const m = mMap.get(h.id);
        const codeUpper = (m?.building.code || h.id).toUpperCase();
        const isCritical = CRITICAL_OUTAGE_CODES.has(codeUpper);
        const lensHex = m ? getLensColor(activeLens, m, solarInfo.isPhantomWindow) : 0x22c55e;
        const isSel = h.id === curSelected;

        // Gentle bob + spin on status beacon above each building
        h.beaconMesh.rotation.y = elapsed * (isXray ? 2.6 : 1.4) + h.focusPos.x * 0.2;
        h.beaconMesh.scale.setScalar(isSel ? 1.45 : isXray && lensHex === 0xff2d55 ? 1.32 + Math.sin(elapsed * 6) * 0.18 : 1.0);
        const beaconHex = isOutage
          ? isCritical
            ? setbackActive
              ? 0x22c55e
              : 0xf59e0b
            : 0x334155
          : isSel
            ? 0xfacc15
            : lensHex;
        h.beaconMat.color.setHex(beaconHex);
        h.beaconMat.emissive.setHex(beaconHex);
        h.beaconMat.emissiveIntensity = isOutage && !isCritical ? 0.05 : isXray ? 1.5 : mood === 'night' ? 1.15 : isSel ? 0.95 : 0.48;

        // Expanding base halo ring for Live Pulse, X-Ray hotspots, or BESCOM Outage backup power
        const activePulse = activePulsesRef.current.get(codeUpper);
        if (activePulse && nowMs - activePulse.startedAt < 4500) {
          const p = (nowMs - activePulse.startedAt) / 4500;
          const wave = (p * 2.5) % 1;
          h.haloMesh.scale.setScalar(1 + wave * 1.45);
          h.haloMat.color.setHex(activePulse.hex);
          h.haloMat.opacity = (1 - wave) * 0.92;
        } else if (isXray) {
          const isHot = lensHex === 0xff2d55;
          const wave = (elapsed * (isHot ? 1.5 : 0.65) + h.focusPos.x * 0.1) % 1;
          h.haloMesh.scale.setScalar(isHot ? 1 + wave * 0.65 : 1.05);
          h.haloMat.color.setHex(lensHex);
          h.haloMat.opacity = isHot ? (1 - wave) * 0.82 : 0.34;
        } else if (isOutage && isCritical) {
          const wave = (elapsed * 0.9 + h.focusPos.z * 0.1) % 1;
          h.haloMesh.scale.setScalar(1 + wave * 0.35);
          h.haloMat.color.setHex(setbackActive ? 0x22c55e : 0xf59e0b);
          h.haloMat.opacity = (1 - wave) * 0.62;
        } else {
          h.haloMat.opacity = THREE.MathUtils.damp(h.haloMat.opacity, 0, 4, dt);
          h.haloMesh.scale.setScalar(1);
        }

        // Subtle architectural facade tinting when X-Ray / Outage / non-architecture lens active
        for (const item of h.baseEmissiveMats) {
          if (isOutage) {
            const targetCol = isCritical ? (setbackActive ? 0x1e4d3b : 0x5c3812) : 0x111827;
            _tmpColor.setHex(targetCol);
            item.mat.color.lerp(_tmpColor, 1 - Math.exp(-4 * dt));
            item.mat.emissive.setHex(isCritical ? (setbackActive ? 0x16a34a : 0xd97706) : 0x000000);
            item.mat.emissiveIntensity = isCritical ? 0.34 : 0;
          } else if (isXray) {
            _tmpColor.setHex(lensHex);
            item.mat.color.lerp(_tmpColor, 1 - Math.exp(-4 * dt));
            item.mat.emissive.setHex(lensHex);
            item.mat.emissiveIntensity = lensHex === 0xff2d55 ? 0.72 + Math.sin(elapsed * 5) * 0.15 : lensHex === 0xff9f0a ? 0.45 : 0.25;
          } else if (activeLens === 'architecture') {
            _tmpColor.setHex(item.baseColor);
            item.mat.color.lerp(_tmpColor, 1 - Math.exp(-5 * dt));
            item.mat.emissive.setHex(isSel ? 0x263f33 : 0x000000);
            item.mat.emissiveIntensity = isSel ? 0.45 : 0;
          } else {
            _tmpColor.setHex(lensHex);
            const blend = isSel ? 0.55 : 0.34;
            const orig = new THREE.Color(item.baseColor).lerp(_tmpColor, blend);
            item.mat.color.lerp(orig, 1 - Math.exp(-5 * dt));
            item.mat.emissive.setHex(lensHex);
            item.mat.emissiveIntensity = mood === 'night' ? 0.28 : 0.08;
          }
        }

        // Warm lit windows at night / emergency amber backup during outage
        for (const wm of h.windowMats) {
          wm.emissive.setHex(
            isOutage
              ? isCritical
                ? setbackActive
                  ? 0x4ade80
                  : 0xfbbf24
                : 0x05080d
              : isXray
                ? lensHex
                : mood === 'night'
                  ? 0xfde047
                  : mood === 'sunset'
                    ? 0xfdba74
                    : 0x0f2d42
          );
          wm.emissiveIntensity = THREE.MathUtils.damp(
            wm.emissiveIntensity,
            isOutage ? (isCritical ? 1.05 : 0.02) : isXray ? 0.8 : mood === 'night' ? 1.25 : mood === 'sunset' ? 0.48 : 0.14,
            3,
            dt
          );
        }
      }

      // Sync 3D living trees (bloom / healthy / stressed / wilting) from nearest building score
      const tHandle = treesHandleRef.current;
      if (tHandle) {
        const hMap = healthMapRef.current;
        const m4 = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const p = new THREE.Vector3();
        const sc = new THREE.Vector3();
        tHandle.instances.forEach((inst, i) => {
          const state = hMap[inst.nearestBuildingId]?.state ?? 'healthy';
          q.setFromEuler(new THREE.Euler(0, i * 0.7, 0));
          const s = inst.baseScale;
          if (state === 'blooming') {
            p.set(inst.x, 3.7 * s, inst.z);
            sc.set(s * 1.18, s * 0.96, s * 1.12);
            _tmpColor.setHex(inst.type === 1 ? 0x9b72f2 : 0x22c55e);
            tHandle.canopies.setColorAt(i, _tmpColor);
            p.set(inst.x + 0.55 * s, 5.0 * s, inst.z + 0.45 * s);
            const bSc = s * (0.85 + Math.sin(elapsed * 2 + i) * 0.08);
            m4.compose(p, q, sc.set(bSc, bSc, bSc));
            tHandle.blossoms.setMatrixAt(i, m4);
            p.set(inst.x, 3.7 * s, inst.z);
            sc.set(s * 1.18, s * 0.96, s * 1.12);
          } else if (state === 'healthy') {
            p.set(inst.x, 3.6 * s, inst.z);
            sc.set(s * 1.08, s * 0.88, s * 1.02);
            _tmpColor.setHex(inst.type === 1 ? 0x7c6fd1 : inst.type === 2 ? 0x285f3b : 0x3f8448);
            tHandle.canopies.setColorAt(i, _tmpColor);
            m4.compose(p, q, sc.set(0.001, 0.001, 0.001));
            tHandle.blossoms.setMatrixAt(i, m4);
            sc.set(s * 1.08, s * 0.88, s * 1.02);
          } else if (state === 'stressed') {
            p.set(inst.x, 3.35 * s, inst.z);
            sc.set(s * 0.96, s * 0.72, s * 0.94);
            _tmpColor.setHex(0xca8a04);
            tHandle.canopies.setColorAt(i, _tmpColor);
            m4.compose(p, q, sc.set(0.001, 0.001, 0.001));
            tHandle.blossoms.setMatrixAt(i, m4);
            sc.set(s * 0.96, s * 0.72, s * 0.94);
          } else {
            p.set(inst.x, 3.05 * s, inst.z);
            sc.set(s * 0.78, s * 0.56, s * 0.76);
            _tmpColor.setHex(0x7c5329);
            tHandle.canopies.setColorAt(i, _tmpColor);
            m4.compose(p, q, sc.set(0.001, 0.001, 0.001));
            tHandle.blossoms.setMatrixAt(i, m4);
            sc.set(s * 0.78, s * 0.56, s * 0.76);
          }
          m4.compose(p, q, sc);
          tHandle.canopies.setMatrixAt(i, m4);
        });
        tHandle.canopies.instanceMatrix.needsUpdate = true;
        if (tHandle.canopies.instanceColor) tHandle.canopies.instanceColor.needsUpdate = true;
        tHandle.blossoms.instanceMatrix.needsUpdate = true;
      }

      // Animate resource flow tubes & light pulses
      const flowsVisible = showFlowsRef.current;
      for (const fl of flows) {
        fl.tube.visible = flowsVisible;
        for (const p of fl.pulses) {
          p.mesh.visible = flowsVisible;
          if (flowsVisible) {
            const t = (elapsed * 0.22 + p.offset) % 1;
            fl.curve.getPointAt(t, _tmpVec);
            p.mesh.position.copy(_tmpVec);
          }
        }
      }

      // Smooth exponential camera fly-to damping
      if (cameraGoalRef.current) {
        const g = cameraGoalRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, g.pos.x, 4.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, g.pos.y, 4.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, g.pos.z, 4.2, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, g.target.x, 4.2, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, g.target.y, 4.2, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, g.target.z, 4.2, dt);
        if (camera.position.distanceTo(g.pos) < 0.25 && controls.target.distanceTo(g.target) < 0.15) {
          cameraGoalRef.current = null;
        }
      }

      controls.autoRotate = autoOrbitRef.current && !selectedIdRef.current;
      controls.autoRotateSpeed = 0.65;
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      groundTex.dispose();
      solarTex.dispose();
      courtTex.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    };
    // Mount WebGL scene once; live updates flow through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedMetrics = selectedId ? metricsMap.get(selectedId) || null : null;
  const solarNow = useMemo(() => getSolarProfileAtHour(sunHour, 50), [sunHour]);

  const buildingCodes = useMemo(
    () => buildings.filter((b) => !b.isConcept).map((b) => b.code.toUpperCase()),
    [buildings]
  );

  const xrayCounts = useMemo(() => {
    let hot = 0;
    let watch = 0;
    let cool = 0;
    for (const m of metricsMap.values()) {
      const col = getLensColor('xray', m, solarNow.isPhantomWindow);
      if (col === 0xff2d55) hot++;
      else if (col === 0xff9f0a) watch++;
      else cool++;
    }
    return { hot, watch, cool };
  }, [metricsMap, solarNow.isPhantomWindow]);

  // 2-hour BESCOM summer outage simulation metrics
  const outageStats = useMemo(() => {
    const totalCampusKw = [...metricsMap.values()].reduce(
      (sum, m) => sum + m.elec / 30 / 14,
      0
    );
    const baselineKw = Math.max(45, Math.round(totalCampusKw));
    const durationHrs = 2;
    const baseDieselLiters = Number(((baselineKw * durationHrs) / 3.2).toFixed(1));
    const baseCostInr = Math.round(baseDieselLiters * 92);
    const baseCo2Kg = Math.round(baseDieselLiters * 2.68);

    const solarOffsetKw = Math.max(0, solarNow.solarKw);
    const setbackFactor = outageSetbackOn ? 0.68 : 1;
    const netDgKw = Math.max(8, Math.round(baselineKw * setbackFactor - solarOffsetKw));
    const smartDieselLiters = Number(((netDgKw * durationHrs) / 3.2).toFixed(1));
    const smartCostInr = Math.round(smartDieselLiters * 92);
    const smartCo2Kg = Math.round(smartDieselLiters * 2.68);

    return {
      baselineKw,
      netDgKw,
      solarOffsetKw,
      dieselSavedL: Math.max(0, Number((baseDieselLiters - smartDieselLiters).toFixed(1))),
      inrSaved: Math.max(0, baseCostInr - smartCostInr),
      co2SavedKg: Math.max(0, baseCo2Kg - smartCo2Kg),
      loadReductionPct: Math.max(0, Math.round(((baselineKw - netDgKw) / baselineKw) * 100)),
      baseCostInr,
      smartCostInr,
    };
  }, [metricsMap, outageSetbackOn, solarNow.solarKw]);

  const handleIncomingPulse = (entry: LivePulseEntry) => {
    const codeUpper = entry.buildingCode.toUpperCase();
    activePulsesRef.current.set(codeUpper, {
      startedAt: Date.now(),
      hex: PULSE_META[entry.type].ringHex,
    });
    setLiveBanner(entry);
    window.setTimeout(() => {
      setLiveBanner((curr) => (curr?.id === entry.id ? null : curr));
    }, 4200);
  };

  const lensOptions: Array<{ id: TwinLens; label: string; icon: typeof Building2 }> = [
    { id: 'architecture', label: 'Architecture', icon: Building2 },
    { id: 'xray', label: 'X-Ray', icon: Flame },
    { id: 'electricity', label: 'Electricity', icon: Zap },
    { id: 'water', label: 'Water', icon: Droplets },
    { id: 'waste', label: 'Waste', icon: Recycle },
    { id: 'anomalies', label: 'Anomalies', icon: AlertTriangle },
  ];

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#0b1620]'
          : 'relative w-full h-[calc(100vh-112px)] min-h-[560px] rounded-2xl overflow-hidden border border-[#d9e2dc] bg-[#0b1620]'
      }
    >
      {/* Isolated WebGL Mount Container (no React children, no backdrop-blur overlays) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0e1f19] text-[#f3efe0] p-6 text-center">
          <div>
            <Building2 className="w-8 h-8 mx-auto text-[#facc15] mb-3" />
            <p className="text-sm font-semibold">{webglError}</p>
            <button
              type="button"
              onClick={() => navigateToModule('impact_studio')}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] cursor-pointer"
            >
              Open Impact Studio Instead
            </button>
          </div>
        </div>
      )}

      {/* Live Pulse Floating Toast Banner */}
      {liveBanner && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#0e1f19]/95 border border-[#facc15]/60 px-4 py-1.5 text-xs font-bold text-white shadow-xl">
            <Radio
              className="w-3.5 h-3.5 animate-pulse"
              style={{ color: PULSE_META[liveBanner.type].colorHex }}
            />
            <span className="text-[#facc15]">{liveBanner.buildingCode}</span>
            <span>· {PULSE_META[liveBanner.type].shortLabel}</span>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Header Badge */}
      <div className="absolute top-4 left-4 z-20 pointer-events-none">
        <div className="rounded-xl bg-[#0e1f19]/92 border border-[#facc15]/30 px-4 py-2.5 text-[#f7f4e8] shadow-lg">
          <div className="text-sm font-bold leading-tight">
            ABBS 3D Campus Twin
            {lens === 'xray' && (
              <span className="ml-2 text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[#ff2d55]/25 text-[#fda4af] border border-[#ff2d55]/50">
                X-RAY
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#c7d6ce] mt-0.5">
            {settings.campusName} · {latestMonth} · Drag to orbit, click a building
          </div>
          <div className="mt-1.5 flex items-center gap-2.5 text-[10px] font-mono-tabular">
            <span className="inline-flex items-center gap-1 text-[#86efac]">
              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
              {treeSummary.blooming} blooming
            </span>
            <span className="inline-flex items-center gap-1 text-[#fde68a]">
              <span className="w-2 h-2 rounded-full bg-[#ca8a04]" />
              {treeSummary.stressed} stressed
            </span>
          </div>
        </div>
        {hoveredName && (
          <div className="mt-2 inline-block rounded-lg bg-[#10201a]/92 border border-[#facc15]/45 px-3 py-1 text-xs font-semibold text-[#facc15]">
            {hoveredName}
          </div>
        )}
        {lens !== 'architecture' && (
          <div className="mt-2 rounded-lg bg-[#0e1f19]/92 border border-white/15 px-3 py-1.5 text-[10px] text-[#e6ede9] flex items-center gap-2.5 w-fit">
            <span className="font-semibold capitalize text-[#facc15]">
              {lens === 'xray' ? 'Energy X-Ray:' : `${lens} lens:`}
            </span>
            {lens === 'xray' ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#22d3ee]" /> {xrayCounts.cool} Cool
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#ff9f0a]" /> {xrayCounts.watch} Watch
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#ff2d55]" /> {xrayCounts.hot} Hotspot
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]" /> Low
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#f59e0b]" /> Watch
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#dc2626]" /> Hotspot
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Top-Right Quick Showcase Controls */}
      <div className="absolute top-4 right-4 z-20 flex flex-wrap items-center justify-end gap-1.5 max-w-[60vw]">
        <button
          type="button"
          onClick={() => setLens((prev) => (prev === 'xray' ? 'architecture' : 'xray'))}
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
            lens === 'xray'
              ? 'bg-[#ff2d55] border-[#fda4af] text-white shadow-lg shadow-[#ff2d55]/30'
              : 'bg-[#0e1f19]/92 border-white/20 text-[#f3efe0] hover:border-[#ff2d55]'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          X-Ray
        </button>
        <button
          type="button"
          onClick={() => setOutageMode((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
            outageMode
              ? 'bg-[#d97706] border-[#fde68a] text-[#10201a] shadow-lg shadow-[#d97706]/30'
              : 'bg-[#0e1f19]/92 border-white/20 text-[#f3efe0] hover:border-[#d97706]'
          }`}
        >
          <PowerOff className="w-3.5 h-3.5" />
          Outage Test
        </button>
        <button
          type="button"
          onClick={() => flyToPreset('overview')}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#0e1f19]/92 border border-white/20 text-xs font-semibold text-[#f3efe0] hover:border-[#facc15] cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
        <button
          type="button"
          onClick={() => setIsFullscreen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#1b4d3a] border border-[#facc15]/40 text-xs font-semibold text-[#facc15] hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Full Screen'}</span>
        </button>
      </div>

      {/* BESCOM 2-Hour Outage Stress Test Card */}
      {outageMode && !selectedMetrics && (
        <div className="absolute top-16 right-4 z-20 w-72 max-w-[calc(100vw-32px)] rounded-xl bg-[#160c0e]/95 border border-[#f59e0b]/60 p-4 text-[#f3efe0] shadow-2xl space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#fbbf24]">
                BESCOM 2-Hr Peak Outage Test
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                Campus Backup Resilience
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOutageMode(false)}
              className="p-0.5 text-[#c7d6ce] hover:text-white cursor-pointer"
              aria-label="Close outage simulation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
            <div className="p-2 rounded-lg bg-black/30 border border-white/10">
              <div className="text-[9.5px] text-[#fca5a5] font-sans">Without Setback</div>
              <div className="font-bold text-white mt-0.5">{outageStats.baselineKw} kW</div>
              <div className="text-[10px] text-[#c7d6ce]">₹{outageStats.baseCostInr.toLocaleString()}</div>
            </div>
            <div className="p-2 rounded-lg bg-[#1b4d3a]/60 border border-[#22c55e]/45">
              <div className="text-[9.5px] text-[#86efac] font-sans">With Earthlytics</div>
              <div className="font-bold text-[#86efac] mt-0.5">{outageStats.netDgKw} kW DG</div>
              <div className="text-[10px] text-[#e6ede9]">₹{outageStats.smartCostInr.toLocaleString()}</div>
            </div>
          </div>

          <div className="text-[11px] space-y-1 pt-1 border-t border-white/10 font-mono-tabular">
            <div className="flex justify-between">
              <span className="text-[#c7d6ce] font-sans">Solar carrying load</span>
              <span className="text-[#facc15] font-bold">{outageStats.solarOffsetKw} kW</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#c7d6ce] font-sans">Diesel saved (2 hrs)</span>
              <span className="text-[#86efac] font-bold">{outageStats.dieselSavedL} L</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#c7d6ce] font-sans">Cost &amp; CO₂ avoided</span>
              <span className="text-[#86efac] font-bold">
                ₹{outageStats.inrSaved.toLocaleString()} · {outageStats.co2SavedKg} kg
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOutageSetbackOn((v) => !v)}
            className={`w-full py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
              outageSetbackOn
                ? 'bg-[#22c55e] text-[#0b1612] border-[#86efac]'
                : 'bg-black/30 text-[#fbbf24] border-[#f59e0b]/60'
            }`}
          >
            {outageSetbackOn
              ? `24°C AC + Sweep ON (-${outageStats.loadReductionPct}% load)`
              : 'Enable 24°C AC Setback + Sweep'}
          </button>
        </div>
      )}

      {/* Left-Side Collapsible Live Spot & Pledge Pulse Panel */}
      <div className="absolute left-4 bottom-24 z-20">
        {pulseDockOpen ? (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setPulseDockOpen(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0e1f19]/92 border border-white/20 text-[10px] font-semibold text-[#f3efe0] hover:text-[#facc15] cursor-pointer"
            >
              <X className="w-3 h-3" /> Close Pulse
            </button>
            <LivePulsePanel
              compact
              buildingCodes={buildingCodes}
              defaultBuildingCode={selectedMetrics?.building.code || buildingCodes[0]}
              onPulse={handleIncomingPulse}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setPulseDockOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0e1f19]/92 border border-[#22c55e]/50 text-[11px] font-bold text-[#86efac] hover:border-[#facc15] shadow-lg cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse text-[#22c55e]" />
            Live Pulse
          </button>
        )}
      </div>

      {/* Compact Selected Building Inspector Drawer */}
      {selectedMetrics && (
        <div className="absolute top-16 right-4 z-20 w-72 max-w-[calc(100vw-32px)] rounded-xl bg-[#0e1f19]/95 border border-[#facc15]/45 p-4 text-[#f3efe0] shadow-xl">
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/15">
            <div>
              <div className="text-[11px] font-medium text-[#facc15]">
                {selectedMetrics.building.code} · {selectedMetrics.building.floors} Floors
                {selectedMetrics.building.isConcept ? ' · Concept' : ''}
              </div>
              <h2 className="text-sm font-bold text-white leading-snug mt-0.5">
                {selectedMetrics.building.name}
              </h2>
              {healthMap[selectedMetrics.building.id] && (
                <div className="text-[10px] font-mono-tabular text-[#86efac] mt-0.5 uppercase">
                  Tree Health: {healthMap[selectedMetrics.building.id].score}% · {healthMap[selectedMetrics.building.id].state}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close building details"
              className="p-1 text-[#9db0a5] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#c7d6ce]">Electricity ({latestMonth})</span>
              <span className="font-mono-tabular font-semibold text-white">
                {selectedMetrics.elec.toLocaleString()} kWh{' '}
                {selectedMetrics.elecDeltaPct !== undefined && (
                  <span className={selectedMetrics.elecDeltaPct > 2 ? 'text-[#fca5a5]' : selectedMetrics.elecDeltaPct < -2 ? 'text-[#86efac]' : 'text-[#9db0a5]'}>
                    ({selectedMetrics.elecDeltaPct > 0 ? '+' : ''}{selectedMetrics.elecDeltaPct}%)
                  </span>
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#c7d6ce]">Energy intensity</span>
              <span className="font-mono-tabular text-[#fcd34d]">
                {selectedMetrics.elecIntensity.toFixed(2)} kWh/m²
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#c7d6ce]">Water</span>
              <span className="font-mono-tabular font-semibold text-white">
                {selectedMetrics.water.toLocaleString()} kL{' '}
                {selectedMetrics.waterDeltaPct !== undefined && (
                  <span className={selectedMetrics.waterDeltaPct > 2 ? 'text-[#fca5a5]' : selectedMetrics.waterDeltaPct < -2 ? 'text-[#86efac]' : 'text-[#9db0a5]'}>
                    ({selectedMetrics.waterDeltaPct > 0 ? '+' : ''}{selectedMetrics.waterDeltaPct}%)
                  </span>
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#c7d6ce]">Waste</span>
              <span className="font-mono-tabular font-semibold text-white">
                {selectedMetrics.waste.toLocaleString()} kg{' '}
                {selectedMetrics.wasteDeltaPct !== undefined && (
                  <span className={selectedMetrics.wasteDeltaPct > 2 ? 'text-[#fca5a5]' : selectedMetrics.wasteDeltaPct < -2 ? 'text-[#86efac]' : 'text-[#9db0a5]'}>
                    ({selectedMetrics.wasteDeltaPct > 0 ? '+' : ''}{selectedMetrics.wasteDeltaPct}%)
                  </span>
                )}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-white/10">
              <span className="text-[#c7d6ce]">Status</span>
              <span
                className={`font-semibold capitalize ${
                  selectedMetrics.healthStatus === 'alert'
                    ? 'text-[#fca5a5]'
                    : selectedMetrics.healthStatus === 'watch'
                      ? 'text-[#fcd34d]'
                      : 'text-[#86efac]'
                }`}
              >
                {selectedMetrics.hasAnomaly
                  ? `Anomaly (${selectedMetrics.anomalySeverity})`
                  : selectedMetrics.healthStatus}
              </span>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setIsFullscreen(false);
                setSelectedBuildingId(selectedMetrics.building.id);
                navigateToModule('buildings');
              }}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1b4d3a] text-[#facc15] text-[11px] font-semibold hover:bg-[#226048] cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              Audit Block
            </button>
            {selectedMetrics.hasAnomaly ? (
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  navigateToModule('anomalies');
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#991b1b] text-white text-[11px] font-semibold hover:bg-[#7f1d1d] cursor-pointer"
              >
                <AlertTriangle className="w-3 h-3" />
                Investigate
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  navigateToModule('impact_studio');
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-white/10 text-white text-[11px] font-semibold hover:bg-white/20 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Simulate
              </button>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className="absolute left-1/2 bottom-4 z-20 -translate-x-1/2 transition-transform duration-200 flex flex-col items-center"
        style={{ maxWidth: 'min(940px, 94vw)' }}
      >
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0e1f19]/92 border border-b-0 border-white/20 text-[11px] font-semibold text-[#f3efe0] hover:text-[#facc15] cursor-pointer"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {hudOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {hudOpen && (
          <div className="w-full rounded-xl bg-[#0e1f19]/94 border border-[#facc15]/30 px-2.5 sm:px-3 py-2 sm:py-2.5 shadow-2xl space-y-2 max-w-[94vw]">
            {/* Row 1: 24-Hour Sun-Path Time Scrubber */}
            <div className="flex flex-wrap items-center gap-2.5 px-1 pb-1.5 border-b border-white/10">
              <button
                type="button"
                onClick={() => setSunPlaying((v) => !v)}
                aria-label={sunPlaying ? 'Pause sun path' : 'Play sun path'}
                className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#e6ad3a] text-[#10201a] hover:bg-[#facc15] cursor-pointer shrink-0"
              >
                {sunPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
              <span className="font-mono-tabular text-[11px] font-bold text-[#facc15] w-[66px] shrink-0">
                {formatHourIst(sunHour)}
              </span>
              <input
                type="range"
                aria-label="Sun path hour of day"
                min={6}
                max={22}
                step={0.25}
                value={sunHour}
                onChange={(e) => {
                  setSunPlaying(false);
                  setSunHour(Number(e.target.value));
                }}
                className="flex-1 min-w-[120px] accent-[#facc15] cursor-pointer h-1.5"
              />
              <div className="flex items-center gap-2 text-[10px] font-mono-tabular text-[#d9e2dc] shrink-0">
                <span className="inline-flex items-center gap-1 text-[#fde68a]">
                  <Sun className="w-3 h-3" /> {solarNow.solarKw} kW
                </span>
                <span className="text-white/30">|</span>
                <span className="inline-flex items-center gap-1 text-[#7dd3fc]">
                  AC {solarNow.coolingPct}%
                </span>
                {solarNow.isPhantomWindow && (
                  <>
                    <span className="text-white/30">|</span>
                    <span className="text-[#fca5a5] font-bold">8 PM Sweep</span>
                  </>
                )}
              </div>
            </div>

            {/* Row 2: Lenses, Camera Presets, Mood, Flows, Orbit */}
            <div className="flex items-center sm:justify-center gap-2 overflow-x-auto sm:flex-wrap">
              {/* Lens Selector */}
              <div className="flex items-center gap-1 bg-black/25 p-0.5 rounded-lg">
                {lensOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = lens === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLens(opt.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                        active
                          ? opt.id === 'xray'
                            ? 'bg-[#ff2d55] text-white'
                            : 'bg-[#1b4d3a] text-[#facc15]'
                          : 'text-[#d9e2dc] hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Divider */}
              <span className="hidden md:block w-px h-5 bg-white/15" aria-hidden="true" />

              {/* Camera Presets */}
              <div className="flex items-center gap-1 bg-black/25 p-0.5 rounded-lg">
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => flyToPreset(pid)}
                    className="px-2 py-1.5 rounded-md text-[11px] font-medium text-[#d9e2dc] hover:bg-white/10 hover:text-white whitespace-nowrap cursor-pointer"
                  >
                    {CAMERA_PRESETS[pid].label}
                  </button>
                ))}
              </div>

              {/* Divider */}
              <span className="hidden md:block w-px h-5 bg-white/15" aria-hidden="true" />

              {/* Lighting Mood Quick Jumps */}
              <div className="flex items-center gap-1 bg-black/25 p-0.5 rounded-lg">
                {(
                  [
                    { id: 'day', icon: Sun, label: 'Day', hour: 13.0 },
                    { id: 'sunset', icon: Sunset, label: 'Sunset', hour: 17.75 },
                    { id: 'night', icon: Moon, label: 'Night', hour: 20.5 },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSunPlaying(false);
                        setSunHour(m.hour);
                        setLighting(m.id);
                      }}
                      aria-label={m.label}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium cursor-pointer ${
                        lighting === m.id ? 'bg-[#e6ad3a] text-[#10201a] font-bold' : 'text-[#d9e2dc] hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>

              {/* Flows Toggle */}
              <button
                type="button"
                onClick={() => setShowFlows((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  showFlows
                    ? 'bg-[#145b68]/80 border-[#7dd3fc]/50 text-[#e0f2fe]'
                    : 'bg-black/25 border-white/15 text-[#9db0a5]'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                Flows
              </button>

              {/* Auto-Orbit Toggle */}
              <button
                type="button"
                onClick={() => setAutoOrbit((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  autoOrbit
                    ? 'bg-[#e6ad3a] border-[#e6ad3a] text-[#10201a]'
                    : 'bg-black/25 border-white/15 text-[#d9e2dc]'
                }`}
              >
                {autoOrbit ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                Orbit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
