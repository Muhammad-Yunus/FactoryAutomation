import {
  Bot,
  Home,
  LayoutGrid,
  LogOut,
  RotateCcw,
  Scan,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  FactoryOverviewData,
  RobotStationData,
  StationStatus,
  UserProfile,
} from '../types/factory';
import { DevicesSummaryCard } from './DevicesSummaryCard';

interface FactoryViewport3DProps {
  overview: FactoryOverviewData;
  stations: RobotStationData[];
  selectedZone: string | null;
  statusFilter: StationStatus | 'all';
  activeRailTab: 'home' | 'grid' | 'robots';
  user: UserProfile;
  socketConnected: boolean;
  onSelectRailTab: (tab: 'home' | 'grid' | 'robots') => void;
  onStatusFilterChange: (status: StationStatus | 'all') => void;
  onOpenConsole: () => void;
  onClearZone: () => void;
  onLogout: () => void;
}

interface StationVisualRig {
  stationCode: string;
  waist: THREE.Group;
  lowerArm: THREE.Group;
  forearm: THREE.Group;
  wrist: THREE.Group;
  padBorderMat: THREE.LineBasicMaterial;
  padGlowMat: THREE.MeshBasicMaterial;
  plaqueMat: THREE.MeshBasicMaterial;
  armMat: THREE.MeshStandardMaterial;
  jointMat: THREE.MeshStandardMaterial;
  alertLight: THREE.PointLight | null;
  headAnchor: THREE.Object3D;
  phaseOffset: number;
}

interface ProjectedBadge {
  stationCode: string;
  x: number;
  y: number;
  visible: boolean;
}

const _projVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function createSatinRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const grain = 195 + Math.floor(Math.random() * 34);
    img.data[i] = grain;
    img.data[i + 1] = grain;
    img.data[i + 2] = grain;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createFloorGridTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0a1615';
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal industrial floor grain
  ctx.fillStyle = 'rgba(28, 62, 56, 0.08)';
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  // Fine sub-grid
  ctx.strokeStyle = 'rgba(84, 152, 138, 0.14)';
  ctx.lineWidth = 1;
  const subStep = 64;
  for (let i = 0; i <= size; i += subStep) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Primary cell grid
  ctx.strokeStyle = 'rgba(104, 178, 162, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = maxAniso;
  return tex;
}

