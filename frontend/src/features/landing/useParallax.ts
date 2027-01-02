import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import type { RefObject } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

/** Parte do caminho (0 a 1) em que ele passa mais perto de um ponto do desenho. */
function nearest(path: SVGPathElement, x: number, y: number) {
  const total = path.getTotalLength();
  let best = 0;
  let gap = Infinity;
  for (let i = 0; i <= 400; i++) {
    const p = path.getPointAtLength((i / 400) * total);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < gap) [gap, best] = [d, i / 400];
  }
  return best;
}

/**
 * Quanto do caminho desenhar para a ponta ficar na altura lida (0 a 1, de cima a baixo).
 * Nas voltas o caminho sobe; a média das alturas vizinhas espalha esse trecho, sem saltos.
 */
function pathByHeight(path: SVGPathElement) {
  const N = 240;
  const total = path.getTotalLength();
  const height = path.ownerSVGElement!.viewBox.baseVal.height;
  const first: number[] = [];
  for (let i = 0, at = 0; i <= N; i++) {
    while (at < 1 && path.getPointAtLength(at * total).y < (i / N) * height) at += 1 / 1200;
    first.push(Math.min(at, 1));
  }
  const span = 20;
  const smooth = first.map((_, i) => {
    const reach = Math.min(span, i, N - i);
    const near = first.slice(i - reach, i + reach + 1);
    return near.reduce((sum, v) => sum + v, 0) / near.length;
  });
  return (y: number) => {
    const at = gsap.utils.clamp(0, N, y * N);
    const low = Math.floor(at);
    return gsap.utils.interpolate(smooth[low], smooth[Math.min(low + 1, N)], at - low);
  };
}

/**
 * data-drift="px": distância extra percorrida enquanto a seção atravessa a tela.
 * As cenas presas usam "position: sticky" (landing.css): a rolagem nativa conduz a linha do tempo.
 * Sem movimento (reduzido ou sem suporte), a página fica no estado final, legível.
 */
