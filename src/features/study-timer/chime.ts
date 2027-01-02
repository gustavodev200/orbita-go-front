import { DESKTOP_QUERY } from "@/hooks/use-media-query";

// Aviso sonoro do Pomodoro, só no computador: no celular o app não toca som.
// Fica agendado no áudio, então toca na hora mesmo com a aba em segundo plano.

export const END_FOCUS = [659, 784, 1047];
export const END_BREAK = [784, 784, 784];

let ctx: AudioContext | null = null;
let alarms: OscillatorNode[] = [];

const allowed = () => window.matchMedia(`${DESKTOP_QUERY} and (pointer: fine)`).matches;

export function cancelChimes() {
  for (const osc of alarms) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Já parou.
    }
  }
  alarms = [];
}

/** Chamar num clique: o navegador só libera áudio assim. */
export function scheduleChimes(list: { inMs: number; notes: number[] }[]) {
  cancelChimes();
  if (!allowed()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    return;
  }
  for (const { inMs, notes } of list) {
    const start = ctx.currentTime + Math.max(0, inMs) / 1000;
    for (const [i, freq] of notes.entries()) {
      const at = start + i * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.35, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 1);
      alarms.push(osc);
    }
  }
}
