import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { spring } from "../../lib/spring";

/**
 * A pergunta enfaixada em contrato: um "?" de verdade, envolto em fitas com o texto do documento.
 * Uma única faixa é amarela: o trecho que responde.
 */
const R = 0.5; // raio do corpo
const ENTER = 1.9; // segundos da chegada
const PATH = [
  [-1.3, 1.25],
  [-1.08, 2.1],
  [-0.1, 2.72],
  [0.98, 2.3],
  [1.3, 1.3],
  [0.82, 0.45],
  [0.14, -0.12],
  [0, -0.95],
].map(([x, y]) => new THREE.Vector3(x, y, 0));
const DOT = new THREE.Vector3(0, -2.35, 0);

/** Acaso com semente: as fitas caem sempre no mesmo lugar. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function tape(text: string, paper: string, ink: string, anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 2048, 256);
  ctx.fillStyle = ink;
  ctx.font = '800 150px "Plus Jakarta Sans Variable", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  // duas vezes por volta: uma delas fica sempre de frente, inteira
  const bars = 200;
  const squeeze = Math.min(1, (1024 - bars - 70) / ctx.measureText(text).width);
  const wide = ctx.measureText(text).width * squeeze;
  for (const middle of [512, 1536]) {
    const start = middle - (wide + bars) / 2;
    ctx.save();
    ctx.translate(start, 136);
    ctx.scale(squeeze, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const x = start + wide + 40 + i * 54;
      ctx.beginPath();
      ctx.moveTo(x + 34, 74);
      ctx.lineTo(x + 64, 74);
      ctx.lineTo(x + 30, 184);
      ctx.lineTo(x, 184);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Grade de pontos entre as duas bordas da fita; `at` diz onde fica cada um. */
