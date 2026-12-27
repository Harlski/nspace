/** Plays the files: one music track at a time on a shared clock, and one-shot effects. */
import type { SoundSample } from "./feedbackCatalog.js";
import { DEFAULT_SOUND_SETTINGS, channelGain, type SoundChannel, type SoundSettings } from "./settings.js";
import { TRACK_SECONDS, type TrackId } from "./rules.js";

export type ClipId =
  | "room-warp"
  | "nim-received"
  | "block-place"
  | "whisper"
  | "goal"
  | "achievement"
  | "countdown-3"
  | "countdown-2"
  | "countdown-1"
  | "countdown-go"
  | "wilds-warning"
  | "wilds-hit"
  | "level-up"
  | "portal-pull"
  | "portal-pop"
  | "mosquito-pass"
  | "ball-kick";

const FILES = import.meta.glob<string>("./assets/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
});
const fileUrl = (name: string): string => FILES[`./assets/${name}.mp3`] ?? "";
const CLIP_IDS = Object.keys(FILES)
  .map((p) => p.slice("./assets/".length, -".mp3".length))
  .filter((n) => !n.startsWith("music-")) as ClipId[];

/** Each track has this much of its own loop repeated at both ends, to hide the MP3 padding. */
const PAD_SECONDS = 0.2;
/** Music is decoded at this rate: a third less memory than 48 kHz, which matters on phones. */
const MUSIC_RATE = 32_000;
/** Decoded tracks are 20 to 40 MB, so only the current one and the one before it are kept. */
const KEEP_TRACKS = 2;

const fadeCurve = (up: boolean): Float32Array<ArrayBuffer> =>
  Float32Array.from({ length: 64 }, (_, i) => {
    const a = ((i / 63) * Math.PI) / 2;
    return up ? Math.sin(a) : Math.cos(a);
  });

