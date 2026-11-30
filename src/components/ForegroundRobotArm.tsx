import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

function createCastArmBoom(length: number, rBottom: number, rTop: number, depth: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rBottom, Math.PI, Math.PI * 2, false);
  shape.lineTo(rTop, length);
  shape.absarc(0, length, rTop, 0, Math.PI, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 4,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function ForegroundRobotArm() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();

    // Full-viewport camera so the arm can never be clipped by a sub-box canvas boundary
    const frustumH = 9.2;
    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(
      (-frustumH * aspect) / 2,
      (frustumH * aspect) / 2,
      frustumH / 2,
      -frustumH / 2,
      0.1,
      40,
    );
    camera.position.set(1.2, 0.9, 10);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.32;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // High-contrast studio lighting for matte-black anodized cast metal + machined rim highlights
    const hemi = new THREE.HemisphereLight(0xd2e4ec, 0x090e10, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf2f7fa, 2.7);
    keyLight.position.set(4.2, 6.5, 5.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9bc4d6, 2.1);
    rimLight.position.set(-5.0, 4.5, -3.5);
    scene.add(rimLight);

    const matteGunmetal = new THREE.MeshPhysicalMaterial({
      color: 0x1a2023,
      metalness: 0.78,
      roughness: 0.34,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });

    const darkHousing = new THREE.MeshPhysicalMaterial({
      color: 0x101416,
      metalness: 0.72,
      roughness: 0.44,
    });

    const machinedTitanium = new THREE.MeshPhysicalMaterial({
      color: 0x4b555b,
      metalness: 0.92,
      roughness: 0.22,
    });

    const brightSteel = new THREE.MeshStandardMaterial({
      color: 0xb7c2c8,
      metalness: 0.96,
      roughness: 0.16,
    });

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const armRoot = new THREE.Group();
    const updateArmAnchor = (w: number, h: number) => {
      const a = w / h;
      const halfW = (frustumH * a) / 2;
      const halfH = frustumH / 2;
      // Anchor base at ~26% from left edge and right below bottom edge so it rises cleanly like reference
      armRoot.position.set(-halfW + halfW * 0.56, -halfH - 0.1, 0);
      armRoot.scale.setScalar(1.08);
    };
    updateArmAnchor(width, height);
    scene.add(armRoot);

    // 1. Massive Pedestal Base Column & Collar
    const baseMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.76, 0.86, 1.05, 36)),
      darkHousing,
    );
    baseMesh.position.y = 0.52;
    armRoot.add(baseMesh);

    const flangeMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.82, 0.82, 0.13, 36)),
      machinedTitanium,
    );
    flangeMesh.position.y = 1.05;
    armRoot.add(flangeMesh);

    // 2. Shoulder Turret & Twin Lateral Servo Drum
    const waistGroup = new THREE.Group();
    waistGroup.position.y = 1.12;
    waistGroup.rotation.y = -0.25;
    armRoot.add(waistGroup);

    const turretBody = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.78, 0.74, 1.04, 36)),
      matteGunmetal,
    );
    turretBody.position.y = 0.5;
    waistGroup.add(turretBody);

    const mainDrum = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.68, 0.68, 1.68, 36)),
      matteGunmetal,
    );
    mainDrum.rotation.z = Math.PI / 2;
    mainDrum.rotation.y = 0.62;
    mainDrum.position.set(-0.08, 0.68, 0.14);
    waistGroup.add(mainDrum);

    const drumBezel = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.48, 0.045, 16, 32)),
      machinedTitanium,
    );
    drumBezel.rotation.y = 0.62 + Math.PI / 2;
    drumBezel.position.set(0.58, 0.68, 0.56);
    waistGroup.add(drumBezel);

    // 3. Sculpted Cast-Metal Lower Boom (angled up-left)
    const lowerArmPivot = new THREE.Group();
    lowerArmPivot.position.set(0.02, 0.82, 0.06);
    lowerArmPivot.rotation.z = 0.56;
    waistGroup.add(lowerArmPivot);

    const lowerBoomGeo = track(createCastArmBoom(2.05, 0.4, 0.3, 0.5));
    const lowerBoomMesh = new THREE.Mesh(lowerBoomGeo, matteGunmetal);
    lowerArmPivot.add(lowerBoomMesh);

    const ribChannel = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.24, 1.32, 0.56)),
      darkHousing,
    );
    ribChannel.position.set(0, 1.02, 0);
    lowerArmPivot.add(ribChannel);

    // 4. Heavy Elbow Drum Joint
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, 2.05, 0);
    elbowPivot.rotation.z = 1.28;
    lowerArmPivot.add(elbowPivot);

    const elbowHousing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.46, 0.46, 0.96, 32)),
      matteGunmetal,
    );
    elbowHousing.rotation.x = Math.PI / 2;
    elbowPivot.add(elbowHousing);

    const elbowCapRing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.29, 0.31, 1.02, 28)),
      machinedTitanium,
    );
    elbowCapRing.rotation.x = Math.PI / 2;
    elbowPivot.add(elbowCapRing);

    const boltGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 1.06, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, brightSteel);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0);
      elbowPivot.add(bolt);
    }

    // 5. Tapered Cylindrical Forearm reaching left
    const forearmMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.21, 0.32, 1.78, 28)),
      matteGunmetal,
    );
    forearmMesh.position.set(0, 0.89, 0);
    elbowPivot.add(forearmMesh);

    const forearmCollar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.28, 0.3, 0.14, 24)),
      machinedTitanium,
    );
    forearmCollar.position.set(0, 0.54, 0);
    elbowPivot.add(forearmCollar);

    // Hydraulic conduit tubes
    const tubeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.26, 0.1, 0.24),
      new THREE.Vector3(0.38, 0.65, 0.28),
      new THREE.Vector3(0.23, 1.4, 0.16),
    ]);
    const tubeMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(tubeCurve, 18, 0.04, 10, false)),
      darkHousing,
    );
    elbowPivot.add(tubeMesh);

    // 6. Wrist & Precision Lattice Parallel Gripper
    const wristPivot = new THREE.Group();
    wristPivot.position.set(0, 1.8, 0);
    wristPivot.rotation.z = 0.24;
    elbowPivot.add(wristPivot);

    const wristDrum = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 24)),
      machinedTitanium,
    );
    wristPivot.add(wristDrum);

    const gripperYoke = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.18, 0.18, 0.68)),
      matteGunmetal,
    );
    gripperYoke.position.set(0, 0.2, 0);
    wristPivot.add(gripperYoke);

    const fingerPlateGeo = track(new THREE.BoxGeometry(0.04, 0.56, 0.12));
    const linkageRodGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 8));
    for (const side of [-1, 1]) {
      const fGroup = new THREE.Group();
      fGroup.position.set(0, 0.26, side * 0.24);
      fGroup.rotation.x = side * -0.16;

      const p1 = new THREE.Mesh(fingerPlateGeo, machinedTitanium);
      p1.position.set(0.06, 0.28, 0);
      fGroup.add(p1);

      const p2 = new THREE.Mesh(fingerPlateGeo, machinedTitanium);
      p2.position.set(-0.06, 0.28, 0);
      fGroup.add(p2);

      const rod = new THREE.Mesh(linkageRodGeo, brightSteel);
      rod.position.set(0, 0.28, side * 0.08);
      rod.rotation.z = 0.22;
      fGroup.add(rod);

      const tip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.14, 0.12, 0.08)),
        brightSteel,
      );
      tip.position.set(0, 0.58, side * -0.02);
      fGroup.add(tip);

      wristPivot.add(fGroup);
    }

    let frameId = 0;
    const clock = new THREE.Clock();

    function renderFrame() {
      renderer.render(scene, camera);
    }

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
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const t = clock.getElapsedTime();
      if (!prefersReducedMotion) {
        waistGroup.rotation.y = -0.25 + Math.sin(t * 0.32) * 0.04;
        elbowPivot.rotation.z = 1.28 + Math.sin(t * 0.45) * 0.025;
        wristPivot.rotation.x = Math.sin(t * 0.65) * 0.045;
      }
      renderFrame();
      if (!prefersReducedMotion) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }
    }

    if (prefersReducedMotion) {
      renderFrame();
    } else {
      tick();
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const newAspect = w / h;
      camera.left = (-frustumH * newAspect) / 2;
      camera.right = (frustumH * newAspect) / 2;
      camera.top = frustumH / 2;
      camera.bottom = -frustumH / 2;
      camera.updateProjectionMatrix();
      updateArmAnchor(w, h);
      renderer.setSize(w, h);
      renderFrame();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      envTexture.dispose();
      matteGunmetal.dispose();
      darkHousing.dispose();
      machinedTitanium.dispose();
      brightSteel.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 hidden select-none xl:block"
    />
  );
}
