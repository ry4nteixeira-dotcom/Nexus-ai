import * as THREE from "three";

/**
 * Uma página de exemplo em que o trecho citado vai sendo marcado.
 * A folha sai de uma pilha e passa sob uma faixa de leitura antes da marca.
 */
const W = 768;
const H = 960;
const LINES = [
  "CLÁUSULA 4. DO PAGAMENTO",
  "",
  "4.1 A contratante receberá a fatura no",
  "primeiro dia útil de cada mês.",
  "",
  "4.2 O pagamento da fatura mensal será",
  "efetuado em até trinta dias após a sua",
  "emissão.",
  "",
  "4.3 O atraso sujeita a contratante a",
  "multa de 2% e juros de mora de 1% ao mês.",
  "",
  "4.4 Os valores são reajustados a cada",
  "doze meses.",
];
const CITED = [5, 6, 7];
const TOP = 150;
const LEADING = 52;
const FONT = '30px "Plus Jakarta Sans Variable", system-ui, sans-serif';

function pageTexture(anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fdfdfb";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1b1d1c";
  ctx.font = FONT;
  LINES.forEach((line, i) => ctx.fillText(line, 72, TOP + i * LEADING));
  ctx.fillStyle = "#6a6f6b";
  ctx.font = '22px "Plus Jakarta Sans Variable", system-ui, sans-serif';
  ctx.fillText("contrato de exemplo", 72, 70);
  ctx.fillText("página 2", W - 170, H - 56);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  // largura de cada linha citada, para a marca parar onde o texto acaba
  ctx.font = FONT;
  const widths = CITED.map((i) => ctx.measureText(LINES[i]).width);
  return { texture, widths };
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 mark;
  uniform vec4 rows[3];   // x0, x1, y0, y1 em coordenadas de textura
  uniform float progress; // 0 a 3: uma unidade por linha
  uniform float scan;     // altura da faixa de leitura; fora da folha, não aparece
  varying vec2 vUv;
  void main() {
    vec3 color = texture2D(map, vUv).rgb;
    for (int i = 0; i < 3; i++) {
      vec4 r = rows[i];
      float end = mix(r.x, r.y, clamp(progress - float(i), 0.0, 1.0));
      if (vUv.x > r.x && vUv.x < end && vUv.y > r.z && vUv.y < r.w) color *= mark;
    }
    float band = 1.0 - smoothstep(0.0, 0.05, abs(vUv.y - scan));
    color = mix(color, color * mark, band * 0.55);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function mountScene(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = "size-full";
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  const { texture, widths } = pageTexture(renderer.capabilities.getMaxAnisotropy());
  const rows = CITED.map((line, i) => {
    const y = 1 - (TOP + line * LEADING) / H; // linha de base
    return new THREE.Vector4(68 / W, (76 + widths[i]) / W, y - 12 / H, y + 34 / H);
  });
  const uniforms = {
    map: { value: texture },
    mark: { value: new THREE.Color("#ffe45c") },
    rows: { value: rows },
    progress: { value: 0 },
    scan: { value: -1 },
  };

  const geometry = new THREE.PlaneGeometry(4, 5);
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  const page = new THREE.Mesh(geometry, material);
  scene.add(page);

  // as folhas de trás: opacas, cada uma um pouco mais escura
  const shade = ["#c9c2ff", "#9385f5", "#6a58e0"];
  const behind = shade.map((color, i) => {
    const sheet = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geometry, sheet);
    mesh.position.set((i + 1) * 0.42, (i + 1) * 0.24, -(i + 1) * 1.1);
    scene.add(mesh);
    return sheet;
  });
  scene.rotation.set(-0.05, -0.24, 0);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ease = (t: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3);
  const timer = new THREE.Timer();
  timer.connect(document);

  // parallax: a câmera acompanha o mouse e as folhas, em profundidades diferentes, se separam
  const aim = { x: 0, y: 0 };
  const view = { x: 0, y: 0 };
  const follow = !still && window.matchMedia("(hover: hover)").matches;
  function onMove(e: PointerEvent) {
    aim.x = (e.clientX / window.innerWidth) * 2 - 1;
    aim.y = (e.clientY / window.innerHeight) * 2 - 1;
    renderer.setAnimationLoop(frame);
  }
  if (follow) window.addEventListener("pointermove", onMove, { passive: true });

  // a folha assenta, é lida e o trecho é marcado; depois a cena só redesenha se o mouse andar
  function frame() {
    timer.update();
    const t = still ? 10 : timer.getElapsed();
    const pull = 1 - Math.exp(-6 * Math.min(timer.getDelta(), 0.05));
    view.x += (aim.x - view.x) * pull;
    view.y += (aim.y - view.y) * pull;
    camera.position.x = view.x * 4.2;
    camera.position.y = view.y * -2.4;
    camera.lookAt(0, 0, 0);
    const arrive = ease(t / 0.7);
    page.position.set(0, (1 - arrive) * -0.5, 0.2);
    uniforms.scan.value = t < 1.9 ? 1 - ease((t - 0.3) / 1.6) * 0.62 : -1;
    uniforms.progress.value = THREE.MathUtils.clamp((t - 1.9) / 0.5, 0, 3);
    renderer.render(scene, camera);
    const settled = Math.abs(aim.x - view.x) + Math.abs(aim.y - view.y) < 0.002;
    if (t > 4 && settled) renderer.setAnimationLoop(null);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.z = Math.max(3.4 / half, 3.4 / (half * camera.aspect));
    camera.updateProjectionMatrix();
    frame();
  });
  resize.observe(host);
  if (!still) renderer.setAnimationLoop(frame);

  return () => {
    resize.disconnect();
    window.removeEventListener("pointermove", onMove);
    renderer.setAnimationLoop(null);
    timer.dispose();
    geometry.dispose();
    material.dispose();
    behind.forEach((m) => m.dispose());
    texture.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
