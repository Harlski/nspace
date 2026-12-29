/** Keeps this player's membership numbers, opens the window, and decides about the banner. */
import { t } from "@nspace/i18n";
import { notes } from "../ui/notes.js";
import { fetchMembership, type MembershipInfo, type MembershipLevel } from "./api.js";
import { showMembershipBanner, type MembershipBanner } from "./banner.js";
import { membershipDate, openMembershipDialog, type MembershipDialog } from "./dialog.js";
import { refreshPatrons } from "./patronList.js";
import { openPatronsDialog, type PatronsDialog } from "./patronsDialog.js";
import { realPayments, rehearsePayments, type MembershipPayments, type Rehearsal } from "./payments.js";
import { bannerDue, ENDS_SOON_MS, type BannerKind, type BannerMemory } from "./rules.js";

const MEMORY_KEY = "nspace.membershipBanner";
const CHECK_MS = 30_000;
const THANKED_MS = 15_000;

function readMemory(): BannerMemory {
  try {
    const m = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? "{}") as Partial<BannerMemory>;
    return { nudgedAt: Number(m.nudgedAt) || 0, remindedFor: Number(m.remindedFor) || 0 };
  } catch {
    return { nudgedAt: 0, remindedFor: 0 };
  }
}

function remember(patch: Partial<BannerMemory>): void {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify({ ...readMemory(), ...patch }));
  } catch {
    /* private window: it may show again next time */
  }
}

export class MembershipController {
  private info: MembershipInfo | null = null;
  private dialog: MembershipDialog | null = null;
  private patrons: PatronsDialog | null = null;
  private banner: MembershipBanner | null = null;
  private timer = 0;
  private thankedAt = -Infinity;
  private readonly startedAt = performance.now();
  private disposed = false;
  private payments: MembershipPayments = realPayments;
  /** The open window was asked for in the Admin menu: it sells even while membership is off. */
  private preview = false;

  constructor(
    private readonly host: {
      parent: HTMLElement;
      /** In the player menu or not. */
      setMenuItem: (visible: boolean) => void;
      /** Not in a match, a fight or a round, and nothing else open. */
      quietMoment: () => boolean;
      onOpenChange: (open: boolean, id: "membership" | "patrons") => void;
      toast: (text: string) => void;
      /** With the badge bursting out in the window. */
      paidSound: () => void;
    }
  ) {}

  /** Once signed in with a wallet. */
  start(): void {
    if (this.timer || this.disposed) return;
    void this.refresh();
    this.timer = window.setInterval(() => this.maybeBanner(), CHECK_MS);
  }

  async refresh(): Promise<MembershipInfo | null> {
    void refreshPatrons();
    try {
      const info = await fetchMembership();
      if (this.disposed) return null;
      this.info = info;
      this.host.setMenuItem(info.open || info.level !== null);
      this.dialog?.update(this.forWindow(info));
      return info;
    } catch {
      return null;
    }
  }

  private forWindow(info: MembershipInfo): MembershipInfo {
    return this.preview ? { ...info, open: true } : info;
  }

  async open(note?: string, preview = false): Promise<void> {
    if (this.dialog) return;
    this.preview = preview;
    this.banner?.close();
    const info = (await this.refresh()) ?? this.info;
    if (!info || this.dialog || this.disposed) return;
    this.show(info, { note });
  }

  private show(info: MembershipInfo, opts: { note?: string; thanksFor?: { before: MembershipLevel | null } }): void {
    this.dialog = openMembershipDialog(this.host.parent, this.forWindow(info), {
      ...opts,
      payments: this.payments,
      onPaid: () => {
        this.thankedAt = performance.now();
        void this.refresh();
      },
      onDone: () => this.host.paidSound(),
      onClose: () => {
        this.dialog = null;
        this.host.onOpenChange(false, "membership");
      },
    });
    this.host.onOpenChange(true, "membership");
  }

  close(): void {
    this.dialog?.close();
  }

