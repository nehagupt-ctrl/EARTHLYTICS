import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Compass,
  ExternalLink,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CAMPUS_ASSETS } from '../data/assets';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { computeLevel } from '../lib/ecoState';
import { computeAllBuildingHealth, type BuildingHealthResult, type TreeBloomState } from '../lib/livingCampus';
import { soundEngine } from '../lib/sound';
import { EcoMascotSVG } from './PixelArt';
import { EarthPopupCheckGrid, EarthPopupFocusBox, EarthPopupFrame } from './EarthPopupFrame';
import type { CampusBuilding, GuideNPC } from '../types/earthlytics';

const WORLD_W = 1600;
const WORLD_H = 900;
const ECOMIND_POS = { x: 800, y: 478 };

interface InteractTarget {
  type: 'building' | 'npc' | 'ecomind';
  id: string;
  label: string;
  x: number;
  y: number;
}

export function CampusExplorer() {
  const {
    buildings,
    guides,
    logs,
    interventions,
    tasks,
    anomalies,
    roleMode,
    ecoProgress,
    setActivePage,
    navigateToModule,
    setSelectedBuildingId,
    markBuildingVisited,
    user,
    openEcoHub,
    showToast,
  } = useEarthlytics();
  const { t } = useTranslation();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const moveInputRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const zoomTargetRef = useRef<number>(1.0);
  const interactCallbackRef = useRef<() => void>(() => {});

  const [nearby, setNearby] = useState<InteractTarget | null>(null);
  const [activeNpc, setActiveNpc] = useState<GuideNPC | null>(null);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [playerCoords, setPlayerCoords] = useState<{ x: number; y: number }>({ x: 800, y: 735 });
  const [zoomPct, setZoomPct] = useState(100);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const [visitInfo, setVisitInfo] = useState<{ count: number; isReturning: boolean }>({
    count: 1,
    isReturning: false,
  });

  useEffect(() => {
    let nextCount = 1;
    try {
      const prev = Number(window.localStorage.getItem('earthlytics_explorer_visits') || '0');
      nextCount = Number.isFinite(prev) && prev >= 0 ? prev + 1 : 1;
      window.localStorage.setItem('earthlytics_explorer_visits', String(nextCount));
    } catch {
      nextCount = 1;
    }
    setVisitInfo({ count: nextCount, isReturning: nextCount > 1 });
    soundEngine.playChime(nextCount > 1 ? 659 : 587);

    const timer = window.setTimeout(() => setWelcomeOpen(false), 7500);
    return () => window.clearTimeout(timer);
  }, []);

  const healthMap = computeAllBuildingHealth(buildings, logs, anomalies, interventions, tasks);

  // Latest refs for Phaser scene access without tearing down engine
  const stateRef = useRef({
    buildings,
    guides,
    anomalies,
    healthMap: {} as Record<string, BuildingHealthResult>,
    roleMode,
    outfitColor: ecoProgress.avatar.outfitColor,
    skinTone: ecoProgress.avatar.skinTone,
  });
  stateRef.current = {
    buildings,
    guides,
    anomalies,
    healthMap,
    roleMode,
    outfitColor: ecoProgress.avatar.outfitColor,
    skinTone: ecoProgress.avatar.skinTone,
  };

  const triggerTarget = (target: InteractTarget) => {
    soundEngine.playChime(650);
    if (target.type === 'building') {
      markBuildingVisited(target.id);
      setSelectedBuildingId(target.id);
    } else if (target.type === 'npc') {
      const npc = stateRef.current.guides.find((g) => g.id === target.id);
      if (npc) setActiveNpc(npc);
    } else if (target.type === 'ecomind') {
      navigateToModule('ecomind');
    }
  };

  interactCallbackRef.current = () => {
    if (nearby) triggerTarget(nearby);
  };

  const handleTeleport = (x: number, y: number) => {
    const scene = gameRef.current?.scene.getScene('ABBSMapScene') as
      | (Phaser.Scene & { teleportPlayer?: (tx: number, ty: number) => void })
      | undefined;
    if (scene?.teleportPlayer) {
      scene.teleportPlayer(x, y);
    }
    setAtlasOpen(false);
    soundEngine.playChime(720);
  };

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    class ABBSMapScene extends Phaser.Scene {
      private player!: Phaser.GameObjects.Container;
      private playerShadow!: Phaser.GameObjects.Ellipse;
      private pennant!: Phaser.GameObjects.Rectangle;
      private targetPoint: { x: number; y: number } | null = null;
      private keys!: Record<string, Phaser.Input.Keyboard.Key>;
      private npcContainers: Array<{
        npc: GuideNPC;
        cont: Phaser.GameObjects.Container;
        helloBubble: Phaser.GameObjects.Text;
        baseX: number;
        baseY: number;
        prevX: number;
        phase: number;
        lastSayIndex: number;
      }> = [];
      private students: Array<{ sprite: Phaser.GameObjects.Container; y: number; minX: number; maxX: number; speed: number; dir: number }> = [];
      private butterflies: Array<{ gfx: Phaser.GameObjects.Rectangle; bx: number; by: number; phase: number }> = [];
      private clouds: Phaser.GameObjects.Ellipse[] = [];
      private badgeTexts: Array<{
        bId: string;
        shortName: string;
        nameTxt: Phaser.GameObjects.Text;
        txt: Phaser.GameObjects.Text;
        alertDot: Phaser.GameObjects.Container;
        treeCrown: Phaser.GameObjects.Rectangle;
        treeHighlight: Phaser.GameObjects.Rectangle;
        treeBlossoms: Phaser.GameObjects.Rectangle[];
        lastTreeState: TreeBloomState | null;
      }> = [];
      private lastCoordPush = 0;

      constructor() {
        super('ABBSMapScene');
      }

      preload() {
        this.load.image('abbs_map', CAMPUS_ASSETS.campusMap);
      }

      create() {
        this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
        this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);

        // Background 16:9 aerial ABBS Bengaluru pixel map
        const mapImg = this.add.image(0, 0, 'abbs_map').setOrigin(0, 0);
        mapImg.setDisplaySize(WORLD_W, WORLD_H);
        mapImg.setInteractive();

        // Click-to-walk on empty ground
        mapImg.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          this.targetPoint = {
            x: Phaser.Math.Clamp(pointer.worldX, 36, WORLD_W - 36),
            y: Phaser.Math.Clamp(pointer.worldY, 44, WORLD_H - 64),
          };
        });

        // Draw 3 Proposed Sustainability Concept Kiosks on green lawns with dashed borders
        this.drawConceptKiosk(440, 618, 'ENK', 0x1e3a8a, 0xfacc15, 'PV Canopy');
        this.drawConceptKiosk(1095, 618, 'WTK', 0x145b68, 0x38bdf8, 'RWH Tank');
        this.drawConceptKiosk(1205, 618, 'WSK', 0x1b4d3a, 0x22c55e, '4-Bin Hub');

        // Draw EcoMind AI Terminal Kiosk on central courtyard walkway below Ratnam Theatre
        const ecoTerminal = this.add.container(ECOMIND_POS.x, ECOMIND_POS.y);
        const termShadow = this.add.ellipse(0, 14, 34, 12, 0x10201a, 0.35);
        const termBase = this.add.rectangle(0, 2, 26, 26, 0x10201a).setStrokeStyle(2, 0xfacc15);
        const termScreen = this.add.rectangle(0, -2, 18, 12, 0x145b68);
        const termGlow = this.add.rectangle(0, -2, 10, 4, 0x86efac);
        const termLabel = this.add
          .text(0, -26, 'EcoMind AI', {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '10px',
            color: '#facc15',
            backgroundColor: '#10201a',
            padding: { x: 4, y: 2 },
          })
          .setOrigin(0.5);
        ecoTerminal.add([termShadow, termBase, termScreen, termGlow, termLabel]);
        ecoTerminal.setSize(40, 40).setInteractive({ useHandCursor: true });
        ecoTerminal.on('pointerdown', () =>
          triggerTarget({ type: 'ecomind', id: 'ecomind', label: 'EcoMind AI Terminal', x: ECOMIND_POS.x, y: ECOMIND_POS.y })
        );
        this.tweens.add({ targets: termGlow, alpha: 0.35, duration: 900, yoyo: true, repeat: -1 });

        // Animated royal-blue & yellow pennant on Admin Wing flagpole
        this.add.rectangle(800, 524, 3, 28, 0x334155);
        this.pennant = this.add.rectangle(808, 514, 16, 8, 0x1e3a8a).setStrokeStyle(1, 0xfacc15);
        this.tweens.add({ targets: this.pennant, scaleX: 0.78, y: 515, duration: 520, yoyo: true, repeat: -1 });

        // Interactive building hit zones + role-aware badges + red "!" anomaly badges
        stateRef.current.buildings.forEach((b) => {
          const hit = this.add.rectangle(b.mapX, b.mapY, b.mapWidth, b.mapHeight, 0xffffff, 0.001);
          hit.setInteractive({ useHandCursor: true });
          hit.on('pointerdown', () =>
            triggerTarget({ type: 'building', id: b.id, label: b.name, x: b.mapX, y: b.mapY })
          );

          // Building name plaque
          const nameTxt = this.add
            .text(b.mapX, b.mapY - b.mapHeight / 2 + 10, b.shortName, {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '10px',
              color: '#ffffff',
              backgroundColor: 'rgba(16,32,26,0.88)',
              padding: { x: 4, y: 2 },
            })
            .setOrigin(0.5);

          // Living pixel tree marker beside building plaque (blooms or wilts with live score)
          const tx = b.mapX - b.mapWidth / 2 + 16;
          const ty = b.mapY - b.mapHeight / 2 + 14;
          this.add.rectangle(tx, ty + 7, 4, 10, 0x5d3a1f).setStrokeStyle(1, 0x10201a);
          const treeCrown = this.add.rectangle(tx, ty - 1, 16, 12, 0x2ea043).setStrokeStyle(1, 0x10201a);
          const treeHighlight = this.add.rectangle(tx - 3, ty - 4, 6, 4, 0x86efac);
          const b1 = this.add.rectangle(tx - 4, ty - 2, 3, 3, 0xf472b6);
          const b2 = this.add.rectangle(tx + 4, ty - 4, 3, 3, 0xfef08a);
          const b3 = this.add.rectangle(tx + 2, ty + 2, 3, 3, 0xf472b6);

          // Role-aware badge
          const roleBadge = this.add
            .text(b.mapX, b.mapY - b.mapHeight / 2 - 8, this.getBadgeLabel(b), {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '9px',
              color: '#10201a',
              backgroundColor: '#facc15',
              padding: { x: 4, y: 1 },
            })
            .setOrigin(0.5);

          // Bouncing red anomaly alert badge
          const alertCont = this.add.container(b.mapX + b.mapWidth / 2 - 14, b.mapY - b.mapHeight / 2 + 6);
          const alertCircle = this.add.circle(0, 0, 10, 0xa63d32).setStrokeStyle(2, 0xffffff);
          const alertBang = this.add
            .text(0, 0, '!', { fontFamily: 'Press Start 2P, monospace', fontSize: '10px', color: '#ffffff' })
            .setOrigin(0.5);
          alertCont.add([alertCircle, alertBang]);
          this.tweens.add({ targets: alertCont, y: alertCont.y - 6, duration: 550, yoyo: true, repeat: -1 });
          alertCont.setVisible(stateRef.current.anomalies.some((a) => a.buildingId === b.id && a.status !== 'resolved'));

          this.badgeTexts.push({
            bId: b.id,
            shortName: b.shortName,
            nameTxt,
            txt: roleBadge,
            alertDot: alertCont,
            treeCrown,
            treeHighlight,
            treeBlossoms: [b1, b2, b3],
            lastTreeState: null,
          });
        });

        // 4 Animated Guide NPCs strolling walkways
        stateRef.current.guides.forEach((npc, idx) => {
          const cont = this.add.container(npc.x, npc.y);
          const sh = this.add.ellipse(0, 12, 20, 8, 0x10201a, 0.35);
          const body = this.add.rectangle(0, 2, 14, 14, Phaser.Display.Color.HexStringToColor(npc.color).color).setStrokeStyle(1, 0x10201a);
          const head = this.add.rectangle(0, -8, 12, 10, 0xe7b98f).setStrokeStyle(1, 0x10201a);
          const hat = this.add.rectangle(0, -14, 14, 4, Phaser.Display.Color.HexStringToColor(npc.accent).color);
          const tag = this.add
            .text(0, -27, npc.name, {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '9px',
              color: '#fef08a',
              backgroundColor: 'rgba(16,32,26,0.9)',
              padding: { x: 3, y: 1 },
            })
            .setOrigin(0.5);
          const helloBubble = this.add
            .text(0, -45, `Hello! I'm ${npc.name}!`, {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '9px',
              color: '#10201a',
              backgroundColor: '#fefce8',
              padding: { x: 5, y: 2 },
            })
            .setOrigin(0.5);
          helloBubble.setStroke('#10201a', 1);
          helloBubble.setAlpha(0);
          cont.add([sh, body, head, hat, tag, helloBubble]);
          cont.setSize(32, 36).setInteractive({ useHandCursor: true });
          cont.on('pointerover', () => {
            this.tweens.add({ targets: cont, y: cont.y - 4, duration: 120, yoyo: true });
          });
          cont.on('pointerdown', () =>
            triggerTarget({ type: 'npc', id: npc.id, label: npc.name, x: cont.x, y: cont.y })
          );
          this.npcContainers.push({
            npc,
            cont,
            helloBubble,
            baseX: npc.x,
            baseY: npc.y,
            prevX: npc.x,
            phase: idx * 1.4,
            lastSayIndex: -1,
          });
        });

        // Ambient strolling pixel students along sandstone walkways
        const walkwayPaths = [
          { y: 740, minX: 250, maxX: 1320, speed: 46, color: 0x2563eb },
          { y: 505, minX: 300, maxX: 670, speed: 34, color: 0xd97706 },
          { y: 505, minX: 930, maxX: 1300, speed: 38, color: 0x9333ea },
          { y: 318, minX: 380, maxX: 1180, speed: 42, color: 0x0f766e },
          { y: 740, minX: 480, maxX: 1160, speed: 52, color: 0xa63d32 },
        ];
        walkwayPaths.forEach((p, idx) => {
          const sx = p.minX + ((idx * 170) % (p.maxX - p.minX));
          const st = this.add.container(sx, p.y);
          st.add([
            this.add.ellipse(0, 9, 14, 5, 0x10201a, 0.28),
            this.add.rectangle(0, 2, 10, 11, p.color).setStrokeStyle(1, 0x10201a),
            this.add.rectangle(0, -6, 9, 8, 0xc8966b).setStrokeStyle(1, 0x10201a),
          ]);
          this.students.push({ sprite: st, y: p.y, minX: p.minX, maxX: p.maxX, speed: p.speed, dir: idx % 2 === 0 ? 1 : -1 });
        });

        // Ambient butterflies
        [
          { x: 740, y: 390, color: 0xfacc15 },
          { x: 460, y: 635, color: 0x7dd3fc },
          { x: 1140, y: 625, color: 0xfde047 },
        ].forEach((bf, i) => {
          const r = this.add.rectangle(bf.x, bf.y, 5, 4, bf.color).setStrokeStyle(1, 0x10201a);
          this.butterflies.push({ gfx: r, bx: bf.x, by: bf.y, phase: i * 2 });
        });

        // Soft drifting cloud shadows
        [
          { x: 240, y: 200, w: 220, h: 90 },
          { x: 960, y: 420, w: 260, h: 110 },
        ].forEach((c) => {
          this.clouds.push(this.add.ellipse(c.x, c.y, c.w, c.h, 0x10201a, 0.08));
        });

        // Player sprite (spawns inside gate at entrance plaza!)
        this.player = this.add.container(800, 735);
        this.playerShadow = this.add.ellipse(0, 12, 22, 9, 0x10201a, 0.4);
        const pOutfit = this.add
          .rectangle(0, 2, 16, 15, Phaser.Display.Color.HexStringToColor(stateRef.current.outfitColor).color)
          .setStrokeStyle(2, 0x10201a);
        const pScarf = this.add.rectangle(0, -3, 12, 4, 0xfacc15);
        const pHead = this.add
          .rectangle(0, -10, 14, 12, Phaser.Display.Color.HexStringToColor(stateRef.current.skinTone).color)
          .setStrokeStyle(2, 0x10201a);
        const pCap = this.add.rectangle(0, -17, 16, 5, 0x1b4d3a).setStrokeStyle(1, 0x10201a);
        const pTag = this.add
          .text(0, -30, 'YOU', {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '9px',
            color: '#10201a',
            backgroundColor: '#facc15',
            padding: { x: 3, y: 1 },
          })
          .setOrigin(0.5);
        this.player.add([this.playerShadow, pOutfit, pScarf, pHead, pCap, pTag]);
        this.player.setDepth(50);

        // Camera follow & zoom
        this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
        this.cameras.main.setZoom(zoomTargetRef.current);

        // Wheel zoom
        this.input.on('wheel', (_p: unknown, _objs: unknown, _dx: number, dy: number) => {
          const next = Phaser.Math.Clamp(zoomTargetRef.current + (dy > 0 ? -0.1 : 0.1), 0.75, 1.85);
          zoomTargetRef.current = next;
          setZoomPct(Math.round(next * 100));
        });

        // Keyboard controls
        this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ENTER') as Record<
          string,
          Phaser.Input.Keyboard.Key
        >;

        this.input.keyboard!.on('keydown-E', () => interactCallbackRef.current());
        this.input.keyboard!.on('keydown-SPACE', () => interactCallbackRef.current());
        this.input.keyboard!.on('keydown-ENTER', () => interactCallbackRef.current());
      }

      private getBadgeLabel(b: CampusBuilding): string {
        if (stateRef.current.roleMode === 'manage') return 'EDIT';
        if (stateRef.current.roleMode === 'monitor') return 'DATA';
        return b.isConcept ? 'NEW' : 'TASK';
      }

      private drawConceptKiosk(
        x: number,
        y: number,
        code: string,
        roofHex: number,
        accentHex: number,
        subLabel: string
      ) {
        const cont = this.add.container(x, y);
        // Dashed emerald border pad
        const pad = this.add.graphics();
        pad.lineStyle(2, 0xfacc15, 0.95);
        pad.strokeRect(-42, -32, 84, 64);
        pad.fillStyle(0x10201a, 0.2);
        pad.fillRect(-42, -32, 84, 64);

        const roof = this.add.rectangle(0, -10, 56, 20, roofHex).setStrokeStyle(2, 0x10201a);
        const trim = this.add.rectangle(0, -20, 58, 4, accentHex);
        const kioskBody = this.add.rectangle(0, 8, 42, 18, 0xf8fafc).setStrokeStyle(2, 0x10201a);
        const mini = this.add.rectangle(0, 8, 22, 6, accentHex);
        const badge = this.add
          .text(0, 24, `${code} · ${subLabel}`, {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '8px',
            color: '#fef08a',
            backgroundColor: '#10201a',
            padding: { x: 3, y: 1 },
          })
          .setOrigin(0.5);
        cont.add([pad, roof, trim, kioskBody, mini, badge]);
      }

      public teleportPlayer(tx: number, ty: number) {
        this.player.setPosition(Phaser.Math.Clamp(tx, 36, WORLD_W - 36), Phaser.Math.Clamp(ty, 44, WORLD_H - 64));
        this.targetPoint = null;
      }

      update(time: number, delta: number) {
        const dt = delta / 1000;
        const speed = 225;

        let vx = moveInputRef.current.dx;
        let vy = moveInputRef.current.dy;
        if (this.keys.A?.isDown || this.keys.LEFT?.isDown) vx -= 1;
        if (this.keys.D?.isDown || this.keys.RIGHT?.isDown) vx += 1;
        if (this.keys.W?.isDown || this.keys.UP?.isDown) vy -= 1;
        if (this.keys.S?.isDown || this.keys.DOWN?.isDown) vy += 1;

        if (vx !== 0 || vy !== 0) {
          this.targetPoint = null;
          const len = Math.hypot(vx, vy);
          this.player.x = Phaser.Math.Clamp(this.player.x + (vx / len) * speed * dt, 36, WORLD_W - 36);
          this.player.y = Phaser.Math.Clamp(this.player.y + (vy / len) * speed * dt, 44, WORLD_H - 64);
          this.player.y += Math.sin(time * 0.02) * 0.35;
        } else if (this.targetPoint) {
          const dx = this.targetPoint.x - this.player.x;
          const dy = this.targetPoint.y - this.player.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 8) {
            this.targetPoint = null;
          } else {
            this.player.x += (dx / dist) * speed * dt;
            this.player.y += (dy / dist) * speed * dt;
          }
        }

        // Smooth camera zoom
        const curZoom = this.cameras.main.zoom;
        if (Math.abs(curZoom - zoomTargetRef.current) > 0.005) {
          this.cameras.main.setZoom(Phaser.Math.Linear(curZoom, zoomTargetRef.current, 0.14));
        }

        // NPC patrol with walking bob & periodic Hello speech prompts
        const helloPhrases = ['Hello!', 'Hi there!', 'Welcome!', 'Say hi!'];
        const activeSpeakerIdx = Math.floor(time / 3600) % Math.max(1, this.npcContainers.length);
        const cycleProgress = (time % 3600) / 3600;
        this.npcContainers.forEach((n, idx) => {
          const nextX = n.baseX + Math.sin(time * 0.001 + n.phase) * n.npc.patrolRadius;
          const isMoving = Math.abs(nextX - n.prevX) > 0.02;
          n.prevX = nextX;
          n.cont.x = nextX;
          n.cont.y = n.baseY + (isMoving ? Math.sin(time * 0.012 + n.phase) * 2.5 : 0);

          if (idx === activeSpeakerIdx) {
            const phraseIdx = Math.floor(time / (3600 * this.npcContainers.length)) % helloPhrases.length;
            if (n.lastSayIndex !== phraseIdx) {
              n.lastSayIndex = phraseIdx;
              n.helloBubble.setText(`${helloPhrases[phraseIdx]} I'm ${n.npc.name}`);
            }
            const alpha = cycleProgress < 0.14 ? cycleProgress / 0.14 : cycleProgress > 0.82 ? (1 - cycleProgress) / 0.18 : 1;
            n.helloBubble.setAlpha(Phaser.Math.Clamp(alpha, 0, 1));
            n.helloBubble.y = -45 - Math.sin(cycleProgress * Math.PI) * 3;
          } else {
            n.helloBubble.setAlpha(0);
          }
        });

        // Ambient students walking
        this.students.forEach((st) => {
          st.sprite.x += st.speed * st.dir * dt;
          if (st.sprite.x > st.maxX) st.dir = -1;
          if (st.sprite.x < st.minX) st.dir = 1;
        });

        // Butterflies
        this.butterflies.forEach((bf) => {
          bf.gfx.x = bf.bx + Math.sin(time * 0.0022 + bf.phase) * 26;
          bf.gfx.y = bf.by + Math.cos(time * 0.0031 + bf.phase) * 14;
        });

        // Drifting cloud shadows
        this.clouds.forEach((cl, i) => {
          cl.x += (12 + i * 6) * dt;
          if (cl.x > WORLD_W + 200) cl.x = -200;
        });

        // Sync role-aware badges, pulsing anomaly visibility & Living Campus tree state
        this.badgeTexts.forEach((item, idx) => {
          const b = stateRef.current.buildings.find((x) => x.id === item.bId);
          if (!b) return;
          const wanted = this.getBadgeLabel(b);
          if (item.txt.text !== wanted) item.txt.setText(wanted);
          const h = stateRef.current.healthMap[b.id];
          if (h) {
            const label = `${item.shortName} · ${h.score}%`;
            if (item.nameTxt.text !== label) item.nameTxt.setText(label);
            if (item.lastTreeState !== h.state) {
              item.lastTreeState = h.state;
              if (h.state === 'blooming') {
                item.treeCrown.setFillStyle(0x22c55e).setScale(1.08, 1.05);
                item.treeHighlight.setFillStyle(0x86efac);
                item.treeBlossoms.forEach((dot) => dot.setVisible(true));
              } else if (h.state === 'healthy') {
                item.treeCrown.setFillStyle(0x2ea043).setScale(1, 1);
                item.treeHighlight.setFillStyle(0x86efac);
                item.treeBlossoms.forEach((dot) => dot.setVisible(false));
              } else if (h.state === 'stressed') {
                item.treeCrown.setFillStyle(0xca8a04).setScale(0.95, 0.88);
                item.treeHighlight.setFillStyle(0xfacc15);
                item.treeBlossoms.forEach((dot) => dot.setVisible(false));
              } else {
                item.treeCrown.setFillStyle(0x7c5329).setScale(0.84, 0.72);
                item.treeHighlight.setFillStyle(0xa17342);
                item.treeBlossoms.forEach((dot) => dot.setVisible(false));
              }
            }
          }
          const hasAnomaly = stateRef.current.anomalies.some((a) => a.buildingId === b.id && a.status !== 'resolved');
          item.alertDot.setVisible(hasAnomaly);
          if (hasAnomaly) {
            const pulse = 1 + Math.sin(time * 0.008 + idx) * 0.16;
            item.alertDot.setScale(pulse);
          } else {
            item.alertDot.setScale(1);
          }
        });

        // Proximity detection (throttled to ~6 Hz)
        if (time - this.lastCoordPush > 160) {
          this.lastCoordPush = time;
          setPlayerCoords({ x: Math.round(this.player.x), y: Math.round(this.player.y) });

          let best: InteractTarget | null = null;
          let bestDist = 115;

          const ecoDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, ECOMIND_POS.x, ECOMIND_POS.y);
          if (ecoDist < 85) {
            best = { type: 'ecomind', id: 'ecomind', label: 'EcoMind AI Terminal', x: ECOMIND_POS.x, y: ECOMIND_POS.y };
            bestDist = ecoDist;
          }

          for (const n of this.npcContainers) {
            const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, n.cont.x, n.cont.y);
            if (d < 70 && d < bestDist) {
              best = { type: 'npc', id: n.npc.id, label: `Talk to ${n.npc.name}`, x: n.cont.x, y: n.cont.y };
              bestDist = d;
            }
          }

          for (const b of stateRef.current.buildings) {
            const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, b.mapX, b.mapY);
            if (d < Math.max(b.mapWidth, b.mapHeight) * 0.6 && d < bestDist + 30) {
              best = { type: 'building', id: b.id, label: b.shortName, x: b.mapX, y: b.mapY };
              bestDist = d;
            }
          }

          setNearby(best);
        }
      }
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: parent.clientWidth || 1280,
      height: parent.clientHeight || 720,
      backgroundColor: '#1b3826',
      pixelArt: true,
      roundPixels: true,
      antialias: false,
      physics: {
        default: 'arcade',
        arcade: { debug: false },
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [ABBSMapScene],
    });

    gameRef.current = game;
    return () => {
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  const levelInfo = computeLevel(ecoProgress.xp);

  const adjustZoom = (delta: number) => {
    const next = Math.max(0.75, Math.min(1.85, zoomTargetRef.current + delta));
    zoomTargetRef.current = next;
    setZoomPct(Math.round(next * 100));
  };

  const setDir = (dx: number, dy: number) => {
    moveInputRef.current = { dx, dy };
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#10201a] select-none">
      {/* Phaser 3 Canvas Mount */}
      <div ref={containerRef} className="w-full h-full pixelated" />

      {/* Top HUD Bar */}
      <div className="fixed top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 bg-[#10201a]/92 border-2 border-[#facc15] px-3 py-1.5 text-white">
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="inline-flex items-center gap-1 font-pixel-ui text-[10px] hover:text-[#facc15] cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" /> {t('explorer.home')}
          </button>
          <span className="text-white/30">|</span>
          <span className="font-pixel-ui text-[10px] text-[#facc15] whitespace-nowrap">
            LV.{levelInfo.level} · {ecoProgress.visitedBuildings.length}/13 {t('explorer.blocksLabel')}
          </span>
          <div className="hidden sm:block w-20 h-2 bg-white/15 border border-white/40 overflow-hidden">
            <div
              className="h-full bg-[#4ade80]"
              style={{ width: `${Math.round((levelInfo.currentXp / levelInfo.nextLevelXp) * 100)}%` }}
            />
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAtlasOpen(true)}
            className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] px-3 py-2 bg-[#1e3a8a] text-white border-2 border-[#facc15] cursor-pointer hover:brightness-110"
          >
            <MapIcon className="w-3.5 h-3.5" /> {t('explorer.atlas')}
          </button>
          <button
            type="button"
            onClick={() => openEcoHub('daily')}
            className="font-pixel-ui text-[10px] px-3 py-2 bg-[#facc15] text-[#10201a] border-2 border-[#10201a] cursor-pointer hover:brightness-105"
          >
            {t('explorer.ecoHub')}
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('overview')}
            className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] px-3 py-2 bg-[#1b4d3a] text-white border-2 border-[#10201a] cursor-pointer hover:bg-[#143b2c]"
          >
            <LayoutDashboard className="w-3.5 h-3.5" /> {t('explorer.dashboard')}
          </button>
        </div>
      </div>

      {/* Role Mode Indicator Chip */}
      <div className="fixed top-16 left-3 z-20 font-pixel-ui text-[9px] px-2.5 py-1 bg-[#10201a]/88 text-[#86efac] border border-[#86efac]/60 pointer-events-none">
        {t('explorer.modeChip', { mode: roleMode.toUpperCase() })}
      </div>

      {/* Welcome Back / Campus Entry Banner */}
      {welcomeOpen && (
        <div className="fixed top-20 inset-x-0 z-30 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-[520px]">
            <EarthPopupFrame
              inline
              kicker={visitInfo.isReturning ? t('explorer.visitN', { count: visitInfo.count }) : t('explorer.firstVisit')}
              title={
                visitInfo.isReturning
                  ? t('explorer.welcomeBack', { name: user?.displayName ? `, ${user.displayName.split(' ')[0]}` : '' })
                  : t('explorer.welcomeFirst', { name: user?.displayName ? `, ${user.displayName.split(' ')[0]}` : '' })
              }
              subtitle={t('explorer.welcomeSub', { mode: roleMode.toUpperCase() })}
              icon={<EcoMascotSVG size={28} className="pixelated" />}
              onClose={() => setWelcomeOpen(false)}
              closeLabel={t('explorer.dismissWelcome')}
              maxWidthClass="max-w-[520px]"
              bodyClassName="p-4 sm:p-5 space-y-3"
              footer={
                <>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#1b4d3a]">
                    LV.{levelInfo.level} · {ecoProgress.visitedBuildings.length}/13 {t('explorer.blocksLabel')} · {ecoProgress.orbsFound.length}/5 orbs
                  </span>
                  <button
                    type="button"
                    onClick={() => setWelcomeOpen(false)}
                    className="font-pixel-ui text-[10px] px-3.5 py-1.5 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-[#facc15] border border-[#10201a] cursor-pointer"
                  >
                    {t('explorer.letsExplore')}
                  </button>
                </>
              }
            >
              <EarthPopupCheckGrid
                items={[
                  t('explorer.tipWalk'),
                  t('explorer.tipInteract'),
                  t('explorer.tipAtlas'),
                  t('explorer.tipGuides'),
                ]}
              />
            </EarthPopupFrame>
          </div>
        </div>
      )}

      {/* Interact Prompt Bubble */}
      {nearby && !activeNpc && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => triggerTarget(nearby)}
            className="inline-flex items-center gap-2 font-pixel-ui text-xs px-4 py-2.5 bg-[#facc15] text-[#10201a] border-2 border-[#10201a] pixel-box cursor-pointer hover:scale-105 transition-transform"
          >
            {nearby.type === 'ecomind' && <Bot className="w-4 h-4" />}
            <span>{t('explorer.openTarget', { label: nearby.label })}</span>
          </button>
        </div>
      )}

      {/* Zoom Controls */}
      <div className="fixed bottom-4 right-4 z-20 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => adjustZoom(0.15)}
          aria-label={t('explorer.zoomIn')}
          className="p-2 bg-[#10201a]/92 text-white border-2 border-[#facc15] cursor-pointer hover:bg-[#1b4d3a]"
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="text-center font-mono-tabular text-[10px] font-bold bg-[#10201a]/92 text-[#facc15] px-1 py-0.5 border border-[#facc15]">
          {zoomPct}%
        </div>
        <button
          type="button"
          onClick={() => adjustZoom(-0.15)}
          aria-label={t('explorer.zoomOut')}
          className="p-2 bg-[#10201a]/92 text-white border-2 border-[#facc15] cursor-pointer hover:bg-[#1b4d3a]"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>

      {/* Virtual Mobile D-Pad */}
      <div className="fixed bottom-4 left-4 z-20 grid grid-cols-3 gap-1 w-28">
        <div />
        <button
          type="button"
          onPointerDown={() => setDir(0, -1)}
          onPointerUp={() => setDir(0, 0)}
          onPointerLeave={() => setDir(0, 0)}
          aria-label={t('explorer.moveUp')}
          className="p-2 bg-[#10201a]/88 text-white border border-[#facc15] flex items-center justify-center active:bg-[#facc15] active:text-[#10201a]"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => setDir(-1, 0)}
          onPointerUp={() => setDir(0, 0)}
          onPointerLeave={() => setDir(0, 0)}
          aria-label={t('explorer.moveLeft')}
          className="p-2 bg-[#10201a]/88 text-white border border-[#facc15] flex items-center justify-center active:bg-[#facc15] active:text-[#10201a]"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onPointerDown={() => setDir(0, 1)}
          onPointerUp={() => setDir(0, 0)}
          onPointerLeave={() => setDir(0, 0)}
          aria-label={t('explorer.moveDown')}
          className="p-2 bg-[#10201a]/88 text-white border border-[#facc15] flex items-center justify-center active:bg-[#facc15] active:text-[#10201a]"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onPointerDown={() => setDir(1, 0)}
          onPointerUp={() => setDir(0, 0)}
          onPointerLeave={() => setDir(0, 0)}
          aria-label={t('explorer.moveRight')}
          className="p-2 bg-[#10201a]/88 text-white border border-[#facc15] flex items-center justify-center active:bg-[#facc15] active:text-[#10201a]"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* NPC Pixel Speech Bubble Dialogue */}
      {activeNpc && (
        <div className="fixed bottom-6 inset-x-0 z-30 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-lg">
            <EarthPopupFrame
              inline
              kicker={t('explorer.guideKicker')}
              title={activeNpc.name}
              subtitle={activeNpc.title}
              icon={<Compass className="w-5 h-5" />}
              onClose={() => setActiveNpc(null)}
              closeLabel={t('explorer.closeDialogue')}
              maxWidthClass="max-w-lg"
              bodyClassName="p-5 space-y-3"
              footer={
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeNpc.buildingId;
                      setActiveNpc(null);
                      setSelectedBuildingId(target);
                    }}
                    className="font-pixel-ui text-[10px] px-3.5 py-2 rounded-lg bg-[#1b4d3a] text-[#facc15] border border-[#10201a] cursor-pointer"
                  >
                    {t('explorer.inspectStation')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNpc(null);
                      showToast(t('explorer.thanksChat', { name: activeNpc.name }));
                    }}
                    className="font-pixel-ui text-[10px] px-3.5 py-2 rounded-lg bg-[#f4faf3] text-[#1e2f26] border border-[#9db4a4] hover:border-[#1b4d3a] cursor-pointer"
                  >
                    {t('explorer.gotIt')}
                  </button>
                </>
              }
            >
              <p className="text-[14px] text-[#1e2f26] leading-relaxed">{activeNpc.greeting}</p>
              <EarthPopupFocusBox label={t('explorer.quickTip')}>{activeNpc.tips[0]}</EarthPopupFocusBox>
            </EarthPopupFrame>
          </div>
        </div>
      )}

      {/* Fast-Travel Campus Atlas Overlay */}
      {atlasOpen && (
        <EarthPopupFrame
          kicker={t('explorer.atlasKicker')}
          title={t('explorer.atlasTitle')}
          subtitle={t('explorer.atlasSub')}
          icon={<Compass className="w-5 h-5" />}
          onClose={() => setAtlasOpen(false)}
          closeLabel={t('explorer.closeAtlas')}
          maxWidthClass="max-w-5xl"
          bodyClassName="p-4 sm:p-5 space-y-3"
          headerActions={
            <a
              href={CAMPUS_ASSETS.turiya360Url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#1e3a8a] text-white border border-[#facc15] whitespace-nowrap"
            >
              {t('explorer.realTour')} <ExternalLink className="w-3 h-3" />
            </a>
          }
          footer={
            <>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#273830]">
                <span><strong className="text-[#8f6a1e]">{t('explorer.pinYellow')}</strong> {t('explorer.pinYellowDesc')}</span>
                <span><strong className="text-[#1b6b46]">{t('explorer.pinGreen')}</strong> {t('explorer.pinGreenDesc')}</span>
                <span><strong className="text-[#0c4a6e]">{t('explorer.dotBlue')}</strong> {t('explorer.dotBlueDesc')}</span>
                <span><strong className="text-rose-700">{t('explorer.dotRed')}</strong> {t('explorer.dotRedDesc')}</span>
              </div>
              <span className="text-xs text-[#4b5f54]">{t('explorer.atlasFooterHint')}</span>
            </>
          }
        >
          <div className="relative w-full aspect-video rounded-lg border-2 border-[#1b4d3a] overflow-hidden bg-[#1b3826] shadow-inner">
            <img
              src={CAMPUS_ASSETS.campusMap}
              alt="ABBS Bengaluru Campus Atlas Map"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover pixelated"
            />
            {/* Building Pins */}
            {buildings.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handleTeleport(b.mapX, b.mapY + b.mapHeight / 2 + 12)}
                style={{ left: `${(b.mapX / WORLD_W) * 100}%`, top: `${(b.mapY / WORLD_H) * 100}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 font-pixel-ui text-[9px] px-1.5 py-0.5 border border-[#10201a] cursor-pointer hover:scale-110 transition-transform ${
                  b.isConcept ? 'bg-[#86efac] text-[#10201a]' : 'bg-[#facc15] text-[#10201a]'
                }`}
              >
                {b.code}
              </button>
            ))}
            {/* NPC Pins */}
            {guides.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => handleTeleport(g.x, g.y + 18)}
                style={{ left: `${(g.x / WORLD_W) * 100}%`, top: `${(g.y / WORLD_H) * 100}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#38bdf8] border-2 border-[#10201a] cursor-pointer"
                title={`Teleport to guide ${g.name}`}
              />
            ))}
            {/* Live Player Dot */}
            <div
              style={{ left: `${(playerCoords.x / WORLD_W) * 100}%`, top: `${(playerCoords.y / WORLD_H) * 100}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-rose-500 border-2 border-white shadow-[0_0_8px_#fff] pointer-events-none"
              title="Your current location"
            />
          </div>
        </EarthPopupFrame>
      )}
    </div>
  );
}
