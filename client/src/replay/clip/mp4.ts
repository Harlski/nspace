/** The smallest MP4 that holds one H.264 track: every sample as long as the others, all in one chunk. */

export type Sample = { data: Uint8Array; key: boolean };

const TIMESCALE = 90_000;

function box(type: string, ...parts: (Uint8Array | number[])[]): Uint8Array {
  const size = 8 + parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, size);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  let at = 8;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const u16 = (...n: number[]): number[] => n.flatMap((v) => [(v >> 8) & 255, v & 255]);
const u32 = (...n: number[]): number[] => n.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const zeros = (n: number): number[] => new Array<number>(n).fill(0);
const text = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
/** Shown as it is: not turned, not scaled. */
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** `avcC`: the decoder settings that the encoder gives with its first chunk. */
export function mp4(samples: readonly Sample[], opts: { width: number; height: number; fps: number; avcC: Uint8Array }): Blob {
  const { width, height, fps, avcC } = opts;
  const each = Math.round(TIMESCALE / fps);
  const length = each * samples.length;
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));

  const moov = (offset: number): Uint8Array =>
    box(
      "moov",
      box("mvhd", u32(0, 0, 0, TIMESCALE, length, 0x10000), u16(0x100, 0), zeros(8), MATRIX, zeros(24), u32(2)),
      box(
        "trak",
        box("tkhd", u32(3, 0, 0, 1, 0, length), zeros(8), u16(0, 0, 0, 0), MATRIX, u32(width * 0x10000, height * 0x10000)),
        box(
          "mdia",
          box("mdhd", u32(0, 0, 0, TIMESCALE, length), u16(0x55c4, 0)),
          box("hdlr", u32(0, 0), text("vide"), zeros(12), text("video\0")),
          box(
            "minf",
            box("vmhd", u32(1), zeros(8)),
            box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))),
            box(
              "stbl",
              box(
                "stsd",
                u32(0, 1),
                box(
                  "avc1",
                  zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff),
                  box("avcC", avcC),
                  // BT.709, as the encoder was told.
                  box("colr", text("nclx"), u16(1, 1, 1), [0])
                )
              ),
              box("stts", u32(0, 1, samples.length, each)),
              box("stss", u32(0, keys.length, ...keys)),
              box("stsc", u32(0, 1, 1, samples.length, 1)),
              box("stsz", u32(0, 0, samples.length), u32(...samples.map((s) => s.data.length))),
              box("stco", u32(0, 1, offset))
            )
          )
        )
      )
    );

  const ftyp = box("ftyp", text("isom"), u32(0x200), text("isomiso2avc1mp41"));
  // In front of the pictures, so a player can start before it has the whole file.
  const offset = ftyp.length + moov(0).length + 8;
  const bytes = samples.reduce((n, s) => n + s.data.length, 0);
  const mdat = new Uint8Array([...u32(bytes + 8), ...text("mdat")]);
  return new Blob([ftyp, moov(offset), mdat, ...samples.map((s) => s.data)] as BlobPart[], { type: "video/mp4" });
}
