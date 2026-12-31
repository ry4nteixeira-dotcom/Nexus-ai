import * as THREE from "three";
import { spring } from "../../lib/spring";

/**
 * As folhas sobem juntas e se abrem em leque; a da frente é lida, o trecho citado é marcado
 * e a resposta sai dele. Depois a cena descansa e só acompanha o mouse.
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

function answerTexture(anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#5b45ec";
  ctx.fillRect(0, 0, 640, 256);
  ctx.fillStyle = "#ffffff";
  ctx.font = '700 44px "Plus Jakarta Sans Variable", system-ui, sans-serif';
  ctx.fillText("Em até trinta dias", 48, 90);
  ctx.fillText("após a emissão.", 48, 144);
  ctx.fillStyle = "#dcd6ff";
  ctx.font = '28px "Plus Jakarta Sans Variable", system-ui, sans-serif';
  ctx.fillText("contrato de exemplo, página 2", 48, 206);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

const vertexShader = /* glsl */ `
  uniform float bend; // 0 = folha plana
  varying vec2 vUv;
  varying float vSlope;
  void main() {
    vUv = uv;
    vec3 p = position;
    float side = uv.x - 0.5;
    float low = 1.0 - uv.y;
    p.z += bend * (side * side * 2.4 + low * low * 0.9);
    vSlope = bend * (side * 1.6 - low * 0.5);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const shape = /* glsl */ `
  uniform vec2 size;
  uniform float radius;
  uniform float alpha;
  varying vec2 vUv;
  float edge(float r) {
    vec2 q = abs((vUv - 0.5) * size) - size * 0.5 + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`;

const fragmentShader = /* glsl */ `
  ${shape}
  uniform sampler2D map;
  uniform bool printed;
  uniform vec3 tint;
  uniform vec3 mark;
  uniform vec4 rows[3];     // x0, x1, y0, y1 em coordenadas de textura
  uniform float marked[3];  // 0 a 1 em cada linha
  uniform float scan;       // altura da luz de leitura
  uniform float light;      // força dela
  varying float vSlope;
  void main() {
    vec3 color = printed ? texture2D(map, vUv).rgb : tint * (0.86 + 0.2 * vUv.y);
    for (int i = 0; i < 3; i++) {
      vec4 r = rows[i];
      // a ponta da marca é macia, como a de um marca-texto
      float tip = mix(r.x - 0.03, r.y, marked[i]);
      float inside = step(r.x, vUv.x) * (1.0 - smoothstep(tip, tip + 0.012, vUv.x)) * step(vUv.x, r.y);
      inside *= smoothstep(r.z, r.z + 0.003, vUv.y) * (1.0 - smoothstep(r.w - 0.003, r.w, vUv.y));
      color = mix(color, color * mark, inside);
    }
    float line = exp(-pow((vUv.y - scan) / 0.012, 2.0));
    float trail = step(scan, vUv.y) * exp(-(vUv.y - scan) / 0.09);
    color = mix(color, vec3(0.42, 0.32, 1.0), light * (line * 0.55 + trail * 0.2));
    color *= 1.0 - clamp(vSlope, -0.12, 0.5) * 0.5;
    float d = edge(radius);
    float soft = fwidth(d);
    gl_FragColor = vec4(color, alpha * (1.0 - smoothstep(-soft, soft, d)));
    #include <colorspace_fragment>
  }
`;

const shadowShader = /* glsl */ `
  ${shape}
  void main() {
    float d = edge(0.9);
    float fall = 1.0 - smoothstep(-0.9, 0.0, d);
    gl_FragColor = vec4(0.03, 0.02, 0.14, alpha * 0.42 * fall * fall);
  }
`;

const clamp01 = (t: number) => THREE.MathUtils.clamp(t, 0, 1);
/** Assenta devagar no fim. */
const settle = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);
/** Começa e termina parado. */
const glide = (t: number) => {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const END = 5.6;

export function mountScene(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = "size-full";
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const { texture, widths } = pageTexture(anisotropy);
  const reply = answerTexture(anisotropy);
  const trash: { dispose(): void }[] = [texture, reply];

  /** Folha de cantos arredondados com a própria sombra; `order` vai do fundo para a frente. */
  const sheet = (width: number, height: number, order: number, map: THREE.Texture | null, tint = "#ffffff") => {
    const uniforms = {
      size: { value: new THREE.Vector2(width, height) },
      radius: { value: 0.13 },
      alpha: { value: 0 },
      bend: { value: 0 },
      map: { value: map },
      printed: { value: map !== null },
      tint: { value: new THREE.Color(tint) },
      mark: { value: new THREE.Color("#ffe45c") },
      rows: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
      marked: { value: [0, 0, 0] },
      scan: { value: 1 },
      light: { value: 0 },
    };
    const options = { vertexShader, transparent: true, depthWrite: false, depthTest: false };
    const face = new THREE.ShaderMaterial({ ...options, uniforms, fragmentShader });
    const plane = new THREE.PlaneGeometry(width, height, 24, 24);
    const mesh = new THREE.Mesh(plane, face);
    mesh.renderOrder = order * 2 + 1;

    const spread = new THREE.PlaneGeometry(width + 1.1, height + 1.1);
    const dark = new THREE.ShaderMaterial({
      ...options,
      uniforms: {
        size: { value: new THREE.Vector2(width + 1.1, height + 1.1) },
        radius: uniforms.radius,
        alpha: uniforms.alpha,
        bend: { value: 0 },
      },
      fragmentShader: shadowShader,
    });
    const shadow = new THREE.Mesh(spread, dark);
    shadow.position.set(0.12, -0.22, -0.2);
    shadow.renderOrder = order * 2;
    mesh.add(shadow);
    scene.add(mesh);
    trash.push(face, plane, spread, dark);
    return { mesh, uniforms };
  };

  const behind = ["#6a58e0", "#9385f5", "#c9c2ff"].map((tint, i) => sheet(4, 5, i, null, tint)).reverse();
  const page = sheet(4, 5, 3, texture);
  const answer = sheet(2.9, 1.16, 4, reply);
  page.uniforms.rows.value = CITED.map((line, i) => {
    const y = 1 - (TOP + line * LEADING) / H; // linha de base
    return new THREE.Vector4(68 / W, (76 + widths[i]) / W, y - 12 / H, y + 34 / H);
  });

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timer = new THREE.Timer();
  timer.connect(document);

  // parallax: a câmera acompanha o mouse e as folhas, em profundidades diferentes, se separam
  const aim = { x: 0, y: 0 };
  const view = { x: 0, y: 0 };
  const follow = { x: spring(0.9), y: spring(0.9) };
  const hover = !still && window.matchMedia("(hover: hover)").matches;
  function onMove(e: PointerEvent) {
    aim.x = (e.clientX / window.innerWidth) * 2 - 1;
    aim.y = (e.clientY / window.innerHeight) * 2 - 1;
    renderer.setAnimationLoop(frame);
  }
  if (hover) window.addEventListener("pointermove", onMove, { passive: true });

  function pose(t: number) {
    const rise = settle(t / 1.9);
    scene.rotation.set(-0.05 - (1 - rise) * 0.3, -0.24 - (1 - rise) * 0.42, 0);

    page.mesh.position.set(0, (1 - rise) * -1.5, 0.2);
    page.uniforms.alpha.value = glide(t / 0.7);
    page.uniforms.bend.value = 0.12 + (1 - settle(t / 2.6)) * 1.1;

    behind.forEach(({ mesh, uniforms }, i) => {
      const n = i + 1;
      const open = glide((t - 0.45 - i * 0.13) / 1.7);
      mesh.position.set(n * 0.42 * open, (1 - rise) * -1.5 + n * 0.24 * open, 0.2 - n * (0.06 + 1.06 * open));
      mesh.rotation.z = -0.022 * n * open;
      uniforms.alpha.value = glide((t - 0.1 * n) / 0.7);
      uniforms.bend.value = page.uniforms.bend.value;
    });

    // a leitura desce até o trecho e se apaga ali; as três linhas são marcadas em sequência
    const read = glide((t - 1.5) / 1.5);
    page.uniforms.scan.value = 0.95 - read * 0.45;
    page.uniforms.light.value = glide((t - 1.5) / 0.35) * (1 - glide((t - 2.85) / 0.5));
    page.uniforms.marked.value = [0, 1, 2].map((i) => glide((t - 2.75 - i * 0.38) / 0.62));

    const out = settle((t - 4) / 1.4);
    answer.mesh.position.set(0.55 + out * 0.95, -0.95 - out * 0.8, 0.3 + out * 1.2);
    answer.mesh.scale.setScalar(0.9 + out * 0.1);
    answer.uniforms.alpha.value = glide((t - 4) / 0.5);
  }

  function frame() {
    timer.update();
    const t = still ? END : timer.getElapsed();
    const dt = Math.min(timer.getDelta(), 0.05);
    if (dt && !still) {
      view.x = follow.x(view.x, aim.x, dt);
      view.y = follow.y(view.y, aim.y, dt);
    }
    camera.position.x = view.x * 2.4;
    camera.position.y = view.y * -1.4;
    camera.lookAt(0, 0, 0);
    pose(t);
    renderer.render(scene, camera);
    const settled = Math.abs(aim.x - view.x) + Math.abs(aim.y - view.y) < 0.0008;
    if (t > END && settled) renderer.setAnimationLoop(null);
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
    trash.forEach((x) => x.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  };
}
