import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { IChartApi, ISeriesApi, Time } from "lightweight-charts";
import { sliceChartWindow, type ChartWindow } from "@/components/market-master/chart-window";
import {
  areFairValueGapZonesEqual,
  createFrozenFairValueGapRecord,
  detectVisibleFairValueGaps,
  evaluateFrozenFairValueGaps,
  mergeFairValueGapLayers,
  resolveVisibleFairValueGapBounds,
  summarizeFrozenFairValueGaps,
  type FairValueGapCandle,
  type FairValueGapZone,
  type FrozenFairValueGapRecord,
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
  const frozenRecordsRef = useRef<FrozenFairValueGapRecord[]>([]);
  const liveZonesRef = useRef<FairValueGapZone[]>([]);
  const renderedZonesRef = useRef<FairValueGapZone[]>([]);
  const selectedIdRef = useRef<string | null>(null);
  const windowKeyRef = useRef("");
  const primitiveRef = useRef<FairValueGapsPrimitive | null>(null);
  const attachedSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const liveCountRef = useRef(0);
  const updateRef = useRef<() => void>(() => {});

  const [isFairValueGapsEnabled, setIsFairValueGapsEnabled] = useState(false);
  const [fairValueGapCount, setFairValueGapCount] = useState(0);
  const [selectedFairValueGap, setSelectedFairValueGap] =
    useState<FairValueGapZone | null>(null);
  const [frozenFairValueGapCount, setFrozenFairValueGapCount] = useState(0);
  const [frozenFairValueGapSummary, setFrozenFairValueGapSummary] = useState("");

  const syncFrozenMeta = useCallback(() => {
    const records = frozenRecordsRef.current;
    setFrozenFairValueGapCount(records.length);
    setFrozenFairValueGapSummary(summarizeFrozenFairValueGaps(records));
  }, []);

  const setLiveCount = useCallback((nextCount: number) => {
    if (liveCountRef.current !== nextCount) {
      liveCountRef.current = nextCount;
      setFairValueGapCount(nextCount);
    }
  }, []);

  const syncSelectedFromRendered = useCallback(
    (zones: readonly FairValueGapZone[]) => {
      const currentId = selectedIdRef.current;
      if (!currentId) return;
      const found = zones.find((zone) => zone.id === currentId) ?? null;
      if (!found) {
        selectedIdRef.current = null;
        primitiveRef.current?.setSelectedZoneId(null);
        setSelectedFairValueGap(null);
        return;
      }
      setSelectedFairValueGap((previous) => {
        if (
          previous &&
          previous.id === found.id &&
          Boolean(previous.frozen) === Boolean(found.frozen) &&
          (previous.sourceTimeframe ?? "") === (found.sourceTimeframe ?? "") &&
          previous.mitigated === found.mitigated
        ) {
          return previous;
        }
        return found;
      });
    },
    []
  );

  const selectFairValueGap = useCallback((zoneId: string | null) => {
    const found = zoneId
      ? renderedZonesRef.current.find((zone) => zone.id === zoneId) ?? null
      : null;
    const nextId = found ? found.id : null;
    selectedIdRef.current = nextId;
    primitiveRef.current?.setSelectedZoneId(nextId);
    setSelectedFairValueGap(found);
  }, []);

  const hitTestFairValueGap = useCallback(
    (
      x: number,
      y: number,
      fallbackSize?: { width: number; height: number }
    ): FairValueGapZone | null => {
      return primitiveRef.current?.findZoneAtPoint(x, y, fallbackSize) ?? null;
    },
    []
  );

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
    const frozenRecords = frozenRecordsRef.current;
    if (!hasLive && !frozenRecords.length) {
      if (selectedIdRef.current) {
        selectedIdRef.current = null;
        setSelectedFairValueGap(null);
      }
      return;
    }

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
      primitive.setSelectedZoneId(selectedIdRef.current);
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
      frozenRecords,
      candles,
      evaluationEnd
    );

    const mergedZones = mergeFairValueGapLayers(
      nextFrozenZones,
      nextLiveZones,
      timeframe
    );
    syncSelectedFromRendered(mergedZones);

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
  }, [chartRef, detachOverlay, seriesRef, setLiveCount, source, syncSelectedFromRendered]);

  useEffect(() => {
    updateRef.current = updateFairValueGaps;
  }, [updateFairValueGaps]);

  const clearFairValueGaps = useCallback(() => {
    detachOverlay();
  }, [detachOverlay]);

  /** Turn off live current-timeframe FVG on timeframe switch while keeping individually frozen FVGs pinned. */
  const resetLiveFairValueGaps = useCallback(() => {
    enabledRef.current = false;
    setIsFairValueGapsEnabled(false);
    liveZonesRef.current = [];
    setLiveCount(0);
    // Keep selection only if the selected zone is a frozen zone!
    if (
      selectedIdRef.current &&
      !frozenRecordsRef.current.some((record) => record.id === selectedIdRef.current)
    ) {
      selectedIdRef.current = null;
      setSelectedFairValueGap(null);
    }
    if (!frozenRecordsRef.current.length) {
      detachOverlay();
    } else {
      renderedZonesRef.current = [];
      windowKeyRef.current = "";
    }
  }, [detachOverlay, setLiveCount]);

  /** Full reset when changing symbol, entering/exiting/restarting backtest, or reloading market epoch. */
  const resetFairValueGaps = useCallback(() => {
    enabledRef.current = false;
    frozenRecordsRef.current = [];
    liveZonesRef.current = [];
    selectedIdRef.current = null;
    setIsFairValueGapsEnabled(false);
    setSelectedFairValueGap(null);
    setFrozenFairValueGapCount(0);
    setFrozenFairValueGapSummary("");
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
      if (frozenRecordsRef.current.length) {
        updateFairValueGaps();
      } else {
        selectedIdRef.current = null;
        setSelectedFairValueGap(null);
        detachOverlay();
      }
    }
  }, [detachOverlay, setLiveCount, updateFairValueGaps]);

  const toggleFreezeFairValueGapById = useCallback(
    (zoneId: string) => {
      const existingIndex = frozenRecordsRef.current.findIndex(
        (record) => record.id === zoneId
      );
      if (existingIndex !== -1) {
        frozenRecordsRef.current = frozenRecordsRef.current.filter(
          (record) => record.id !== zoneId
        );
        syncFrozenMeta();
        if (enabledRef.current || frozenRecordsRef.current.length > 0) {
          updateFairValueGaps();
        } else {
          selectedIdRef.current = null;
          setSelectedFairValueGap(null);
          detachOverlay();
        }
        return;
      }

      const target =
        liveZonesRef.current.find((zone) => zone.id === zoneId) ??
        renderedZonesRef.current.find((zone) => zone.id === zoneId);
      if (!target) return;

      const { candles, revealedCount, timeframe, timeframeSeconds } = source();
      const record = createFrozenFairValueGapRecord(
        target,
        timeframe,
        timeframeSeconds,
        candles,
        revealedCount
      );
      frozenRecordsRef.current = [...frozenRecordsRef.current, record];
      selectedIdRef.current = record.id;
      primitiveRef.current?.setSelectedZoneId(record.id);
      syncFrozenMeta();
      updateFairValueGaps();
    },
    [detachOverlay, source, syncFrozenMeta, updateFairValueGaps]
  );

  const clearAllFrozenFairValueGaps = useCallback(() => {
    if (!frozenRecordsRef.current.length) return;
    frozenRecordsRef.current = [];
    syncFrozenMeta();
    if (enabledRef.current) {
      updateFairValueGaps();
    } else {
      selectedIdRef.current = null;
      setSelectedFairValueGap(null);
      detachOverlay();
    }
  }, [detachOverlay, syncFrozenMeta, updateFairValueGaps]);

  const handleToolbarFreezeAction = useCallback(() => {
    if (selectedIdRef.current) {
      toggleFreezeFairValueGapById(selectedIdRef.current);
      return;
    }
    if (frozenRecordsRef.current.length > 0) {
      clearAllFrozenFairValueGaps();
    }
  }, [clearAllFrozenFairValueGaps, toggleFreezeFairValueGapById]);

  useEffect(() => detachOverlay, [detachOverlay]);

  return {
    isFairValueGapsEnabled,
    fairValueGapCount,
    selectedFairValueGap,
    frozenFairValueGapCount,
    frozenFairValueGapSummary,
    selectFairValueGap,
    hitTestFairValueGap,
    toggleFairValueGaps,
    toggleFreezeFairValueGapById,
    clearAllFrozenFairValueGaps,
    handleToolbarFreezeAction,
    updateFairValueGaps,
    clearFairValueGaps,
    resetLiveFairValueGaps,
    resetFairValueGaps,
  };
}
