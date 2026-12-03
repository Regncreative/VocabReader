"use client";

/**
 * Oyun ses efektleri — Web Audio ile sentezlenir (ses dosyası yok, çevrimdışı çalışır).
 * Kısa, yumuşak tonlar; ses kapalıysa hiçbir şey çalmaz.
 */

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

type Note = { freq: number; at: number; dur: number; type?: OscillatorType; gain?: number };

function play(notes: Note[]) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.01;
  for (const n of notes) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = n.type ?? "sine";
    osc.frequency.setValueAtTime(n.freq, t0 + n.at);
    const peak = n.gain ?? 0.12;
    g.gain.setValueAtTime(0.0001, t0 + n.at);
    g.gain.exponentialRampToValueAtTime(peak, t0 + n.at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.02);
  }
}

export const sfx = {
  correct: () =>
    play([
      { freq: 660, at: 0, dur: 0.12, type: "triangle" },
      { freq: 990, at: 0.08, dur: 0.18, type: "triangle" },
    ]),
  wrong: () =>
    play([
      { freq: 220, at: 0, dur: 0.16, type: "square", gain: 0.05 },
      { freq: 165, at: 0.1, dur: 0.22, type: "square", gain: 0.05 },
    ]),
  flip: () => play([{ freq: 520, at: 0, dur: 0.05, type: "sine", gain: 0.06 }]),
  tick: () => play([{ freq: 880, at: 0, dur: 0.035, type: "sine", gain: 0.04 }]),
  combo: () =>
    play([
      { freq: 523, at: 0, dur: 0.1, type: "triangle" },
      { freq: 659, at: 0.07, dur: 0.1, type: "triangle" },
      { freq: 784, at: 0.14, dur: 0.1, type: "triangle" },
      { freq: 1047, at: 0.21, dur: 0.2, type: "triangle" },
    ]),
  win: () =>
    play([
      { freq: 523, at: 0, dur: 0.14, type: "triangle" },
      { freq: 659, at: 0.12, dur: 0.14, type: "triangle" },
      { freq: 784, at: 0.24, dur: 0.14, type: "triangle" },
      { freq: 1047, at: 0.36, dur: 0.45, type: "triangle", gain: 0.14 },
      { freq: 784, at: 0.36, dur: 0.45, type: "sine", gain: 0.06 },
    ]),
  match: () =>
    play([
      { freq: 740, at: 0, dur: 0.1, type: "sine" },
      { freq: 1110, at: 0.06, dur: 0.16, type: "sine" },
    ]),
};

export type SfxName = keyof typeof sfx;
