import { useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import gsap from "gsap";

type Drag = { id: number; x: number; y: number; width: number; started: boolean };

const motionPreference = "(prefers-reduced-motion: reduce)";

function drawStage(stage: HTMLElement, index: number) {
  stage.style.setProperty("--spotlight-position", String(index));
}

export function useSpotlightMotion(count: number) {
  const stage = useRef<HTMLDivElement>(null);
  const playhead = useRef({ index: 0 });
  const busy = useRef(false);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [selection, setSelection] = useState({ index: 0, from: 0 });

  useLayoutEffect(() => {
    const element = stage.current;
    const position = playhead.current;
    const { index, from } = selection;
    if (!element || position.index === index) return;

    const preference = window.matchMedia(motionPreference);
    const changingProject = from !== index;
    const incoming = element.querySelector('[data-slot="active"]');
    const outgoing = element.querySelector(`[data-position="${from}"] .spotlight-tray`);
    const image = incoming?.querySelector(".spotlight-image-media");
    const content = incoming?.querySelectorAll("[data-spotlight-reveal]");
    const direction = Math.sign(index - from);
    const openFrame = "inset(0 0 0 0)";
    const sweptFrame = direction > 0 ? "inset(0 0 0 6%)" : "inset(0 6% 0 0)";
    let timeline: gsap.core.Timeline;

    const context = gsap.context(() => {
      timeline = gsap.timeline({
        onUpdate: () => drawStage(element, position.index),
        onComplete: () => {
          delete element.dataset.dragging;
          busy.current = false;
          if (changingProject) setSelection({ index, from: index });
        },
      });
      // One playhead drives the shell, photo frame and adjacent slots through the same geometry.
      timeline.to(position, {
        index,
        duration: changingProject ? 0.72 : 0.34,
        ease: changingProject ? "power3.inOut" : "power3.out",
      });
      if (changingProject && outgoing && image && content?.length) {
        timeline
          .fromTo(outgoing, { autoAlpha: Math.max(0, 1 - 2 * Math.abs(position.index - from)), x: 0 }, { autoAlpha: 0, x: -16 * direction, duration: 0.28, ease: "power3.out" }, 0)
          .fromTo(image, { clipPath: openFrame }, { xPercent: 18 * direction, scale: 1.12, clipPath: sweptFrame, duration: 0.22, ease: "power2.out" }, 0)
          .to(image, { xPercent: 0, scale: 1, clipPath: openFrame, duration: 0.5, ease: "power3.out" }, 0.22)
          .fromTo(content, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, stagger: 0.055, duration: 0.28, ease: "power3.out" }, 0.33);
      }
    }, element);

    function updatePreference() {
      if (preference.matches) timeline.progress(1);
    }
    preference.addEventListener("change", updatePreference);
    updatePreference();
    return () => {
      preference.removeEventListener("change", updatePreference);
      context.revert();
      // Reverting GSAP restores the tween target too. Keep the playhead at the settled slot.
      position.index = index;
      drawStage(element, index);
    };
  }, [selection]);

  function move(step: number) {
    const element = stage.current;
    if (!element || busy.current || drag.current?.started) return;
    const from = selection.index;
    const proposed = from + step;
    const index = count < 3 ? gsap.utils.clamp(0, count - 1, proposed) : proposed;
    if (index === playhead.current.index && index === from) {
      delete element.dataset.dragging;
      return;
    }

    if (index !== from && element.contains(document.activeElement)) {
      element.focus({ preventScroll: true });
    }
    if (window.matchMedia(motionPreference).matches) {
      delete element.dataset.dragging;
      playhead.current.index = index;
      drawStage(element, index);
      setSelection({ index, from: index });
      return;
    }
    busy.current = true;
    setSelection({ index, from });
  }

  function cancelDrag() {
    const started = drag.current?.started;
    drag.current = null;
    if (started) move(0);
  }

  const gestures: HTMLAttributes<HTMLDivElement> = {
    onPointerDown(event) {
      if (count < 2 || busy.current || !event.isPrimary || event.button !== 0) return;
      const card = stage.current?.querySelector<HTMLElement>('[data-slot="active"]');
      if (!card) return;
      suppressClick.current = false;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, width: card.offsetWidth, started: false };
    },
    onPointerMove(event) {
      const pointer = drag.current;
      if (!pointer || busy.current || event.pointerId !== pointer.id) return;
      const dx = pointer.x - event.clientX;
      const dy = event.clientY - pointer.y;
      if (!pointer.started) {
        if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
          drag.current = null;
          return;
        }
        if (Math.abs(dx) < 8) return;
        pointer.started = true;
        suppressClick.current = true;
        event.currentTarget.dataset.dragging = "true";
        event.currentTarget.setPointerCapture(pointer.id);
      }
      if (window.matchMedia(motionPreference).matches) return;
      const offset = gsap.utils.clamp(-0.46, 0.46, dx / pointer.width);
      const edge = count < 3 && (selection.index + offset < 0 || selection.index + offset > count - 1);
      playhead.current.index = selection.index + (edge ? offset * 0.16 : offset);
      drawStage(event.currentTarget, playhead.current.index);
    },
    onPointerUp(event) {
      const pointer = drag.current;
      if (!pointer || pointer.id !== event.pointerId) return;
      drag.current = null;
      if (!pointer.started) return;
      const offset = pointer.x - event.clientX;
      const threshold = gsap.utils.clamp(34, 72, pointer.width * 0.14);
      move(Math.abs(offset) >= threshold ? Math.sign(offset) : 0);
    },
    onPointerLeave() {
      if (!drag.current?.started) drag.current = null;
    },
    onLostPointerCapture(event) {
      // Releasing the touched child's implicit capture does not cancel the stage's drag.
      if (event.target === event.currentTarget && event.pointerId === drag.current?.id) cancelDrag();
    },
    onPointerCancel(event) {
      if (event.pointerId === drag.current?.id) cancelDrag();
    },
    onClickCapture(event) {
      if (!suppressClick.current || event.detail === 0) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onDragStart(event) {
      event.preventDefault();
    },
  };

  return { stage, selection, move, gestures };
}
