import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** Mola sem quique: arranca e para devagar, igual em qualquer taxa de quadros. */
function spring(settle: number) {
  const omega = 2 / settle;
  let speed = 0;
  return (from: number, to: number, dt: number) => {
    const x = omega * dt;
    const fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const gap = from - to;
    const push = (speed + omega * gap) * dt;
    speed = (speed - omega * push) * fade;
    return to + (gap + push) * fade;
  };
}
const ENTER = 1.8; // segundos que cada peça leva para surgir

/** Peças acetinadas em volta do título. Quanto mais perto da câmera, mais andam com a rolagem. */
export function mountShapes(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.className = "size-full";
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.z = 14;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.03);
  scene.environment = environment.texture;
  const key = new THREE.DirectionalLight("#ffffff", 2.2);
  key.position.set(-4, 6, 8);
  scene.add(key);

  const glass = (color: string) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.7,
      clearcoatRoughness: 0.28,
    });
  const lilac = glass("#a48fff");
  const violet = glass("#5b3df5");
  const paper = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, emissive: "#ffffff", emissiveIntensity: 0.32 });
  const print = new THREE.MeshStandardMaterial({ color: "#d3ccfa", roughness: 0.9, emissive: "#d3ccfa", emissiveIntensity: 0.2 });
  const marker = new THREE.MeshStandardMaterial({ color: "#ffe45c", roughness: 0.9, emissive: "#ffe45c", emissiveIntensity: 0.2 });
  const ring = new THREE.TorusGeometry(1.3, 0.27, 48, 160);
  const slab = new RoundedBoxGeometry(1.7, 2.25, 0.07, 6, 0.034);
  const bar = new RoundedBoxGeometry(1, 0.075, 0.016, 3, 0.007);
  const ball = new THREE.SphereGeometry(0.42, 48, 32);

  // x como fração da meia largura visível, para as peças ficarem nas margens em qualquer tela
  const pieces: [THREE.BufferGeometry, THREE.Material, number, number, number, number][] = [
    [ring, lilac, 0.82, 2.35, 0, 0.55],
    [slab, paper, -0.8, 1.7, 1, 0.3],
    [slab, paper, 0.88, -1.5, 3, -0.3],
    [ball, violet, 0.62, 0.2, 2, 0],
    [ball, lilac, -0.94, -1.5, 1.5, 0],
  ];
  const meshes = pieces.map(([geometry, material, fx, y, z, tilt]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.set(tilt, tilt * 1.4, tilt * 0.6);
    // as folhas levam linhas de texto e uma delas marcada, como no produto
    if (geometry === slab)
      [1.2, 1.05, 1.2, 0.8, 1.15, 0.7].forEach((width, row) => {
        const line = new THREE.Mesh(bar, row === 2 ? marker : print);
        line.scale.set(width, row === 2 ? 2.2 : 1, 1);
        line.position.set((width - 1.2) / 2, 0.75 - row * 0.29, 0.034);
        mesh.add(line);
      });
    scene.add(mesh);
    return { mesh, fx, y, z, tilt };
  });

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const aim = { x: 0, y: 0 };
  if (!still) renderer.domElement.animate?.({ opacity: [0, 1] }, { duration: 1400, easing: "ease-out" });
  const depth = () => window.scrollY / window.innerHeight;
  const view = { x: 0, y: 0, scroll: still ? 0 : depth() };
  const follow = { x: spring(1.1), y: spring(1.1), scroll: spring(0.55) };
  const onMove = (e: PointerEvent) => {
    aim.x = (e.clientX / window.innerWidth) * 2 - 1;
    aim.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!still) window.addEventListener("pointermove", onMove, { passive: true });

  const timer = new THREE.Timer();
  timer.connect(document);
  function frame() {
    timer.update();
    const t = still ? 0 : timer.getElapsed();
    const dt = Math.min(timer.getDelta(), 0.05);
    if (!still && dt) {
      view.x = follow.x(view.x, aim.x, dt);
      view.y = follow.y(view.y, aim.y, dt);
      view.scroll = follow.scroll(view.scroll, depth(), dt);
    }
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    meshes.forEach(({ mesh, fx, y, z, tilt }, i) => {
      const near = (z + 4) / 4; // 1 no plano do título, 1,75 na frente
      const half = tan * (camera.position.z - z) * camera.aspect;
      const left = still ? 0 : (1 - THREE.MathUtils.clamp((t - i * 0.14) / ENTER, 0, 1)) ** 4;
      mesh.position.set(
        fx * half - view.x * near * 0.32,
        y + view.y * near * 0.2 + view.scroll * near * 1.7 - left * 1.1 + Math.sin(t * 0.32 + i * 1.7) * 0.09,
        z,
      );
      mesh.scale.setScalar(1 - left * 0.25);
      // balança em torno da pose escolhida em vez de girar sem parar
      mesh.rotation.x = tilt + view.scroll * 0.35 + view.y * 0.08 + Math.sin(t * 0.23 + i) * 0.05;
      mesh.rotation.y = tilt * 1.4 + view.scroll * 0.3 + view.x * 0.12 + Math.sin(t * 0.19 + i * 2) * 0.12;
    });
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    frame();
  });
  resize.observe(host);
  // fora da tela, nada é desenhado
  const visible = new IntersectionObserver(([entry]) =>
    renderer.setAnimationLoop(entry.isIntersecting && !still ? frame : null),
  );
  visible.observe(host);

  return () => {
    resize.disconnect();
    visible.disconnect();
    window.removeEventListener("pointermove", onMove);
    renderer.setAnimationLoop(null);
    timer.dispose();
    [ring, slab, bar, ball, paper, print, marker, lilac, violet, environment, pmrem].forEach((x) => x.dispose());
    room.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