export function useParallax(root: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      if (!window.matchMedia) return;
      const mm = gsap.matchMedia();
      const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root.current);

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const wide = window.innerWidth >= 1024;
        const scrub = (trigger: string, more = {}) => ({
          trigger,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.8,
          invalidateOnRefresh: true,
          ...more,
        });

        // abertura: o arco gira até o lugar, o título sobe; depois a rolagem segue girando o arco
        gsap.from("[data-hero-copy] > *", { opacity: 0, y: 44, duration: 0.9, ease: "power3.out" });
        gsap.from("[data-hero-foot] > *", { opacity: 0, y: 28, duration: 0.8, delay: 0.25, stagger: 0.1, ease: "power3.out" });
        gsap.from("[data-arc] > *", { opacity: 0, duration: 0.6, stagger: 0.05, ease: "none" });
        // o centro da roda é o mesmo do desenho (landing.css)
        const far = getComputedStyle(all("[data-arc]")[0]).getPropertyValue("--far").trim();
        gsap
          .timeline({ scrollTrigger: scrub("[data-hero]", { end: "bottom top", scrub: 1 }) })
          .fromTo("[data-arc]", { rotation: 0 }, { rotation: 8, ease: "none", transformOrigin: `0px -${far}` });
        gsap.from("[data-arc]", { x: wide ? 420 : 200, duration: 1.5, ease: "power3.out" });

        // prisma: um quarto de volta por face, com o letreiro passando por trás
        const turn = gsap.timeline({ scrollTrigger: scrub("[data-turn]") });
        turn.fromTo("[data-prism]", { rotationY: 42 }, { rotationY: -312, ease: "none", duration: 1 }, 0);
        turn.fromTo(
          "[data-marquee]",
          { x: () => window.innerWidth * 0.35 },
          { x: () => -(all("[data-marquee]")[0].offsetWidth - window.innerWidth * 0.8), ease: "none", duration: 1 },
          0,
        );

        // do claro ao escuro: faixas fecham de baixo para cima, como linhas de texto riscadas
        const dusk = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: "[data-flight]", start: "top bottom", end: "top 25%", scrub: 0.5 },
        });
        dusk.from("[data-strip]", { scaleX: 0, duration: 0.5, stagger: { each: 0.07, from: "end" } }, 0);
        all("[data-dash]").forEach((dash, i) => {
          const ends = [-dash.offsetWidth * 1.1, window.innerWidth * 1.1];
          dusk.fromTo(dash, { x: ends[i % 2] }, { x: ends[1 - (i % 2)], duration: 0.9 }, 0.1);
        });

        // mergulho: os cartazes vêm do fundo e passam pela câmera; por último chega a página com a prova
        const cards = all("[data-fly]");
        const at = wide
          ? [[-400, -30], [420, -70], [-380, 80], [400, 50]]
          : [[-90, -110], [95, -40], [-90, 80], [90, 110]];
        const fly = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: scrub("[data-flight]", { scrub: 1 }) });
        gsap.set(cards, { x: (i) => at[i][0], y: (i) => at[i][1], z: -1700, opacity: 0, rotationY: (i) => (i % 2 ? -14 : 14) });
        gsap.set("[data-proof]", { opacity: 0, scale: 0.4 });
        gsap.set("[data-sweep]", { scaleX: 0 });
        gsap.set("[data-reply]", { opacity: 0, y: 40 });
        fly.to("[data-flight-title]", { scale: 0.72, opacity: 0, duration: 0.8 }, 0.3);
        cards.forEach((card, i) => {
          const from = 0.95 + i * 0.8;
          fly.to(card, { z: 740, rotationY: 0, duration: 2.6 }, from);
          fly.to(card, { opacity: 1, duration: 0.5 }, from);
          fly.to(card, { opacity: 0, duration: 0.22 }, from + 2.38);
        });
        fly.to("[data-proof]", { opacity: 1, duration: 0.5 }, 5.3);
        fly.to("[data-proof]", { scale: wide ? 1.15 : 1, duration: 1.3, ease: "power2.out" }, 5.3);
        fly.to("[data-sweep]", { scaleX: 1, duration: 0.35, stagger: 0.3 }, 6.5);
        fly.to("[data-reply]", { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" }, 7.4);
        // a régua folheia e para, amarela, na página que responde
        const number = all("[data-page-number]")[0];
        const page = { at: 1 };
        fly.to("[data-page]", { y: () => all("[data-ruler]")[0].offsetHeight, duration: 5 }, 0.95);
        fly.to(page, { at: 12, duration: 5, onUpdate: () => void (number.textContent = `${Math.round(page.at)}`) }, 0.95);
        fly.to("[data-page]", { backgroundColor: "#ffe45c", duration: 0.25 }, 5.95);
        fly.fromTo("[data-depths]", { yPercent: 12 }, { yPercent: -38, duration: 8.1 }, 0);
        fly.to({}, { duration: 0.8 });

        // a ponta do caminho acompanha a leitura: desce com a rolagem, para com ela e volta com ela
        const journey = all("[data-journey]")[0];
        const path = gsap.utils.toArray<SVGPathElement>("[data-track]", root.current).find((p) => p.getBoundingClientRect().width);
        if (path) {
          const reach = pathByHeight(path);
          const nodes = all("[data-node]");
          const passed = nodes.map((node) => {
            const box = path.ownerSVGElement!.getBoundingClientRect();
            const dot = node.getBoundingClientRect();
            const scale = path.ownerSVGElement!.viewBox.baseVal.height / box.height;
            return nearest(path, (dot.left + dot.width / 2 - box.left) * scale, (dot.top + dot.height / 2 - box.top) * scale);
          });
          const tip = { y: 0 };
          const draw = () => {
            const done = reach(tip.y);
            path.style.strokeDashoffset = `${1 - done}`;
            nodes.forEach((node, i) => node.toggleAttribute("data-ahead", done < passed[i]));
          };
          draw();
          gsap.to(tip, {
            y: 1,
            ease: "none",
            onUpdate: draw,
            scrollTrigger: { trigger: journey, start: "top 62%", end: "bottom 50%", scrub: 0.25 },
          });
        }

        gsap.fromTo(
          "[data-close]",
          { yPercent: 40 },
          { yPercent: 0, ease: "none", scrollTrigger: { trigger: "[data-close]", start: "top bottom", end: "max", scrub: 1 } },
        );
        all("[data-drift]").forEach((el) => {
          const by = Number(el.dataset.drift) * 0.55;
          gsap.fromTo(
            el,
            { y: by },
            {
              y: by * -0.5,
              ease: "none",
              scrollTrigger: { trigger: el.closest("[data-scene]"), start: "top bottom", end: "bottom top", scrub: 1.2 },
            },
          );
        });
        // o convite final surge letra a letra, fora de ordem; no fim volta a ser texto comum
        all("[data-letters]").forEach((el) => {
          const split = SplitText.create(el, { type: "words,chars", aria: "auto" });
          gsap.from(split.chars, {
            opacity: 0,
            yPercent: 18,
            color: "#2338e6",
            duration: 0.35,
            ease: "power2.out",
            stagger: { amount: 0.7, from: "random" },
            onComplete: () => split.revert(),
            scrollTrigger: { trigger: el, start: "top 82%", once: true },
          });
        });
        all("[data-reveal]").forEach((el) => {
          gsap.from(el, {
            opacity: 0,
            y: 40,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "opacity,transform",
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        });
      });

      // a fonte muda a altura do texto e, com ela, onde cada cena começa
      void document.fonts?.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root },
  );
}
