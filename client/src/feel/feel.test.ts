import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { MUSIC_PLAY_MS, TRACK_SECONDS, Wear } from "../sound/rules.js";
import { arrivalPose, FALL_MS } from "./blocks.js";
import { giveAt } from "./ball.js";
import { mountFeel } from "./index.js";
import { LIKE_MS, likePose } from "./like.js";
import { crackGeometry, crackStage, knocksIn } from "./mining.js";
import { Reactions, TOGETHER_MS } from "./reactions.js";
import { waveAt } from "./roomWave.js";

describe("three people react together", () => {
  it("answers three different people within one bar", () => {
    const r = new Reactions();
    expect(r.add("a", 0)).toBeNull();
    expect(r.add("a", 100)).toBeNull();
    expect(r.add("b", 200)).toBeNull();
    expect(r.add("c", TOGETHER_MS)).toEqual(["a", "b", "c"]);
  });

  it("leaves out who reacted too long ago", () => {
    const r = new Reactions();
    r.add("a", 0);
    r.add("b", 1000);
    expect(r.add("c", TOGETHER_MS + 1)).toBeNull();
  });

  it("answers once, then rests", () => {
    const r = new Reactions();
    const all = (at: number) => ["a", "b", "c"].map((p, i) => r.add(p, at + i)).at(-1);
    expect(all(0)).not.toBeNull();
    expect(all(5_000)).toBeNull();
    expect(all(13_000)).not.toBeNull();
  });
});

describe("a like", () => {
  it("comes down without ever going up, lies flat, and fades", () => {
    const ups = Array.from({ length: 30 }, (_, i) => likePose((i / 29) * LIKE_MS).up);
    expect(ups).toEqual([...ups].sort((a, b) => b - a));
    expect(likePose(LIKE_MS)).toMatchObject({ up: 0, turn: 0, seen: 1 });
    expect(Math.abs(likePose(LIKE_MS).aside)).toBeLessThan(0.01);
    expect(likePose(LIKE_MS + 700).seen).toBe(0);
  });

  it("does not move for people who want less motion", () => {
    for (const ms of [0, 500, LIKE_MS]) expect(likePose(ms, true)).toMatchObject({ up: 0, aside: 0, turn: 0, tilt: 0 });
  });
});

describe("a kicked ball", () => {
  it("is flattest at once, more so after a hard kick, and round again soon", () => {
    expect(giveAt(0, 1)).toBeCloseTo(0.14);
    expect(giveAt(0, 0)).toBeCloseTo(0.06);
    expect(Math.abs(giveAt(60, 1))).toBeLessThan(giveAt(0, 1));
    expect(giveAt(200, 1)).toBe(0);
  });
});

describe("mining", () => {
  it("knocks on every beat and stays clear of the answer", () => {
    expect(knocksIn(3000)).toBe(4);
    expect(knocksIn(500)).toBe(1);
    for (const hold of [500, 3000, 4500, 10_000]) expect((knocksIn(hold) - 1) * 800).toBeLessThan(hold);
  });

  it("cracks a little more with each knock and all the way with the last", () => {
    const stages = Array.from({ length: 4 }, (_, n) => crackStage(n, 4));
    expect(stages).toEqual([0, 1, 3, 4]);
    expect(crackStage(9, 4)).toBe(4);
    expect(crackStage(0, 1)).toBe(0);
  });

  it("puts the cracks on every side of a round shape", () => {
    const widest = (g: THREE.BufferGeometry): number => Math.max(...Array.from(g.attributes["uv"]!.array).filter((_, i) => i % 2 === 0));
    const cone = new THREE.ConeGeometry(0.5, 1, 4, 1);
    expect(widest(crackGeometry(cone))).toBe(4);
    expect(widest(crackGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 6)))).toBe(6);
    expect(widest(crackGeometry(new THREE.BoxGeometry(1, 1, 1)))).toBe(1);
    // The block itself keeps its own.
    expect(widest(cone)).toBe(1);
  });
});

describe("blocks", () => {
  it("lands from just above and ends on its place", () => {
    expect(arrivalPose(0, true)!.lift).toBeGreaterThan(0);
    expect(arrivalPose(FALL_MS, true)!.tall).toBeCloseTo(0.93);
    expect(arrivalPose(200, true)).toBeNull();
  });

  it("grows on its spot when somebody else built it", () => {
    expect(arrivalPose(0, false)).toEqual({ tall: 0.8 });
    expect(arrivalPose(150, false)).toBeNull();
  });
});