  /** From the Patrons board; guests can look too. */
  openPatrons(): void {
    if (this.patrons || this.disposed) return;
    const { info } = this;
    this.patrons = openPatronsDialog(this.host.parent, {
      onMembership: info && (info.open || info.level) ? () => void this.open() : undefined,
      onClose: () => {
        this.patrons = null;
        this.host.onOpenChange(false, "patrons");
      },
    });
    this.host.onOpenChange(true, "patrons");
  }

  closePatrons(): void {
    this.patrons?.close();
  }

  /** The Online menu was used up for today. */
  visitLimit(): void {
    const perDay = this.info?.free.visitsPerDay;
    void this.open(perDay ? t("membership.visitLimit", { count: perDay }) : undefined);
  }

  /** `membershipChanged` from the server, after a payment. */
  async changed(): Promise<void> {
    this.banner?.close();
    const before = this.info?.level ?? null;
    if (this.dialog?.paid()) return void this.refresh();
    // The window heard of it first, and was closed again before this arrived.
    const known = performance.now() - this.thankedAt < THANKED_MS;
    const info = await this.refresh();
    if (known) return;
    if (!info?.level || this.dialog || !this.host.quietMoment()) return this.host.toast(t("membership.thanks"));
    this.show(info, { thanksFor: { before } });
  }

  private maybeBanner(): void {
    const { info } = this;
    if (!info || this.dialog || document.hidden || !this.host.quietMoment()) return;
    const kind = bannerDue(info, readMemory(), performance.now() - this.startedAt, Date.now());
    if (!kind) return;
    remember(kind === "nudge" ? { nudgedAt: Date.now() } : { remindedFor: info.endsAt! });
    this.showBanner(kind, info);
  }

  private showBanner(kind: BannerKind, info: MembershipInfo, preview = false): void {
    this.banner?.close();
    this.banner = showMembershipBanner(notes(this.host.parent), {
      badges: kind === "nudge" ? info.levels.map((l) => l.id) : [info.level!],
      title: kind === "nudge" ? t("membership.banner.title") : t("membership.banner.endsSoon"),
      text:
        kind === "nudge"
          ? t("membership.banner.nudge", { usd: `$${info.cents.min / 100}` })
          : t("membership.until", { date: membershipDate(info.endsAt!) }),
      action: t(kind === "nudge" ? "membership.banner.look" : "membership.extend"),
      onAction: () => void this.open(undefined, preview),
    });
  }

  /** For the Admin menu's Membership tab and the dev console. */
  readonly debug = {
    refresh: (): Promise<unknown> => this.refresh(),
    /** `usedUp`: as after pressing Go with no trips left. */
    open: async (usedUp = false): Promise<void> => {
      this.close();
      await this.open(usedUp && this.info ? t("membership.visitLimit", { count: this.info.free.visitsPerDay }) : undefined, true);
    },
    /** Every window opened from now on; null pays for real again. */
    rehearse: (how: Rehearsal | null): void => {
      this.payments = how ? rehearsePayments(how, () => this.info?.nimPerDollar ?? null) : realPayments;
    },
    banner: (kind: BannerKind): void => {
      const { info } = this;
      if (!info) return;
      const shown: MembershipInfo =
        kind === "nudge" || info.level ? info : { ...info, level: "member", endsAt: Date.now() + ENDS_SOON_MS / 2 };
      this.showBanner(kind, shown, true);
    },
    /** The real decision, as if the 4 minutes are over and this browser never showed one. */
    checkBanner: async (): Promise<string> => {
      const info = await this.refresh();
      if (!info) return "No answer from the server.";
      const kind = bannerDue(info, { nudgedAt: 0, remindedFor: 0 }, Infinity, Date.now());
      if (!kind) {
        if (!info.open) return "No: membership is not on sale to you.";
        return info.level ? "No: your membership does not end within 3 days." : "No: only from Player Level 2.";
      }
      if (this.dialog || !this.host.quietMoment()) return "Due, but it waits: a window is open, or you are in a match, a Tag Round or the Wilds.";
      this.showBanner(kind, info);
      return kind === "nudge" ? "Yes: the invite." : "Yes: the reminder.";
    },
  };

  dispose(): void {
    this.disposed = true;
    window.clearInterval(this.timer);
    this.banner?.close();
    this.dialog?.close();
    this.patrons?.close();
  }
}
