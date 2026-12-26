export type FairValueGapDirection = "bullish" | "bearish";

export type FairValueGapCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type FairValueGapZone = {
  id: string;
  direction: FairValueGapDirection;
  /** C1 candle timestamp (left edge of the FVG box). */
  startTime: number;
  /** C2 impulse candle timestamp. */
  impulseTime: number;
  /** C3 confirmation candle timestamp. */
  confirmTime: number;
  /** First subsequent visible candle timestamp that fully mitigated the gap, or null if open. */
  mitigatedTime: number | null;
  /** Lower price boundary (C1.high for bullish, C3.high for bearish). */
  lower: number;
  /** Upper price boundary (C3.low for bullish, C1.low for bearish). */
  upper: number;
  /** Consequent Encroachment (50% midpoint). */
  ce: number;
  /** True when a subsequent candle inside the evaluated range has fully filled the gap. */
  mitigated: boolean;
  /** Gap size divided by local ATR (0 when ATR is zero/unavailable). */
  atrRatio: number;
};

export type FairValueGapOptions = {
  atrPeriod?: number;
  minGapAtrRatio?: number;
};

/**
 * Distinct from candlesticks (#10b981 / #ef4444), support/resistance (#60a5fa / #c084fc),
 * automatic pens/segments (#ffff00 / #00ff00), liquidity (#f59e0b / #38bdf8), and manual blue (#2962ff).
 */
export const FVG_COLORS = {
  bullish: "#2dd4bf",
  bearish: "#f472b6",
} as const;

export const DEFAULT_FVG_ATR_PERIOD = 14;
export const DEFAULT_FVG_MIN_GAP_ATR_RATIO = 0.2;

/**
 * Resolves the source-array [visibleStart, visibleEnd) slice for the chart's current
 * logical viewport, strictly clamped to revealedCount so backtest/replay never peeks ahead.
 */
export function resolveVisibleFairValueGapBounds(
  window: { from: number; to: number },
  logicalRange: { from: number; to: number } | null | undefined,
  revealedCount: number
): { visibleStart: number; visibleEnd: number } {
  const safeRevealed = Number.isFinite(revealedCount)
    ? Math.max(0, Math.floor(revealedCount))
    : 0;
  if (safeRevealed === 0) return { visibleStart: 0, visibleEnd: 0 };

  const rawStart =
    logicalRange && Number.isFinite(logicalRange.from)
      ? window.from + Math.floor(logicalRange.from)
      : window.from;
  const rawEnd =
    logicalRange && Number.isFinite(logicalRange.to)
      ? window.from + Math.ceil(logicalRange.to) + 1
      : window.to;

  const visibleStart = Math.max(0, Math.min(safeRevealed, rawStart));
  const visibleEnd = Math.max(visibleStart, Math.min(safeRevealed, rawEnd));
  return { visibleStart, visibleEnd };
}

/**
 * Detects 3-candle Fair Value Gaps (C1, C2, C3) inside [visibleStart, visibleEnd).
 * Uses up to `atrPeriod` candles prior to `visibleStart` solely to warm up local ATR
 * for lightweight noise filtering, and never reads candles at or beyond `visibleEnd`.
 */
