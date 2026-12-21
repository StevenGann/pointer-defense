import { textWidth } from './metrics.ts';
import { Container, Graphics, Text } from 'pixi.js';
import { SKIN, PAL, FONT, FONT_SIZE, type Layout, type Rect } from './chrome.ts';
import { t } from '../i18n/index.ts';
import { enemyName } from '../i18n/names.ts';
import { secondsToTicks } from '../core/time.ts';
import { surgePlanAt, type SurgePlan } from '../core/surges.ts';
import { prefersReducedMotion } from '../core/save.ts';
import type { RunState } from '../core/state.ts';

/**
 * The surge announcement banner (docs/THEMED-WAVES.md "The announcement").
 *
 * A surge is announced one wave ahead in the next-wave preview (see hud.ts) and again, front and
 * centre, when the wave starts. This module owns the banner: its text, its geometry and the transient
 * view that shows it. It is presentation-only — it never touches the sim, takes no input, and a
 * pointer press lands on whatever is underneath it.
 */

/** How long the banner stays up: three seconds, self-dismissing, no input required. */
export const SURGE_BANNER_TICKS = secondsToTicks(3);

/** The entry animation length in ticks, for both variants. */
const ENTER_TICKS = 8;

/** How far the slide variant drops in from above, in pixels. */
const SLIDE_PX = 24;

export type SurgeBannerVariant = 'slide' | 'fade';

/** Reduced motion fades the banner in; the default slides it down from just above its resting place. */
export function surgeBannerVariant(reducedMotion: boolean): SurgeBannerVariant {
  return reducedMotion ? 'fade' : 'slide';
}

/**
 * The surge plan a started wave announces, or null for a normal wave. This is the one place a wave
 * start is turned into a banner: wave 10 (forced) and every rolled surge resolve here, a normal wave
 * resolves to null and shows nothing.
 */
export function surgeBannerPlan(wave: number, seed: number): SurgePlan | null {
  return surgePlanAt(wave, seed);
}

/** The banner's one line: "{theme} SURGE — {count} {boss}", or just "{theme} SURGE" with no tail. */
export function surgeBannerText(plan: SurgePlan): string {
  if (plan.tail > 0 && plan.boss !== null) {
    return t('hud.surge.bannerBosses', { theme: enemyName(plan.creep), count: plan.tail, boss: enemyName(plan.boss) });
  }
  return t('hud.surge.banner', { theme: enemyName(plan.creep) });
}

/** The banner's resting rect: front and centre of the board column. */
export function surgeBannerRect(l: Layout): Rect {
  const w = Math.max(220, Math.min(360, l.boardCol.w - 48));
  const h = 48;
  return {
    x: l.boardCol.x + Math.floor((l.boardCol.w - w) / 2),
    y: l.boardCol.y + Math.floor((l.boardCol.h - h) / 2),
    w,
    h,
  };
}

export class SurgeBannerView {
  readonly root = new Container();
  private readonly g = new Graphics();
  private readonly text = new Text({
    text: '',
    style: { fontFamily: FONT, fontSize: FONT_SIZE.body, fill: PAL.titleInverse, fontWeight: 'bold' },
  });
  private plan: SurgePlan | null = null;
  private bornTick = 0;
  readonly variant: SurgeBannerVariant;

  constructor(variant: SurgeBannerVariant = surgeBannerVariant(prefersReducedMotion())) {
    this.variant = variant;
    this.text.anchor.set(0.5, 0.5);
    this.root.addChild(this.g, this.text);
  }

  /** Show the banner for `plan`, timing its three seconds from `tick`. */
  show(plan: SurgePlan, tick: number): void {
    this.plan = plan;
    this.bornTick = tick;
    this.text.text = surgeBannerText(plan);
  }

  /** Ticks since the current banner appeared, or -1 when there is none. */
  age(tick: number): number {
    return this.plan === null ? -1 : tick - this.bornTick;
  }

  /** Whether the banner is still on screen at `tick`. */
  visible(tick: number): boolean {
    return this.plan !== null && this.age(tick) < SURGE_BANNER_TICKS;
  }

  draw(state: RunState, l: Layout): void {
    const g = this.g;
    g.clear();
    if (!this.visible(state.tick)) {
      this.plan = null;
      this.text.text = '';
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    const age = this.age(state.tick);
    const rect = surgeBannerRect(l);

    // Entry: slide down from above, or fade in under reduced motion (no flashing in either).
    if (this.variant === 'fade') {
      this.root.alpha = Math.min(1, age / ENTER_TICKS);
      this.root.position.set(0, 0);
    } else {
      this.root.alpha = 1;
      this.root.position.set(0, -Math.round((1 - Math.min(1, age / ENTER_TICKS)) * SLIDE_PX));
    }

    SKIN.frame(g, rect, true);
    g.rect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4).fill(PAL.dark);
    const labelWidth = textWidth(this.text.text, FONT_SIZE.body, { bold: true });
    this.text.scale.x = Math.min(1, (rect.w - 16) / Math.max(1, labelWidth));
    this.text.position.set(rect.x + Math.floor(rect.w / 2), rect.y + Math.floor(rect.h / 2));
  }
}
