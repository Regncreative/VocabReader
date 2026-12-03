"use client";

/**
 * "Sözlüğe uçan kelime" animasyonu: kaydedilen kelime seçimin olduğu yerden kenar çubuğundaki
 * Vocabulary öğesine kavis çizerek uçar; varınca öğe kısa bir "zıplama" yapar.
 * Kenar çubuğu gizliyse (odak modu, dar ekran) yukarı doğru uçup kaybolur.
 */
export function flyToVocabulary(text: string) {
  if (typeof document === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const from = sourceRect();
  if (!from) return;
  const target = document.querySelector<HTMLElement>('[data-fly-target="vocabulary"]');
  const to = target?.getBoundingClientRect();
  const visible = !!to && to.width > 0 && to.height > 0;

  const chip = document.createElement("div");
  chip.textContent = text;
  Object.assign(chip.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    zIndex: "100",
    pointerEvents: "none",
    padding: "4px 12px",
    borderRadius: "999px",
    background: "var(--game-c)",
    color: "white",
    font: "600 16px/1.4 var(--font-serif, Georgia, serif)",
    boxShadow: "0 8px 24px -8px rgb(0 0 0 / 0.35)",
    whiteSpace: "nowrap",
    transformOrigin: "left center",
  });
  document.body.appendChild(chip);

  const dx = visible ? to!.left + 10 - from.left : 0;
  const dy = visible ? to!.top + to!.height / 2 - 14 - from.top : -120;
  const anim = chip.animate(
    [
      { transform: "translate(0, 0) scale(0.9)", opacity: 0 },
      { transform: "translate(0, -10px) scale(1.08)", opacity: 1, offset: 0.15 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: visible ? 0.85 : 0 },
    ],
    { duration: 820, easing: "cubic-bezier(0.45, 0, 0.25, 1)" },
  );
  anim.onfinish = () => {
    chip.remove();
    if (visible && target) {
      target.animate(
        [
          { transform: "scale(1)", backgroundColor: "transparent" },
          { transform: "scale(1.08)", backgroundColor: "color-mix(in srgb, var(--game-c) 22%, transparent)" },
          { transform: "scale(1)", backgroundColor: "transparent" },
        ],
        { duration: 450, easing: "ease-out" },
      );
    }
  };
}

function sourceRect(): DOMRect | null {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const r = sel.getRangeAt(0).getBoundingClientRect();
    if (r.width > 0 || r.height > 0) return r;
  }
  const card = document.querySelector<HTMLElement>("[data-selection-card]");
  return card ? card.getBoundingClientRect() : null;
}