type Playing = { id: TrackId; source: AudioBufferSourceNode; out: GainNode };

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private readonly clips = new Map<ClipId, Promise<{ buffer: AudioBuffer; from: number }>>();
  private readonly tracks = new Map<TrackId, Promise<AudioBuffer>>();
  private playing: Playing | null = null;
  private wanted: TrackId | null = null;
  /** Context time at which every track is at its first beat. */
  private clockZero = 0;
  private hidden = false;
  private limiter: AudioNode | null = null;
  /** Another track plays for the player to judge: the music of the room waits. */
  private sampling = false;
  private disposed = false;

  constructor(private settings: SoundSettings) {}

  /** Call from a tap or key press: browsers allow no sound before one. */
  unlock(): void {
    if (this.disposed) return;
    if (this.ctx) {
      if (this.ctx.state !== "running" && this.ctx.state !== "closed") void this.ctx.resume().catch(() => {});
      return;
    }
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    // iPhone: play next to the player's own music instead of stopping it.
    if (session) session.type = "ambient";
    const ctx = new AudioContext();
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    limiter.connect(ctx.destination);
    this.limiter = limiter;
    this.musicGain = ctx.createGain();
    this.effectsGain = ctx.createGain();
    this.musicGain.gain.value = 0;
    this.effectsGain.gain.value = 0;
    this.musicGain.connect(limiter);
    this.effectsGain.connect(limiter);
    void ctx.resume().catch(() => {});
    this.applyGains();
    this.preloadClips();
    void this.followWanted(0.8);
  }

  applySettings(settings: SoundSettings): void {
    this.settings = settings;
    this.applyGains();
    this.preloadClips();
    void this.followWanted(0.8);
  }

  /** Music goes quiet in a background tab; a whisper may still ring. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.applyGains();
    if (!hidden && this.ctx) this.unlock();
  }

  /** The track to play from now on. The old one keeps going until this one is ready. */
  setTrack(id: TrackId, fadeSec: number): void {
    if (this.wanted === id) return;
    this.wanted = id;
    void this.followWanted(fadeSec);
  }

  /** Get a track ready while the player is on the way to its room. */
  prepareTrack(id: TrackId): void {
    if (!this.ctx || !this.musicAudible() || this.playing?.id === id) return;
    void this.track(id).catch(() => {});
  }

  async play(id: ClipId, opts: { gain?: number; rate?: number } = {}): Promise<void> {
    const { ctx, effectsGain } = this;
    if (!ctx || !effectsGain || ctx.state !== "running" || !this.effectsAudible()) return;
    const askedAt = performance.now();
    try {
      const { buffer, from } = await this.clip(id);
      // A sound that comes late is worse than none.
      if (this.disposed || performance.now() - askedAt > 250) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = opts.rate ?? 1;
      const gain = ctx.createGain();
      gain.gain.value = opts.gain ?? 1;
      source.connect(gain).connect(effectsGain);
      source.start(0, from);
    } catch {
      /* not downloaded: the game goes on without it */
    }
  }

  /**
   * Plays one sound for the player to judge, also while its channel is switched off, as loud as the
   * game would play it. Returns how to stop it.
   */
  preview(sample: SoundSample, onEnd: () => void): (() => void) | null {
    this.unlock();
    const { ctx, limiter } = this;
    if (!ctx || !limiter) return null;
    const channel: SoundChannel = "track" in sample ? "music" : "effects";
    const out = ctx.createGain();
    out.gain.value = channelGain({ on: true, volume: this.settings[channel].volume || DEFAULT_SOUND_SETTINGS[channel].volume });
    out.connect(limiter);
    let over = false;
    let halt = (): void => {};
    const finish = (): void => {
      if (over) return;
      over = true;
      halt();
      out.disconnect();
      if (channel === "music") {
        this.sampling = false;
        this.applyGains();
      }
      onEnd();
    };
    if ("track" in sample) {
      // Streamed: decoding a whole track takes 20 to 40 MB.
      const audio = new Audio(fileUrl(`music-${sample.track}`));
      const source = ctx.createMediaElementSource(audio);
      source.connect(out);
      halt = () => {
        audio.pause();
        audio.removeAttribute("src");
        source.disconnect();
      };
      audio.addEventListener("ended", finish);
      audio.addEventListener("error", finish);
      this.sampling = true;
      this.applyGains();
      audio.play().catch(finish);
    } else {
      const sources: AudioBufferSourceNode[] = [];
      halt = () => sources.forEach((s) => s.stop());
      Promise.all(sample.clips.map((id) => this.clip(id))).then((clips) => {
        if (over || this.disposed) return;
        const at = ctx.currentTime + 0.05;
        clips.forEach(({ buffer, from }, i) => {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(out);
          source.start(at + i, from); // a countdown: one a second
          sources.push(source);
        });
        const last = sources.at(-1);
        if (last) last.onended = finish;
      }, finish);
    }
    return finish;
  }

  /** For testing in the console and in headless checks. */
  status(): { context: string; track: TrackId | null; musicGain: number; position: number } {
    const ctx = this.ctx;
    const id = this.playing?.id ?? null;
    return {
      context: ctx?.state ?? "none",
      track: id,
      musicGain: this.musicGain?.gain.value ?? 0,
      position: ctx && id ? this.positionOf(id, ctx.currentTime) : 0,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.wanted = null;
    this.playing = null;
    this.tracks.clear();
    this.clips.clear();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private effectsAudible(): boolean {
    return channelGain(this.settings.effects) > 0;
  }

  private musicAudible(): boolean {
    return channelGain(this.settings.music) > 0;
  }

  private applyGains(): void {
    const now = this.ctx?.currentTime ?? 0;
    this.musicGain?.gain.setTargetAtTime(this.hidden || this.sampling ? 0 : channelGain(this.settings.music), now, 0.08);
    this.effectsGain?.gain.setTargetAtTime(channelGain(this.settings.effects), now, 0.03);
  }

  private positionOf(id: TrackId, at: number): number {
    const len = TRACK_SECONDS[id];
    return (((at - this.clockZero) % len) + len) % len;
  }

  /** Bring what plays in line with the wanted track and the music switch. */
  private async followWanted(fadeSec: number): Promise<void> {
    const ctx = this.ctx;
    const id = this.wanted;
    if (!ctx || this.disposed || !id) return;
    if (!this.musicAudible()) {
      this.fadeOutPlaying(ctx.currentTime + 0.02, 0.3);
      this.tracks.clear();
      return;
    }
    if (this.playing?.id === id) return;
    let buffer: AudioBuffer;
    try {
      buffer = await this.track(id);
    } catch {
      return; // the track that plays now stays; the next room change tries again
    }
    // The player may have moved on, or switched the music off, while it loaded.
    if (this.disposed || this.wanted !== id || !this.musicAudible() || this.playing?.id === id) return;
    const at = ctx.currentTime + 0.02;
    if (!this.playing) this.clockZero = at;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = PAD_SECONDS;
    source.loopEnd = PAD_SECONDS + TRACK_SECONDS[id];
    // Fade in and fade out are separate nodes: a fade may be cut short by the next one.
    const fadeIn = ctx.createGain();
    const out = ctx.createGain();
    fadeIn.gain.setValueCurveAtTime(fadeCurve(true), at, fadeSec);
    source.connect(fadeIn).connect(out).connect(this.musicGain!);
    source.start(at, PAD_SECONDS + this.positionOf(id, at));
    this.fadeOutPlaying(at, fadeSec);
    this.playing = { id, source, out };
  }

  private fadeOutPlaying(at: number, fadeSec: number): void {
    const old = this.playing;
    if (!old) return;
    this.playing = null;
    old.out.gain.setValueCurveAtTime(fadeCurve(false), at, fadeSec);
    old.source.stop(at + fadeSec + 0.05);
  }

  private track(id: TrackId): Promise<AudioBuffer> {
    const known = this.tracks.get(id);
    if (known) this.tracks.delete(id); // back in as the newest
    const job =
      known ??
      download(fileUrl(`music-${id}`)).then((data) =>
        new OfflineAudioContext(2, 1, MUSIC_RATE).decodeAudioData(data)
      );
    this.tracks.set(id, job);
    if (!known) {
      job.catch(() => {
        if (this.tracks.get(id) === job) this.tracks.delete(id);
      });
    }
    for (const old of this.tracks.keys()) {
      if (this.tracks.size <= KEEP_TRACKS) break;
      this.tracks.delete(old);
    }
    return job;
  }

  private preloadClips(): void {
    if (!this.ctx || !this.effectsAudible()) return;
    for (const id of CLIP_IDS) void this.clip(id).catch(() => {});
  }

  private clip(id: ClipId): Promise<{ buffer: AudioBuffer; from: number }> {
    let job = this.clips.get(id);
    if (!job) {
      const ctx = this.ctx!;
      job = download(fileUrl(id))
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => ({ buffer, from: firstSound(buffer) }));
      this.clips.set(id, job);
      job.catch(() => this.clips.delete(id));
    }
    return job;
  }
}

async function download(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`sound ${res.status}`);
  return res.arrayBuffer();
}

/** Some browsers leave the silence that MP3 adds in front: skip it, so effects are on time. */
function firstSound(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const max = Math.min(data.length, Math.floor(buffer.sampleRate * 0.06));
  let i = 0;
  while (i < max && Math.abs(data[i]!) < 0.001) i++;
  return i / buffer.sampleRate;
}
