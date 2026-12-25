/** Sound volumes of this browser: two channels, each with a switch and a volume (0..100). */

export type SoundChannel = "music" | "effects";
export type ChannelSetting = { on: boolean; volume: number };
export type SoundSettings = Record<SoundChannel, ChannelSetting>;

const STORAGE_KEY = "nspace_sound";

/** Music starts quiet: it should sit behind the game, not in front of it. */
export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  music: { on: true, volume: 40 },
  effects: { on: true, volume: 60 },
};

export function parseSoundSettings(raw: string | null): SoundSettings {
  let saved: Partial<Record<SoundChannel, Partial<ChannelSetting>>> = {};
  try {
    saved = (JSON.parse(raw ?? "{}") as typeof saved | null) ?? {};
  } catch {
    /* fall back to the defaults */
  }
  const channel = (id: SoundChannel): ChannelSetting => {
    const fallback = DEFAULT_SOUND_SETTINGS[id];
    const v = saved[id]?.volume;
    return {
      on: typeof saved[id]?.on === "boolean" ? saved[id].on : fallback.on,
      volume:
        typeof v === "number" && Number.isFinite(v)
          ? Math.max(0, Math.min(100, Math.round(v)))
          : fallback.volume,
    };
  };
  return { music: channel("music"), effects: channel("effects") };
}

function read(): SoundSettings {
  try {
    return parseSoundSettings(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseSoundSettings(null);
  }
}

let current: SoundSettings | null = null;
const listeners = new Set<(s: SoundSettings) => void>();

export function getSoundSettings(): SoundSettings {
  return (current ??= read());
}

export function setSoundChannel(id: SoundChannel, change: Partial<ChannelSetting>): void {
  const before = getSoundSettings();
  current = { ...before, [id]: { ...before[id], ...change } };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* private mode: lasts until the page closes */
  }
  for (const fn of [...listeners]) fn(current);
}

export function onSoundSettings(fn: (s: SoundSettings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Slider position to loudness; squared, because hearing is not linear. 0 when switched off. */
export function channelGain(s: ChannelSetting): number {
  return s.on ? (s.volume / 100) ** 2 * 1.6 : 0;
}