function band(at: (turn: number, across: number, out: THREE.Vector3) => void, rising: boolean, from = 0) {
  const LONG = 96;
  const WIDE = 5;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= LONG; i++)
    for (let j = 0; j <= WIDE; j++) {
      at((i / LONG) * Math.PI * 2, j / WIDE - 0.5, p);
      position.push(p.x, p.y, p.z);
      // onde o corpo sobe, a fita vira meia volta: o texto nunca fica de cabeça para baixo
      if (rising) uv.push(from + 1 - i / LONG, j / WIDE);
      else uv.push(from + i / LONG, 1 - j / WIDE);
      if (i === LONG || j === WIDE) continue;
      const a = i * (WIDE + 1) + j;
      index.push(a, a + WIDE + 1, a + 1, a + 1, a + WIDE + 1, a + WIDE + 2);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function mountQuestion(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.className = "size-full";
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.02);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight("#ffffff", 2.6);
  key.position.set(4, 5, 6);
  const rim = new THREE.DirectionalLight("#7f93ff", 2.2);
  rim.position.set(-6, 1, -2);
  scene.add(key, rim);

  const trash: { dispose(): void }[] = [environment, pmrem];
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const film = (text: string, paper: string, ink: string) => {
    const map = tape(text, paper, ink, anisotropy);
    const material = new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.42,
      metalness: 0.05,
      clearcoat: 0.55,
      clearcoatRoughness: 0.32,
      side: THREE.DoubleSide,
    });
    trash.push(map, material);
    return material;
  };
  const films = [
    film("CLÁUSULA 4.2", "#2036ea", "#ffffff"),
    film("PÁGINA 2", "#1a2dd0", "#ffffff"),
    film("CONTRATO", "#2b42f5", "#dfe5ff"),
    film("PÁGINA 12", "#1525b4", "#ffffff"),
  ];
  const proof = film("30 DIAS", "#ffe45c", "#0a1232");
  const core = new THREE.MeshPhysicalMaterial({ color: "#1727bb", roughness: 0.45, clearcoat: 0.4 });
  trash.push(core);

  const mark = new THREE.Group();
  scene.add(mark);
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, at?: THREE.Vector3) => {
    const mesh = new THREE.Mesh(geometry, material);
    if (at) mesh.position.copy(at);
    mark.add(mesh);
    trash.push(geometry);
  };

  const curve = new THREE.CatmullRomCurve3(PATH, false, "centripetal");
  const length = curve.getLength();
  put(new THREE.TubeGeometry(curve, 120, R, 40), core);
  const cap = new THREE.SphereGeometry(R, 40, 24);
  put(cap, core, PATH[0]);
  put(cap, core, PATH.at(-1)!);
  put(new THREE.SphereGeometry(0.6, 48, 32), core, DOT);

  const roll = dice(4202);
  const Z = new THREE.Vector3(0, 0, 1);
  const BANDS = 27;
  const center = new THREE.Vector3();
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let k = 0; k < BANDS; k++) {
    const marked = k === 17;
    const middle = (0.01 + (k / (BANDS - 1)) * 0.98) * length;
    const width = marked ? 0.44 : 0.34 + roll() * 0.14;
    const tilt = marked ? 0.2 : (roll() - 0.5) * 0.5;
    const phase = roll() * 0.8 - 0.4;
    const lift = marked ? 0.075 : 0.014 + roll() * 0.045;
    const folds = 3 + Math.floor(roll() * 4);
    const geometry = band((turn, across, out) => {
      const at = middle + across * width + tilt * Math.cos(turn - phase);
      const u = THREE.MathUtils.clamp(at / length, 0, 1);
      curve.getPointAt(u, center);
      curve.getTangentAt(u, along);
      // além das pontas, a fita segue reta
      center.addScaledVector(along, at - u * length);
      side.crossVectors(along, Z);
      // amassados leves: a fita não é um cano
      const r = R + lift + Math.sin(turn * folds + across * 5 + k) * 0.011 - Math.abs(across) * 0.012;
      out.copy(center).addScaledVector(side, Math.cos(turn) * r).addScaledVector(Z, Math.sin(turn) * r);
    }, curve.getTangentAt(middle / length).y > 0, marked ? -0.06 : (roll() - 0.5) * 0.14 - 0.04);
    put(geometry, marked ? proof : films[k % films.length]);
  }
  // o ponto leva as mesmas fitas, cruzadas
  const pole = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let k = 0; k < 7; k++) {
    pole.set((roll() - 0.5) * 1.1, 1, (roll() - 0.5) * 0.9).normalize();
    a.crossVectors(pole, Z).normalize();
    b.crossVectors(pole, a).negate();
    const shift = (k / 6 - 0.5) * 0.85;
    const axis = pole.clone();
    const first = a.clone();
    const second = b.clone();
    const geometry = band((turn, across, out) => {
      out
        .copy(first).multiplyScalar(Math.cos(turn))
        .addScaledVector(second, Math.sin(turn))
        .addScaledVector(axis, (shift + across * 0.34) * 1.25)
        .normalize()
        .multiplyScalar(0.615 + k * 0.004)
        .add(DOT);
    }, true, (roll() - 0.5) * 0.3);
    put(geometry, films[k % films.length]);
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const aim = { x: 0, y: 0 };
  const view = { x: 0, y: 0, scroll: 0 };
  const depth = () => window.scrollY / window.innerHeight;
  const follow = { x: spring(0.28), y: spring(0.28), scroll: spring(0.5) };
  const onMove = (e: PointerEvent) => {
    aim.x = (e.clientX / window.innerWidth) * 2 - 1;
    aim.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!still) window.addEventListener("pointermove", onMove, { passive: true });

  const timer = new THREE.Timer();
  timer.connect(document);
  function frame() {
    timer.update();
    const t = still ? ENTER : timer.getElapsed();
    const dt = Math.min(timer.getDelta(), 0.05);
    if (!still && dt) {
      view.x = follow.x(view.x, aim.x, dt);
      view.y = follow.y(view.y, aim.y, dt);
      view.scroll = follow.scroll(view.scroll, depth(), dt);
    }
    const left = (1 - Math.min(t / ENTER, 1)) ** 4;
    mark.position.y = -0.02 - left * 1.6;
    mark.rotation.set(view.y * 0.2, -0.34 - left * 2.4 + view.x * 0.62 + view.scroll * 1.5, 0.05);
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.z = Math.max(3.5 / half, 2.15 / (half * camera.aspect));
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
    trash.forEach((x) => x.dispose());
    room.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
