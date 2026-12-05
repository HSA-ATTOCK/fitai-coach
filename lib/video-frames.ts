import { FRAME_SIZE, frameTimes } from "@/lib/form-check";

export interface Frame {
  t: number;
  /** Base64 JPEG, without the "data:" prefix. */
  jpeg: string;
  /** For showing on the page. */
  url: string;
}

function waitFor(video: HTMLVideoElement, event: string, ms = 8000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, ms);
    const done = () => {
      cleanup();
      resolve();
    };
    const failed = () => {
      cleanup();
      reject(new Error("unreadable"));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener("error", failed);
    };
    video.addEventListener(event, done, { once: true });
    video.addEventListener("error", failed, { once: true });
  });
}

/**
 * Pictures from a video, taken on the phone. The video itself never leaves
 * the phone: only these small pictures are sent.
 */
export async function videoFrames(file: Blob, onProgress?: (done: number, total: number) => void): Promise<{ frames: Frame[]; duration: number }> {
  const source = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = source;

  try {
    await waitFor(video, "loadeddata", 15000);
    // Some phones report Infinity until the end has been read.
    let duration = video.duration;
    if (!Number.isFinite(duration)) {
      video.currentTime = 1e6;
      await waitFor(video, "seeked").catch(() => undefined);
      duration = video.duration;
    }

    const times = frameTimes(duration);
    if (times.length === 0 || !video.videoWidth) throw new Error("unreadable");

    const scale = Math.min(1, FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("unreadable");

    const frames: Frame[] = [];
    for (const [index, t] of times.entries()) {
      video.currentTime = t;
      await waitFor(video, "seeked");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.72);
      frames.push({ t, url, jpeg: url.slice(url.indexOf(",") + 1) });
      onProgress?.(index + 1, times.length);
    }
    return { frames, duration };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(source);
  }
}
