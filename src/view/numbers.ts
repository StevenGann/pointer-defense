import { Container, Text } from 'pixi.js';
import { FONT, PAL, worldToPixel, type Layout } from './chrome.ts';
import { SHIELD_COLOR } from './board.ts';
import { t } from '../i18n/index.ts';
import type { RunState } from '../core/state.ts';

/**
 * Floating damage numbers. Pure view: the wiring feeds it `damage` events via `addDamage` and it
 * renders short-lived labels that rise 12px over 30 ticks and fade in the last 10. Weak-point hits
 * are larger and navy; everything else is black. Capped at 40 live numbers, dropping the oldest.
 */

const LIFE_TICKS = 30;
const FADE_TICKS = 10;
const RISE_PX = 12;
const CAP = 40;
/**
 * Plain hits on one enemy inside this window add into its live number instead of stacking a new one.
 * A Laser hits every few ticks; without this a single target under a beam printed a column of
 * numbers that read as a black smear (docs/COMBAT-FX.md, 'Readability in a crowd').
 */
export const MERGE_TICKS = 12;
/**
 * A merged number redraws its text at most this often. Every new string is a canvas raster and a
 * texture upload; a sum that changed every frame on 40 labels cost 25 ms a frame at 800 enemies.
 */
export const REFRESH_TICKS = 6;

/** The loud colour crits pop in, so a lucky streak reads at a glance. */
const CRIT_COLOR = 0xff3300;

interface Float {
  x: number;
  y: number;
  amount: number;
  weak: boolean;
  crit: boolean;
  shield: boolean;
  bornTick: number;
  /** The amount on screen, which trails `amount` by up to `REFRESH_TICKS` while hits merge in. */
  shown: number;
  shownTick: number;
}

/** Whether a new plain hit at `tick` joins a float born at `bornTick`. */
export function mergesInto(bornTick: number, tick: number): boolean {
  return tick - bornTick >= 0 && tick - bornTick < MERGE_TICKS;
}

function formatAmount(n: number): string {
  const rounded = Math.round(n);
  return Math.abs(n - rounded) < 1e-6 ? String(rounded) : n.toFixed(1);
}

/** Damage numbers grow with the size of the hit (log-scaled), so a 6 and a 90 read at a glance. */
function damageFontSize(amount: number, weak: boolean, crit: boolean): number {
  const base = weak || crit ? 16 : 12;
  const scale = Math.min(2.2, 0.85 + 0.4 * Math.log10(Math.max(1, amount) + 1));
  return Math.round(base * scale);
}

export class FloatingNumbersView {
  readonly root = new Container();
  private active: Float[] = [];
  private readonly texts: Text[] = [];
  /** Enemy id -> its newest plain float, so a merge is a map lookup and not a scan. */
  private readonly latest = new Map<number, Float>();

  /** How many numbers are live right now (after merging, before the draw's cap). */
  get liveCount(): number {
    return this.active.length;
  }

  /**
   * Queue a damage number. With an enemy `id`, a plain hit joins that enemy's number when one was
   * born in the last `MERGE_TICKS`; the number keeps its place and its clock and shows the sum.
   * Weak-point hits and crits always get their own number: they are the pointer's feedback.
   */
  addDamage(x: number, y: number, amount: number, weak: boolean, crit: boolean, tick: number, id?: number): void {
    const plain = !weak && !crit;
    if (id !== undefined && plain) {
      const prev = this.latest.get(id);
      if (prev !== undefined && mergesInto(prev.bornTick, tick)) {
        prev.amount += amount;
        return;
      }
    }
    const f: Float = { x, y, amount, weak, crit, shield: false, bornTick: tick, shown: amount, shownTick: tick };
    this.active.push(f);
    if (id !== undefined && plain) this.latest.set(id, f);
  }

  addShield(x: number, y: number, amount: number, tick: number): void {
    this.active.push({ x, y, amount, weak: false, crit: false, shield: true, bornTick: tick, shown: amount, shownTick: tick });
  }

  draw(state: RunState, layout: Layout): void {
    const now = state.tick;
    this.active = this.active.filter((f) => now - f.bornTick < LIFE_TICKS);
    if (this.active.length > CAP) this.active.splice(0, this.active.length - CAP);
    // Forget merge targets that expired or were dropped by the cap, so a hit never joins a number
    // that is no longer drawn.
    for (const [id, f] of this.latest) {
      if (!mergesInto(f.bornTick, now) || !this.active.includes(f)) this.latest.delete(id);
    }

    while (this.texts.length < this.active.length) {
      // A 2 px light outline keeps a number readable over a dark enemy and over another number.
      const t = new Text({ style: { fontFamily: FONT, fontWeight: 'bold', stroke: { color: PAL.highlight, width: 2, join: 'round' } } });
      t.anchor.set(0.5, 1);
      this.root.addChild(t);
      this.texts.push(t);
    }

    for (let i = 0; i < this.active.length; i++) {
      const f = this.active[i];
      const text = this.texts[i];
      const age = now - f.bornTick;
      if (f.shown !== f.amount && now - f.shownTick >= REFRESH_TICKS) {
        f.shown = f.amount;
        f.shownTick = now;
      }
      const p = worldToPixel(layout, f.x, f.y);
      text.style.fill = f.shield ? SHIELD_COLOR : f.crit ? CRIT_COLOR : f.weak ? 0x000080 : PAL.text;
      text.style.fontSize = f.shield ? 12 : damageFontSize(f.shown, f.weak, f.crit);
      const amount = formatAmount(f.shown);
      text.text = f.shield ? t('screen.number.shield', { amount }) : f.crit ? t('screen.number.crit', { amount }) : amount;
      text.alpha = age >= LIFE_TICKS - FADE_TICKS ? (LIFE_TICKS - age) / FADE_TICKS : 1;
      text.position.set(p.x, p.y - (RISE_PX * age) / LIFE_TICKS);
      text.visible = true;
    }
    for (let i = this.active.length; i < this.texts.length; i++) {
      this.texts[i].visible = false;
    }
  }

  /** Drop every live float and hide every pooled text (docs/RUN-VISUAL-RESET.md). */
  reset(): void {
    this.active.length = 0;
    this.latest.clear();
    for (const text of this.texts) text.visible = false;
  }
}
