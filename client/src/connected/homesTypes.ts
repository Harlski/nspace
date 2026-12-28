/** What the server sends about homes. Same as in `server/src/connected/homes.ts`. */

export type HomeLayoutId = "cabin" | "garden" | "loft";
export type HomePaletteId = "sunny" | "sea" | "forest" | "night";
export type HomeFurnitureId =
  | "bed"
  | "sofa"
  | "table"
  | "dining"
  | "shelf"
  | "hearth"
  | "kitchen"
  | "plant"
  | "tree"
  | "lamp"
  | "flowers"
  | "bench";
export type HomeDoor = "friends" | "friendsIn" | "everyone" | "closed";
export type HomeDir = 0 | 1 | 2 | 3;
export type HomeDisplayKind = "photo" | "trophies" | "souvenirs" | "book";
export type HomeDisplaySpots = Partial<Record<HomeDisplayKind, { x: number; z: number; dir: HomeDir }>>;
export type HomePhoto = { id: number; place: string; at: number };

/**
 * A room as a little picture: only floor colours and blocks, never text, images or other players.
 * `floor` runs row by row (z, then x), -1 without floor.
 * A block is `[x, z, y, shape, height in quarters, colour, size in %, ramp direction]`.
 */
export type HomeScene = {
  w: number;
  d: number;
  floor: number[];
  blocks: number[][];
  /** Where the photographer stood. */
  me?: [number, number, number];
};

export type HomeTrophy = { id: string; title: string; points: number };
/** `key`: from the home of the player called `name`. `item`: something they own, called `name`. */
export type HomeSouvenir = { id: string; kind: "key" | "item"; name: string };
export type HomePerson = { address: string; name: string };
export type HomeNoteWire = HomePerson & { id: number; text: string; at: number; canErase: boolean };
export type HomePhotoWire = { place: string; scene: HomeScene };
export type HomeDoorState =
  /** `in`: walk in. `knock`. `closed`: not for you. `away`: nobody to open. `none`: no home. `here`: you are inside. */
  "in" | "knock" | "closed" | "away" | "none" | "here";

export type MyHomeWire = {
  /** Null before the first home, and after its room was deleted. */
  home: {
    roomId: string;
    name: string;
    isPublic: boolean;
    here: boolean;
    door: HomeDoor;
    codeOpen: boolean;
    bookOpen: boolean;
    palette: HomePaletteId;
    photo: number | null;
    displays: HomeDisplaySpots;
    guests: HomePerson[];
    visitors: number;
    notes: number;
  } | null;
  /** The player's own rooms. `knockOnly`: an earlier home whose code still lets nobody in. */
  rooms: { id: string; name: string; isPublic: boolean; knockOnly: boolean }[];
  canCreate: boolean;
  roomLimit: number;
  layouts: readonly HomeLayoutId[];
  palettes: readonly HomePaletteId[];
  furniture: readonly HomeFurnitureId[];
  trophies: { all: HomeTrophy[]; chosen: string[]; auto: boolean; max: number };
  souvenirs: { all: HomeSouvenir[]; chosen: string[]; auto: boolean; max: number };
  photos: HomePhoto[];
  photosMax: number;
  canPhoto: boolean;
  blocked: HomePerson[];
  knocks: (HomePerson & { msLeft: number })[];
};

export type HomeHereWire = {
  roomId: string;
  owner: string;
  name: string;
  mine: boolean;
  bookOpen: boolean;
  notes: number;
  displays: HomeDisplaySpots;
  photo: HomePhotoWire | null;
  trophies: HomeTrophy[];
  souvenirs: HomeSouvenir[];
};

export type HomesNotice =
  | "tooFast"
  | "signIn"
  | "roomsFull"
  | "nameBad"
  | "failed"
  | "ready"
  | "moved"
  | "busyMatch"
  | "busyTag"
  | "busyFight"
  | "busy"
  | "notAtHome"
  | "noWall"
  | "noSpace"
  | "undone"
  | "nothingToUndo"
  | "photoTaken"
  | "photoNotHere"
  | "albumFull"
  | "noteThanks"
  | "noteEmpty"
  | "noteWords"
  | "noteLink"
  | "noteWait"
  | "noteLimit"
  | "noteMuted"
  | "bookClosed"
  | "knockWait"
  | "knockBusy"
  | "shownOut"
  | "blocked"
  | "doorLocked";

/** Server to client. */
export type HomesMessage = { type: "homes" } & (
  | { op: "state"; me: MyHomeWire }
  | { op: "scene"; key: string; scene: HomeScene }
  | { op: "here"; home: HomeHereWire | null }
  | { op: "book"; owner: string; notes: HomeNoteWire[]; open: boolean; canSign: boolean }
  /** `show`: open the window for it, also when the player did not ask. */
  | { op: "card"; address: string; name: string; state: HomeDoorState; waitingMs: number; show: boolean }
  /** To the owner. */
  | { op: "knock"; address: string; name: string; msLeft: number }
  | { op: "knockOver"; address: string }
  /** To the visitor. `open`: go in within `msLeft`. */
  | { op: "waiting"; address: string; name: string; msLeft: number }
  | { op: "answer"; address: string; name: string; open: boolean; msLeft: number }
  | { op: "notice"; key: HomesNotice; tone: "ok" | "warn" }
);
