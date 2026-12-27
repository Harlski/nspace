import { mp4, type Sample } from "./mp4.js";

export const CLIP = { width: 1080, height: 1920, fps: 30 } as const;

/** High profile, level 4.0: 1080 × 1920 at 30 pictures a second. */
const CONFIG: VideoEncoderConfig = {
  codec: "avc1.640028",
  width: CLIP.width,
  height: CLIP.height,
  bitrate: 10_000_000,
  framerate: CLIP.fps,
  avc: { format: "avc" },
};
const KEY_EVERY = CLIP.fps * 2;
/** More than this waiting, and drawing pauses. */
const MAX_WAITING = 6;

export async function canEncode(): Promise<boolean> {
  if (typeof VideoEncoder === "undefined") return false;
  return VideoEncoder.isConfigSupported(CONFIG).then((s) => s.supported === true, () => false);
}

/** Lets the page breathe, also in a background tab, where timers are slowed down. */
export function breathe(): Promise<void> {
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(0);
  });
}

/** Draws `frames` pictures with `draw` and makes a video of them. Null when it was stopped. */
export async function encodeClip(
  canvas: HTMLCanvasElement,
  frames: number,
  draw: (i: number) => Promise<void>,
  onProgress: (f: number) => void,
  signal: AbortSignal
): Promise<Blob | null> {
  const samples: Sample[] = [];
  let avcC: Uint8Array | null = null;
  let failed: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const d = meta?.decoderConfig?.description;
      if (d && !avcC) avcC = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : (d as ArrayBuffer).slice(0));
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === "key" });
    },
    error: (e) => (failed = e),
  });
  try {
    encoder.configure(CONFIG);
    for (let i = 0; i < frames; i++) {
      await draw(i);
      const at = Math.round((i * 1e6) / CLIP.fps);
      const frame = new VideoFrame(canvas, { timestamp: at, duration: Math.round(1e6 / CLIP.fps), alpha: "discard" });
      encoder.encode(frame, { keyFrame: i % KEY_EVERY === 0 });
      frame.close();
      onProgress((i + 1) / frames);
      do {
        if (failed) throw failed;
        if (signal.aborted) return null;
        await breathe();
      } while (encoder.encodeQueueSize > MAX_WAITING);
    }
    await encoder.flush();
    if (failed) throw failed;
    if (!avcC) throw new Error("the encoder gave no settings");
    return mp4(samples, { width: CLIP.width, height: CLIP.height, fps: CLIP.fps, avcC });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
