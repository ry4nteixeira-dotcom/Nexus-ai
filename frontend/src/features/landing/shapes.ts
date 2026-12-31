import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** Objetos translúcidos em volta do título. Quanto mais perto da câmera, mais andam com a rolagem. */
export function mountShapes(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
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
      roughness: 0.16,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      iridescence: 1,
      iridescenceIOR: 1.6,
    });
  const lilac = glass("#b9a8ff");
  const violet = glass("#5b3df5");
  const sky = glass("#6f9dff");
  const paper = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
  const print = new THREE.MeshStandardMaterial({ color: "#a79cf0", roughness: 0.8 });
  const marker = new THREE.MeshStandardMaterial({ color: "#ffd21f", roughness: 0.6 });
  const ring = new THREE.TorusGeometry(1.25, 0.4, 48, 120);
  const slab = new RoundedBoxGeometry(1.7, 2.25, 0.16, 6, 0.08);
  const cube = new RoundedBoxGeometry(1, 1, 1, 6, 0.2);
  const bar = new RoundedBoxGeometry(1, 0.09, 0.05, 3, 0.024);
  const ball = new THREE.SphereGeometry(0.42, 48, 32);

  // x como fração da meia largura visível, para as peças ficarem nas margens em qualquer tela
  const pieces: [THREE.BufferGeometry, THREE.Material, number, number, number, number][] = [
    [ring, lilac, 0.82, 2.35, 0, 0.55],
    [slab, paper, -0.8, 1.7, 1, 0.3],
    [cube, sky, -0.98, -1.6, 2.5, -0.6],
    [slab, paper, 0.88, -1.5, 3, -0.3],
    [ball, violet, 0.62, 0.2, 2, 0],
    [ball, lilac, -0.66, 3.2, -2, 0],
  ];
  const meshes = pieces.map(([geometry, material, fx, y, z, tilt]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.set(tilt, tilt * 1.4, tilt * 0.6);
    // as folhas levam linhas de texto e uma delas marcada, como no produto
    if (geometry === slab)
      [1.2, 1.05, 1.2, 0.8, 1.15, 0.7].forEach((width, row) => {
        const line = new THREE.Mesh(bar, row === 2 ? marker : print);
        line.scale.set(width, row === 2 ? 2.2 : 1, 1);
        line.position.set((width - 1.2) / 2, 0.75 - row * 0.29, 0.09);
        mesh.add(line);
      });
    scene.add(mesh);
    return { mesh, fx, y, z, tilt };
  });

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const aim = { x: 0, y: 0 };
  const view = { x: 0, y: 0, scroll: 0 };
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
    const pull = 1 - Math.exp(-5 * Math.min(timer.getDelta(), 0.05));
    view.x += (aim.x - view.x) * pull;
    view.y += (aim.y - view.y) * pull;
    view.scroll += ((still ? 0 : window.scrollY / window.innerHeight) - view.scroll) * pull;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    meshes.forEach(({ mesh, fx, y, z, tilt }, i) => {
      const near = (z + 4) / 4; // 0,5 no fundo, 1,75 na frente
      const half = tan * (camera.position.z - z) * camera.aspect;
      mesh.position.set(
        fx * half - view.x * near * 0.9,
        y + view.y * near * 0.6 + view.scroll * near * 5 + Math.sin(t * 0.5 + i) * 0.12,
        z,
      );
      mesh.rotation.x = tilt + view.scroll * 1.6 + view.y * 0.25;
      mesh.rotation.y = tilt * 1.4 + t * 0.12 + view.scroll * 1.1 + view.x * 0.35;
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
    [ring, slab, bar, cube, ball, paper, print, marker, lilac, violet, sky, environment, pmrem].forEach((x) => x.dispose());
    room.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
