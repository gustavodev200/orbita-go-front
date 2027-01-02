"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { faceOf } from "./logic";
import { beat, timerNow, toggleTimer } from "./timer";

// Timer flutuante: um vídeo mudo, desenhado ao vivo, em picture-in-picture.
// Fica sobre as outras janelas e segue aberto ao trocar de tela.

type SafariVideo = HTMLVideoElement & {
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  webkitSetPresentationMode?: (mode: string) => void;
  webkitPresentationMode?: string;
};
type Floating = { video: SafariVideo; canvas: HTMLCanvasElement; goal: string; stop: () => void };

let open: Floating | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

export const useFloating = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => open !== null,
    () => false,
  );

function draw() {
  const timer = timerNow();
  const x = open?.canvas.getContext("2d");
  if (!open || !x) return;
  if (!timer) return close();
  const face = faceOf(timer, Date.now());
  const { width, height } = open.canvas;
  const on = face.running || face.resting;
  const text = (value: string, font: string, color: string, y: number) => {
    x.font = `${font} system-ui, sans-serif`;
    x.fillStyle = color;
    x.fillText(value, width / 2, y, width - 40);
  };
  x.fillStyle = "#1c1c1e";
  x.fillRect(0, 0, width, height);
  x.fillStyle = face.resting ? "#16a34a" : face.running ? "#ff6a1f" : "#6d717c";
  x.fillRect(0, 0, width, 8);
  x.textAlign = "center";
  text(face.state, "600 30px", "#a1a1a6", 62);
  text(face.clock, "700 118px", on ? "#ffffff" : "#a1a1a6", 180);
  text(open.goal, "26px", "#a1a1a6", 236);
}

/** Com a aba escondida o navegador atrasa o setInterval; um worker mantém o segundo. */
function ticker(): () => void {
  const id = setInterval(draw, 1000);
  let worker: Worker | null = null;
  try {
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = () => {
      beat();
      draw();
    };
  } catch {
    // Sem worker, fica só o intervalo.
  }
  return () => {
    clearInterval(id);
    worker?.terminate();
  };
}

function mediaButtons(on: boolean) {
  for (const action of ["play", "pause"] as const) {
    try {
      navigator.mediaSession.setActionHandler(action, on ? toggleTimer : null);
    } catch {
      // Navegador sem suporte.
    }
  }
}

function close() {
  if (!open) return;
  const { video, stop } = open;
  open = null;
  stop();
  mediaButtons(false);
  (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  video.remove();
  changed();
}

/** Título da meta escolhida, mostrado na janela. */
export function setFloatingGoal(goal: string) {
  if (!open) return;
  open.goal = goal;
  draw();
}

export async function toggleFloating(goal: string) {
  if (open) {
    if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => {});
    return close();
  }
  const canvas = document.createElement("canvas");
  const video = document.createElement("video") as SafariVideo;
  const supported = "captureStream" in canvas && (document.pictureInPictureEnabled || video.webkitSupportsPresentationMode?.("picture-in-picture"));
  if (!supported) {
    toast("Este navegador não tem janela flutuante. Tente no Chrome, Edge ou Safari.");
    return;
  }
  canvas.width = 560;
  canvas.height = 270;
  video.muted = true;
  video.playsInline = true;
  video.style.cssText = "position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.append(video);
  open = { video, canvas, goal, stop: () => {} };
  draw();
  video.srcObject = canvas.captureStream(5);
  open.stop = ticker();
  video.addEventListener("leavepictureinpicture", close);
  video.addEventListener("webkitpresentationmodechanged", () => video.webkitPresentationMode === "inline" && close());
  try {
    await video.play();
    if (video.requestPictureInPicture) await video.requestPictureInPicture();
    else video.webkitSetPresentationMode?.("picture-in-picture");
    mediaButtons(true);
    changed();
  } catch {
    close();
    toast("O navegador não deixou abrir o timer flutuante aqui.");
  }
}