export function detectVisibleFairValueGaps(
  candles: readonly FairValueGapCandle[],
  visibleStart: number,
  visibleEnd: number,
  options: FairValueGapOptions = {}
): FairValueGapZone[] {
  const length = candles.length;
  const start = Number.isFinite(visibleStart)
    ? Math.max(0, Math.min(length, Math.floor(visibleStart)))
    : 0;
  const end = Number.isFinite(visibleEnd)
    ? Math.max(start, Math.min(length, Math.ceil(visibleEnd)))
    : start;
  const visibleCount = end - start;
  if (visibleCount < 3) return [];

  const atrPeriod = Math.max(1, Math.floor(options.atrPeriod ?? DEFAULT_FVG_ATR_PERIOD));
  const minGapAtrRatio = Math.max(
    0,
    Number.isFinite(options.minGapAtrRatio)
      ? Number(options.minGapAtrRatio)
      : DEFAULT_FVG_MIN_GAP_ATR_RATIO
  );

  // Prefix sums of True Range starting `atrPeriod` bars before the visible start
  // keep local ATR lookup O(1) while stabilizing filtering at the left viewport edge.
  const trStart = Math.max(0, start - atrPeriod);
  const trLength = end - trStart;
  const trPrefix = new Float64Array(trLength + 1);
  for (let offset = 0; offset < trLength; offset += 1) {
    const idx = trStart + offset;
    const candle = candles[idx];
    let tr = 0;
    if (candle && Number.isFinite(candle.high) && Number.isFinite(candle.low)) {
      const highLow = Math.max(0, candle.high - candle.low);
      const prevClose = idx > 0 ? candles[idx - 1]?.close : NaN;
      tr = Number.isFinite(prevClose)
        ? Math.max(
            highLow,
            Math.abs(candle.high - prevClose),
            Math.abs(candle.low - prevClose)
          )
        : highLow;
    }
    trPrefix[offset + 1] = trPrefix[offset] + tr;
  }

  // Suffix extrema let us skip mitigation scans in O(1) for unmitigated zones.
  const suffixMinLow = new Float64Array(visibleCount);
  const suffixMaxHigh = new Float64Array(visibleCount);
  for (let offset = visibleCount - 1; offset >= 0; offset -= 1) {
    const candle = candles[start + offset];
    const low = candle && Number.isFinite(candle.low) ? candle.low : Number.POSITIVE_INFINITY;
    const high = candle && Number.isFinite(candle.high) ? candle.high : Number.NEGATIVE_INFINITY;
    if (offset === visibleCount - 1) {
      suffixMinLow[offset] = low;
      suffixMaxHigh[offset] = high;
    } else {
      suffixMinLow[offset] = Math.min(low, suffixMinLow[offset + 1]);
      suffixMaxHigh[offset] = Math.max(high, suffixMaxHigh[offset + 1]);
    }
  }

  const zones: FairValueGapZone[] = [];

  for (let i = start + 1; i < end - 1; i += 1) {
    const c1 = candles[i - 1];
    const c2 = candles[i];
    const c3 = candles[i + 1];
    if (
      !c1 ||
      !c2 ||
      !c3 ||
      !Number.isFinite(c1.time) ||
      !Number.isFinite(c2.time) ||
      !Number.isFinite(c3.time) ||
      !Number.isFinite(c1.high) ||
      !Number.isFinite(c1.low) ||
      !Number.isFinite(c3.high) ||
      !Number.isFinite(c3.low)
    ) {
      continue;
    }

    let direction: FairValueGapDirection | null = null;
    let lower = 0;
    let upper = 0;
    if (c1.high < c3.low) {
      direction = "bullish";
      lower = c1.high;
      upper = c3.low;
    } else if (c1.low > c3.high) {
      direction = "bearish";
      lower = c3.high;
      upper = c1.low;
    }
    if (!direction) continue;

    const gap = upper - lower;
    if (!(gap > 0)) continue;

    // Local ATR over the bars immediately preceding the impulse candle C2.
    const atrWindowStart = Math.max(trStart, i - atrPeriod);
    const atrCount = i - atrWindowStart;
    const atr =
      atrCount > 0
        ? (trPrefix[i - trStart] - trPrefix[atrWindowStart - trStart]) / atrCount
        : 0;
    if (atr > 0 && gap < atr * minGapAtrRatio) continue;

    let mitigatedTime: number | null = null;
    const scanStart = i + 2;
    if (scanStart < end) {
      const scanOffset = scanStart - start;
      const canMitigate =
        direction === "bullish"
          ? suffixMinLow[scanOffset] <= lower
          : suffixMaxHigh[scanOffset] >= upper;
      if (canMitigate) {
        for (let j = scanStart; j < end; j += 1) {
          const bar = candles[j];
          if (!bar || !Number.isFinite(bar.time)) continue;
          const filled =
            direction === "bullish"
              ? Number.isFinite(bar.low) && bar.low <= lower
              : Number.isFinite(bar.high) && bar.high >= upper;
          if (filled) {
            mitigatedTime = bar.time;
            break;
          }
        }
      }
    }

    zones.push({
      id: `fvg_${direction}_${c1.time}_${c3.time}`,
      direction,
      startTime: c1.time,
      impulseTime: c2.time,
      confirmTime: c3.time,
      mitigatedTime,
      lower,
      upper,
      ce: (lower + upper) / 2,
      mitigated: mitigatedTime !== null,
      atrRatio: atr > 0 ? gap / atr : 0,
    });
  }

  return zones;
}

export function areFairValueGapZonesEqual(
  left: readonly FairValueGapZone[],
  right: readonly FairValueGapZone[]
): boolean {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i];
    const b = right[i];
    if (
      a.id !== b.id ||
      a.direction !== b.direction ||
      a.startTime !== b.startTime ||
      a.mitigatedTime !== b.mitigatedTime ||
      a.lower !== b.lower ||
      a.upper !== b.upper ||
      a.ce !== b.ce ||
      a.mitigated !== b.mitigated
    ) {
      return false;
    }
  }
  return true;
}