function createPadGlowTexture(isAlert: boolean, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isAlert ? 'rgba(20, 14, 10, 0.92)' : 'rgba(11, 23, 20, 0.92)';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 118);
  if (isAlert) {
    grad.addColorStop(0, 'rgba(255, 140, 36, 0.82)');
    grad.addColorStop(0.35, 'rgba(220, 104, 22, 0.45)');
    grad.addColorStop(0.7, 'rgba(118, 46, 10, 0.16)');
    grad.addColorStop(1, 'rgba(16, 14, 12, 0.0)');
  } else {
    grad.addColorStop(0, 'rgba(98, 236, 62, 0.64)');
    grad.addColorStop(0.38, 'rgba(56, 184, 52, 0.34)');
    grad.addColorStop(0.72, 'rgba(24, 92, 46, 0.14)');
    grad.addColorStop(1, 'rgba(10, 22, 18, 0.0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle recessed inner hairline frame matching reference slate pad
  ctx.strokeStyle = isAlert ? 'rgba(242, 134, 44, 0.65)' : 'rgba(98, 226, 56, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createPlaqueTexture(text: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 280, 64);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 140, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTaperedBoomGeometry(length: number, rBottom: number, rTop: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rBottom, Math.PI, Math.PI * 2, false);
  shape.lineTo(rTop, length);
  shape.absarc(0, length, rTop, 0, Math.PI, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.12);
  return geo;
}

export function FactoryViewport3D({
  overview,
  stations,
  selectedZone,
  statusFilter,
  activeRailTab,
  user,
  socketConnected,
  onSelectRailTab,
  onStatusFilterChange,
  onOpenConsole,
  onClearZone,
  onLogout,
}: FactoryViewport3DProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const stationsRef = useRef<RobotStationData[]>(stations);
  const filterRef = useRef<{ zone: string | null; status: StationStatus | 'all' }>({
    zone: selectedZone,
    status: statusFilter,
  });
  const resetCameraFnRef = useRef<(() => void) | null>(null);
  const rigsRef = useRef<Map<string, StationVisualRig>>(new Map());
  const badgeDomRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const glowTexPairRef = useRef<{
    nominal: THREE.CanvasTexture | null;
    alert: THREE.CanvasTexture | null;
  }>({ nominal: null, alert: null });

  const [selectedStationCode, setSelectedStationCode] = useState<string | null>(null);
  const [badgePositions, setBadgePositions] = useState<Record<string, ProjectedBadge>>({});

  useEffect(() => {
    stationsRef.current = stations;
    for (const st of stations) {
      const rig = rigsRef.current.get(st.stationCode);
      if (!rig) continue;
      const isAlert = st.status !== 'working';
      const matchesZone = !selectedZone || st.zoneCode === selectedZone;
      const matchesStatus = statusFilter === 'all' || st.status === statusFilter;
      const dimmed = !(matchesZone && matchesStatus);

      rig.armMat.color.setHex(isAlert ? 0xe87b22 : 0x9ac6be);
      rig.armMat.emissive.setHex(isAlert ? 0x5c2104 : 0x0d211d);
      rig.armMat.opacity = dimmed ? 0.28 : 1;
      rig.armMat.transparent = dimmed;

      rig.jointMat.color.setHex(isAlert ? 0x52240b : 0x1e2e2f);
      rig.jointMat.opacity = dimmed ? 0.3 : 1;
      rig.jointMat.transparent = dimmed;

      rig.padBorderMat.color.setHex(isAlert ? 0xf28426 : 0x62eb34);
      rig.plaqueMat.color.setHex(isAlert ? 0xee8a34 : 0x8af068);
      rig.plaqueMat.opacity = dimmed ? 0.35 : 0.95;
      if (glowTexPairRef.current.alert && glowTexPairRef.current.nominal) {
        rig.padGlowMat.map = isAlert
          ? glowTexPairRef.current.alert
          : glowTexPairRef.current.nominal;
        rig.padGlowMat.needsUpdate = true;
      }
      rig.padGlowMat.opacity = dimmed ? 0.25 : 0.96;
      if (rig.alertLight) {
        rig.alertLight.intensity = isAlert && !dimmed ? 2.8 : 0;
      }
    }
  }, [stations, selectedZone, statusFilter]);

  useEffect(() => {
    filterRef.current = { zone: selectedZone, status: statusFilter };
  }, [selectedZone, statusFilter]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 620;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1615);
    scene.fog = new THREE.FogExp2(0x0a1615, 0.0085);

    // Orthographic Isometric Camera aligned identically to reference production layout
    const frustumSize = 14.2;
    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      0.5,
      140,
    );

    const INITIAL_CAM_POS = new THREE.Vector3(24, 18.8, 24);
    const INITIAL_TARGET = new THREE.Vector3(-0.35, 0.35, 0.05);
    camera.position.copy(INITIAL_CAM_POS);
    camera.lookAt(INITIAL_TARGET);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(INITIAL_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minZoom = 0.65;
    controls.maxZoom = 2.2;
    controls.minPolarAngle = Math.PI / 8;
    controls.maxPolarAngle = Math.PI / 2.35;
    controls.update();

    resetCameraFnRef.current = () => {
      camera.position.copy(INITIAL_CAM_POS);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.target.copy(INITIAL_TARGET);
      controls.update();
    };

    // Three-point Teal-Mint Studio Lighting matching reference atmosphere
    const hemiLight = new THREE.HemisphereLight(0xccebe4, 0x0b1917, 1.18);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf6fbf9, 2.3);
    keyLight.position.set(12, 26, 15);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -15;
      keyLight.shadow.camera.right = 15;
      keyLight.shadow.camera.top = 15;
      keyLight.shadow.camera.bottom = -15;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x78d9c4, 1.05);
    rimLight.position.set(-18, 12, -12);
    scene.add(rimLight);

    const bounceLight = new THREE.DirectionalLight(0x46b878, 0.45);
    bounceLight.position.set(0, -6, 12);
    scene.add(bounceLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(obj: T): T => {
      disposables.push(obj);
      return obj;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const satinRoughTex = track(createSatinRoughnessTexture());

    // Factory Grid Floor
    const floorTex = track(createFloorGridTexture(maxAniso));
    const floorGeo = track(new THREE.PlaneGeometry(88, 88));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.86,
        metalness: 0.14,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // Translucent emerald bay strips running cleanly behind/under each robot line
    const laneMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x173c30,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    const laneGeo = track(new THREE.PlaneGeometry(3.3, 11.4));
    for (const lx of [-3.7, 0.0, 3.7]) {
      const lane = new THREE.Mesh(laneGeo, laneMat);
      lane.rotation.x = -Math.PI / 2;
      lane.position.set(lx + 0.35, 0.009, 0.0);
      scene.add(lane);
    }

    // Shared Celadon-Steel Industrial Materials (brighter cool grey-teal matching reference machinery)
    const lightMachineryMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x99acad,
        roughnessMap: satinRoughTex,
        metalness: 0.34,
        roughness: 0.48,
      }),
    );
    const midSteelMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x5c6e71,
        roughnessMap: satinRoughTex,
        metalness: 0.56,
        roughness: 0.42,
      }),
    );
    const darkFrameMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x223033,
        metalness: 0.62,
        roughness: 0.46,
      }),
    );

    // Pad glow textures & raised slate plinth
    const nominalGlowTex = track(createPadGlowTexture(false, maxAniso));
    const alertGlowTex = track(createPadGlowTexture(true, maxAniso));
    glowTexPairRef.current = { nominal: nominalGlowTex, alert: alertGlowTex };

    const padSlabGeo = track(new THREE.BoxGeometry(2.68, 0.055, 2.68));
    const padSlabMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x101c1a,
        metalness: 0.4,
        roughness: 0.65,
      }),
    );
    const padPlaneGeo = track(new THREE.PlaneGeometry(2.58, 2.58));
    const padBorderGeo = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.66, 0.04, 2.66)));
    const plaqueGeo = track(new THREE.PlaneGeometry(1.75, 0.4));

    const basePlateGeo = track(new THREE.CylinderGeometry(0.5, 0.56, 0.16, 24));
    const pedestalGeo = track(new THREE.CylinderGeometry(0.38, 0.45, 0.32, 24));
    const waistGeo = track(new THREE.CylinderGeometry(0.32, 0.36, 0.36, 20));
    const rearCounterGeo = track(new THREE.BoxGeometry(0.46, 0.32, 0.42));
    const shoulderDrumGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.52, 20));
    const lowerBoomGeo = track(createTaperedBoomGeometry(1.05, 0.2, 0.14));
    const pistonGeo = track(new THREE.CylinderGeometry(0.055, 0.065, 0.68, 12));
    const elbowDrumGeo = track(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 20));
    const forearmConeGeo = track(new THREE.CylinderGeometry(0.1, 0.17, 0.94, 18));
    const wristBallGeo = track(new THREE.SphereGeometry(0.12, 16, 16));
    const nozzleGeo = track(new THREE.CylinderGeometry(0.045, 0.09, 0.28, 14));

    // Detailed Conveyor + Multi-Bay Gantry Builder (matching back-left & front-left assembly lines)
    const buildDetailedConveyorLine = (
      x: number,
      z: number,
      length: number,
      rotY: number,
      portalCount: number,
    ) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;

      // Main bed & side rails
      const bedGeo = track(new THREE.BoxGeometry(length, 0.14, 0.96));
      const bed = new THREE.Mesh(bedGeo, darkFrameMat);
      bed.position.y = 0.52;
      bed.castShadow = !isSoftwareGl;
      bed.receiveShadow = !isSoftwareGl;
      grp.add(bed);

      const railGeo = track(new THREE.BoxGeometry(length, 0.12, 0.08));
      const r1 = new THREE.Mesh(railGeo, lightMachineryMat);
      r1.position.set(0, 0.64, 0.46);
      grp.add(r1);
      const r2 = new THREE.Mesh(railGeo, lightMachineryMat);
      r2.position.set(0, 0.64, -0.46);
      grp.add(r2);

      // Roller bars along conveyor
      const rollerGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8));
      const rollerCount = Math.floor(length / 0.45);
      for (let i = 0; i < rollerCount; i++) {
        const rx = -length / 2 + 0.35 + i * 0.45;
        const roller = new THREE.Mesh(rollerGeo, midSteelMat);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(rx, 0.61, 0);
        grp.add(roller);
      }

      // Support legs
      const legGeo = track(new THREE.BoxGeometry(0.1, 0.52, 0.88));
      const legCount = Math.max(3, portalCount + 1);
      for (let i = 0; i < legCount; i++) {
        const lx = -length / 2 + 0.35 + (i * (length - 0.7)) / (legCount - 1);
        const leg = new THREE.Mesh(legGeo, darkFrameMat);
        leg.position.set(lx, 0.26, 0);
        grp.add(leg);
      }

      // Vertical Gantry Portals + Top Cable Trays + Side Control Cabinets
      const postGeo = track(new THREE.BoxGeometry(0.1, 1.48, 0.1));
      const topBeamGeo = track(new THREE.BoxGeometry(0.16, 0.12, 1.18));
      const sideCabinetGeo = track(new THREE.BoxGeometry(0.65, 0.95, 0.38));

      for (let i = 0; i < portalCount; i++) {
        const px = -length / 2 + 0.7 + (i * (length - 1.4)) / Math.max(1, portalCount - 1);
        const pA = new THREE.Mesh(postGeo, lightMachineryMat);
        pA.position.set(px, 0.74, 0.52);
        pA.castShadow = !isSoftwareGl;
        grp.add(pA);

        const pB = new THREE.Mesh(postGeo, lightMachineryMat);
        pB.position.set(px, 0.74, -0.52);
        pB.castShadow = !isSoftwareGl;
        grp.add(pB);

        const top = new THREE.Mesh(topBeamGeo, lightMachineryMat);
        top.position.set(px, 1.48, 0);
        grp.add(top);

        if (i % 2 === 0) {
          const cab = new THREE.Mesh(sideCabinetGeo, midSteelMat);
          cab.position.set(px, 0.5, -0.72);
          cab.castShadow = !isSoftwareGl;
          grp.add(cab);
        }
      }

      // Overhead longitudinal rail spine
      const spineGeo = track(new THREE.BoxGeometry(length - 0.6, 0.1, 0.28));
      const spine = new THREE.Mesh(spineGeo, midSteelMat);
      spine.position.set(0, 1.54, 0);
      grp.add(spine);

      scene.add(grp);
    };

    // Large CNC / Curing Oven / Press Enclosures matching right & front-left units in reference
    const buildLargeCncEnclosure = (x: number, z: number, rotY = 0) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;

      const mainGeo = track(new THREE.BoxGeometry(2.3, 1.75, 2.75));
      const main = new THREE.Mesh(mainGeo, lightMachineryMat);
      main.position.y = 0.875;
      main.castShadow = !isSoftwareGl;
      main.receiveShadow = !isSoftwareGl;
      grp.add(main);

      const hoodGeo = track(new THREE.BoxGeometry(1.9, 0.34, 2.2));
      const hood = new THREE.Mesh(hoodGeo, midSteelMat);
      hood.position.set(0, 1.9, 0);
      grp.add(hood);

      const ductGeo = track(new THREE.CylinderGeometry(0.24, 0.3, 0.45, 16));
      const duct = new THREE.Mesh(ductGeo, darkFrameMat);
      duct.position.set(0.2, 2.22, -0.35);
      grp.add(duct);

      const doorGeo = track(new THREE.BoxGeometry(0.08, 1.28, 1.1));
      const door = new THREE.Mesh(doorGeo, darkFrameMat);
      door.position.set(-1.16, 0.78, 0.45);
      grp.add(door);

      const frontWindowGeo = track(new THREE.BoxGeometry(1.3, 0.72, 0.08));
      const frontWindow = new THREE.Mesh(frontWindowGeo, darkFrameMat);
      frontWindow.position.set(0.1, 1.02, 1.38);
      grp.add(frontWindow);

      const ventGeo = track(new THREE.BoxGeometry(0.08, 0.9, 0.65));
      const vent = new THREE.Mesh(ventGeo, darkFrameMat);
      vent.position.set(-1.16, 0.92, -0.72);
      grp.add(vent);

      scene.add(grp);
    };

    const buildFrontStampingUnit = (x: number, z: number) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);

      const baseGeo = track(new THREE.BoxGeometry(2.6, 1.12, 1.55));
      const base = new THREE.Mesh(baseGeo, lightMachineryMat);
      base.position.y = 0.56;
      base.castShadow = !isSoftwareGl;
      base.receiveShadow = !isSoftwareGl;
      grp.add(base);

      const towerGeo = track(new THREE.BoxGeometry(1.1, 1.75, 1.2));
      const tower = new THREE.Mesh(towerGeo, midSteelMat);
      tower.position.set(-0.45, 0.875, 0);
      tower.castShadow = !isSoftwareGl;
      grp.add(tower);

      const drumGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.55, 18));
      const d1 = new THREE.Mesh(drumGeo, darkFrameMat);
      d1.position.set(0.45, 1.38, -0.32);
      grp.add(d1);
      const d2 = new THREE.Mesh(drumGeo, darkFrameMat);
      d2.position.set(0.45, 1.38, 0.32);
      grp.add(d2);

      scene.add(grp);
    };

    // Place surrounding automated machinery aligned to reference layout
    buildDetailedConveyorLine(-5.95, 0.0, 10.8, Math.PI / 2, 5); // Back-left multi-bay transfer gantry
    buildDetailedConveyorLine(-1.85, 0.3, 9.6, Math.PI / 2, 3); // Mid-left inner feeder conveyor
    buildDetailedConveyorLine(1.85, 0.4, 9.2, Math.PI / 2, 3); // Mid-right inner feeder conveyor
    buildLargeCncEnclosure(2.05, -5.95, Math.PI / 2); // Right-side curing/CNC chamber between T-8R and T-4F
    buildFrontStampingUnit(3.55, 5.95); // Bottom-left stamping/feeder unit

    // 3x3 Isometric Grid Coordinates matching the 9 Robot Pads in reference image:
    // Line 1 (x=-3.7) -> Line 2 (x=0.0) -> Line 3 (x=+3.7)
    // Slot 1 (z=+3.7, left/front) -> Slot 2 (z=0.0, mid) -> Slot 3 (z=-3.7, up-right)
    const lineXOffsets = [-3.7, 0.0, 3.7];
    const slotZOffsets = [3.7, 0.0, -3.7];

    const newRigs = new Map<string, StationVisualRig>();
    const clickableMeshes: THREE.Object3D[] = [];

    for (const station of stationsRef.current) {
      const x = lineXOffsets[station.lineIndex - 1] ?? 0;
      const z = slotZOffsets[station.slotIndex - 1] ?? 0;
      const isAlert = station.status !== 'working';

      const cellGroup = new THREE.Group();
      cellGroup.position.set(x, 0, z);
      scene.add(cellGroup);

      // Raised Dark Slate Plinth Slab
      const padSlab = new THREE.Mesh(padSlabGeo, padSlabMat);
      padSlab.position.y = 0.027;
      padSlab.receiveShadow = !isSoftwareGl;
      cellGroup.add(padSlab);

      // Glowing Volumetric Radial Pool on Pad
      const padGlowMat = track(
        new THREE.MeshBasicMaterial({
          map: isAlert ? alertGlowTex : nominalGlowTex,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        }),
      );
      const padFill = new THREE.Mesh(padPlaneGeo, padGlowMat);
      padFill.rotation.x = -Math.PI / 2;
      padFill.position.y = 0.058;
      cellGroup.add(padFill);

      const padBorderMat = track(
        new THREE.LineBasicMaterial({
          color: isAlert ? 0xf28426 : 0x62eb34,
        }),
      );
      const padBorder = new THREE.LineSegments(padBorderGeo, padBorderMat);
      padBorder.position.y = 0.042;
      cellGroup.add(padBorder);

      // Ground Plaque Label (`Line/ 1 R/ 01`) flush along front-right edge
      const plaqueTex = track(createPlaqueTexture(station.lineLabel, maxAniso));
      const plaqueMat = track(
        new THREE.MeshBasicMaterial({
          map: plaqueTex,
          color: isAlert ? 0xee8a34 : 0x8af068,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        }),
      );
      const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
      plaqueMesh.rotation.x = -Math.PI / 2;
      plaqueMesh.position.set(1.58, 0.025, 0.2);
      plaqueMesh.rotation.z = Math.PI / 2;
      cellGroup.add(plaqueMesh);

      // Warm point light for alert/warning stations (Z-8X)
      let alertLight: THREE.PointLight | null = null;
      if (station.stationCode === 'Z-8X' || isAlert) {
        alertLight = new THREE.PointLight(0xff8420, isAlert ? 2.8 : 0, 5.8, 1.7);
        alertLight.position.set(0, 1.35, 0);
        cellGroup.add(alertLight);
      }

      // Robot Satin-Celadon Lacquer / Burnt-Amber PBR Materials
      const armMat = track(
        new THREE.MeshPhysicalMaterial({
          color: isAlert ? 0xe87b22 : 0x9ac6be,
          emissive: isAlert ? 0x5c2104 : 0x0d211d,
          roughnessMap: satinRoughTex,
          metalness: 0.28,
          roughness: 0.36,
          clearcoat: 0.25,
          clearcoatRoughness: 0.32,
        }),
      );
      const jointMat = track(
        new THREE.MeshStandardMaterial({
          color: isAlert ? 0x52240b : 0x1e2e2f,
          metalness: 0.78,
          roughness: 0.3,
        }),
      );

      // Sculpted Multi-Part 6-Axis Industrial Robot Arm
      const basePlate = new THREE.Mesh(basePlateGeo, jointMat);
      basePlate.position.y = 0.08;
      basePlate.receiveShadow = !isSoftwareGl;
      cellGroup.add(basePlate);

      const pedestal = new THREE.Mesh(pedestalGeo, jointMat);
      pedestal.position.y = 0.28;
      pedestal.castShadow = !isSoftwareGl;
      pedestal.userData.stationCode = station.stationCode;
      cellGroup.add(pedestal);
      clickableMeshes.push(pedestal);

      const waist = new THREE.Group();
      waist.position.y = 0.44;
      cellGroup.add(waist);

      const waistMesh = new THREE.Mesh(waistGeo, armMat);
      waistMesh.position.y = 0.18;
      waistMesh.castShadow = !isSoftwareGl;
      waistMesh.userData.stationCode = station.stationCode;
      waist.add(waistMesh);
      clickableMeshes.push(waistMesh);

      const counterweight = new THREE.Mesh(rearCounterGeo, jointMat);
      counterweight.position.set(0, 0.28, -0.22);
      waist.add(counterweight);

      const shoulderDrum = new THREE.Mesh(shoulderDrumGeo, jointMat);
      shoulderDrum.rotation.z = Math.PI / 2;
      shoulderDrum.position.y = 0.42;
      waist.add(shoulderDrum);

      const lowerArm = new THREE.Group();
      lowerArm.position.y = 0.42;
      lowerArm.rotation.x = -0.34;
      waist.add(lowerArm);

      const lowerBoomMesh = new THREE.Mesh(lowerBoomGeo, armMat);
      lowerBoomMesh.castShadow = !isSoftwareGl;
      lowerBoomMesh.userData.stationCode = station.stationCode;
      lowerArm.add(lowerBoomMesh);
      clickableMeshes.push(lowerBoomMesh);

      const sidePiston = new THREE.Mesh(pistonGeo, jointMat);
      sidePiston.position.set(0.18, 0.46, -0.14);
      sidePiston.rotation.x = 0.12;
      lowerArm.add(sidePiston);

      const elbowDrum = new THREE.Mesh(elbowDrumGeo, jointMat);
      elbowDrum.rotation.z = Math.PI / 2;
      elbowDrum.position.y = 1.05;
      lowerArm.add(elbowDrum);

      const forearm = new THREE.Group();
      forearm.position.y = 1.05;
      forearm.rotation.x = 1.15;
      lowerArm.add(forearm);

      const forearmMesh = new THREE.Mesh(forearmConeGeo, armMat);
      forearmMesh.position.y = 0.46;
      forearmMesh.castShadow = !isSoftwareGl;
      forearmMesh.userData.stationCode = station.stationCode;
      forearm.add(forearmMesh);
      clickableMeshes.push(forearmMesh);

      const wrist = new THREE.Group();
      wrist.position.y = 0.94;
      forearm.add(wrist);

      const wristBall = new THREE.Mesh(wristBallGeo, jointMat);
      wrist.add(wristBall);

      const nozzle = new THREE.Mesh(nozzleGeo, jointMat);
      nozzle.position.y = 0.16;
      wrist.add(nozzle);

      // Anchor point offset cleanly above upper-left shoulder for floating HTML badge
      const headAnchor = new THREE.Object3D();
      headAnchor.position.set(-0.55, 2.25, -0.35);
      cellGroup.add(headAnchor);

      newRigs.set(station.stationCode, {
        stationCode: station.stationCode,
        waist,
        lowerArm,
        forearm,
        wrist,
        padBorderMat,
        padGlowMat,
        plaqueMat,
        armMat,
        jointMat,
        alertLight,
        headAnchor,
        phaseOffset: station.lineIndex * 1.3 + station.slotIndex * 0.9,
      });
    }

    rigsRef.current = newRigs;

    // Click Raycaster for selecting robot arms directly in 3D
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const code = hits[0].object.userData.stationCode as string | undefined;
        if (code) setSelectedStationCode(code);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const syncBadges = () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 620;
      const next: Record<string, ProjectedBadge> = {};
      for (const [code, rig] of rigsRef.current.entries()) {
        rig.headAnchor.getWorldPosition(_projVec);
        _projVec.project(camera);
        const visible = _projVec.z < 1 && _projVec.z > -1;
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;

        const domBtn = badgeDomRefs.current.get(code);
        if (domBtn) {
          domBtn.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
          domBtn.style.opacity = visible ? '1' : '0';
        }
        next[code] = { stationCode: code, x: sx, y: sy, visible };
      }
      return next;
    };

    setBadgePositions(syncBadges());

    let frameId = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        for (const st of stationsRef.current) {
          const rig = rigsRef.current.get(st.stationCode);
          if (!rig) continue;

          if (st.efficiency === 0 && st.status === 'working') {
            rig.waist.rotation.y = 0;
            rig.lowerArm.rotation.x = -0.34;
            rig.forearm.rotation.x = 1.15;
            rig.wrist.rotation.y = 0;
          } else if (st.status === 'working') {
            const speed = 0.65 + (st.efficiency / 100) * 0.85;
            const t = elapsed * speed + rig.phaseOffset;
            rig.waist.rotation.y = Math.sin(t * 0.65) * 0.5;
            rig.lowerArm.rotation.x = -0.32 + Math.sin(t * 1.05) * 0.14;
            rig.forearm.rotation.x = 1.15 + Math.cos(t * 1.05) * 0.18;
            rig.wrist.rotation.y = t * 0.8;
          } else {
            rig.waist.rotation.y = -0.4;
            rig.lowerArm.rotation.x = -0.22;
            rig.forearm.rotation.x = 0.84 + Math.sin(elapsed * 2.2) * 0.02;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
      syncBadges();

      if (!prefersReducedMotion) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }
    }

    if (prefersReducedMotion) {
      controls.update();
      renderer.render(scene, camera);
      syncBadges();
    } else {
      tick();
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 620;
      const newAspect = w / h;
      camera.left = (-frustumSize * newAspect) / 2;
      camera.right = (frustumSize * newAspect) / 2;
      camera.top = frustumSize / 2;
      camera.bottom = -frustumSize / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
      syncBadges();
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      envTexture.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const inspectedStation = stations.find((s) => s.stationCode === selectedStationCode) ?? null;

  return (
    <div className="relative h-full min-h-[540px] w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#081012] shadow-2xl">
      {/* Three.js Isolated Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* World-to-Screen Projected Floating Robot Badges */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {stations.map((st) => {
          const isAlert = st.status !== 'working';
          const matchesZone = !selectedZone || st.zoneCode === selectedZone;
          const matchesStatus = statusFilter === 'all' || st.status === statusFilter;
          const dimmed = !(matchesZone && matchesStatus);
          const pos = badgePositions[st.stationCode];
          const ringRadius = 11.5;
          const circumference = 2 * Math.PI * ringRadius;
          const strokeDashoffset = circumference * (1 - st.efficiency / 100);

          return (
            <button
              key={st.stationCode}
              ref={(el) => {
                if (el) badgeDomRefs.current.set(st.stationCode, el);
                else badgeDomRefs.current.delete(st.stationCode);
              }}
              type="button"
              onClick={() => setSelectedStationCode(st.stationCode)}
              style={
                pos
                  ? {
                      transform: `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -50%)`,
                      opacity: pos.visible ? (dimmed ? 0.35 : 1) : 0,
                    }
                  : { opacity: 0 }
              }
              className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-2 rounded-md border px-2 py-1 shadow-lg transition-colors ${
                selectedStationCode === st.stationCode
                  ? 'border-white/50 bg-[#1a2528]/95'
                  : 'border-white/[0.12] bg-[#1a2224]/88 hover:border-white/25'
              }`}
            >
              <span
                className={`h-2 w-1.5 rounded-[1px] ${
                  isAlert ? 'bg-[#e07b24]' : 'bg-[#63e029]'
                }`}
              />
              <span className="font-mono-tabular whitespace-nowrap text-[11px] font-medium text-zinc-100">
                {st.displayName}
              </span>
              <span className="relative flex h-6 w-6 items-center justify-center">
                <svg viewBox="0 0 28 28" className="h-6 w-6 -rotate-90">
                  <circle
                    cx="14"
                    cy="14"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx="14"
                    cy="14"
                    r={ringRadius}
                    fill="none"
                    stroke={isAlert ? '#e07b24' : '#63e029'}
                    strokeWidth="2.2"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="font-mono-tabular absolute text-[8.5px] font-medium text-zinc-200">
                  {st.efficiency}%
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Top-Left Brand Mark */}
      <div className="pointer-events-none absolute left-4 top-4 z-20 flex items-center gap-2.5">
        <svg viewBox="0 0 36 32" className="h-7 w-8" aria-label="Factory Automation Logo">
          <polygon points="2,28 11,4 19,4 19,20 11,20 8,28" fill="#ffffff" />
          <polygon points="19,16 27,4 34,4 25,28 19,28" fill="#63e029" />
        </svg>
      </div>

      {/* Top-Right Compact Live Status & Active Filter Chip */}
      <div className="absolute right-4 top-4 z-20 flex flex-wrap items-center justify-end gap-2">
        {(selectedZone || statusFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              onClearZone();
              onStatusFilterChange('all');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[#63e029]/40 bg-[#15221b]/95 px-2.5 py-1 text-[11px] font-medium text-[#8ef759] hover:bg-[#1a2b22]"
          >
            <span>
              Filter: {selectedZone ?? ''} {statusFilter !== 'all' ? statusFilter.replace('_', ' ') : ''}
            </span>
            <X className="h-3 w-3" />
          </button>
        )}

        <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#131a1c]/90 px-2.5 py-1 text-[11px] text-zinc-300">
          <span
            className={`h-2 w-2 rounded-full ${
              socketConnected ? 'bg-[#63e029]' : 'bg-amber-500'
            }`}
          />
          <span>{socketConnected ? 'Socket.IO Live' : 'Reconnecting'}</span>
        </div>
      </div>

      {/* Awaiting External Ingest Banner (auto-hides once real telemetry arrives) */}
      {overview.totalDevices === 0 && stations.every((s) => s.efficiency === 0) && (
        <div className="absolute left-1/2 top-4 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={onOpenConsole}
            className="flex items-center gap-2 rounded-lg border border-[#63e029]/45 bg-[#122019]/95 px-3.5 py-1.5 text-[11.5px] font-medium text-[#98fa66] shadow-lg transition-colors hover:bg-[#182c22]"
          >
            <span>Awaiting external telemetry ingest · Open Console for API Key</span>
          </button>
        </div>
      )}

      {/* Left Vertical Navigation Rail */}
      <nav
        aria-label="Viewport Tools"
        className="absolute left-3.5 top-16 z-20 flex flex-col items-center gap-2.5"
      >
        <button
          type="button"
          onClick={() => {
            resetCameraFnRef.current?.();
            setSelectedStationCode(null);
            onSelectRailTab('home');
          }}
          title="Reset View & Clear Filters"
          className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
            activeRailTab === 'home'
              ? 'border-white/60 bg-white/15 text-white'
              : 'border-white/[0.08] bg-[#151d20]/85 text-zinc-400 hover:border-white/25 hover:text-white'
          }`}
        >
          <Home className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onSelectRailTab('grid')}
          title="Production Line Matrix"
          className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
            activeRailTab === 'grid'
              ? 'border-white/60 bg-white/15 text-white'
              : 'border-white/[0.08] bg-[#151d20]/85 text-zinc-400 hover:border-white/25 hover:text-white'
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onSelectRailTab('robots')}
          title="3D Robotic Floor"
          className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
            activeRailTab === 'robots'
              ? 'border-white/80 bg-[#253136] text-white shadow-[0_0_14px_rgba(99,224,41,0.3)]'
              : 'border-white/[0.08] bg-[#151d20]/85 text-zinc-400 hover:border-white/25 hover:text-white'
          }`}
        >
          <Bot className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenConsole}
          title="Ingest API & Telemetry Logs"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#151d20]/85 text-zinc-400 transition-colors hover:border-white/25 hover:text-white"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => resetCameraFnRef.current?.()}
          title="Reset 3D Camera View"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#151d20]/85 text-zinc-400 transition-colors hover:border-white/25 hover:text-white"
        >
          <Scan className="h-4 w-4" />
        </button>

        <div className="my-0.5 h-px w-5 bg-white/10" />

        <button
          type="button"
          onClick={onLogout}
          title={`Signed in as ${user.name} (${user.role}) — Sign Out`}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#151d20]/85 text-zinc-400 transition-colors hover:border-red-400/40 hover:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </nav>

      {/* Station Matrix Drawer when Grid tab is active */}
      {activeRailTab === 'grid' && (
        <div className="absolute left-16 top-16 z-30 w-[calc(100%-5rem)] max-w-md rounded-xl border border-white/10 bg-[#12191b]/95 p-3.5 shadow-2xl">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-white">Production Line Stations</h3>
            <button
              type="button"
              onClick={() => onSelectRailTab('robots')}
              className="text-[11px] text-zinc-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {stations.map((st) => {
              const isAlert = st.status !== 'working';
              return (
                <button
                  key={st.stationCode}
                  type="button"
                  onClick={() => setSelectedStationCode(st.stationCode)}
                  className="rounded-lg border border-white/[0.07] bg-[#192225] p-2 text-left hover:border-white/20"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-[12px] font-semibold text-white">
                      {st.displayName}
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] ${
                        isAlert ? 'text-[#e07b24]' : 'text-[#63e029]'
                      }`}
                    >
                      {st.efficiency}%
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-zinc-400">{st.lineLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Station Telemetry Inspector */}
      {inspectedStation && (
        <div className="absolute right-4 top-14 z-30 w-64 rounded-xl border border-white/10 bg-[#12191b]/95 p-3.5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-sm ${
                  inspectedStation.status === 'working' ? 'bg-[#63e029]' : 'bg-[#e07b24]'
                }`}
              />
              <span className="font-mono-tabular text-[14px] font-semibold text-white">
                {inspectedStation.displayName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStationCode(null)}
              aria-label="Close station inspector"
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 space-y-1.5 text-[11.5px] text-zinc-300">
            <div className="flex justify-between">
              <span className="text-zinc-400">Cell Position</span>
              <span className="font-mono-tabular">{inspectedStation.lineLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Zone</span>
              <span className="font-mono-tabular">{inspectedStation.zoneCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Efficiency</span>
              <span className="font-mono-tabular font-semibold text-white">
                {inspectedStation.efficiency}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Servo Temp</span>
              <span className="font-mono-tabular">{inspectedStation.temperatureC.toFixed(1)} °C</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Cycle Time</span>
              <span className="font-mono-tabular">{inspectedStation.cycleTimeSec.toFixed(1)} s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Status</span>
              <span
                className={
                  inspectedStation.status === 'working' ? 'text-[#63e029]' : 'text-[#e07b24]'
                }
              >
                {inspectedStation.status.replace('_', ' ')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => resetCameraFnRef.current?.()}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#1b2528] py-1.5 text-[11px] text-zinc-200 hover:bg-[#233034]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Camera
          </button>
        </div>
      )}

      {/* Bottom-Right Devices Summary Card */}
      <div className="relative z-20 mt-auto flex justify-end p-3 sm:absolute sm:right-4 sm:bottom-4 sm:mt-0 sm:p-0">
        <DevicesSummaryCard
          overview={overview}
          activeFilter={statusFilter}
          onFilterChange={onStatusFilterChange}
        />
      </div>
    </div>
  );
}
