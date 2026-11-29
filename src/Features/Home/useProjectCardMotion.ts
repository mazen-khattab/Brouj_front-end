import { useEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function useProjectCardMotion(cardRef: RefObject<HTMLElement | null>, index: number) {
  useEffect(() => {
    const card = cardRef.current;
    const image = card?.querySelector("img");
    if (!card || !image) return;
    gsap.registerPlugin(ScrollTrigger);

    const media = gsap.matchMedia();
    const context = gsap.context(() => {
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(image, { clipPath: "inset(0 0 100% 0)" }, {
          clipPath: "inset(0)",
          duration: 0.9,
          delay: (index % 3) * 0.07,
          ease: "power3.out",
          scrollTrigger: { trigger: card, start: "top 94%", once: true },
        });
        gsap.fromTo(image, { scale: 1.12 }, {
          scale: 1,
          ease: "none",
          scrollTrigger: { trigger: card, start: "top bottom", end: "bottom 38%", scrub: true },
        });
      });
      media.add("(min-width: 900px) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
        const distance = [24, -16, 10][index % 3]!;
        gsap.fromTo(card, { y: distance }, {
          y: distance * -0.65,
          ease: "none",
          scrollTrigger: { trigger: card.closest(".works-grid"), start: "top bottom", end: "bottom top", scrub: true },
        });
      });
    }, card);

    return () => { media.revert(); context.revert(); };
  }, [cardRef, index]);
}
