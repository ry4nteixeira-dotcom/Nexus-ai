import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Document } from "../../lib/api/types";
import { spring } from "../../lib/spring";
import { coverOf, coverTitle } from "./cover";
import { isPending } from "./status";

/**
 * A estante: cada folha é um documento da lista. A escolhida sai da fila e vira de frente,
 * a que está sendo processada fica suspensa enquanto é lida, e a fila abre um vão para o
 * arquivo arrastado. Só desenha enquanto algo se move.
 */
const W = 1.5;
const H = 2;
const DEEP = 0.045;
const PX = 384;
const FACE = '"Plus Jakarta Sans Variable", system-ui, sans-serif';
const TALL = 2.95; // altura visível da cena
const SKY = H + 1.6; // de onde as folhas chegam e por onde saem

type Shown = Pick<Document, "id" | "filename" | "status">;
export type ShelfView = { documents: Shown[]; focus: string | null; parted: boolean };

/** Quebra o nome em até três linhas, de preferência depois de "_" ou "-". */
function nameLines(ctx: CanvasRenderingContext2D, name: string, width: number) {
  const lines = [""];
  for (const part of name.split(/(?<=[_\s-])/).flatMap((p) => (ctx.measureText(p).width > width ? [...p] : [p]))) {
    if (ctx.measureText(lines.at(-1)! + part).width > width) lines.push("");
    lines[lines.length - 1] += part;
  }
  return lines.length > 3 ? [...lines.slice(0, 2), `${lines[2].slice(0, -1)}…`] : lines;
}