describe("the ring of light", () => {
  it("runs outwards and is gone at the end", () => {
    expect(waveAt(0, 0)).toBe(1);
    expect(waveAt(4, 0)).toBe(0);
    expect(waveAt(4, 350)).toBeGreaterThan(waveAt(0, 350));
    expect(waveAt(5, 1000)).toBe(0);
  });
});

describe("a sound you make again and again", () => {
  it("steps back after the free ones, but never vanishes", () => {
    const w = new Wear(3, 1, 300_000);
    const gains = Array.from({ length: 20 }, (_, i) => w.next(i));
    expect(gains.slice(0, 3)).toEqual([1, 1, 1]);
    expect(gains[4]).toBeLessThan(gains[3]!);
    expect(gains.at(-1)).toBeCloseTo(10 ** (-6 / 20));
  });

  it("comes back after a while", () => {
    const w = new Wear(3, 1, 1000);
    for (let i = 0; i < 20; i++) w.next(0);
    expect(w.next(60_000)).toBe(1);
  });

  it("lets the music rest at the end of a round", () => {
    expect((MUSIC_PLAY_MS / 1000 / TRACK_SECONDS.commons) % 1).toBeCloseTo(0, 9);
  });
});

describe("what the game calls", () => {
  type Hook = (dt: number, now: number) => boolean;
  const setup = () => {
    const placed = new Map<string, object>();
    const poses: [string, unknown][] = [];
    let hook: Hook = () => false;
    let copies = 0;
    const game = {
      addFrameHook: (fn: Hook) => ((hook = fn), () => {}),
      getRoomId: () => "hub",
      getPlacedAt: (x: number, z: number, y: number) => placed.get(`${x},${z},${y}`) ?? null,
      poseBlock: (key: string, pose: unknown) => poses.push([key, pose]),
      copyOfBlock: () => (copies++, { object: new THREE.Group(), drop: () => copies-- }),
      overlayView: () => ({ scene: new THREE.Scene(), camera: new THREE.OrthographicCamera() }),
      requestRenderFor: () => {},
      setHideSelfNameTag: vi.fn(),
      getAvatarWorldPosition: () => ({ x: 0, y: 0, z: 0 }),
      getAvatarIdenticonSprite: () => null,
      avatarIdenticonDiameter: () => 1,
      ownBlockMesh: () => null,
      placedBlockCenter: () => new THREE.Vector3(),
    };
    const sound = { blockPlaced: vi.fn(), blockRemoved: vi.fn(), goldKnock: vi.fn(), musicAt: () => null };
    const feel = mountFeel(game as never, sound as never, () => "me");
    return { feel, game, sound, placed, poses, frame: () => hook(1 / 60, performance.now()), copies: () => copies };
  };

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("sounds for your own block only, once it is in the world", () => {
    const { feel, sound, placed, poses } = setup();
    feel.askedBlock(1, 2);
    expect(sound.blockPlaced).not.toHaveBeenCalled();
    const add = [{ x: 1, z: 2, y: 0 }, { x: 8, z: 8, y: 0 }];
    const done = feel.blocksChange(add, []);
    for (const t of add) placed.set(`${t.x},${t.z},${t.y}`, {});
    done();
    expect(sound.blockPlaced).toHaveBeenCalledTimes(1);
    expect(poses.map(([k]) => k)).toEqual(["1,2,0", "8,8,0"]);
  });

  it("stays silent when a block that is there already changes", () => {
    const { feel, sound, placed, poses } = setup();
    placed.set("1,2,0", {});
    feel.askedBlock(1, 2);
    feel.blocksChange([{ x: 1, z: 2, y: 0 }], ["1,2,0"])();
    expect(sound.blockPlaced).not.toHaveBeenCalled();
    expect(sound.blockRemoved).not.toHaveBeenCalled();
    expect(poses).toEqual([]);
  });

  it("sounds for a block you take away, not for one that goes by itself", () => {
    const { feel, sound, placed, copies } = setup();
    placed.set("1,2,0", {});
    placed.set("3,3,0", {});
    feel.askedRemoval(1, 2, 0);
    feel.blocksChange([], ["1,2,0", "3,3,0"])();
    expect(sound.blockRemoved).toHaveBeenCalledTimes(1);
    expect(copies()).toBe(2);
  });

  it("does not make a show of a hundred blocks at once", () => {
    const { feel, poses } = setup();
    feel.blocksChange(Array.from({ length: 100 }, (_, x) => ({ x, z: 0, y: 0 })), [])();
    expect(poses).toEqual([]);
  });

  it("lets a die roll on without a farewell", () => {
    const { feel, placed, copies } = setup();
    placed.set("1,1,0", { die: { face: 3 } });
    feel.blocksChange([{ x: 2, z: 1, y: 0, die: { face: 4 } }], ["1,1,0"])();
    expect(copies()).toBe(0);
  });

  it("knocks on until it is paid, and gives the name back", () => {
    const { feel, sound, game, frame } = setup();
    frame();
    feel.mining({ x: 1, z: 0, y: 0, frac: 0, holdMs: 3000 });
    for (let t = 0; t < 3600; t += 50) {
      vi.advanceTimersByTime(50);
      frame();
    }
    expect(sound.goldKnock).toHaveBeenCalledTimes(5);
    expect(sound.goldKnock.mock.calls.map(([first]) => first)).toEqual([true, false, false, false, false]);
    feel.paid();
    vi.advanceTimersByTime(1500);
    frame();
    expect(sound.goldKnock).toHaveBeenCalledTimes(5);
    expect(game.setHideSelfNameTag.mock.calls).toEqual([[true], [false]]);
  });

  it("shows an achievement at once, or once the payout has been seen", () => {
    const { feel } = setup();
    const show = vi.fn();
    feel.whenQuiet(show);
    expect(show).toHaveBeenCalledTimes(1);
    feel.paid();
    feel.whenQuiet(show);
    vi.advanceTimersByTime(1500);
    expect(show).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("never swallows an achievement, however long somebody builds", () => {
    const { feel } = setup();
    const show = vi.fn();
    feel.askedBlock(0, 0);
    feel.whenQuiet(show);
    for (let i = 0; i < 40; i++) {
      vi.advanceTimersByTime(250);
      feel.askedBlock(i, 0);
    }
    expect(show).toHaveBeenCalledTimes(1);
  });

  describe("a light runs over what you built", () => {
    const start = () => {
      const s = setup();
      s.frame();
      const build = (n: number, z: number, own = true) => {
        for (let x = 0; x < n; x++) {
          if (own) s.feel.askedBlock(x, z);
          const done = s.feel.blocksChange([{ x, z, y: 0 }], []);
          s.placed.set(`${x},${z},0`, {});
          done();
          vi.advanceTimersByTime(300);
          s.frame();
        }
      };
      /** How many blocks were lit at once within this time. */
      const wait = (ms: number) => {
        let most = 0;
        for (let t = 0; t < ms; t += 100) {
          vi.advanceTimersByTime(100);
          s.frame();
          most = Math.max(most, s.copies());
        }
        return most;
      };
      return { ...s, build, wait };
    };

    it("once you rest, and then it is gone", () => {
      const { build, wait, copies } = start();
      build(9, 0);
      expect(wait(9000)).toBe(0);
      expect(wait(5000)).toBe(9);
      expect(copies()).toBe(0);
      expect(wait(30_000)).toBe(0);
    });

    it("not for a few blocks, and not for what others build", () => {
      const { build, wait } = start();
      build(7, 0);
      build(20, 1, false);
      expect(wait(30_000)).toBe(0);
    });

    it("stops when you build on", () => {
      const { build, wait, copies } = start();
      build(9, 0);
      wait(10_500);
      expect(copies()).toBe(9);
      build(1, 1);
      expect(copies()).toBe(0);
    });

    it("rarely, and never later than the moment you stop", () => {
      const { build, wait } = start();
      build(9, 0);
      wait(20_000);
      build(9, 1);
      expect(wait(700_000)).toBe(0);
      build(1, 2);
      expect(wait(20_000)).toBe(10);
    });

    it("stays in the room it was built in", () => {
      const { game, build, wait } = start();
      build(9, 0);
      game.getRoomId = () => "elsewhere";
      expect(wait(30_000)).toBe(0);
    });
  });

  it("goes off after an error and lets the world change", () => {
    const { feel, game, sound } = setup();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    game.getPlacedAt = () => {
      throw new Error("oops");
    };
    expect(() => feel.blocksChange([{ x: 1, z: 1 }], ["2,2,0"])()).not.toThrow();
    feel.askedBlock(1, 1);
    feel.blocksChange([{ x: 1, z: 1 }], [])();
    expect(sound.blockPlaced).not.toHaveBeenCalled();
  });
});
