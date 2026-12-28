import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { IChartApi, ISeriesApi, Time } from "lightweight-charts";
import { sliceChartWindow, type ChartWindow } from "@/components/market-master/chart-window";
import {
  areFairValueGapZonesEqual,
  createFrozenFairValueGapSnapshot,
  detectVisibleFairValueGaps,
  evaluateFrozenFairValueGaps,
  mergeFairValueGapLayers,
  resolveVisibleFairValueGapBounds,
  type FairValueGapCandle,
  type FairValueGapZone,
  type FrozenFairValueGapSnapshot,
} from "@/components/market-master/fair-value-gaps";
import { FairValueGapsPrimitive } from "@/components/market-master/fair-value-gaps-primitive";

export type FairValueGapSource = {
  candles: readonly FairValueGapCandle[];
  revealedCount: number;
  window: ChartWindow;
  timeframe: string;
  timeframeSeconds: number;
  isBacktestMode?: boolean;
  suppressed?: boolean;
};

export type FrozenFairValueGapInfo = {
  timeframe: string;
  count: number;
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
  const frozenSnapshotRef = useRef<FrozenFairValueGapSnapshot | null>(null);
  const liveZonesRef = useRef<FairValueGapZone[]>([]);
  const renderedZonesRef = useRef<FairValueGapZone[]>([]);
  const windowKeyRef = useRef("");
  const primitiveRef = useRef<FairValueGapsPrimitive | null>(null);
  const attachedSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const liveCountRef = useRef(0);
  const updateRef = useRef<() => void>(() => {});

  const [isFairValueGapsEnabled, setIsFairValueGapsEnabled] = useState(false);
  const [fairValueGapCount, setFairValueGapCount] = useState(0);
  const [frozenFairValueGapInfo, setFrozenFairValueGapInfo] =
    useState<FrozenFairValueGapInfo | null>(null);

  const setLiveCount = useCallback((nextCount: number) => {
    if (liveCountRef.current !== nextCount) {
      liveCountRef.current = nextCount;
      setFairValueGapCount(nextCount);
    }
  }, []);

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
    renderedZonesRef.current = [];
    windowKeyRef.current = "";
  }, [seriesRef]);

  const updateFairValueGaps = useCallback(() => {
    const hasLive = enabledRef.current;
    const frozenSnapshot = frozenSnapshotRef.current;
    if (!hasLive && !frozenSnapshot) return;

    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const {
      candles,
      revealedCount,
      window,
      timeframe,
      isBacktestMode,
      suppressed,
    } = source();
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

    const nextLiveZones = hasLive
      ? detectVisibleFairValueGaps(candles, visibleStart, visibleEnd)
      : [];
    liveZonesRef.current = nextLiveZones;
    setLiveCount(hasLive ? nextLiveZones.length : 0);

    const evaluationEnd = isBacktestMode ? revealedCount : visibleEnd;
    const nextFrozenZones = evaluateFrozenFairValueGaps(
      frozenSnapshot,
      candles,
      evaluationEnd
    );

    const mergedZones = mergeFairValueGapLayers(
      nextFrozenZones,
      nextLiveZones,
      timeframe
    );
    const clampedWindow: ChartWindow = {
      from: Math.max(0, Math.min(revealedCount, window.from)),
      to: Math.max(0, Math.min(revealedCount, window.to)),
    };
    const firstWindowTime = candles[clampedWindow.from]?.time ?? 0;
    const lastWindowTime =
      clampedWindow.to > clampedWindow.from
        ? candles[clampedWindow.to - 1]?.time ?? 0
        : 0;
    const nextWindowKey = `${timeframe}:${clampedWindow.from}:${clampedWindow.to}:${firstWindowTime}:${lastWindowTime}`;

    if (
      windowKeyRef.current === nextWindowKey &&
      areFairValueGapZonesEqual(renderedZonesRef.current, mergedZones)
    ) {
      return;
    }

    windowKeyRef.current = nextWindowKey;
    renderedZonesRef.current = mergedZones;
    const windowCandles = sliceChartWindow(candles, clampedWindow);
    primitiveRef.current?.setZones(mergedZones, windowCandles);
  }, [chartRef, detachOverlay, seriesRef, setLiveCount, source]);

  useEffect(() => {
    updateRef.current = updateFairValueGaps;
  }, [updateFairValueGaps]);

  const clearFairValueGaps = useCallback(() => {
    detachOverlay();
  }, [detachOverlay]);

  /** Turn off live current-timeframe FVG on timeframe switch while keeping frozen HTF FVGs pinned. */
  const resetLiveFairValueGaps = useCallback(() => {
    enabledRef.current = false;
    setIsFairValueGapsEnabled(false);
    liveZonesRef.current = [];
    setLiveCount(0);
    if (!frozenSnapshotRef.current) {
      detachOverlay();
    } else {
      renderedZonesRef.current = [];
      windowKeyRef.current = "";
    }
  }, [detachOverlay, setLiveCount]);

  /** Full reset when changing symbol, entering/exiting/restarting backtest, or reloading market epoch. */
  const resetFairValueGaps = useCallback(() => {
    enabledRef.current = false;
    frozenSnapshotRef.current = null;
    liveZonesRef.current = [];
    setIsFairValueGapsEnabled(false);
    setFrozenFairValueGapInfo(null);
    setLiveCount(0);
    detachOverlay();
  }, [detachOverlay, setLiveCount]);

  const toggleFairValueGaps = useCallback(() => {
    const next = !enabledRef.current;
    enabledRef.current = next;
    setIsFairValueGapsEnabled(next);
    if (next) {
      updateFairValueGaps();
    } else {
      liveZonesRef.current = [];
      setLiveCount(0);
      if (frozenSnapshotRef.current) {
        updateFairValueGaps();
      } else {
        detachOverlay();
      }
    }
  }, [detachOverlay, setLiveCount, updateFairValueGaps]);

  const toggleFreezeFairValueGaps = useCallback(() => {
    if (frozenSnapshotRef.current) {
      frozenSnapshotRef.current = null;
      setFrozenFairValueGapInfo(null);
      if (enabledRef.current) {
        updateFairValueGaps();
      } else {
        detachOverlay();
      }
      return;
    }

    if (!enabledRef.current || !liveZonesRef.current.length) return;
    const { candles, revealedCount, timeframe, timeframeSeconds } = source();
    const snapshot = createFrozenFairValueGapSnapshot(
      liveZonesRef.current,
      timeframe,
      timeframeSeconds,
      candles,
      revealedCount
    );
    frozenSnapshotRef.current = snapshot;
    setFrozenFairValueGapInfo({
      timeframe: snapshot.timeframe,
      count: snapshot.zones.length,
    });
    updateFairValueGaps();
  }, [detachOverlay, source, updateFairValueGaps]);

  useEffect(() => detachOverlay, [detachOverlay]);

  return {
    isFairValueGapsEnabled,
    fairValueGapCount,
    frozenFairValueGapInfo,
    toggleFairValueGaps,
    toggleFreezeFairValueGaps,
    updateFairValueGaps,
    clearFairValueGaps,
    resetLiveFairValueGaps,
    resetFairValueGaps,
  };
}