function print(doc: Shown, anisotropy: number) {
  const { tone, sign } = coverOf(doc.id);
  const canvas = document.createElement("canvas");
  canvas.width = PX;
  canvas.height = (PX * H) / W;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = tone.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // a mesma capa da lista: o sinal enorme, cortado pela borda, e o nome por cima
  ctx.fillStyle = tone.sign;
  ctx.font = `400 ${PX * 1.32}px "DM Serif Display", Georgia, serif`;
  ctx.textAlign = "right";
  ctx.fillText(sign, PX * 1.04, canvas.height - PX * 0.02);
  ctx.textAlign = "left";
  ctx.fillStyle = tone.type;
  ctx.font = `800 46px ${FACE}`;
  ctx.letterSpacing = "-1.4px";
  nameLines(ctx, coverTitle(doc), PX - 68).forEach((line, i) => ctx.fillText(line, 34, 74 + i * 50));
  if (doc.status === "failed") {
    ctx.fillStyle = "#b3223a";
    ctx.beginPath();
    ctx.roundRect(28, canvas.height - 78, 140, 50, 25);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 26px ${FACE}`;
    ctx.letterSpacing = "0px";
    ctx.fillText("Falhou", 54, canvas.height - 44);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

type Sheet = {
  doc: Shown;
  body: THREE.Group;
  face: THREE.MeshLambertMaterial;
  light: THREE.Mesh;
  back: THREE.Mesh;
  now: Record<Axis, number>;
  to: Record<Axis, number>;
  move: Record<Axis, ReturnType<typeof spring>>;
  wait: number;
  leaving: boolean;
};
type Axis = "x" | "y" | "z" | "turn";
const AXES: Axis[] = ["x", "y", "z", "turn"];

export function mountShelf(
  host: HTMLElement,
  on: { focus: (id: string | null) => void; open: (id: string) => void },
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.domElement.className = "size-full";
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight("#ffffff", "#c5d0ff", 1.5));
  const sun = new THREE.DirectionalLight("#ffffff", 1.45);
  sun.position.set(-2.5, 6, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 7;
  sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -3 });
  scene.add(sun);

  const box = new RoundedBoxGeometry(W, H, DEEP, 3, 0.02);
  const front = new THREE.PlaneGeometry(W - 0.03, H - 0.03);
  const beam = new THREE.PlaneGeometry(W - 0.03, 0.34);
  const edge = new THREE.MeshLambertMaterial({ color: "#dfe5ff" });
  const ground = new THREE.PlaneGeometry(40, 20);
  const shade = new THREE.ShadowMaterial({ color: "#0a1232", opacity: 0.17 });
  const floor = new THREE.Mesh(ground, shade);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // a luz de leitura: forte embaixo, some para cima
  const glow = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: "varying vec2 v; void main(){ float d=1.0-v.y; gl_FragColor=vec4(1.0,1.0,1.0, d*d*0.42 + step(v.y,0.05)*0.45); }",
  });

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timer = new THREE.Timer();
  timer.connect(document);
  const sheets = new Map<string, Sheet>();
  let view: ShelfView = { documents: [], focus: null, parted: false };
  let gap = 0.8;
  let ready = false;

  function add(doc: Shown, order: number) {
    const face = new THREE.MeshLambertMaterial({ map: print(doc, anisotropy) });
    // o papel tem luz própria, para continuar branco mesmo de lado
    face.emissive.set("#ffffff");
    face.emissiveIntensity = 0.2;
    face.emissiveMap = face.map;
    const body = new THREE.Group();
    const back = new THREE.Mesh(box, edge);
    back.castShadow = true;
    const paper = new THREE.Mesh(front, face);
    paper.position.z = DEEP / 2 + 0.002;
    paper.receiveShadow = true;
    const light = new THREE.Mesh(beam, glow);
    light.position.z = DEEP / 2 + 0.006;
    light.visible = false;
    body.add(back, paper, light);
    scene.add(body);
    const sheet: Sheet = {
      doc, body, face, light, back,
      now: { x: 0, y: SKY, z: 0, turn: -0.9 },
      to: { x: 0, y: 0, z: 0, turn: 0 },
      move: { x: spring(0.45), y: spring(0.55), z: spring(0.45), turn: spring(0.5) },
      wait: still ? 0 : order * 0.06,
      leaving: false,
    };
    sheets.set(doc.id, sheet);
    return sheet;
  }

  function drop(sheet: Sheet) {
    scene.remove(sheet.body);
    sheet.face.map?.dispose();
    sheet.face.dispose();
    sheets.delete(sheet.doc.id);
  }

  /** Em telas estreitas, ou com muitas folhas, a fila aperta para caber. */
  function fit() {
    const room = TALL * camera.aspect - W - 0.8;
    gap = Math.min(1.12, room / Math.max(1, view.documents.length - 1));
  }

  /** Para onde cada folha vai, dado quem está em foco. */
  function arrange() {
    const { documents, focus, parted } = view;
    const middle = (documents.length - 1) / 2;
    const chosen = documents.findIndex((d) => d.id === focus);
    documents.forEach((doc, i) => {
      const sheet = sheets.get(doc.id)!;
      const side = Math.sign(i - chosen);
      const on = i === chosen && !parted;
      const push = parted ? (i < middle ? -0.55 : 0.55) : chosen >= 0 ? side * 0.34 : 0;
      sheet.to = {
        x: (i - middle) * gap + push,
        y: on ? 0.16 : isPending(doc) ? 0.2 : 0,
        z: on ? 0.95 : -Math.abs(i - middle) * 0.05,
        turn: on ? 0 : 0.52,
      };
    });
  }

  function show(next: ShelfView) {
    view = next;
    const keep = new Set(next.documents.map((d) => d.id));
    for (const sheet of sheets.values()) {
      if (keep.has(sheet.doc.id)) continue;
      sheet.leaving = true;
      sheet.to = { ...sheet.to, y: SKY };
    }
    const fresh: Sheet[] = [];
    next.documents.forEach((doc) => {
      const known = sheets.get(doc.id);
      if (!known) return void fresh.push(add(doc, fresh.length));
      known.leaving = false;
      if (known.doc.status !== doc.status || known.doc.filename !== doc.filename) {
        known.face.map?.dispose();
        known.face.map = known.face.emissiveMap = print(doc, anisotropy);
      }
      known.doc = doc;
    });
    fit();
    arrange();
    // a folha nova cai direto no seu lugar, sem atravessar as outras
    fresh.forEach((sheet) => Object.assign(sheet.now, { x: sheet.to.x, z: sheet.to.z }));
    wake();
  }

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 30);
    let moving = false;
    for (const sheet of [...sheets.values()]) {
      sheet.body.visible = sheet.wait <= 0;
      if (sheet.wait > 0) {
        sheet.wait -= dt;
        moving = true;
      } else {
        for (const axis of AXES) {
          const goal = sheet.to[axis];
          sheet.now[axis] = still ? goal : sheet.move[axis](sheet.now[axis], goal, dt);
          if (Math.abs(sheet.now[axis] - goal) > 0.0015) moving = true;
          else sheet.now[axis] = goal;
        }
      }
      const { x, y, z, turn } = sheet.now;
      sheet.body.position.set(x, y + H / 2, z);
      sheet.back.castShadow = y < 1; // lá no alto, a sombra chegaria antes da folha
      sheet.body.rotation.set(-0.05, turn, 0);
      sheet.light.visible = !still && isPending(sheet.doc);
      if (sheet.light.visible) {
        const pass = (timer.getElapsed() % 2.2) / 2.2;
        const eased = pass * pass * (3 - 2 * pass);
        sheet.light.position.y = H / 2 - 0.2 - eased * (H - 0.4);
        moving = true;
      }
      if (sheet.leaving && sheet.now.y > SKY - 0.05) drop(sheet);
    }
    renderer.render(scene, camera);
    if (!moving) renderer.setAnimationLoop(null);
  }
  function wake() {
    if (!ready) return;
    timer.update(); // o tempo parado não conta como movimento
    renderer.setAnimationLoop(frame);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const far = TALL / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 1.9, far + 0.4);
    camera.lookAt(0, 1.12, 0);
    camera.updateProjectionMatrix();
    fit();
    ready = true;
    arrange();
    wake();
  });
  resize.observe(host);

  /** Pelo lugar na fila, e não pela folha desenhada: ela se move, e o foco ficaria piscando. */
  function at(event: PointerEvent) {
    const { left, width } = host.getBoundingClientRect();
    const across = ((event.clientX - left) / width - 0.5) * TALL * camera.aspect;
    const middle = (view.documents.length - 1) / 2;
    const i = Math.round(across / gap + middle);
    return Math.abs(across) > middle * gap + W ? null : (view.documents[THREE.MathUtils.clamp(i, 0, view.documents.length - 1)]?.id ?? null);
  }
  let pressed: string | null = null;
  const onDown = (e: PointerEvent) => {
    // no toque, o primeiro traz a folha para a frente e o segundo abre
    pressed = e.pointerType === "mouse" || view.focus === at(e) ? at(e) : null;
    on.focus(at(e));
  };
  const onMove = (e: PointerEvent) => {
    const id = at(e);
    if (id !== pressed) pressed = null;
    if (id !== view.focus) on.focus(id);
    host.style.cursor = id ? "pointer" : "";
  };
  const onUp = (e: PointerEvent) => {
    if (pressed && pressed === at(e)) on.open(pressed);
    pressed = null;
  };
  const onLeave = (e: PointerEvent) => {
    pressed = null;
    if (e.pointerType === "mouse") on.focus(null);
  };
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointercancel", onLeave);

  return {
    show(next: ShelfView) {
      show(next);
    },
    dispose() {
      resize.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointercancel", onLeave);
      renderer.setAnimationLoop(null);
      timer.dispose();
      for (const sheet of [...sheets.values()]) drop(sheet);
      for (const item of [box, front, beam, edge, ground, shade, glow, sun]) item.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
