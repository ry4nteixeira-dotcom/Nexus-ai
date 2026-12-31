import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * data-drift="px": distância extra percorrida enquanto a seção atravessa a tela.
 * data-depth="px": deslocamento com o mouse.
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
        const scale = wide ? 1 : 0.45;

        gsap.to("[data-hero-copy]", {
          y: 190 * scale,
          opacity: 0,
          ease: "none",
          scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "+=480", scrub: true },
        });
        gsap.fromTo(
          "[data-hero-window]",
          { rotateX: wide ? 24 : 10, scale: 0.94, transformOrigin: "50% 0%" },
          {
            rotateX: 0,
            scale: 1,
            ease: "none",
            scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "+=460", scrub: 0.4 },
          },
        );

        gsap.fromTo(
          all("[data-word]"),
          { opacity: 0.16 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.4,
            scrollTrigger: { trigger: "[data-manifesto]", start: "top 82%", end: "bottom 45%", scrub: 0.3 },
          },
        );
        gsap.fromTo(
          "[data-close]",
          { yPercent: 75 },
          {
            yPercent: 0,
            ease: "none",
            scrollTrigger: { trigger: "[data-close]", start: "top bottom", end: "max", scrub: 0.3 },
          },
        );

        all("[data-drift]").forEach((el) => {
          const by = Number(el.dataset.drift) * scale;
          gsap.fromTo(
            el,
            { y: by * 1.25 },
            {
              y: by * -0.4,
              ease: "none",
              scrollTrigger: {
                trigger: el.closest("[data-scene]"),
                start: "top bottom",
                end: "bottom top",
                scrub: 0.5,
              },
            },
          );
        });
      });

      // a página se abre em profundidade enquanto a seção fica presa
      mm.add("(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)", () => {
        const sheets = all("[data-sheet]");
        const steps = all("[data-step]");
        const tl = gsap.timeline({
          defaults: { ease: "power2.inOut", duration: 1 },
          scrollTrigger: { trigger: "[data-journey]", start: "top top", end: "+=2600", pin: true, scrub: 0.6 },
        });
        gsap.set(steps.slice(1), { opacity: 0.5 });
        gsap.set("[data-sweep]", { scaleX: 0 });
        gsap.set("[data-reply]", { opacity: 0, y: 90, z: 260 });
        gsap.set(sheets, { x: 0, y: 0, z: (i) => -i * 14, rotateY: -14, rotateX: 6 });
        const step = (i: number, at: number) => {
          tl.to(steps[i - 1], { opacity: 0.5, duration: 0.3 }, at);
          tl.to(steps[i], { opacity: 1, duration: 0.3 }, at);
        };
        tl.to(sheets, {
          x: (i) => [0, 250, -240, 190, -210][i],
          y: (i) => [0, -170, -120, 190, 170][i],
          z: (i) => [40, -260, -420, -180, -340][i],
          rotateY: (i) => [-8, -30, 26, -22, 30][i],
        }, 0.3);
        step(1, 0.7);
        tl.to(sheets.slice(1), { opacity: 0.25, z: "-=220" }, 1.7);
        tl.to(sheets[0], { z: 190, rotateY: 0, rotateX: 0 }, 1.7);
        step(2, 1.9);
        tl.to("[data-sweep]", { scaleX: 1, stagger: 0.25, duration: 0.5, ease: "none" }, 2.6);
        step(3, 3.1);
        tl.to("[data-reply]", { opacity: 1, y: 0, z: 300, duration: 0.8 }, 3.2);
        tl.to({}, { duration: 0.6 });
      });

      mm.add("(hover: hover) and (min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const layers = all("[data-depth]").map((el) => ({
          by: Number(el.dataset.depth),
          x: gsap.quickTo(el, "x", { duration: 0.7, ease: "power3" }),
          turn: gsap.quickTo(el, "rotateY", { duration: 0.9, ease: "power3" }),
        }));
        const move = (e: PointerEvent) => {
          const at = (e.clientX / window.innerWidth) * 2 - 1;
          layers.forEach(({ by, x, turn }) => {
            x(at * by);
            turn(at * by * 0.08);
          });
        };
        window.addEventListener("pointermove", move, { passive: true });
        return () => window.removeEventListener("pointermove", move);
      });

      // a fonte muda a altura do texto e, com ela, onde cada cena começa
      void document.fonts?.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root },
  );
}
