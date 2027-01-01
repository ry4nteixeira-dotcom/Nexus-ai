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
        const scale = wide ? 1 : 0.9;

        gsap.to("[data-hero-copy]", {
          y: 110 * scale,
          opacity: 0,
          ease: "none",
          scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "+=560", scrub: 0.8 },
        });
        gsap.fromTo(
          "[data-hero-window]",
          { rotateX: wide ? 14 : 7, scale: 0.96, transformOrigin: "50% 0%" },
          {
            rotateX: 0,
            scale: 1,
            ease: "none",
            scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "+=560", scrub: 1 },
          },
        );

        gsap.fromTo(
          all("[data-word]"),
          { opacity: 0.55 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.4,
            scrollTrigger: { trigger: "[data-manifesto]", start: "top 82%", end: "bottom 45%", scrub: 0.8 },
          },
        );
        gsap.fromTo(
          "[data-close]",
          { yPercent: 45 },
          {
            yPercent: 0,
            ease: "none",
            scrollTrigger: { trigger: "[data-close]", start: "top bottom", end: "max", scrub: 1 },
          },
        );

        all("[data-drift]").forEach((el) => {
          const by = Number(el.dataset.drift) * scale * 0.55;
          gsap.fromTo(
            el,
            { y: by },
            {
              y: by * -0.5,
              ease: "none",
              scrollTrigger: {
                trigger: el.closest("[data-scene]"),
                start: "top bottom",
                end: "bottom top",
                scrub: 1.2,
              },
            },
          );
        });
      });

      // entradas: o topo chega em sequência; o resto, quando alcança a tela, uma vez só
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-hero-copy] > *", { opacity: 0, y: 36, duration: 0.8, ease: "power3.out", stagger: 0.12 });
        gsap.from("[data-hero-window]", { opacity: 0, y: 70, duration: 1, delay: 0.35, ease: "power3.out" });
        all("[data-reveal]").forEach((el) => {
          gsap.from(el, {
            opacity: 0,
            y: 48,
            scale: 0.96,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "opacity",
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        });
      });

      // sem a cena presa (telas menores), os passos entram um a um e a marca varre com a rolagem
      mm.add("(max-width: 1023px) and (prefers-reduced-motion: no-preference)", () => {
        all("[data-step]").forEach((el) => {
          gsap.from(el, {
            opacity: 0,
            x: -32,
            duration: 0.6,
            ease: "power3.out",
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        });
        const scrub = { trigger: "[data-sheet]", start: "top 75%", end: "center 45%", scrub: 0.8 };
        gsap.fromTo("[data-sweep]", { scaleX: 0 }, { scaleX: 1, stagger: 0.25, ease: "none", scrollTrigger: scrub });
        gsap.from("[data-reply]", {
          opacity: 0,
          y: 60,
          duration: 0.7,
          ease: "power3.out",
          scrollTrigger: { trigger: "[data-reply]", start: "top 90%", once: true },
        });
      });

      // a página se abre em profundidade enquanto a seção fica presa
      mm.add("(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)", () => {
        const sheets = all("[data-sheet]");
        const steps = all("[data-step]");
        const tl = gsap.timeline({
          defaults: { ease: "sine.inOut", duration: 1 },
          scrollTrigger: { trigger: "[data-journey]", start: "top top", end: "+=3000", pin: true, scrub: 1.2 },
        });
        gsap.set(steps.slice(1), { opacity: 0.75 });
        gsap.set("[data-sweep]", { scaleX: 0 });
        gsap.set("[data-reply]", { opacity: 0, y: 48, z: 280 });
        gsap.set(sheets, { x: 0, y: 0, z: (i) => -i * 14, rotateY: -14, rotateX: 6 });
        const step = (i: number, at: number) => {
          tl.to(steps[i - 1], { opacity: 0.75, duration: 0.3 }, at);
          tl.to(steps[i], { opacity: 1, duration: 0.3 }, at);
        };
        tl.to(sheets, {
          x: (i) => [0, 215, -205, 165, -180][i],
          y: (i) => [0, -130, -90, 145, 130][i],
          z: (i) => [40, -260, -420, -180, -340][i],
          rotateY: (i) => [-6, -18, 16, -14, 18][i],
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
          x: gsap.quickTo(el, "x", { duration: 1.6, ease: "power2.out" }),
          turn: gsap.quickTo(el, "rotateY", { duration: 1.8, ease: "power2.out" }),
        }));
        const move = (e: PointerEvent) => {
          const at = (e.clientX / window.innerWidth) * 2 - 1;
          layers.forEach(({ by, x, turn }) => {
            x(at * by * 0.6);
            turn(at * by * 0.04);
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
