import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { IChartApi, ISeriesApi, Time } from "lightweight-charts";
import type { ChartWindow } from "@/components/market-master/chart-window";
import {
  areFairValueGapZonesEqual,
  detectVisibleFairValueGaps,
  resolveVisibleFairValueGapBounds,
  type FairValueGapCandle,
  type FairValueGapZone,
} from "@/components/market-master/fair-value-gaps";
import { FairValueGapsPrimitive } from "@/components/market-master/fair-value-gaps-primitive";

export type FairValueGapSource = {
  candles: readonly FairValueGapCandle[];
  revealedCount: number;
  window: ChartWindow;
  suppressed?: boolean;
};

type UseFairValueGapsArgs = {
  chartRef: RefObject<IChartApi | null>;
  seriesRef: RefObject<ISeriesApi<"Candlestick", Time> | null>;
  source: () => FairValueGapSource;
};

export function useFairValueGaps({
  chartRef,
  seriesRef,
  source,
}: UseFairValueGapsArgs) {
  const enabledRef = useRef(false);
  const primitiveRef = useRef<FairValueGapsPrimitive | null>(null);
  const attachedSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const zonesRef = useRef<FairValueGapZone[]>([]);
  const countRef = useRef(0);
  const updateRef = useRef<() => void>(() => {});

  const [isFairValueGapsEnabled, setIsFairValueGapsEnabled] = useState(false);
  const [fairValueGapCount, setFairValueGapCount] = useState(0);

  const detachOverlay = useCallback(() => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    const primitive = primitiveRef.current;
    const targetSeries = attachedSeriesRef.current ?? seriesRef.current;
    if (primitive && targetSeries) {
      try {
        targetSeries.detachPrimitive(primitive);
      } catch {
        // The chart/series may already have been disposed during teardown.
      }
    }
    primitiveRef.current = null;
    attachedSeriesRef.current = null;
    zonesRef.current = [];
    if (countRef.current !== 0) {
      countRef.current = 0;
      setFairValueGapCount(0);
    }
  }, [seriesRef]);

  const updateFairValueGaps = useCallback(() => {
    if (!enabledRef.current) return;
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const { candles, revealedCount, window, suppressed } = source();
    if (suppressed) return;

    // Attach (or re-attach after a chart rebuild) and subscribe to viewport changes.
    if (!primitiveRef.current || attachedSeriesRef.current !== series) {
      detachOverlay();
      const primitive = new FairValueGapsPrimitive();
      series.attachPrimitive(primitive);
      primitiveRef.current = primitive;
      attachedSeriesRef.current = series;

      const timeScale = chart.timeScale();
      const handleRangeChange = () => {
        updateRef.current();
      };
      timeScale.subscribeVisibleLogicalRangeChange(handleRangeChange);
      unsubscribeRef.current = () => {
        try {
          timeScale.unsubscribeVisibleLogicalRangeChange(handleRangeChange);
        } catch {
          // Chart already removed.
        }
      };
    }

    const logicalRange = chart.timeScale().getVisibleLogicalRange();
    const { visibleStart, visibleEnd } = resolveVisibleFairValueGapBounds(
      window,
      logicalRange,
      revealedCount
    );
    const nextZones = detectVisibleFairValueGaps(candles, visibleStart, visibleEnd);

    if (areFairValueGapZonesEqual(zonesRef.current, nextZones)) return;
    zonesRef.current = nextZones;
    primitiveRef.current?.setZones(nextZones);
    if (countRef.current !== nextZones.length) {
      countRef.current = nextZones.length;
      setFairValueGapCount(nextZones.length);
    }
  }, [chartRef, detachOverlay, seriesRef, source]);

  useEffect(() => {
    updateRef.current = updateFairValueGaps;
  }, [updateFairValueGaps]);

  const clearFairValueGaps = useCallback(() => {
    detachOverlay();
  }, [detachOverlay]);

  const resetFairValueGaps = useCallback(() => {
    enabledRef.current = false;
    setIsFairValueGapsEnabled(false);
    detachOverlay();
  }, [detachOverlay]);

  const toggleFairValueGaps = useCallback(() => {
    const next = !enabledRef.current;
    enabledRef.current = next;
    setIsFairValueGapsEnabled(next);
    if (next) updateFairValueGaps();
    else detachOverlay();
  }, [detachOverlay, updateFairValueGaps]);

  useEffect(() => detachOverlay, [detachOverlay]);

  return {
    isFairValueGapsEnabled,
    fairValueGapCount,
    toggleFairValueGaps,
    updateFairValueGaps,
    clearFairValueGaps,
    resetFairValueGaps,
  };
}
