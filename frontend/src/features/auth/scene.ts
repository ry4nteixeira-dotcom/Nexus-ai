import * as THREE from "three";

/** Folhas de documento flutuando, ligadas entre si: "Knowledge, connected". */
export function mountScene(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.z = 14;

  // uma textura desenhada: folha branca com linhas e um trecho destacado
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 208;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f4f2ff";
  ctx.fillRect(0, 0, 160, 208);
  ctx.fillStyle = "#c9c1f5";
  [30, 52, 74, 118, 140, 162].forEach((y, i) => ctx.fillRect(20, y, i % 3 === 2 ? 74 : 120, 8));
  ctx.fillStyle = "#7c66ee";
  ctx.fillRect(20, 96, 104, 8);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const geometry = new THREE.PlaneGeometry(1.5, 1.95);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
  });

  // posições fixas, à direita do título
  const spots: [number, number, number][] = [
    [-3.2, 2.4, -3],
    [1.0, 3.6, -1],
    [4.4, 2.6, 0.5],
    [2.6, 0.6, -2.5],
    [5.4, -0.6, -0.5],
    [-1.4, 0.8, -5],
  ];
  const group = new THREE.Group();
  const pages = spots.map(([x, y, z], i) => {
    const page = new THREE.Mesh(geometry, material);
    page.position.set(x, y, z);
    page.rotation.set(0.1 * (i % 3), -0.5 + 0.2 * i, 0.12 * (i % 2 ? 1 : -1));
    group.add(page);
    return page;
  });

  const links = [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
    [4, 2],
    [0, 5],
  ];
  const points = new Float32Array(links.length * 6);
  const lines = new THREE.BufferGeometry();
  lines.setAttribute("position", new THREE.BufferAttribute(points, 3));
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x8b7bff,
    transparent: true,
    opacity: 0.55,
  });
  group.add(new THREE.LineSegments(lines, lineMaterial));
  scene.add(group);

  const pointer = { x: 0, y: 0 };
  const move = (event: PointerEvent) => {
    pointer.x = event.clientX / window.innerWidth - 0.5;
    pointer.y = event.clientY / window.innerHeight - 0.5;
  };
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function draw(time: number) {
    const t = still ? 0 : time / 1000;
    pages.forEach((page, i) => (page.position.y = spots[i][1] + Math.sin(t * 0.6 + i) * 0.22));
    links.forEach(([a, b], i) => {
      pages[a].position.toArray(points, i * 6);
      pages[b].position.toArray(points, i * 6 + 3);
    });
    lines.attributes.position.needsUpdate = true;
    group.rotation.y += (pointer.x * 0.25 - group.rotation.y) * 0.04;
    group.rotation.x += (pointer.y * 0.15 - group.rotation.x) * 0.04;
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    renderer.domElement.className = "size-full";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw(0);
  });
  resize.observe(host);

  if (!still) {
    window.addEventListener("pointermove", move);
    renderer.setAnimationLoop(draw); // o navegador já pausa em aba escondida
  }

  return () => {
    resize.disconnect();
    window.removeEventListener("pointermove", move);
    renderer.setAnimationLoop(null);
    geometry.dispose();
    material.dispose();
    texture.dispose();
    lines.dispose();
    lineMaterial.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
