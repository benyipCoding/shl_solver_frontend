// @ts-nocheck
"use client";

import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IPriceLine,
  type Time,
} from "lightweight-charts";

import { MarketMasterOverlays } from "@/components/market-master/MarketMasterOverlays";
import { MarketWorkspace } from "@/components/market-master/MarketWorkspace";
import {
  KlineRepairSelectOverlay,
  type KlineRepairRange,
} from "@/components/market-master/KlineRepairSelectOverlay";
import {
  PendingMarketChangeDialog,
  type PendingMarketChange,
} from "@/components/market-master/PendingMarketChangeDialog";
import {
  TradeCloseConfirmDialog,
  type PendingTradeClose,
} from "@/components/market-master/TradeCloseConfirmDialog";
import { TopBar } from "@/components/market-master/TopBar";
import { useRealtimeMarket } from "@/hooks/useRealtimeMarket";
import { applyRealtimeCandles, type MarketDataMode } from "./realtime-data";
import { useBrokerTrading } from "@/hooks/useBrokerTrading";
import { brokerHistoryTrades } from "./broker-trading";
import { BrokerTradeManagement, BrokerCloseAllDialog } from "./BrokerTradeTerminal";
import { BrokerTradeHistoryModal } from "./BrokerTradeHistoryModal";
import {
  getDefaultSymbol,
  INITIAL_FAVORITES,
  persistLastSymbol,
} from "@/components/market-master/SymbolSearchSelect";
import { useAuth } from "@/context/AuthContext";
import { useFetch } from "@/context/FetchContext";
import toast from "react-hot-toast";
import {
  ShapePrimitive,
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  distToSegmentSquared,
} from "@/components/market-master/chart-utils";
import { loadSymbolDrawings, saveSymbolDrawings } from "./drawing-persistence";
import { useAutomaticPens } from "@/hooks/useAutomaticPens";
import { useAutomaticPenTrading } from "@/hooks/useAutomaticPenTrading";
import type { AutomaticPenEvent } from "./automatic-pen-trading";
import { AUTOMATIC_TRADING_STORAGE_KEY, DEFAULT_AUTOMATIC_TRADING_CONFIG, readAutomaticTradingConfig, type AutomaticTradingConfig } from "./automatic-trading-config";
import { AutomaticTradingConfigModal } from "./AutomaticTradingConfigModal";
import { AutomaticTradingRunDialog, type AutomaticRunView } from "./AutomaticTradingRunDialog";
import { runAutomaticTradingBatch } from "./automatic-trading-runner";
import { createAutomaticTradeBook } from "./automatic-trade-book";
import { CHART_WINDOW_BARS, CHART_WINDOW_EDGE, exactCandleIndex, selectChartWindow, sliceChartWindow, type ChartWindow } from "./chart-window";
import { bindChartPanGuard } from "./chart-pan-guard";
import type { AutomaticPenMode } from "./automatic-pens";
import { AUTOMATIC_PEN_FAILURE_REASON, AUTOMATIC_PEN_SHORT_EXIT_REASON, automaticPenShortExitUnits, planAutomaticPenOrder, resolveAutomaticPenExit, shouldExitAutomaticPenOnFailedBreakout, trailAutomaticPenStops } from "./automatic-pen-risk";
// 分笔动能暂时停用；恢复步骤见 pen-momentum.md。
// import { usePenMomentum } from "@/hooks/usePenMomentum";
// import { PenMomentumPanel } from "@/components/market-master/PenMomentumPanel";
import { useAutomaticSegments } from "@/hooks/useAutomaticSegments";
import { useSupportResistanceZones } from "@/hooks/useSupportResistanceZones";
import { useFairValueGaps } from "@/hooks/useFairValueGaps";
import { SupportResistancePanel } from "./SupportResistancePanel";
import type { SupportResistanceHistoryPage } from "./support-resistance-auto";
import {
  AI_ZONE_STYLES,
  buildChartInsight,
  buildProfileDiagnosis,
  buildSingleTradeDiagnosis,
  MOCK_AI_DELAY_MS,
  PROFILE_INSUFFICIENT_TEXT,
  PROFILE_MIN_CLOSED_TRADES,
} from "@/components/market-master/mock-ai";
import {
  CANDLE_TOOLTIP_OFFSET,
  DEFAULT_TIMEFRAME,
  INITIAL_BACKTEST_BALANCE,
  INITIAL_VISIBLE_COUNT,
  MIN_BACKTEST_CANDLES,
  MIN_FORWARD_CANDLES,
  SELECTED_LINE_WIDTH_BOOST,
  getTimeframeOptions,
  isSupportedTimeframe,
  resolveTimeframeForMode,
  applySyncedCrosshair,
  isCrosshairRefreshEcho,
  replaceMacdSeriesData,
  cloneIndicatorConfig,
  createDefaultIndicatorConfig,
  createInitialAiReviewModal,
  findPointByTime,
  formatChartTimeLabel,
  getDefaultRiskDistance,
  getInstrumentProfile,
  getIntervalByTimeframe,
  getTimeframeByInterval,
  loadPersistedIndicatorConfig,
  persistLastTimeframe,
  persistIndicatorConfig,
  resolveLastTimeframe,
  type InstrumentContext,
} from "@/components/market-master/market-config";
import {
  KLINE_FORWARD_PREFETCH_BARS,
  KLINE_HISTORY_EDGE_BARS,
  KLINE_PAGE_SIZE,
  fetchKlinePage,
  fetchRealtimeKlinePage,
  mergeCandleData,
  appendCandlePage,
  normalizeCandles,
  shouldLoadOlderKlines,
  toVolumePoint,
  buildVolumeData,
  windowsOverlapOrTouch,
  type KlinePageMeta,
  type NormalizedCandle,
} from "@/components/market-master/market-data";
import { prepareRandomBacktestStart } from "./backtest-start";
import {
  captureTimeframeViewportAnchor,
  resolveTimeframeViewportRange,
  timeframeViewportIsLoaded,
  type TimeframeViewportAnchor,
} from "@/components/market-master/timeframe-viewport";
import { barMinutesOfDay, nearestCandleIndex } from "@/components/market-master/chart-locate";
import type { ChartLocateOptions } from "@/components/market-master/ChartLocatePopover";
import {
  createBacktestPersistClient,
  toPersistSide,
  type BacktestSessionStartPayload,
} from "@/components/market-master/backtest-persistence";
import { BacktestHistoryModal } from "@/components/market-master/BacktestHistoryModal";
import { BacktestShareLinkHandler } from "@/components/market-master/BacktestShareLinkHandler";
import {
  findCandleIndexByTime,
  replayBarOpen,
  applyReplayTradeEvents,
  resolveReplayTimeline,
  sortReplayEvents,
  toUnixSeconds,
} from "@/components/market-master/backtest-replay";
import { useResizableMarketPanels } from "@/hooks/useResizableMarketPanels";
import { TradeManagementDialog } from "./TradeManagementDialog";
import {
  brokerPendingOrders,
  getPendingOrderError,
  pendingBracketsFromDistances,
  pendingOrderKind,
  pendingOrderLabel,
  pendingOrderLabelZh,
  resolvePendingFill,
  type PendingOrder,
} from "./pending-orders";
import { BrokerPendingOrderDialog } from "./BrokerPendingOrderDialog";
import { TradeConnectionPrimitive } from "./trade-connection";
import { backtestBarEnd, backtestCountBefore, backtestSwitchCount } from "./backtest-timeframe";
import { LiquidityZonesPrimitive } from "./liquidity-zones-primitive";
import { calculateLiquidityZones } from "./liquidity-zones";
import { SessionBreaksPrimitive } from "./session-breaks-primitive";
import { tradeFocusRange } from "./trade-history";
import { closeTradeRecord, closeTradeUnits, getRiskPriceError, withSettlementBalances, type TradePosition } from "./trade-management";

const BOLLINGER_LINE_DEFINITIONS = [
  { key: "upper", colorKey: "upperColor" },
  { key: "middle", colorKey: "middleColor" },
  { key: "lower", colorKey: "lowerColor" },
];

const toBollingerLineData = (data: any[], key: string) =>
  data.map((point) =>
    point[key] == null
      ? { time: point.time }
      : { time: point.time, value: point[key] }
  );

const NO_PENDING_ORDERS: PendingOrder[] = [];
const CLOSED_TRADE_PROFIT_COLOR = "#15803d";
const CLOSED_TRADE_LOSS_COLOR = "#b91c1c";
const CLOSED_TRADE_MARKER_SIZE = 2.4;
const TRADE_RISK_ENABLED_STORAGE_KEY = "marketMasterTradeRiskEnabled";

const getActiveCandle = (data: any[] = [], currentIndex = 0) =>
  data[currentIndex - 1] ?? null;

type OlderHistoryResult = "loaded" | "exhausted" | "skipped" | "failed";

// Realtime bootstrap: never page back more than this many times while
// locating a timeframe-switch anchor (each page is KLINE_PAGE_SIZE bars).
const REALTIME_ANCHOR_MAX_PAGES = 6;

type PreservedBacktestTimeframeChange = {
  sourceSymbol: string;
  sourceTimeframe: string;
  cursorOpen: number;
  cursorEnd: number;
  replayStartEnd: number | null;
  replayEnd: number | null;
};

const timeframeSeconds = (timeframe: string) => {
  const interval = getIntervalByTimeframe(timeframe);
  const match = /^(\d+)(min|h|day|week)$/.exec(interval);
  if (!match) return 86400;
  const amount = Number(match[1]);
  const unitSeconds = { min: 60, h: 3600, day: 86400, week: 604800 }[match[2]];
  return amount * unitSeconds;
};

const getTradeMarkerColor = (trade: any, markPrice = 0) => {
  if (trade?.brokerTradeId) return (trade.brokerNetPnl ?? 0) >= 0 ? CLOSED_TRADE_PROFIT_COLOR : CLOSED_TRADE_LOSS_COLOR;
  if (trade?.status === "Closed") {
    return Number(trade.pnl) >= 0
      ? CLOSED_TRADE_PROFIT_COLOR
      : CLOSED_TRADE_LOSS_COLOR;
  }

  const price = markPrice || trade?.entry || 0;
  const pnl =
    trade?.type === "Buy"
      ? (price - trade.entry) * trade.units
      : (trade.entry - price) * trade.units;

  return pnl >= 0 ? CLOSED_TRADE_PROFIT_COLOR : CLOSED_TRADE_LOSS_COLOR;
};

const buildTradeMarkers = (trade: any, markPrice = 0) => {
  if (trade?.entryTime == null) return [];

  const isBuy = trade.type === "Buy";
  const color = getTradeMarkerColor(trade, markPrice);
  const markers = [
    {
      time: trade.chartEntryTime ?? trade.entryTime,
      position: isBuy ? "belowBar" : "aboveBar",
      shape: isBuy ? "arrowUp" : "arrowDown",
      color,
      size: CLOSED_TRADE_MARKER_SIZE,
      id: `${trade.id}-entry`,
    },
  ];

  if (trade.status === "Closed" && trade.closeTime != null) {
    markers.push({
      time: trade.chartCloseTime ?? trade.closeTime,
      position: isBuy ? "aboveBar" : "belowBar",
      shape: isBuy ? "arrowDown" : "arrowUp",
      color,
      size: CLOSED_TRADE_MARKER_SIZE,
      id: `${trade.id}-exit`,
    });
  }

  return markers;
};

const parseTradeMarkerId = (objectId: unknown) => {
  const raw = String(objectId ?? "");
  if (raw.endsWith("-entry")) {
    return { tradeId: raw.slice(0, -"-entry".length), kind: "entry" as const };
  }
  if (raw.endsWith("-exit")) {
    return { tradeId: raw.slice(0, -"-exit".length), kind: "exit" as const };
  }
  return null;
};

const ceiledEven = (value: number) => {
  const ceiled = Math.ceil(value);
  return ceiled % 2 !== 0 ? ceiled - 1 : ceiled;
};

const ceiledOdd = (value: number) => {
  const ceiled = Math.ceil(value);
  return ceiled % 2 === 0 ? ceiled - 1 : ceiled;
};

const getTradeMarkerLayout = (barSpacing = 6, sizeMultiplier = CLOSED_TRADE_MARKER_SIZE) => {
  const clamped = Math.min(Math.max(barSpacing, 12), 30);
  const shapeSize = ceiledEven(ceiledOdd(clamped)) * sizeMultiplier;
  const shapeMargin = Math.max(ceiledOdd(clamped * 0.1), 3);
  return { shapeSize, shapeMargin };
};

const findCandleByTime = (candles: any[] = [], time: unknown) => {
  return typeof time === "number" ? candles[exactCandleIndex(candles, time)] ?? null : null;
};

const findTradeMarkerAtPoint = (
  chart: any,
  series: any,
  candles: any[] = [],
  trades: any[] = [],
  point: { x: number; y: number } | null | undefined
) => {
  if (!chart || !series || !point) return null;

  const timeScale = chart.timeScale?.();
  if (!timeScale) return null;

  const { shapeSize, shapeMargin } = getTradeMarkerLayout(
    timeScale.options?.().barSpacing
  );
  const halfSize = shapeSize / 2;
  const hitRadiusX = Math.max(halfSize, 16) + 8;
  const hitRadiusY = halfSize + shapeMargin + 10;
  const orderedTrades = [...trades].sort((left, right) => {
    if (left?.status === "Open" && right?.status !== "Open") return -1;
    if (right?.status === "Open" && left?.status !== "Open") return 1;
    return 0;
  });

  for (const trade of orderedTrades) {
    const isBuy = trade?.type === "Buy";
    const candidates = [
      {
        time: trade?.chartEntryTime ?? trade?.entryTime,
        kind: "entry" as const,
        belowBar: isBuy,
      },
      trade?.status === "Closed" && trade?.closeTime != null
        ? {
            time: trade.chartCloseTime ?? trade.closeTime,
            kind: "exit" as const,
            belowBar: !isBuy,
          }
        : null,
    ];

    for (const candidate of candidates) {
      if (!candidate || candidate.time == null) continue;
      const x = timeScale.timeToCoordinate(candidate.time);
      if (x == null || Math.abs(point.x - x) > hitRadiusX) continue;
      const candle = findCandleByTime(candles, candidate.time);
      const anchorPrice = candidate.belowBar ? candle?.low : candle?.high;
      const yAnchor =
        anchorPrice == null ? null : series.priceToCoordinate(anchorPrice);
      if (x == null || yAnchor == null) continue;

      const y = candidate.belowBar
        ? yAnchor + halfSize + shapeMargin
        : yAnchor - halfSize - shapeMargin;
      if (
        Math.abs(point.x - x) <= hitRadiusX &&
        Math.abs(point.y - y) <= hitRadiusY
      ) {
        return { tradeId: String(trade.id), kind: candidate.kind };
      }
    }
  }

  return null;
};

const resolveTradeMarkerHit = (
  chart: any,
  series: any,
  candles: any[] = [],
  trades: any[] = [],
  param: { hoveredObjectId?: unknown; point?: { x: number; y: number } }
) =>
  parseTradeMarkerId(param?.hoveredObjectId) ||
  findTradeMarkerAtPoint(chart, series, candles, trades, param?.point);

const sortSeriesMarkersByTime = (markers: any[] = []) =>
  [...markers].sort((left, right) => {
    const leftTime = typeof left.time === "number" ? left.time : 0;
    const rightTime = typeof right.time === "number" ? right.time : 0;
    if (leftTime !== rightTime) return leftTime - rightTime;
    return String(left.id || "").localeCompare(String(right.id || ""));
  });

const buildSwingPointMarkers = (candles: any[] = [], decimals = 5) => {
  const visible = candles.filter((candle) => candle?.time != null);
  if (visible.length < 2) return [];

  const markers: any[] = [];
  const addMarker = (index: number, kind: "high" | "low", tier: "primary" | "secondary") => {
    const candle = visible[index];
    if (!candle) return;
    const id = `swing-${kind}-${tier}-${candle.time}`;
    markers.push({
      time: candle.time,
      position: kind === "high" ? "atPriceTop" : "atPriceBottom",
      price: Number(kind === "high" ? candle.high : candle.low),
      // A zero-sized marker keeps the built-in text renderer while removing
      // the default circle/square glyph.
      shape: "circle",
      color: tier === "primary"
        ? kind === "high" ? "#cbd5e1" : "#94a3b8"
        : kind === "high" ? "#64748b" : "#475569",
      size: 0,
      text: Number(kind === "high" ? candle.high : candle.low)
        .toFixed(Math.max(0, Math.min(8, decimals)))
        .replace(/\.?(0+)$/, ""),
      id,
    });
  };

  let highIndex = 0;
  let lowIndex = 0;
  for (let index = 1; index < visible.length; index += 1) {
    if (visible[index].high > visible[highIndex].high) highIndex = index;
    if (visible[index].low < visible[lowIndex].low) lowIndex = index;
  }

  const findLowestAfter = (start: number) => {
    let index = -1;
    for (let cursor = start + 1; cursor < visible.length; cursor += 1) {
      if (index === -1 || visible[cursor].low < visible[index].low) index = cursor;
    }
    return index;
  };
  const findHighestAfter = (start: number) => {
    let index = -1;
    for (let cursor = start + 1; cursor < visible.length; cursor += 1) {
      if (index === -1 || visible[cursor].high > visible[index].high) index = cursor;
    }
    return index;
  };

  // Start with whichever primary extreme appears first, then alternate to
  // the opposite extreme and one secondary extreme in each direction.
  if (lowIndex <= highIndex) {
    addMarker(lowIndex, "low", "primary");
    addMarker(highIndex, "high", "primary");
    const secondaryLow = findLowestAfter(highIndex);
    if (secondaryLow !== -1) {
      addMarker(secondaryLow, "low", "secondary");
      const secondaryHigh = findHighestAfter(secondaryLow);
      if (secondaryHigh !== -1) addMarker(secondaryHigh, "high", "secondary");
    }
  } else {
    addMarker(highIndex, "high", "primary");
    addMarker(lowIndex, "low", "primary");
    const secondaryHigh = findHighestAfter(lowIndex);
    if (secondaryHigh !== -1) {
      addMarker(secondaryHigh, "high", "secondary");
      const secondaryLow = findLowestAfter(secondaryHigh);
      if (secondaryLow !== -1) addMarker(secondaryLow, "low", "secondary");
    }
  }
  return markers;
};

export function MarketMasterPage() {
  const { customFetch } = useFetch();
  const { user, isLoading: isAuthLoading } = useAuth();
  const canUseAutomaticDraw = !isAuthLoading && Boolean(user?.is_superuser);
  const persistRef = useRef(createBacktestPersistClient());
  const wasBacktestModeRef = useRef(false);
  const backtestCompletionRequestedRef = useRef(false);
  const clientSessionIdRef = useRef<string | null>(null);
  /** 进入回测时缓存；首次下单再建 session，无下单退出则不落库 */
  const pendingSessionStartRef = useRef<BacktestSessionStartPayload | null>(
    null
  );
  // Times survive history prepends; the right edge stays fixed across parameter trials.
  const backtestSampleRef = useRef<{
    start: BacktestSessionStartPayload;
    endIndex: number;
    automatic?: { cursorTime: number; contextTime: Time; atrWarmupStartTime?: Time };
  } | null>(null);
  const restartingBacktestRef = useRef(false);
  const [isRestartingBacktest, setIsRestartingBacktest] = useState(false);
  const replayDetailRef = useRef<any>(null);
  const pendingReplayRef = useRef<any>(null);
  const replayEventsRef = useRef<any[]>([]);
  const replayAllEventsRef = useRef<any[]>([]);
  const replayCursorUnixRef = useRef<number | null>(null);
  const replayStartCurrentIndexRef = useRef(0);
  const replayEndCurrentIndexRef = useRef(0);
  const replayFinishedNotifiedRef = useRef(false);
  const replayNeedsMoreFutureRef = useRef(false);
  const isReplayModeRef = useRef(false);
  const [isReplayMode, setIsReplayMode] = useState(false);
  const [replayBounds, setReplayBounds] = useState({
    startCurrent: 0,
    endCurrent: 0,
  });
  const [replayAwaitingFuture, setReplayAwaitingFuture] = useState(false);
  const [isBacktestHistoryOpen, setIsBacktestHistoryOpen] = useState(false);
  const [replayingSessionId, setReplayingSessionId] = useState<string | null>(
    null
  );
  const [pendingReplayToken, setPendingReplayToken] = useState(0);

  useEffect(() => {
    persistRef.current.configure({
      enabled: !isAuthLoading && Boolean(user),
      fetchFn: (input, init) => customFetch(input, init, true),
    });
  }, [customFetch, isAuthLoading, user]);
  const chartContainerRef = useRef<any>(null);
  const chartRef = useRef<any>(null);
  const seriesRef = useRef<any>(null);
  const loadSupportResistanceHistoryRef = useRef<(before: number, signal: AbortSignal) => Promise<SupportResistanceHistoryPage>>(
    async () => ({ candles: [], hasMore: false })
  );
  const {
    supportResistanceSnapshot,
    updateSupportResistance,
    clearSupportResistance,
    resetSupportResistance,
    isSupportResistanceEnabled,
    toggleSupportResistance,
    isSupportResistanceAutomatic,
    isSupportResistanceBusy,
    supportResistanceHistory,
    retrySupportResistanceHistory,
  } = useSupportResistanceZones({ seriesRef, loadHistoryBeforeRef: loadSupportResistanceHistoryRef });
  const getFairValueGapSource = useCallback(() => ({
    candles: fullDataRef.current,
    revealedCount: isBacktestModeRef.current ? currentIndexRef.current : fullDataRef.current.length,
    window: chartWindowRef.current,
    timeframe: timeframeRef.current,
    timeframeSeconds: timeframeSeconds(timeframeRef.current),
    isBacktestMode: isBacktestModeRef.current,
    suppressed: Boolean(
      automaticRunRef.current?.suppress ||
      isDataLoadingRef.current ||
      chartViewportSyncRef.current
    ),
  }), []);
  const {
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
  } = useFairValueGaps({ chartRef, seriesRef, source: getFairValueGapSource });
  const selectedFairValueGapRef = useRef(selectedFairValueGap);
  selectedFairValueGapRef.current = selectedFairValueGap;
  const getRevealedCandleSource = useCallback(() => ({ candles: fullDataRef.current, count: currentIndexRef.current }), []);
  const {
    automaticPenCount,
    clearAutomaticPens,
    drawAutomaticPens,
    resetAutomaticPensState,
    updateAutomaticPensAfterCandle,
    getAutomaticPenStartTime,
    setAutomaticPenMode,
  } = useAutomaticPens({ chartRef, seriesRef, source: getRevealedCandleSource });
  const {
    automaticSegmentCount,
    isAutomaticSegmentBusy,
    clearAutomaticSegments,
    drawAutomaticSegments,
    resetAutomaticSegmentsState,
    updateAutomaticSegmentsAfterCandle,
    setAutomaticSegmentPenMode,
  } = useAutomaticSegments({ chartRef, seriesRef });
  const [isAutomaticPensEnabled, setIsAutomaticPensEnabled] = useState(false);
  const [isAutomaticSegmentsEnabled, setIsAutomaticSegmentsEnabled] =
    useState(false);
  const disableAutomaticPens = useCallback(() => {
    setIsAutomaticPensEnabled(false);
    clearAutomaticPens();
  }, [clearAutomaticPens]);
  const disableAutomaticSegments = useCallback(() => {
    setIsAutomaticSegmentsEnabled(false);
    clearAutomaticSegments();
  }, [clearAutomaticSegments]);
  const disableAutomaticDrawings = useCallback(() => {
    disableAutomaticPens();
    disableAutomaticSegments();
  }, [disableAutomaticPens, disableAutomaticSegments]);
  const handleToggleAutomaticPens = useCallback(() => {
    if (!canUseAutomaticDraw) return;
    if (isAutomaticPensEnabled) {
      disableAutomaticPens();
      return;
    }
    if (
      !chartRef.current ||
      !seriesRef.current ||
      seriesRef.current.data().length === 0
    ) {
      return;
    }

    setIsAutomaticPensEnabled(true);
    drawAutomaticPens();
  }, [
    canUseAutomaticDraw,
    disableAutomaticPens,
    drawAutomaticPens,
    isAutomaticPensEnabled,
  ]);
  const handleToggleAutomaticSegments = useCallback(() => {
    if (!canUseAutomaticDraw) return;
    if (isAutomaticSegmentsEnabled) {
      disableAutomaticSegments();
      return;
    }
    if (
      isAutomaticSegmentBusy ||
      !chartRef.current ||
      !seriesRef.current ||
      seriesRef.current.data().length === 0
    ) {
      return;
    }

    setIsAutomaticSegmentsEnabled(true);
    drawAutomaticSegments();
  }, [
    canUseAutomaticDraw,
    disableAutomaticSegments,
    drawAutomaticSegments,
    isAutomaticSegmentBusy,
    isAutomaticSegmentsEnabled,
  ]);
  useEffect(() => {
    if (
      !canUseAutomaticDraw &&
      (isAutomaticPensEnabled || isAutomaticSegmentsEnabled)
    ) {
      disableAutomaticDrawings();
    }
  }, [
    canUseAutomaticDraw,
    disableAutomaticDrawings,
    isAutomaticPensEnabled,
    isAutomaticSegmentsEnabled,
  ]);
  const emaSeriesRefs = useRef<any>({});
  const bollingerSeriesRefs = useRef<any>({});
  const liquidityPrimitiveRef = useRef<LiquidityZonesPrimitive | null>(null);
  const sessionBreaksPrimitiveRef = useRef<SessionBreaksPrimitive | null>(null);

  const subChartContainerRef = useRef<any>(null);
  const subChartRef = useRef<any>(null);
  const macdHistSeriesRef = useRef<any>(null);
  const macdLineSeriesRef = useRef<any>(null);
  const macdSignalSeriesRef = useRef<any>(null);
  const volumeChartContainerRef = useRef<HTMLDivElement>(null);
  const volumeChartRef = useRef<any>(null);
  const volumeSeriesRef = useRef<any>(null);
  const isSyncingCrosshairRef = useRef(false);

  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);
  const [indicatorModalPos, setIndicatorModalPos] = useState({
    x: 250,
    y: 200,
  });
  const indDragRef = useRef<any>({
    isDragging: false,
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
  });

  const [selectedIndTab, setSelectedIndTab] = useState("EMA");
  const [indConfig, setIndConfig] = useState(createDefaultIndicatorConfig);
  const [draftConfig, setDraftConfigState] = useState(
    createDefaultIndicatorConfig
  );
  const setDraftConfig = useCallback((updater) => {
    setDraftConfigState((prev) => {
      const nextConfig =
        typeof updater === "function"
          ? updater(cloneIndicatorConfig(prev))
          : updater;

      return cloneIndicatorConfig(nextConfig);
    });
  }, []);

  const [isMagnetEnabled, setIsMagnetEnabled] = useState(true);
  const [isRightPriceAutoScaleEnabled, setIsRightPriceAutoScaleEnabled] =
    useState(true);
  const [isSwingPointsEnabled, setIsSwingPointsEnabled] = useState(true);
  const swingPointsEnabledRef = useRef(true);
  useEffect(() => {
    swingPointsEnabledRef.current = isSwingPointsEnabled;
  }, [isSwingPointsEnabled]);
  const [isSessionBreaksEnabled, setIsSessionBreaksEnabled] = useState(false);
  const sessionBreaksEnabledRef = useRef(false);
  useEffect(() => {
    sessionBreaksEnabledRef.current = isSessionBreaksEnabled;
    sessionBreaksPrimitiveRef.current?.setCandles(
      sliceChartWindow(fullDataRef.current, chartWindowRef.current),
      isSessionBreaksEnabled && timeframeSeconds(timeframeRef.current) < 86400
    );
  }, [isSessionBreaksEnabled]);
  const magnetRef = useRef(isMagnetEnabled);
  useEffect(() => {
    magnetRef.current = isMagnetEnabled;
  }, [isMagnetEnabled]);

  const isMaximized = false;
  const {
    bottomPanelHeight,
    isBottomPanelOpen,
    isRightPanelOpen,
    layoutRef,
    mainColumnRef,
    rightPanelWidth,
    setIsBottomPanelOpen,
    setIsRightPanelOpen,
    startBottomPanelResize,
    startRightPanelResize,
  } = useResizableMarketPanels({
    isMacdEnabled: indConfig.macd.enabled,
    isVolumeEnabled: indConfig.volume.enabled,
    isMaximized,
  });

  const [symbol, setSymbol] = useState(INITIAL_FAVORITES[0]);
  const [dataMode, setDataMode] = useState<MarketDataMode>("history");
  const dataModeRef = useRef(dataMode);
  dataModeRef.current = dataMode;
  const [realtimeAvailable, setRealtimeAvailable] = useState(false);
  const [realtimeChecking, setRealtimeChecking] = useState(true);
  const [realtimeAvailabilityStatus, setRealtimeAvailabilityStatus] = useState("正在检测本地实时服务…");
  const [realtimeCapabilityAttempt, setRealtimeCapabilityAttempt] = useState(0);
  const [realtimeRevision, setRealtimeRevision] = useState(0);
  const realtimeQuoteTimeRef = useRef<number | undefined>(undefined);
  const realtimeQuoteSequenceRef = useRef<number | undefined>(undefined);
  const realtimeReadyRef = useRef(false);
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const controller = new AbortController();
    let cancelled = false;
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetch("/api/market_master/realtime/capabilities", { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Capability check failed");
        return response.json();
      })
      .then((result) => {
        if (cancelled) return;
        setRealtimeAvailable(result?.enabled === true);
        setRealtimeAvailabilityStatus(result?.enabled === true ? "" : "本地实时服务未启用，请启用后重启服务");
      })
      .catch(() => {
        if (cancelled) return;
        setRealtimeAvailable(false);
        setRealtimeAvailabilityStatus("无法连接本地实时服务，请启动服务后重新检测");
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!cancelled) setRealtimeChecking(false);
      });
    return () => { cancelled = true; clearTimeout(timeout); controller.abort(); };
  }, [realtimeCapabilityAttempt]);
  const [timeframe, setTimeframe] = useState(DEFAULT_TIMEFRAME);
  const timeframeRef = useRef(timeframe);
  const [isBacktestMode, setIsBacktestMode] = useState(false);
  const [isPreparingBacktest, setIsPreparingBacktest] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyLoadKind, setHistoryLoadKind] = useState<
    "older" | "future" | "window" | "locate" | null
  >(null);
  const [isSyncingLatest, setIsSyncingLatest] = useState(false);
  const [isRepairSelecting, setIsRepairSelecting] = useState(false);
  const [isRepairingKline, setIsRepairingKline] = useState(false);
  const [pendingRepairRange, setPendingRepairRange] =
    useState<KlineRepairRange | null>(null);
  const [marketDataEpoch, setMarketDataEpoch] = useState(0);
  const [totalCandles, setTotalCandles] = useState(0);
  const [loadedOffset, setLoadedOffset] = useState(0);
  const [dataError, setDataError] = useState("");
  const [instrumentContext, setInstrumentContext] = useState<InstrumentContext>(
    {
      symbol: "",
      assetType: null,
      currency: null,
      exchange: null,
    }
  );

  useEffect(() => {
    timeframeRef.current = timeframe;
  }, [timeframe]);

  const handleToggleSessionBreaks = useCallback(() => {
    if (
      timeframeSeconds(timeframe) >= 86400 ||
      isDataLoading ||
      Boolean(dataError) ||
      !seriesRef.current
    ) {
      return;
    }
    setIsSessionBreaksEnabled((enabled) => !enabled);
  }, [dataError, isDataLoading, timeframe]);

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
    setSymbol(getDefaultSymbol());
    setTimeframe(resolveLastTimeframe());

    try {
      const savedRisk = JSON.parse(localStorage.getItem(TRADE_RISK_ENABLED_STORAGE_KEY) ?? "null");
      setAutomaticTradingConfig(readAutomaticTradingConfig(localStorage.getItem(AUTOMATIC_TRADING_STORAGE_KEY)));
      if (typeof savedRisk?.slEnabled === "boolean") setSlEnabled(savedRisk.slEnabled);
      if (typeof savedRisk?.tpEnabled === "boolean") setTpEnabled(savedRisk.tpEnabled);
    } catch {
      // Keep defaults if browser storage is unavailable or contains invalid JSON.
    }

    const persistedConfig = loadPersistedIndicatorConfig();
    if (!persistedConfig) return;

    const nextConfig = cloneIndicatorConfig(persistedConfig);
    setIndConfig(nextConfig);
    setDraftConfig(nextConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    persistLastSymbol(symbol);
  }, [isMounted, symbol]);

  useEffect(() => {
    if (!isMounted) return;
    persistLastTimeframe(timeframe);
  }, [isMounted, timeframe]);

  useEffect(() => {
    if (!isMounted) return;
    persistIndicatorConfig(indConfig);
  }, [isMounted, indConfig]);

  const fullDataRef = useRef<any[]>([]);
  const chartWindowRef = useRef<ChartWindow>({ from: 0, to: 0 });
  const indicatorOffsetRef = useRef(0);
  const chartViewportSyncRef = useRef(false);
  // Range (source data indexes) set by syncDisplayedData that the chart has
  // not rendered yet; getVisibleLogicalRange() still reports the old one.
  const requestedFocusRangeRef = useRef<{ from: number; to: number } | null>(null);
  const shiftChartWindowRef = useRef<(range: { from: number; to: number }) => void>(() => {});
  const chartPanGuardRef = useRef<ReturnType<typeof bindChartPanGuard> | null>(null);
  const resumeChartViewportRef = useRef<() => void>(() => {});
  const fullEmaDataRef = useRef<any>({});
  const fullBollingerDataRef = useRef<any[]>([]);
  const fullMacdDataRef = useRef<any[]>([]);
  const loadedMarketRef = useRef({ symbol: "", timeframe: "" });

  const [currentIndex, setCurrentIndex] = useState(0);
  const currentIndexRef = useRef(currentIndex);
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const isBacktestModeRef = useRef(isBacktestMode);
  useEffect(() => {
    isBacktestModeRef.current = isBacktestMode;
  }, [isBacktestMode]);

  const loadedOffsetRef = useRef(0);
  const totalCandlesRef = useRef(0);
  const earliestUnixRef = useRef<number | null>(null);
  const latestUnixRef = useRef<number | null>(null);
  const realtimeHasMoreHistoryRef = useRef(true);
  const isDataLoadingRef = useRef(true);
  const historyLoadingRef = useRef(false);
  const dataSessionRef = useRef(0);
  // A timeframe switch should follow the user's current historical context
  // instead of falling back to the newest candles.
  const pendingTimeframeViewportRef = useRef<TimeframeViewportAnchor | null>(null);
  const realtimeBootstrapViewportRef = useRef<TimeframeViewportAnchor | null>(null);
  // Handoff of the timeframe switch that is loading now, kept until applied.
  const inFlightViewportAnchorRef = useRef<TimeframeViewportAnchor | null>(null);
  const realtimeAwaitingSnapshotRef = useRef(false);
  // Realtime switch: older FXCM pages are loading to reach the anchor.
  const [isRestoringViewport, setIsRestoringViewport] = useState(false);
  const isRestoringViewportRef = useRef(false);
  const pendingBacktestTimeframeChangeRef = useRef<PreservedBacktestTimeframeChange | null>(null);
  // A finer chart can end before the session boundary during a market closure.
  // Keep that progress if the user switches again without stepping a candle.
  const alignedBacktestCursorRef = useRef<{ open: number; end: number } | null>(null);
  const switchedReplayEndRef = useRef<number | null>(null);
  const preserveVisibleRangeRef = useRef(false);
  const olderHistoryPromiseRef = useRef<{ session: number; promise: Promise<OlderHistoryResult> } | null>(null);
  const loadOlderHistoryRef = useRef<() => Promise<OlderHistoryResult>>(async () => "skipped");
  const loadFutureHistoryRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!isMounted) return;
    const guard = bindChartPanGuard(
      (target) => target instanceof Node && [chartContainerRef.current, subChartContainerRef.current, volumeChartContainerRef.current]
        .some((container) => container?.contains(target)),
      () => resumeChartViewportRef.current(),
    );
    chartPanGuardRef.current = guard;
    return () => { guard.dispose(); chartPanGuardRef.current = null; };
  }, [isMounted]);

  useEffect(() => {
    loadedOffsetRef.current = loadedOffset;
  }, [loadedOffset]);
  useEffect(() => {
    totalCandlesRef.current = totalCandles;
  }, [totalCandles]);
  useEffect(() => {
    isDataLoadingRef.current = isDataLoading;
  }, [isDataLoading]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [automaticTradingConfig, setAutomaticTradingConfig] = useState<AutomaticTradingConfig>({ ...DEFAULT_AUTOMATIC_TRADING_CONFIG });
  const automaticTradingConfigRef = useRef(automaticTradingConfig);
  automaticTradingConfigRef.current = automaticTradingConfig;
  const [isAutomaticConfigOpen, setIsAutomaticConfigOpen] = useState(false);
  const [automaticRun, setAutomaticRun] = useState<AutomaticRunView | null>(null);
  const automaticRunRef = useRef<{ cancelled: boolean; suppress: boolean; session: number; controller: AbortController; book?: ReturnType<typeof createAutomaticTradeBook> } | null>(null);
  const automaticAccessRef = useRef(false);
  const currentPrice = fullDataRef.current[currentIndex - 1]?.close || 0;
  const canUseAutomaticTrading = canUseAutomaticDraw && isBacktestMode && !isReplayMode && !isDataLoading && !dataError;
  automaticAccessRef.current = Boolean(canUseAutomaticTrading);
  const {
    isAutomaticTradingEnabled,
    toggleAutomaticTrading,
    stopAutomaticTrading,
    advanceAutomaticTrading,
    setAutomaticTradingPenMode,
  } = useAutomaticPenTrading({
    seriesRef,
    viewportSyncRef: chartViewportSyncRef,
    source: getRevealedCandleSource,
    canTrade: canUseAutomaticTrading,
    marketKey: `${symbol}:${timeframe}:${marketDataEpoch}`,
  });
  useEffect(() => {
    setAutomaticPenMode(automaticTradingConfig.penMode);
    setAutomaticSegmentPenMode(automaticTradingConfig.penMode, isAutomaticSegmentsEnabled);
    setAutomaticTradingPenMode(automaticTradingConfig.penMode);
  }, [automaticTradingConfig.penMode, isAutomaticSegmentsEnabled, setAutomaticPenMode, setAutomaticSegmentPenMode, setAutomaticTradingPenMode]);
  const handlePenModeChange = (penMode: AutomaticPenMode) => {
    if (!canUseAutomaticDraw || (penMode !== "simple" && penMode !== "strict") || automaticRunRef.current || restartingBacktestRef.current || isDataLoading || isHistoryLoading) return;
    if (isBacktestModeRef.current && tradesRef.current.length > 0) {
      toast.error("本轮已有交易，请先从头再跑后切换分笔算法");
      return;
    }
    setIsPlaying(false);
    const config = { ...automaticTradingConfigRef.current, penMode };
    automaticTradingConfigRef.current = config;
    setAutomaticTradingConfig(config);
    try { localStorage.setItem(AUTOMATIC_TRADING_STORAGE_KEY, JSON.stringify(config)); } catch { /* Optional preference. */ }
  };
  const handleToggleAutomaticTrading = useCallback(() => {
    if (!canUseAutomaticTrading || isHistoryLoading || automaticRunRef.current) return;
    setIsPlaying(false);
    setIsAutomaticConfigOpen(true);
  }, [canUseAutomaticTrading, isHistoryLoading]);
  const applyAutomaticTradingConfig = (config: AutomaticTradingConfig) => {
    if (!canUseAutomaticTrading || automaticRunRef.current) return;
    if (config.penMode !== automaticTradingConfigRef.current.penMode && tradesRef.current.length > 0) {
      toast.error("本轮已有交易，请先从头再跑后切换分笔算法");
      return;
    }
    setAutomaticTradingConfig(config);
    automaticTradingConfigRef.current = config;
    try { localStorage.setItem(AUTOMATIC_TRADING_STORAGE_KEY, JSON.stringify(config)); } catch { /* Optional browser preference. */ }
    setAutomaticTradingPenMode(config.penMode);
    if (!isAutomaticTradingEnabled) {
      const startTime = backtestSampleRef.current?.automatic?.contextTime ?? getAutomaticPenStartTime() ?? chartRef.current?.timeScale().getVisibleRange()?.from;
      const sample = backtestSampleRef.current;
      const candle = fullDataRef.current[currentIndexRef.current - 1];
      if (sample && !sample.automatic && candle) {
        sample.automatic = { cursorTime: candle.time, contextTime: startTime ?? fullDataRef.current[0].time, atrWarmupStartTime: fullDataRef.current[0].time };
      }
      toggleAutomaticTrading(startTime, sample?.automatic?.atrWarmupStartTime);
    }
    setIsAutomaticConfigOpen(false);
  };
  useEffect(() => () => {
    if (automaticRunRef.current) { automaticRunRef.current.cancelled = true; automaticRunRef.current.controller.abort(); }
  }, [symbol, timeframe, marketDataEpoch, isBacktestMode, canUseAutomaticTrading]);
  const activeInstrumentProfile = getInstrumentProfile({
    symbol,
    assetType:
      instrumentContext.symbol === symbol ? instrumentContext.assetType : null,
    referencePrice:
      instrumentContext.symbol === symbol && currentPrice > 0
        ? currentPrice
        : null,
  });
  const priceDecimals = activeInstrumentProfile.priceDecimals;
  const priceDecimalsRef = useRef(priceDecimals);
  useEffect(() => {
    priceDecimalsRef.current = priceDecimals;
  }, [priceDecimals]);

  useEffect(() => {
    resetSupportResistance();
  }, [symbol, timeframe, isBacktestMode, isReplayMode, marketDataEpoch, resetSupportResistance]);

  useEffect(() => {
    resetFairValueGaps();
  }, [symbol, isBacktestMode, isReplayMode, marketDataEpoch, resetFairValueGaps]);

  useEffect(() => {
    resetLiveFairValueGaps();
  }, [timeframe, resetLiveFairValueGaps]);

  const handleToggleSupportResistance = useCallback(() => {
    if (!isSupportResistanceEnabled && (isDataLoading || isHistoryLoading || dataError || !seriesRef.current)) return;
    toggleSupportResistance(fullDataRef.current, currentIndexRef.current, loadedOffsetRef.current > 0);
  }, [isSupportResistanceEnabled, isDataLoading, isHistoryLoading, dataError, toggleSupportResistance]);

  const handleToggleFairValueGaps = useCallback(() => {
    if (!isFairValueGapsEnabled && (isDataLoading || isHistoryLoading || dataError || !seriesRef.current)) return;
    toggleFairValueGaps();
  }, [isFairValueGapsEnabled, isDataLoading, isHistoryLoading, dataError, toggleFairValueGaps]);

  const handleFreezeFairValueGapAction = useCallback(() => {
    if (!selectedFairValueGap && frozenFairValueGapCount === 0) return;
    if (!selectedFairValueGap?.frozen && !frozenFairValueGapCount && (isDataLoading || isHistoryLoading || dataError || !seriesRef.current)) return;
    handleToolbarFreezeAction();
  }, [selectedFairValueGap, frozenFairValueGapCount, isDataLoading, isHistoryLoading, dataError, handleToolbarFreezeAction]);

  const handleMenuToggleFreezeFvg = useCallback((zoneId: string) => {
    toggleFreezeFairValueGapById(zoneId);
    setContextMenu(null);
  }, [toggleFreezeFairValueGapById]);

  const handleMenuClearAllFrozenFvgs = useCallback(() => {
    clearAllFrozenFairValueGaps();
    setContextMenu(null);
  }, [clearAllFrozenFairValueGaps]);

  useEffect(() => {
    const minMove = 1 / Math.pow(10, priceDecimals);
    const priceFormatConfig = {
      type: "price",
      precision: priceDecimals,
      minMove: minMove,
    };

    if (seriesRef.current) {
      seriesRef.current.applyOptions({ priceFormat: priceFormatConfig });
    }

    Object.values(emaSeriesRefs.current).forEach((series: any) => {
      series.applyOptions({ priceFormat: priceFormatConfig });
    });

    Object.values(bollingerSeriesRefs.current).forEach((series: any) => {
      series.applyOptions({ priceFormat: priceFormatConfig });
    });

    if (macdLineSeriesRef.current) {
      macdLineSeriesRef.current.applyOptions({
        priceFormat: priceFormatConfig,
      });
    }
    if (macdSignalSeriesRef.current) {
      macdSignalSeriesRef.current.applyOptions({
        priceFormat: priceFormatConfig,
      });
    }
  }, [priceDecimals]);

  const [legendData, setLegendData] = useState(null);
  const [candleTooltip, setCandleTooltip] = useState(null);
  const candleTooltipRef = useRef(null);
  const candleTooltipElRef = useRef(null);

  const hideCandleTooltip = useCallback(() => {
    candleTooltipRef.current = null;
    setCandleTooltip(null);
  }, []);

  useLayoutEffect(() => {
    if (
      !candleTooltip ||
      !candleTooltipElRef.current ||
      !chartContainerRef.current
    )
      return;

    const { width, height } =
      candleTooltipElRef.current.getBoundingClientRect();
    if (!width || !height) return;

    const containerWidth = chartContainerRef.current.clientWidth;
    const posX = candleTooltip.point.x + CANDLE_TOOLTIP_OFFSET.x;
    const posY = candleTooltip.point.y - height - CANDLE_TOOLTIP_OFFSET.y;
    const nextLeft =
      posX + width < containerWidth
        ? posX
        : Math.max(
            CANDLE_TOOLTIP_OFFSET.x,
            containerWidth - width - CANDLE_TOOLTIP_OFFSET.x
          );
    const nextTop =
      candleTooltip.point.y >= height ? posY : CANDLE_TOOLTIP_OFFSET.y;

    if (nextLeft === candleTooltip.left && nextTop === candleTooltip.top)
      return;

    setCandleTooltip((prev) =>
      prev ? { ...prev, left: nextLeft, top: nextTop } : prev
    );
  }, [candleTooltip]);

  useEffect(() => {
    if (!candleTooltip) return;

    const closeByWheel = () => hideCandleTooltip();
    document.addEventListener("wheel", closeByWheel);

    const container = chartContainerRef.current;
    let panStart = null;
    const onChartMouseDown = (event) => {
      if (event.button !== 0) return;
      if (candleTooltipElRef.current?.contains(event.target)) return;
      const state = stateRef.current;
      if (
        state.hoveredOrderLine ||
        state.lines.some((line) => line.hoveredPoint !== null)
      )
        return;
      panStart = { x: event.clientX, y: event.clientY };
    };
    const onChartMouseMove = (event) => {
      if (!panStart) return;
      const dx = event.clientX - panStart.x;
      const dy = event.clientY - panStart.y;
      if (dx * dx + dy * dy < 16) return;
      panStart = null;
      hideCandleTooltip();
    };
    const onChartMouseUp = () => {
      panStart = null;
    };

    container?.addEventListener("mousedown", onChartMouseDown);
    window.addEventListener("mousemove", onChartMouseMove);
    window.addEventListener("mouseup", onChartMouseUp);

    return () => {
      document.removeEventListener("wheel", closeByWheel);
      container?.removeEventListener("mousedown", onChartMouseDown);
      window.removeEventListener("mousemove", onChartMouseMove);
      window.removeEventListener("mouseup", onChartMouseUp);
    };
  }, [candleTooltip, hideCandleTooltip]);

  useEffect(() => {
    hideCandleTooltip();
  }, [symbol, timeframe, hideCandleTooltip]);

  const [balance, setBalance] = useState(INITIAL_BACKTEST_BALANCE);
  const balanceRef = useRef(balance);
  useEffect(() => {
    balanceRef.current = balance;
  }, [balance]);
  const [trades, setTrades] = useState([]);
  // Simulated pending orders (backtest only); realtime ones come from FXCM.
  const [simPendingOrders, setSimPendingOrders] = useState<PendingOrder[]>([]);
  const simPendingOrdersRef = useRef<PendingOrder[]>([]);
  const [pendingDialog, setPendingDialog] = useState<
    { mode: "create"; side: "Buy" | "Sell"; price: number } | { mode: "manage"; id: string } | null
  >(null);
  const [orderUnits, setOrderUnits] = useState(100);
  const [slEnabled, setSlEnabled] = useState(true);
  const [slDistance, setSlDistance] = useState(20);
  const [tpEnabled, setTpEnabled] = useState(true);
  const [tpDistance, setTpDistance] = useState(40);

  useEffect(() => {
    // Wait for the initial preferences to load before writing any defaults.
    if (!isMounted) return;
    try {
      localStorage.setItem(
        TRADE_RISK_ENABLED_STORAGE_KEY,
        JSON.stringify({ slEnabled, tpEnabled })
      );
    } catch {
      // Storage restrictions should not prevent changing the toggles.
    }
  }, [isMounted, slEnabled, tpEnabled]);

  const tradesRef = useRef<any[]>(trades);
  useEffect(() => {
    tradesRef.current = trades;
  }, [trades]);
  const orderLinesRef = useRef<any>({});
  const PENDING_LINE_KEYS = { pending: "entry", pendingSl: "sl", pendingTp: "tp" } as const;
  // Price line for a draggable order line: a position's SL/TP or a pending order line.
  const orderPriceLineFor = ({ id, type }: { id: string | number; type: string }) =>
    type in PENDING_LINE_KEYS
      ? pendingLinesRef.current[id]?.[PENDING_LINE_KEYS[type as keyof typeof PENDING_LINE_KEYS]]
      : orderLinesRef.current[id]?.[type];
  const seriesMarkersRef = useRef<any>(null);
  const closedTradeMarkersRef = useRef<any[]>([]);
  const markerTradesRef = useRef<TradePosition[]>([]);
  const updateTradePriceRef = useRef<any>();
  const openTradeManagementRef = useRef<(tradeId: any) => void>(
    () => {}
  );
  const placeOrderRef = useRef<(type: "Buy" | "Sell", candle: NormalizedCandle, barIndex: number, event?: AutomaticPenEvent) => void>(() => {});
  // Pending orders shown on the chart (simulated in backtest, FXCM entry
  // orders in realtime) and their dashed price lines.
  const pendingOrdersRef = useRef<PendingOrder[]>([]);
  const pendingLinesRef = useRef<Record<string, Record<"entry" | "sl" | "tp", IPriceLine | null>>>({});
  const fillPendingOrdersRef = useRef<(candle: NormalizedCandle, barIndex: number) => void>(() => {});
  const updatePendingPriceRef = useRef<(id: string, line: "pending" | "pendingSl" | "pendingTp", price: number) => void>(() => {});
  const openPendingManagementRef = useRef<(id: string) => void>(() => {});
  const tradeConnectionRef = useRef<TradeConnectionPrimitive | null>(null);
  const focusedTradeIdRef = useRef<string | number | null>(null);
  const [focusedTradeId, setFocusedTradeId] = useState<string | number | null>(null);
  const [managedTradeId, setManagedTradeId] = useState<string | number | null>(null);
  const [brokerRiskDraft, setBrokerRiskDraft] = useState<{ tradeId: string; stop?: number; limit?: number } | null>(null);
  useEffect(() => {
    if (managedTradeId == null) setBrokerRiskDraft(null);
  }, [managedTradeId]);
  const ignoreContextMenuCloseRef = useRef(false);

  const syncTradeMarkers = useCallback((tradeList: any[] = []) => {
    if (automaticRunRef.current?.suppress) return;
    const markPrice =
      getActiveCandle(fullDataRef.current, currentIndexRef.current)?.close || 0;
    const window = chartWindowRef.current;
    const from = fullDataRef.current[window.from]?.time, to = fullDataRef.current[window.to - 1]?.time;
    const inWindow = (time) => time != null && from != null && to != null && time >= from && time <= to;
    const relevant = tradeList.filter((trade) => inWindow(trade.chartEntryTime ?? trade.entryTime) || inWindow(trade.chartCloseTime ?? trade.closeTime));
    const focused = relevant.find((trade) => trade.id === focusedTradeIdRef.current);
    markerTradesRef.current = focused ? [focused, ...relevant.filter((trade) => trade !== focused).slice(0, 199)] : relevant.slice(0, 200);
    const visibleRange = chartRef.current?.timeScale?.().getVisibleLogicalRange?.();
    const visibleStart = visibleRange
      ? Math.max(0, window.from + Math.floor(visibleRange.from))
      : window.from;
    const visibleEnd = visibleRange
      ? Math.min(
          isBacktestModeRef.current ? currentIndexRef.current : fullDataRef.current.length,
          window.from + Math.ceil(visibleRange.to) + 1
        )
      : window.to;
    const swingData = isBacktestModeRef.current
      ? fullDataRef.current.slice(0, currentIndexRef.current)
      : fullDataRef.current;
    const swingMarkers = swingPointsEnabledRef.current
      ? buildSwingPointMarkers(swingData.slice(visibleStart, visibleEnd), priceDecimalsRef.current)
      : [];
    const nextMarkers = sortSeriesMarkersByTime(
      [
        ...markerTradesRef.current.flatMap((trade) => buildTradeMarkers(trade, markPrice)),
        ...swingMarkers,
      ].filter((marker) => inWindow(marker.time))
    );
    closedTradeMarkersRef.current = nextMarkers;
    seriesMarkersRef.current?.setMarkers(nextMarkers);
  }, []);

  const clearClosedTradeMarkers = useCallback(() => {
    focusedTradeIdRef.current = null;
    setFocusedTradeId(null);
    tradeConnectionRef.current?.setTrade(null);
    closedTradeMarkersRef.current = [];
    markerTradesRef.current = [];
    seriesMarkersRef.current?.setMarkers([]);
  }, []);

  const broker = useBrokerTrading({
    enabled: dataMode === "realtime" && realtimeAvailable && canUseAutomaticDraw,
    symbol,
    onSnapshot: (snapshot, history) => {
      if (dataModeRef.current !== "realtime") return;
      const visibility = new Map(tradesRef.current.map(trade => [trade.id, trade.visibleOnChart]));
      const positions = brokerHistoryTrades(snapshot, history ?? null, fullDataRef.current).map(trade => ({ ...trade, visibleOnChart: visibility.get(trade.id) ?? true }));
      tradesRef.current = positions;
      setTrades(positions);
      balanceRef.current = snapshot.account.balance;
      setBalance(snapshot.account.balance);
      syncTradeMarkers(positions);
    },
  });
  const brokerRef = useRef(broker);
  brokerRef.current = broker;
  const [brokerCloseAll, setBrokerCloseAll] = useState(null);
  const [isBrokerHistoryOpen, setIsBrokerHistoryOpen] = useState(false);
  useEffect(() => {
    if (dataMode !== "realtime") setIsBrokerHistoryOpen(false);
  }, [dataMode]);

  const resetBacktestAccount = useCallback((initialBalance = INITIAL_BACKTEST_BALANCE) => {
    if (automaticRunRef.current) automaticRunRef.current.cancelled = true;
    stopAutomaticTrading();
    setManagedTradeId(null);
    balanceRef.current = initialBalance;
    setBalance(initialBalance);
    tradesRef.current = [];
    setTrades([]);
    simPendingOrdersRef.current = [];
    setSimPendingOrders([]);
    setPendingDialog(null);
    clearClosedTradeMarkers();
  }, [clearClosedTradeMarkers, stopAutomaticTrading]);

  const requestBacktestCompletion = useCallback(() => {
    if (
      backtestCompletionRequestedRef.current ||
      !wasBacktestModeRef.current ||
      isReplayModeRef.current
    ) {
      return;
    }

    backtestCompletionRequestedRef.current = true;
    pendingSessionStartRef.current = null;
    const barIndex = currentIndexRef.current - 1;
    const candle = fullDataRef.current[barIndex];
    persistRef.current.completeSession({
      cursor_bar_time: candle?.time ?? null,
      cursor_bar_index: loadedOffsetRef.current + barIndex,
      ending_balance: balanceRef.current,
      mark_price: candle?.close || 0,
    });
  }, []);

  const commitTrades = useCallback((nextTrades: any[]) => {
    tradesRef.current = automaticRunRef.current?.book?.commit(nextTrades) ?? nextTrades;
    if (!automaticRunRef.current?.suppress) setTrades(nextTrades);
  }, []);

  // Shared trade handlers also serve local realtime simulation. Gate new
  // records here; keep the persistence queue alive so historical writes and
  // session completion can finish after a mode switch.
  const canPersistBacktestTrades = useCallback(() =>
    dataModeRef.current === "history" && isBacktestModeRef.current && !isReplayModeRef.current,
  []);

  const settleClosedTrades = useCallback(
    (
      nextTrades: any[],
      newlyClosed: any[] = [],
      balanceChange = 0,
      barIndex?: number
    ) => {
      const settledTrades = withSettlementBalances(nextTrades, newlyClosed, balanceRef.current);
      commitTrades(settledTrades);
      syncTradeMarkers(settledTrades);
      if (balanceChange !== 0) {
        const nextBalance = balanceRef.current + balanceChange;
        balanceRef.current = nextBalance;
        if (!automaticRunRef.current?.suppress) setBalance(nextBalance);
      }
      if (!canPersistBacktestTrades()) return;
      const resolvedBarIndex = barIndex ?? currentIndexRef.current - 1;
      newlyClosed.forEach((trade) => {
        if (trade?.closeTime == null || trade?.closePrice == null) return;
        persistRef.current.recordClose({
          client_trade_id: String(trade.parentTradeId ?? trade.id),
          client_event_id: `close:${trade.id}`,
          units: trade.units,
          bar_time: trade.closeTime,
          bar_index: loadedOffsetRef.current + resolvedBarIndex,
          price: trade.closePrice,
          close_reason: trade.reason,
        });
      });
    },
    [canPersistBacktestTrades, commitTrades, syncTradeMarkers]
  );

  updateTradePriceRef.current = (tradeId: any, type: any, newPrice: any) => {
    if (isReplayModeRef.current) return;
    if (type !== "sl" && type !== "tp") return;
    const trade = tradesRef.current.find((t) => t.id === tradeId && t.status === "Open");
    if (!trade) return;
    if (dataModeRef.current === "realtime") {
      // A drag only proposes a price: the order dialog asks the user to save
      // it before anything is sent to FXCM, so a stray click changes nothing.
      orderLinesRef.current[tradeId]?.[type]?.applyOptions({ price: trade[type] });
      const rate = Number(newPrice.toFixed(brokerRef.current.snapshot?.instrument.digits ?? priceDecimals));
      setBrokerRiskDraft({ tradeId: String(tradeId), [type === "sl" ? "stop" : "limit"]: rate });
      setManagedTradeId(tradeId);
      return;
    }
    const markPrice = getActiveCandle(fullDataRef.current, currentIndexRef.current)?.close;
    const error = getRiskPriceError(trade.type, type, newPrice, markPrice);
    if (error) {
      orderLinesRef.current[tradeId]?.[type]?.applyOptions({ price: trade[type] });
      toast.error(error);
      return;
    }
    commitTrades(
      tradesRef.current.map((t) =>
        t.id === tradeId ? { ...t, [type]: newPrice } : t
      )
    );
    const activeCandle = getActiveCandle(
      fullDataRef.current,
      currentIndexRef.current
    );
    if (!canPersistBacktestTrades() || activeCandle?.time == null || (type !== "sl" && type !== "tp")) return;
    persistRef.current.recordModify({
      client_trade_id: String(tradeId),
      kind: type,
      bar_time: activeCandle.time,
      bar_index: loadedOffsetRef.current + currentIndexRef.current - 1,
      price: newPrice,
    });
  };

  const applyReplayEventsUpTo = useCallback(
    (barTimeUnix: number) => {
      if (!isReplayModeRef.current) return;
      const remaining: any[] = [];
      const due: any[] = [];
      const detail = replayDetailRef.current;
      const recordedTimeframe = detail?.timeframe || getTimeframeByInterval(detail?.interval);
      replayEventsRef.current.forEach((event) => {
        const recorded = toUnixSeconds(event.bar_time);
        const eventTime = recordedTimeframe === timeframeRef.current
          ? replayBarOpen(fullDataRef.current, recorded, recordedTimeframe) : recorded;
        if (eventTime != null && eventTime <= barTimeUnix) {
          due.push(eventTime === recorded ? event : { ...event, bar_time: eventTime });
        } else remaining.push(event);
      });
      replayEventsRef.current = remaining;
      if (!due.length) return;

      const { trades: nextTrades, balanceChange } = applyReplayTradeEvents(tradesRef.current, due, balanceRef.current);

      commitTrades(nextTrades);
      syncTradeMarkers(nextTrades);
      if (balanceChange !== 0) {
        const nextBalance = balanceRef.current + balanceChange;
        balanceRef.current = nextBalance;
        setBalance(nextBalance);
      }
    },
    [commitTrades, syncTradeMarkers]
  );

  const [aiReviewModal, setAiReviewModal] = useState(
    createInitialAiReviewModal
  );
  const [pendingMarketChange, setPendingMarketChange] =
    useState<PendingMarketChange | null>(null);
  const [pendingTradeClose, setPendingTradeClose] =
    useState<PendingTradeClose | null>(null);

  const [isAIAnalyzing, setIsAIAnalyzing] = useState(false);

  const selectedShapeIdRef = useRef<string | null>(null);
  const selectedIndicatorRef = useRef<any>({ kind: null, id: null });
  const indConfigRef = useRef(indConfig);
  useEffect(() => {
    indConfigRef.current = indConfig;
  }, [indConfig]);

  const applyIndicatorSelectionStyles = useCallback(
    (configOverride: any = null) => {
      const cfg = configOverride || indConfigRef.current;
      const selected = selectedIndicatorRef.current;

      cfg.emas.forEach((ema: any) => {
        const series = emaSeriesRefs.current[ema.id];
        if (!series) return;
        series.applyOptions({
          lineWidth:
            ema.lineWidth +
            (selected.kind === "ema" && selected.id === ema.id
              ? SELECTED_LINE_WIDTH_BOOST
              : 0),
        });
      });

      BOLLINGER_LINE_DEFINITIONS.forEach(({ key }) => {
        const series = bollingerSeriesRefs.current[key];
        if (!series) return;
        series.applyOptions({
          lineWidth:
            cfg.bollinger.lineWidth +
            (selected.kind === "bollinger" && selected.id === key
              ? SELECTED_LINE_WIDTH_BOOST
              : 0),
        });
      });

      if (macdLineSeriesRef.current) {
        macdLineSeriesRef.current.applyOptions({
          lineWidth:
            cfg.macd.lineWidth +
            (selected.kind === "macd" ? SELECTED_LINE_WIDTH_BOOST : 0),
        });
      }

      if (macdSignalSeriesRef.current) {
        macdSignalSeriesRef.current.applyOptions({
          lineWidth:
            cfg.macd.lineWidth +
            (selected.kind === "signal" ? SELECTED_LINE_WIDTH_BOOST : 0),
        });
      }
    },
    []
  );

  const setSelectedIndicator = useCallback(
    (nextSelection: any) => {
      const next = nextSelection || { kind: null, id: null };
      const prev = selectedIndicatorRef.current;
      if (prev.kind === next.kind && prev.id === next.id) return;
      selectedIndicatorRef.current = next;
      applyIndicatorSelectionStyles();
    },
    [applyIndicatorSelectionStyles]
  );

  const detachShapeFromMainSeries = useCallback((shape: any) => {
    if (!shape || !seriesRef.current) return;
    // Primitive detach may wait for next invalidation to repaint; force one now.
    const requestUpdate = shape.requestUpdate;
    seriesRef.current.detachPrimitive(shape);
    if (typeof requestUpdate === "function") requestUpdate();
  }, []);

  const [mode, setMode] = useState("idle");
  const [drawType, setDrawType] = useState("line");
  const [lines, setLines] = useState([]);
  // Data mode and symbol whose saved drawings are attached to the chart.
  const drawingsScopeRef = useRef<{ mode: MarketDataMode; symbol: string } | null>(null);
  const drawingsSeriesRef = useRef<any>(null);
  // Restored drawings wait for the symbol's candles before snapping to bars.
  const pendingDrawingReanchorRef = useRef<{ staleData: any[] } | null>(null);
  const drawingsSaveWarnedRef = useRef(false);

  const [contextMenu, setContextMenu] = useState(null);
  const [shapeConfigModal, setShapeConfigModal] = useState({
    visible: false,
    shapeId: null,
  });

  const stateRef = useRef<any>({
    lines: [],
    mode: "idle",
    drawType: "line",
    activeLine: null,
    dragPointIndex: null,
    isDrawing: false,
    currentLogical: null,
    hoveredOrderLine: null,
    draggingOrderLine: null,
    draggingOrderLinePrice: null,
    draggingOrderLineStartY: 0,
    isHovering: false,
    dragStartX: 0,
    dragStartY: 0,
    dragStartCoords: null,
    dragStartP1: null,
    dragStartP2: null,
    lastHoveredTime: null,
  });

  const setSelectedShape = useCallback((shape: any) => {
    const prevId = selectedShapeIdRef.current;
    if (prevId && (!shape || prevId !== shape.id)) {
      const prevShape = stateRef.current.lines.find((l) => l.id === prevId);
      prevShape?.setSelected?.(false);
    }

    if (!shape) {
      selectedShapeIdRef.current = null;
      return;
    }

    selectedShapeIdRef.current = shape.id;
    shape.setSelected?.(true);
  }, []);

  const clearAllSelections = useCallback(() => {
    setSelectedShape(null);
    setSelectedIndicator(null);
    selectFairValueGap(null);
  }, [setSelectedShape, setSelectedIndicator, selectFairValueGap]);

  const cancelPendingDrawing = useCallback(() => {
    const state = stateRef.current;
    if (state.isDrawing && state.activeLine) {
      detachShapeFromMainSeries(state.activeLine);
      state.lines = state.lines.filter((line) => line !== state.activeLine);
      setLines([...state.lines]);
    }
    state.isDrawing = false;
    state.activeLine = null;
    state.currentLogical = null;
  }, [detachShapeFromMainSeries]);

  const getEpochTime = useCallback((time: any) => {
    if (typeof time === "number") return time;
    if (time && typeof time.timestamp === "number") return time.timestamp;
    return null;
  }, []);

  const findClosestEmaAtPoint = useCallback(
    (time: any, y: number) => {
      if (!seriesRef.current) return null;
      const targetTime = getEpochTime(time);
      if (targetTime === null) return null;

      const index = exactCandleIndex(fullDataRef.current, targetTime) - indicatorOffsetRef.current;
      if (index < 0) return null;

      let best: any = null;
      const threshold = 8;
      indConfigRef.current.emas.forEach((ema: any) => {
        const emaPoint = fullEmaDataRef.current[ema.id]?.[index];
        if (!emaPoint) return;
        const yCoord = seriesRef.current.priceToCoordinate(emaPoint.value);
        if (yCoord === null) return;
        const dist = Math.abs(y - yCoord);
        if (dist <= threshold && (!best || dist < best.dist)) {
          best = { id: ema.id, dist };
        }
      });

      return best?.id || null;
    },
    [getEpochTime]
  );

  const findClosestMacdAtPoint = useCallback(
    (time: any, y: number) => {
      const targetTime = getEpochTime(time);
      if (targetTime === null) return null;

      const index = fullMacdDataRef.current.findIndex(
        (d) => d.time === targetTime
      );
      if (index === -1) return null;

      const point = fullMacdDataRef.current[index];
      if (!point) return null;

      const threshold = 8;
      let best: any = null;

      if (macdLineSeriesRef.current) {
        const yMacd = macdLineSeriesRef.current.priceToCoordinate(point.macd);
        if (yMacd !== null) {
          const dist = Math.abs(y - yMacd);
          if (dist <= threshold) {
            best = { kind: "macd", dist };
          }
        }
      }

      if (macdSignalSeriesRef.current) {
        const ySignal = macdSignalSeriesRef.current.priceToCoordinate(
          point.signal
        );
        if (ySignal !== null) {
          const dist = Math.abs(y - ySignal);
          if (dist <= threshold && (!best || dist < best.dist)) {
            best = { kind: "signal", dist };
          }
        }
      }

      return best?.kind || null;
    },
    [getEpochTime]
  );

  const findClosestBollingerAtPoint = useCallback(
    (time: any, y: number) => {
      if (!seriesRef.current || !indConfigRef.current.bollinger.enabled)
        return null;
      const targetTime = getEpochTime(time);
      if (targetTime === null) return null;

      const index = exactCandleIndex(fullDataRef.current, targetTime) - indicatorOffsetRef.current;
      const point = fullBollingerDataRef.current[index];
      if (index < 0 || !point) return null;

      let best: any = null;
      const threshold = 8;
      BOLLINGER_LINE_DEFINITIONS.forEach(({ key }) => {
        if (point[key] == null) return;
        const yCoord = seriesRef.current.priceToCoordinate(point[key]);
        if (yCoord === null) return;
        const dist = Math.abs(y - yCoord);
        if (dist <= threshold && (!best || dist < best.dist)) {
          best = { key, dist };
        }
      });

      return best?.key || null;
    },
    [getEpochTime]
  );

  useEffect(() => {
    applyIndicatorSelectionStyles();
  }, [indConfig, applyIndicatorSelectionStyles]);

  const updateLegend = useCallback((hoveredTime?: Time | null, configOverride = null) => {
    const activeConfig = configOverride || indConfigRef.current;
    let index = currentIndexRef.current - 1;
    const timeToUse =
      hoveredTime !== undefined
        ? hoveredTime
        : stateRef.current.isHovering
          ? stateRef.current.lastHoveredTime
          : null;
    if (timeToUse != null) {
      const foundIndex = exactCandleIndex(fullDataRef.current, timeToUse);
      if (foundIndex !== -1 && foundIndex < currentIndexRef.current)
        index = foundIndex;
    }
    if (index >= 0 && index < fullDataRef.current.length) {
      const d = fullDataRef.current[index];
      const indicatorIndex = index - indicatorOffsetRef.current;
      const m = fullMacdDataRef.current[indicatorIndex];
      const emasData = activeConfig.emas
        .map((ema) => {
          const eData = fullEmaDataRef.current[ema.id];
          return {
            period: ema.period,
            color: ema.color,
            value: eData && eData[indicatorIndex] ? eData[indicatorIndex].value : null,
          };
        })
        .filter((ema) => ema.value !== null);
      const bollingerPoint = activeConfig.bollinger.enabled
        ? fullBollingerDataRef.current[indicatorIndex]
        : null;

      setLegendData({
        time: d.time,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume,
        emas: emasData,
        bollinger:
          bollingerPoint?.middle != null
            ? {
                period: activeConfig.bollinger.period,
                standardDeviation: activeConfig.bollinger.standardDeviation,
                middleColor: activeConfig.bollinger.middleColor,
                upperColor: activeConfig.bollinger.upperColor,
                lowerColor: activeConfig.bollinger.lowerColor,
                middle: bollingerPoint.middle,
                upper: bollingerPoint.upper,
                lower: bollingerPoint.lower,
              }
            : null,
        macd: m ? m.macd : null,
        signal: m ? m.signal : null,
        hist: m ? m.hist : null,
      });
    }
  }, []);

  useEffect(() => {
    if (isDataLoading || currentIndex === 0) {
      setLegendData(null);
      return;
    }

    updateLegend();
  }, [currentIndex, symbol, timeframe, updateLegend, indConfig, isDataLoading, realtimeRevision]);

  const focusLatestCandles = useCallback((dataOverride: any[] = []) => {
    const data = dataOverride.length ? dataOverride : fullDataRef.current;
    if (!chartRef.current || !data.length) return;

    const visibleCount = Math.min(INITIAL_VISIBLE_COUNT, data.length);
    const from = data[Math.max(data.length - visibleCount, 0)]?.time;
    const to = data[data.length - 1]?.time;

    if (from == null || to == null) return;

    const applyRange = () => {
      if (!chartRef.current) return;
      chartRef.current.timeScale().setVisibleRange({ from, to });
      if (subChartRef.current) {
        subChartRef.current.timeScale().setVisibleRange({ from, to });
      }
    };

    if (typeof window !== "undefined" && window.requestAnimationFrame) {
      window.requestAnimationFrame(applyRange);
      return;
    }

    applyRange();
  }, []);

  const recomputeIndicators = useCallback((data: NormalizedCandle[], windowOverride?: ChartWindow) => {
    const config = indConfigRef.current;
    const window = windowOverride ?? selectChartWindow(isBacktestModeRef.current ? currentIndexRef.current : data.length);
    // Warm up display indicators before the bounded chart window. Strategy ATR
    // and pens retain their own streaming state and never use this display cache.
    const period = Math.max(1, ...config.emas.map((ema) => ema.period), config.bollinger.period, config.macd.slow + config.macd.signal);
    const from = Math.max(0, window.from - Math.min(20000, Math.max(2000, period * 12)));
    const input = data.slice(from, Math.min(data.length, window.to + 1000));
    indicatorOffsetRef.current = from;
    const emas = {};
    config.emas.forEach((ema) => { emas[ema.id] = input.length ? calculateEMA(input, ema.period) : []; });
    fullEmaDataRef.current = emas;
    fullBollingerDataRef.current = config.bollinger.enabled && input.length ? calculateBollingerBands(input, config.bollinger.period, config.bollinger.standardDeviation) : [];
    fullMacdDataRef.current = config.macd.enabled && input.length ? calculateMACD(input, config.macd.fast, config.macd.slow, config.macd.signal) : [];
  }, []);

  const updateLiquidityOverlay = useCallback((data: NormalizedCandle[] = fullDataRef.current, revealedCount?: number, configOverride: any = null) => {
    const config = configOverride || indConfigRef.current;
    const series = seriesRef.current;
    if (!series || !config.liquidity?.enabled) {
      if (liquidityPrimitiveRef.current && series) series.detachPrimitive(liquidityPrimitiveRef.current);
      liquidityPrimitiveRef.current = null;
      return;
    }
    const count = isBacktestModeRef.current
      ? Math.min(data.length, revealedCount ?? currentIndexRef.current)
      : data.length;
    const zones = calculateLiquidityZones(data.slice(0, count), config.liquidity);
    if (!liquidityPrimitiveRef.current) {
      liquidityPrimitiveRef.current = new LiquidityZonesPrimitive(zones);
      series.attachPrimitive(liquidityPrimitiveRef.current);
    } else {
      liquidityPrimitiveRef.current.setZones(zones);
    }
  }, []);

  const syncDisplayedData = useCallback(
    (
      dataOverride: any[] = [],
      nextIndexOverride?: number,
      nextBacktestMode: boolean = false,
      shouldFitContent: boolean = false,
      options?: {
        prependedCount?: number;
        shouldFocusLatest?: boolean;
        focusRange?: { from: number; to: number };
        viewportAnchor?: TimeframeViewportAnchor;
        preserveVisibleRange?: boolean;
      }
    ) => {
      const data = dataOverride.length ? dataOverride : fullDataRef.current;
      const activeConfig = indConfigRef.current;
      const prependedCount = options?.prependedCount ?? 0;
      const shouldFocusLatest = options?.shouldFocusLatest ?? !nextBacktestMode;
      const nextIndex = Math.min(
        Math.max(nextIndexOverride ?? currentIndexRef.current, 0),
        data.length
      );
      const oldWindow = chartWindowRef.current;
      const visibleRange = chartRef.current?.timeScale().getVisibleLogicalRange();
      // The library applies a programmatic range on its next render, so a
      // second sync in the same frame would read (and restore) the old one.
      const visibleSourceRange = requestedFocusRangeRef.current ?? (visibleRange ? {
        from: oldWindow.from + visibleRange.from,
        to: oldWindow.from + visibleRange.to,
      } : null);
      // A timeframe handoff is resolved to this timeframe's own bar indexes,
      // so the bounded chart window is centred on it like any other focus.
      const anchorRange = options?.viewportAnchor
        ? resolveTimeframeViewportRange(data, nextBacktestMode ? nextIndex : data.length, options.viewportAnchor)
        : null;
      const focusRange = options?.focusRange ?? anchorRange ?? ((prependedCount > 0 || options?.preserveVisibleRange) && visibleSourceRange ? {
        from: visibleSourceRange.from + prependedCount,
        to: visibleSourceRange.to + prependedCount,
      } : undefined);
      const window = selectChartWindow(nextBacktestMode ? nextIndex : data.length, focusRange);
      chartWindowRef.current = window;
      recomputeIndicators(data, window);
      updateLiquidityOverlay(data, nextIndex, activeConfig);
      const candleData = sliceChartWindow(data, window);
      const indicatorSlice = (points) => sliceChartWindow(points, window, indicatorOffsetRef.current);
      sessionBreaksPrimitiveRef.current?.setCandles(
        candleData,
        sessionBreaksEnabledRef.current && timeframeSeconds(timeframeRef.current) < 86400
      );

      chartViewportSyncRef.current = true;
      try {
        seriesRef.current?.setData(candleData);
        const pendingReanchor = pendingDrawingReanchorRef.current;
        if (pendingReanchor && data.length && data !== pendingReanchor.staleData) {
          pendingDrawingReanchorRef.current = null;
          // Saved drawings may come from another timeframe. Drawings older
          // than the loaded history keep their times until it is paged in.
          stateRef.current.lines.forEach((line: any) => {
            const times = [line.anchorTimes?.p1, line.anchorTimes?.p2].map(Number);
            if (times.every((time) => time >= data[0].time)) line.reanchorTimes?.(data);
          });
          setLines([...stateRef.current.lines]);
        }
        // setData temporarily clears the series while a timeframe is loading.
        // Keep every user-created primitive attached and invalidate it after
        // the new candles are installed so its timestamps are projected again.
        stateRef.current.lines.forEach((line: { requestUpdate?: () => void }) => line.requestUpdate?.());
        volumeSeriesRef.current?.setData(
          buildVolumeData(candleData, candleData.length, activeConfig.volume)
        );

        activeConfig.emas.forEach((ema: any) => {
          const emaSeries = emaSeriesRefs.current[ema.id];
          const emaData = fullEmaDataRef.current[ema.id] || [];
          if (!emaSeries) return;
          emaSeries.setData(
            indicatorSlice(emaData)
          );
        });

        if (activeConfig.bollinger.enabled) {
          const bollingerData = indicatorSlice(fullBollingerDataRef.current);
          BOLLINGER_LINE_DEFINITIONS.forEach(({ key }) => {
            bollingerSeriesRefs.current[key]?.setData(
              toBollingerLineData(bollingerData, key)
            );
          });
        }

        replaceMacdSeriesData({
          chart: subChartRef.current,
          hist: macdHistSeriesRef.current,
          line: macdLineSeriesRef.current,
          signal: macdSignalSeriesRef.current,
          data: indicatorSlice(fullMacdDataRef.current),
          histColors: activeConfig.macd.histColors,
          crosshairTime: stateRef.current.isHovering ? stateRef.current.lastHoveredTime : null,
        });

        syncTradeMarkers(tradesRef.current);
        if (focusRange) {
          const local = { from: focusRange.from - window.from, to: focusRange.to - window.from };
          chartRef.current?.timeScale().setVisibleLogicalRange(local);
          subChartRef.current?.timeScale().setVisibleLogicalRange(local);
          volumeChartRef.current?.timeScale().setVisibleLogicalRange(local);
          requestedFocusRangeRef.current = focusRange;
          // The chart's render is scheduled before this frame callback.
          requestAnimationFrame(() => {
            if (requestedFocusRangeRef.current === focusRange) requestedFocusRangeRef.current = null;
          });
          syncTradeMarkers(tradesRef.current);
          return;
        }
        requestedFocusRangeRef.current = null;
        if (nextBacktestMode) {
          if (shouldFitContent) {
            // 随机起点可能已揭示上千根历史，聚焦最近一段而非 fitContent 全挤在一起
            focusLatestCandles(candleData);
          }
          return;
        }

        if (shouldFocusLatest || prependedCount > 0) {
          focusLatestCandles(candleData);
        }
      } finally {
        chartViewportSyncRef.current = false;
        updateFairValueGaps();
      }
    },
    [focusLatestCandles, recomputeIndicators, syncTradeMarkers, updateFairValueGaps, updateLiquidityOverlay]
  );

  shiftChartWindowRef.current = (range) => {
    if (chartPanGuardRef.current?.isActive() || restartingBacktestRef.current || preserveVisibleRangeRef.current || chartViewportSyncRef.current || automaticRunRef.current || isDataLoadingRef.current) return;
    const window = chartWindowRef.current;
    const count = isBacktestModeRef.current ? currentIndexRef.current : fullDataRef.current.length;
    if (!((range.from < CHART_WINDOW_EDGE && window.from > 0) ||
      (range.to > window.to - window.from - CHART_WINDOW_EDGE && window.to < count))) return;
    const focusRange = { from: window.from + range.from, to: window.from + range.to };
    const next = selectChartWindow(count, focusRange);
    if (next.from === window.from && next.to === window.to) return;
    const session = dataSessionRef.current;
    const chart = chartRef.current;
    preserveVisibleRangeRef.current = true;
    requestAnimationFrame(() => {
      try {
        if (chartPanGuardRef.current?.isActive() || restartingBacktestRef.current || session !== dataSessionRef.current || chart !== chartRef.current || chartWindowRef.current !== window || automaticRunRef.current) return;
        // Range restoration is applied by the library on its next render. An
        // earlier callback may describe a temporary range or an older wheel move.
        const latest = chart?.timeScale().getVisibleLogicalRange();
        if (!latest) return;
        if (!((latest.from < CHART_WINDOW_EDGE && window.from > 0) ||
          (latest.to > window.to - window.from - CHART_WINDOW_EDGE && window.to < count))) return;
        const latestFocus = { from: window.from + latest.from, to: window.from + latest.to };
        syncDisplayedData(fullDataRef.current, currentIndexRef.current, isBacktestModeRef.current, false, { focusRange: latestFocus });
        updateAutomaticSegmentsAfterCandle();
      } finally { preserveVisibleRangeRef.current = false; }
    });
  };

  const applyCandlePage = useCallback(
    (
      marketData: KlinePageMeta,
      data: NormalizedCandle[],
      options?: {
        prependedCount?: number;
        isInitialPage?: boolean;
        shouldReplace?: boolean;
        shouldFocusLatest?: boolean;
        shouldFitContent?: boolean;
        currentIndex?: number;
        skipDisplaySync?: boolean;
        viewportAnchor?: TimeframeViewportAnchor;
        preserveRiskSettings?: boolean;
        preserveVisibleRange?: boolean;
      }
    ) => {
      const {
        prependedCount = 0,
        isInitialPage = false,
        shouldReplace = false,
        shouldFocusLatest = false,
        shouldFitContent = false,
        viewportAnchor,
        preserveRiskSettings = false,
      } = options || {};
      const { assetType, currency, exchange, latestClose } = marketData;

      if (isInitialPage) {
        setInstrumentContext({
          symbol,
          assetType: assetType || null,
          currency,
          exchange,
        });
        if (!preserveRiskSettings) {
          const nextRiskDistance = getDefaultRiskDistance(
            symbol,
            assetType,
            Number(latestClose) || data[data.length - 1]?.close || null
          );
          setSlDistance(nextRiskDistance.sl);
          setTpDistance(nextRiskDistance.tp);
        }
      }

      fullDataRef.current = data;
      if (!automaticRunRef.current?.suppress && options?.skipDisplaySync) recomputeIndicators(data, chartWindowRef.current);

      const pageOffset = Math.max(0, Number(marketData.offset) || 0);
      const nextOffset =
        shouldReplace || isInitialPage
          ? pageOffset
          : Math.min(loadedOffsetRef.current, pageOffset);
      loadedOffsetRef.current = nextOffset;
      setLoadedOffset(nextOffset);

      // `data` may include multiple merged pages; count from the merged window's
      // origin, not this response's page offset, or every append inflates total.
      const nextTotal = Math.max(
        Number(marketData.total) || 0,
        nextOffset + data.length
      );
      setTotalCandles(nextTotal);
      totalCandlesRef.current = nextTotal;

      const earliestUnix = toUnixSeconds(marketData.earliest);
      const latestUnix = toUnixSeconds(marketData.latest);
      if (earliestUnix != null) earliestUnixRef.current = earliestUnix;
      if (latestUnix != null) latestUnixRef.current = latestUnix;

      const inBacktest = isBacktestModeRef.current;
      let nextCurrentIndex = currentIndexRef.current;
      if (options?.currentIndex != null) {
        nextCurrentIndex = Math.min(
          Math.max(options.currentIndex, 0),
          data.length
        );
        setCurrentIndex(nextCurrentIndex);
      } else if (isInitialPage || shouldReplace) {
        nextCurrentIndex = inBacktest
          ? Math.min(currentIndexRef.current, data.length)
          : data.length;
        setCurrentIndex(nextCurrentIndex);
      } else if (prependedCount > 0 && inBacktest) {
        nextCurrentIndex = Math.min(
          currentIndexRef.current + prependedCount,
          data.length
        );
        setCurrentIndex(nextCurrentIndex);
      } else if (!inBacktest) {
        nextCurrentIndex = data.length;
        setCurrentIndex(nextCurrentIndex);
      }
      currentIndexRef.current = nextCurrentIndex;

      // Prepending history moves every local replay index, not just the cursor.
      if (
        inBacktest &&
        isReplayModeRef.current &&
        prependedCount > 0 &&
        !isInitialPage &&
        !shouldReplace &&
        replayEndCurrentIndexRef.current > 0
      ) {
        replayStartCurrentIndexRef.current += prependedCount;
        replayEndCurrentIndexRef.current += prependedCount;
        setReplayBounds({
          startCurrent: replayStartCurrentIndexRef.current,
          endCurrent: replayEndCurrentIndexRef.current,
        });
      }

      if (isReplayModeRef.current && replayNeedsMoreFutureRef.current) {
        const end = switchedReplayEndRef.current;
        const cursorUnix = replayBarOpen(data, replayCursorUnixRef.current, timeframeRef.current);
        const lastTime = data[data.length - 1]?.time;
        const exact =
          cursorUnix == null
            ? -1
            : data.findIndex((candle) => candle.time === cursorUnix);
        if (end != null) {
          const endCurrent = backtestCountBefore(data, end);
          const awaiting = endCurrent === data.length && nextOffset + data.length < nextTotal;
          replayNeedsMoreFutureRef.current = awaiting;
          setReplayAwaitingFuture(awaiting);
          replayEndCurrentIndexRef.current = endCurrent;
          setReplayBounds((prev) => ({ ...prev, endCurrent }));
        } else if (exact >= 0) {
          replayNeedsMoreFutureRef.current = false;
          setReplayAwaitingFuture(false);
          const endCurrent = Math.min(exact + 1, data.length);
          replayEndCurrentIndexRef.current = endCurrent;
          setReplayBounds((prev) => ({ ...prev, endCurrent }));
        } else if (cursorUnix != null && lastTime != null && cursorUnix > lastTime) {
          const endCurrent = data.length;
          replayEndCurrentIndexRef.current = endCurrent;
          setReplayBounds((prev) => ({ ...prev, endCurrent }));
        }
      }

      if (!options?.skipDisplaySync) {
        syncDisplayedData(
          data,
          nextCurrentIndex,
          inBacktest,
          shouldFitContent,
          {
            prependedCount,
            shouldFocusLatest: isInitialPage || shouldFocusLatest,
            viewportAnchor,
            preserveVisibleRange: options?.preserveVisibleRange,
          }
        );
      }
    },
    [recomputeIndicators, symbol, syncDisplayedData]
  );

  const fetchSymbolPage = useCallback(
    (params: {
      outputsize: number;
      offset?: number;
      aroundTime?: string | number;
      beforeCount?: number;
      endDate?: string;
      afterDate?: string;
    }) =>
      fetchKlinePage((input, init) => customFetch(input, { ...init, signal: automaticRunRef.current?.controller.signal ?? init?.signal }), {
        symbol,
        interval: getIntervalByTimeframe(timeframe),
        ...params,
      }),
    [customFetch, symbol, timeframe]
  );

  // Separate analysis-only history: never prepend chart series or change replay indexes.
  loadSupportResistanceHistoryRef.current = async (before, signal) => {
    if (dataModeRef.current === "realtime") {
      return { candles: [], hasMore: false };
    }
    const page = await fetchKlinePage((input, init) => customFetch(input, { ...init, signal }), {
      symbol,
      interval: getIntervalByTimeframe(timeframe),
      outputsize: KLINE_PAGE_SIZE,
      endDate: new Date((before - 1) * 1000).toISOString(),
    });
    return { candles: normalizeCandles(page.rawCandles), hasMore: page.hasMoreHistory };
  };

  const loadOlderHistory = useCallback((): Promise<OlderHistoryResult> => {
    // Concurrent callers (viewport edge, realtime bootstrap) share one request.
    const inFlight = olderHistoryPromiseRef.current;
    if (inFlight?.session === dataSessionRef.current) return inFlight.promise;
    const realtimeMode = dataModeRef.current === "realtime";
    if (chartPanGuardRef.current?.isActive() || restartingBacktestRef.current || automaticRunRef.current || isDataLoadingRef.current || historyLoadingRef.current) {
      return Promise.resolve("skipped");
    }
    if (realtimeMode && !realtimeHasMoreHistoryRef.current) return Promise.resolve("exhausted");
    const offset = loadedOffsetRef.current;
    if (!realtimeMode && offset <= 0) return Promise.resolve("exhausted");
    const oldestTime = fullDataRef.current[0]?.time;
    if (oldestTime == null) return Promise.resolve("skipped");

    historyLoadingRef.current = true;
    setIsHistoryLoading(true);
    setHistoryLoadKind("older");
    const session = dataSessionRef.current;
    const request = (async (): Promise<OlderHistoryResult> => {
      try {
        const page = realtimeMode
          ? await fetchRealtimeKlinePage(
              (input, init) =>
                customFetch(input, {
                  ...init,
                  signal: automaticRunRef.current?.controller.signal ?? init?.signal,
                }),
              {
                symbol,
                interval: getIntervalByTimeframe(timeframe),
                outputsize: KLINE_PAGE_SIZE,
                endDate: new Date((oldestTime - 1) * 1000).toISOString(),
              }
            )
          : await fetchSymbolPage({
              outputsize: KLINE_PAGE_SIZE,
              endDate: new Date(oldestTime * 1000).toISOString(),
            });
        await chartPanGuardRef.current?.whenIdle();
        if (session !== dataSessionRef.current) return "skipped";
        const olderData = normalizeCandles(page.rawCandles);
        if (!olderData.length) {
          if (realtimeMode) realtimeHasMoreHistoryRef.current = false;
          else {
            loadedOffsetRef.current = 0;
            setLoadedOffset(0);
          }
          return "exhausted";
        }

        if (realtimeMode) {
          realtimeHasMoreHistoryRef.current = page.hasMoreHistory;
        }

        const previousLength = fullDataRef.current.length;
        if (
          !windowsOverlapOrTouch(
            loadedOffsetRef.current,
            previousLength,
            page.offset,
            olderData.length
          )
        ) {
          applyCandlePage(page, olderData, { shouldReplace: true });
          return "loaded";
        }

        const merged = mergeCandleData(fullDataRef.current, olderData);
        const prependedCount = merged.length - previousLength;
        if (prependedCount <= 0) {
          if (realtimeMode) realtimeHasMoreHistoryRef.current = false;
          loadedOffsetRef.current = Math.min(loadedOffsetRef.current, page.offset);
          setLoadedOffset(loadedOffsetRef.current);
          return "exhausted";
        }

        preserveVisibleRangeRef.current = true;
        const mergedPage = realtimeMode
          ? {
              ...page,
              total: merged.length,
              offset: 0,
              earliest: new Date(merged[0].time * 1000).toISOString(),
              latest: new Date(merged[merged.length - 1].time * 1000).toISOString(),
              latestClose: merged[merged.length - 1].close,
            }
          : page;
        applyCandlePage(mergedPage, merged, { prependedCount });
        requestAnimationFrame(() => {
          preserveVisibleRangeRef.current = false;
        });
        return "loaded";
      } catch (error: any) {
        if (session === dataSessionRef.current) {
          toast.error(error?.message || "加载更早 K 线失败");
        }
        return "failed";
      } finally {
        if (session === dataSessionRef.current) {
          historyLoadingRef.current = false;
          setIsHistoryLoading(false);
          setHistoryLoadKind(null);
        }
      }
    })();
    olderHistoryPromiseRef.current = { session, promise: request };
    void request.then((result) => {
      if (olderHistoryPromiseRef.current?.promise === request) olderHistoryPromiseRef.current = null;
      // The visible range does not change when a page is prepended (the view
      // is preserved), so no range event fires. If the user is still at the
      // left edge — e.g. zoomed out past the loaded bars — check again once
      // the preserved range has been applied instead of waiting for input.
      if (result === "loaded" && session === dataSessionRef.current) {
        requestAnimationFrame(() => requestAnimationFrame(() => resumeChartViewportRef.current()));
      }
    });
    return request;
  }, [applyCandlePage, customFetch, fetchSymbolPage, symbol, timeframe]);

  const loadFutureHistory = useCallback(async () => {
    if (dataModeRef.current === "realtime" || restartingBacktestRef.current || isDataLoadingRef.current || historyLoadingRef.current) return;
    const loadedEnd = loadedOffsetRef.current + fullDataRef.current.length;
    const total = totalCandlesRef.current;
    if (total > 0 && loadedEnd >= total) return;
    const newestTime = fullDataRef.current[fullDataRef.current.length - 1]?.time;
    if (newestTime == null) return;

    historyLoadingRef.current = true;
    setIsHistoryLoading(true);
    setHistoryLoadKind("future");
    const session = dataSessionRef.current;
    try {
      const page = await fetchSymbolPage({
        outputsize: KLINE_PAGE_SIZE,
        afterDate: new Date(newestTime * 1000).toISOString(),
      });
      await chartPanGuardRef.current?.whenIdle();
      if (session !== dataSessionRef.current) return;
      const newerData = normalizeCandles(page.rawCandles);
      if (!newerData.length) return;

      if (
        !windowsOverlapOrTouch(
          loadedOffsetRef.current,
          fullDataRef.current.length,
          page.offset,
          newerData.length
        )
      ) {
        if (automaticRunRef.current) throw new Error("后续行情不连续，已停止策略运行");
        applyCandlePage(page, newerData, { shouldReplace: true });
        return;
      }

      if (!appendCandlePage(fullDataRef.current, newerData)) return;
      applyCandlePage(page, fullDataRef.current, {
        skipDisplaySync: isBacktestModeRef.current,
        preserveVisibleRange: !isBacktestModeRef.current,
      });
    } catch (error: any) {
      if (session === dataSessionRef.current && !automaticRunRef.current?.cancelled) {
        toast.error(error?.message || "加载后续 K 线失败");
      }
    } finally {
      if (session === dataSessionRef.current) {
        historyLoadingRef.current = false;
        setIsHistoryLoading(false);
        setHistoryLoadKind(null);
      }
    }
  }, [applyCandlePage, fetchSymbolPage]);

  const restoreLatestWindow = useCallback(async () => {
    const loadedEnd = loadedOffsetRef.current + fullDataRef.current.length;
    const total = totalCandlesRef.current;
    if (fullDataRef.current.length && (total <= 0 || loadedEnd >= total)) {
      const nextIndex = fullDataRef.current.length;
      currentIndexRef.current = nextIndex;
      setCurrentIndex(nextIndex);
      syncDisplayedData(fullDataRef.current, nextIndex, false, false, {
        shouldFocusLatest: true,
      });
      return;
    }

    historyLoadingRef.current = true;
    setIsHistoryLoading(true);
    setHistoryLoadKind("window");
    const session = dataSessionRef.current;
    try {
      const page = await fetchSymbolPage({ outputsize: KLINE_PAGE_SIZE });
      if (session !== dataSessionRef.current) return;
      const data = normalizeCandles(page.rawCandles);
      if (!data.length) return;
      applyCandlePage(page, data, {
        shouldReplace: true,
        shouldFocusLatest: true,
      });
    } catch (error: any) {
      if (session === dataSessionRef.current) {
        toast.error(error?.message || "恢复最新 K 线失败");
      }
    } finally {
      if (session === dataSessionRef.current) {
        historyLoadingRef.current = false;
        setIsHistoryLoading(false);
        setHistoryLoadKind(null);
      }
    }
  }, [applyCandlePage, fetchSymbolPage, syncDisplayedData]);

  loadOlderHistoryRef.current = loadOlderHistory;
  loadFutureHistoryRef.current = loadFutureHistory;

  const handleIndDragStart = (e: any) => {
    indDragRef.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      initialX: indicatorModalPos.x,
      initialY: indicatorModalPos.y,
    };
    document.body.style.userSelect = "none";
  };

  useEffect(() => {
    const handleIndDragMove = (e: any) => {
      if (!indDragRef.current.isDragging) return;
      const dx = e.clientX - indDragRef.current.startX;
      const dy = e.clientY - indDragRef.current.startY;
      setIndicatorModalPos({
        x: indDragRef.current.initialX + dx,
        y: Math.max(0, indDragRef.current.initialY + dy),
      });
    };
    const handleIndDragEnd = () => {
      indDragRef.current.isDragging = false;
      document.body.style.userSelect = "";
    };
    if (isIndicatorModalOpen) {
      window.addEventListener("mousemove", handleIndDragMove);
      window.addEventListener("mouseup", handleIndDragEnd);
    }
    return () => {
      window.removeEventListener("mousemove", handleIndDragMove);
      window.removeEventListener("mouseup", handleIndDragEnd);
    };
  }, [isIndicatorModalOpen, indicatorModalPos]);

  const handleAddDraftEma = () => {
    setDraftConfig((prev) => ({
      ...prev,
      emas: [
        ...prev.emas,
        {
          id: "ema_" + Date.now(),
          period: 100,
          color: "#ef5350",
          lineWidth: 1.5,
        },
      ],
    }));
  };
  const handleRemoveDraftEma = (id: any) => {
    setDraftConfig((prev) => ({
      ...prev,
      emas: prev.emas.filter((e) => e.id !== id),
    }));
  };
  const handleUpdateDraftEma = (id: any, field: any, value: any) => {
    setDraftConfig((prev) => ({
      ...prev,
      emas: prev.emas.map((e) => (e.id === id ? { ...e, [field]: value } : e)),
    }));
  };

  useEffect(() => {
    if (!isMounted) return;

    let cancelled = false;
    const loadController = new AbortController();
    const pendingViewport = pendingTimeframeViewportRef.current;
    const preservedViewport = pendingViewport?.sourceSymbol === symbol
      ? pendingViewport
      : null;
    const pendingBacktestTimeframeChange = pendingBacktestTimeframeChangeRef.current;
    const preservedBacktest = pendingBacktestTimeframeChange?.sourceSymbol === symbol &&
      isBacktestModeRef.current && dataModeRef.current === "history"
      ? pendingBacktestTimeframeChange
      : null;
    // Keep the original backtest boundary until a switch succeeds: a second
    // selection while loading must not reinterpret source bars as the target.
    pendingTimeframeViewportRef.current = null;
    if (!preservedBacktest) {
      pendingBacktestTimeframeChangeRef.current = null;
      alignedBacktestCursorRef.current = null;
    }
    inFlightViewportAnchorRef.current = preservedViewport;
    realtimeBootstrapViewportRef.current = dataMode === "realtime" ? preservedViewport : null;
    realtimeAwaitingSnapshotRef.current = dataMode === "realtime";

    const clearChartData = () => {
      if (!preservedBacktest) backtestSampleRef.current = null;
      disableAutomaticDrawings();
      fullDataRef.current = [];
      loadedMarketRef.current = { symbol: "", timeframe: "" };
      fullEmaDataRef.current = {};
      fullBollingerDataRef.current = [];
      fullMacdDataRef.current = [];
      currentIndexRef.current = 0;
      setCurrentIndex(0);
      setTotalCandles(0);
      setLoadedOffset(0);
      loadedOffsetRef.current = 0;
      totalCandlesRef.current = 0;
      earliestUnixRef.current = null;
      latestUnixRef.current = null;
      realtimeHasMoreHistoryRef.current = true;
      if (typeof stateRef !== "undefined" && stateRef.current) {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
      }
      if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
      if (typeof subChartRef !== "undefined") subChartRef.current?.clearCrosshairPosition?.();
      if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
      setLegendData(null);

      if (seriesRef.current) {
        seriesRef.current.setData([]);
      }
      sessionBreaksPrimitiveRef.current?.setCandles([], false);

      Object.values(emaSeriesRefs.current).forEach((emaSeries: any) => {
        emaSeries.setData([]);
      });

      Object.values(bollingerSeriesRefs.current).forEach(
        (bollingerSeries: any) => {
          bollingerSeries.setData([]);
        }
      );

      replaceMacdSeriesData({
        chart: subChartRef.current,
        hist: macdHistSeriesRef.current,
        line: macdLineSeriesRef.current,
        signal: macdSignalSeriesRef.current,
        data: [],
        histColors: {},
      });
      volumeSeriesRef.current?.setData([]);
    };

    const removeOrderLines = () => {
      Object.values(orderLinesRef.current).forEach((lines: any) => {
        if (lines.entry && seriesRef.current)
          seriesRef.current.removePriceLine(lines.entry);
        if (lines.sl && seriesRef.current)
          seriesRef.current.removePriceLine(lines.sl);
        if (lines.tp && seriesRef.current)
          seriesRef.current.removePriceLine(lines.tp);
      });
      orderLinesRef.current = {};
    };

    const applyLoadedMarketData = applyCandlePage;

    const loadMarketData = async () => {
      realtimeQuoteTimeRef.current = undefined;
      if (!preservedBacktest) backtestSampleRef.current = null;
      dataSessionRef.current += 1;
      const session = dataSessionRef.current;
      setIsPlaying(false);
      clearAllSelections();
      if (!preservedBacktest) {
        tradesRef.current = [];
        setTrades([]);
        simPendingOrdersRef.current = [];
        setSimPendingOrders([]);
        setPendingDialog(null);
        removeOrderLines();
        clearClosedTradeMarkers();
      }
      setDataError("");
      setIsDataLoading(true);
      isDataLoadingRef.current = true;
      setIsHistoryLoading(false);
      historyLoadingRef.current = false;
      setHistoryLoadKind(null);
      requestedFocusRangeRef.current = null;
      isRestoringViewportRef.current = false;
      setIsRestoringViewport(false);
      setTotalCandles(0);
      setLoadedOffset(0);
      loadedOffsetRef.current = 0;
      totalCandlesRef.current = 0;
      earliestUnixRef.current = null;
      latestUnixRef.current = null;
      realtimeHasMoreHistoryRef.current = true;
      if (typeof stateRef !== "undefined" && stateRef.current) {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
      }
      if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
      if (typeof subChartRef !== "undefined") subChartRef.current?.clearCrosshairPosition?.();
      if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
      setLegendData(null);
      loadedMarketRef.current = { symbol: "", timeframe: "" };
      setInstrumentContext({
        symbol: "",
        assetType: null,
        currency: null,
        exchange: null,
      });

      if (!preservedBacktest) {
        const { sl, tp } = getDefaultRiskDistance(symbol);
        setSlDistance(sl);
        setTpDistance(tp);
      }

      // Realtime mode is bootstrapped by the FXCM SSE snapshot below.  Keep
      // the database-backed loader out of this path so its candles can never
      // be merged into the provider-owned realtime series.
      if (dataMode === "realtime") {
        loadedMarketRef.current = { symbol, timeframe };
        setIsDataLoading(false);
        isDataLoadingRef.current = false;
        return;
      }

      try {
        // Fetch around completed backtest progress, independent of chart pan.
        const pageAnchorTime = preservedBacktest?.cursorEnd ?? preservedViewport?.anchorTime ?? null;
        const minimumBacktestBeforeCount = preservedBacktest
          ? Math.min(INITIAL_VISIBLE_COUNT - 1, KLINE_PAGE_SIZE - 1)
          : 0;
        // Centre the page on the anchor: half a page of context either side
        // keeps the restored viewport well away from both lazy-load edges.
        const beforeCount = pageAnchorTime != null
          ? Math.max(minimumBacktestBeforeCount, Math.floor(KLINE_PAGE_SIZE / 2))
          : undefined;
        const firstPage = await fetchKlinePage((input, init) => customFetch(input, { ...init, signal: loadController.signal }), {
          symbol,
          interval: getIntervalByTimeframe(timeframe),
          outputsize: KLINE_PAGE_SIZE,
          ...(pageAnchorTime != null ? { aroundTime: pageAnchorTime, beforeCount } : {}),
        });

        const loadedPage = firstPage;
        const newData = normalizeCandles(firstPage.rawCandles);
        if (!newData.length) {
          throw new Error(
            `当前标的 ${symbol} 暂无可用 K 线数据，请切换周期或标的`
          );
        }

        if (cancelled || session !== dataSessionRef.current) return;

        const preservedCurrentIndex = preservedBacktest
          ? backtestSwitchCount(newData, timeframeSeconds(timeframe), preservedBacktest) : undefined;

        // Drawings keep their timestamps; snap them onto this timeframe's bars.
        if (
          preservedViewport &&
          preservedViewport.sourceTimeframe !== timeframe
        ) {
          stateRef.current.lines.forEach((line: { reanchorTimes?: (candles: any[]) => void }) => {
            line.reanchorTimes?.(newData);
          });
          setLines([...stateRef.current.lines]);
        }

        applyLoadedMarketData(loadedPage, newData, {
          isInitialPage: true,
          currentIndex: preservedCurrentIndex,
          preserveRiskSettings: Boolean(preservedBacktest),
          viewportAnchor: preservedViewport ?? undefined,
        });
        inFlightViewportAnchorRef.current = null;
        if (preservedBacktest) {
          pendingBacktestTimeframeChangeRef.current = null;
          alignedBacktestCursorRef.current = {
            open: newData[currentIndexRef.current - 1].time, end: preservedBacktest.cursorEnd,
          };
          if (backtestSampleRef.current) {
            backtestSampleRef.current = {
              ...backtestSampleRef.current,
              endIndex: totalCandlesRef.current,
              start: {
                ...backtestSampleRef.current.start,
                interval: getIntervalByTimeframe(timeframe),
                timeframe,
              },
            };
          }
          if (pendingSessionStartRef.current) {
            const startIndex = findCandleIndexByTime(
              newData,
              pendingSessionStartRef.current.start_bar_time
            );
            const cursorIndex = Math.max(0, currentIndexRef.current - 1);
            pendingSessionStartRef.current = {
              ...pendingSessionStartRef.current,
              interval: getIntervalByTimeframe(timeframe),
              timeframe,
              start_bar_index: startIndex >= 0
                ? loadedOffsetRef.current + startIndex
                : pendingSessionStartRef.current.start_bar_index,
              cursor_bar_time: newData[cursorIndex]?.time ?? pendingSessionStartRef.current.cursor_bar_time,
              cursor_bar_index: loadedOffsetRef.current + cursorIndex,
            };
          }
          if (isReplayModeRef.current) {
            const { replayStartEnd, replayEnd } = preservedBacktest;
            const startCurrent = replayStartEnd == null ? currentIndexRef.current
              : Math.max(1, backtestCountBefore(newData, replayStartEnd));
            const endCurrent = replayEnd == null ? currentIndexRef.current
              : Math.max(currentIndexRef.current, backtestCountBefore(newData, replayEnd));
            replayStartCurrentIndexRef.current = startCurrent;
            replayEndCurrentIndexRef.current = endCurrent;
            switchedReplayEndRef.current = replayEnd;
            const awaiting = replayEnd != null && newData[newData.length - 1].time < replayEnd && loadedPage.hasMoreFuture;
            replayNeedsMoreFutureRef.current = awaiting;
            setReplayAwaitingFuture(awaiting);
            replayCursorUnixRef.current = newData[endCurrent - 1].time;
            setReplayBounds({
              startCurrent,
              endCurrent: replayEndCurrentIndexRef.current,
            });
          }
        }
        loadedMarketRef.current = { symbol, timeframe };
        setIsDataLoading(false);
        isDataLoadingRef.current = false;
      } catch (error: any) {
        if (cancelled || session !== dataSessionRef.current) return;

        // A timeframe change is transactional.  If the target has no data
        // (or its request fails), restore the source timeframe and let the
        // normal loader repopulate the chart instead of leaving an empty
        // target view behind.
        const rollbackTimeframe = preservedBacktest?.sourceTimeframe ?? preservedViewport?.sourceTimeframe;
        if (rollbackTimeframe && rollbackTimeframe !== timeframe) {
          if (!preservedBacktest) clearChartData();
          pendingTimeframeViewportRef.current = preservedViewport;
          toast.error(
            `${error?.message || "目标周期暂无可用 K 线数据"}，已保留当前周期 ${rollbackTimeframe}`
          );
          setTimeframe(rollbackTimeframe);
          return;
        }

        pendingBacktestTimeframeChangeRef.current = null;
        clearChartData();
        setDataError(error?.message || "获取 K 线数据失败");
      } finally {
        if (!cancelled && session === dataSessionRef.current) {
          setIsDataLoading(false);
          isDataLoadingRef.current = false;
          setIsHistoryLoading(false);
          historyLoadingRef.current = false;
          setHistoryLoadKind(null);
        }
      }
    };

    void loadMarketData();

    return () => {
      cancelled = true;
      loadController.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    applyCandlePage,
    clearAllSelections,
    customFetch,
    isMounted,
    recomputeIndicators,
    symbol,
    timeframe,
    syncDisplayedData,
    disableAutomaticDrawings,
    marketDataEpoch,
    dataMode,
  ]);

  useEffect(() => {
    syncTradeMarkers(trades);
  }, [
    currentPrice,
    isBacktestMode,
    isSwingPointsEnabled,
    syncTradeMarkers,
    trades,
    dataMode,
  ]);

  const applyReplayWindow = useCallback(
    (detail: any, options?: { announce?: boolean; restarted?: boolean }) => {
      const data = fullDataRef.current;
      const timeline = resolveReplayTimeline(detail);
      let startBarIndex = findCandleIndexByTime(data, replayBarOpen(data, timeline.startUnix, timeframeRef.current));
      if (startBarIndex < 0) return false;
      if (timeline.startBeforeFirstEvent && startBarIndex > 0) {
        startBarIndex -= 1;
      }

      const cursorUnix = replayBarOpen(data, timeline.endUnix ?? timeline.startUnix, timeframeRef.current);
      const lastTime = data[data.length - 1]?.time;
      const exactCursor =
        cursorUnix == null
          ? -1
          : data.findIndex((candle) => candle.time === cursorUnix);
      let endBarIndex = exactCursor;
      let awaitingFuture = false;
      if (endBarIndex < startBarIndex) {
        if (cursorUnix != null && lastTime != null && cursorUnix > lastTime) {
          endBarIndex = data.length - 1;
          awaitingFuture =
            loadedOffsetRef.current + data.length < totalCandlesRef.current;
        } else {
          endBarIndex = findCandleIndexByTime(data, cursorUnix);
          if (endBarIndex < startBarIndex) endBarIndex = startBarIndex;
        }
      }

      const startCurrent = startBarIndex + 1;
      const endCurrent = Math.min(endBarIndex + 1, data.length);
      const hasPlayableCandles = endCurrent > startCurrent || awaitingFuture;

      replayDetailRef.current = detail;
      replayAllEventsRef.current = sortReplayEvents(detail.events || []);
      replayEventsRef.current = [...replayAllEventsRef.current];
      replayCursorUnixRef.current = cursorUnix;
      switchedReplayEndRef.current = null;
      replayStartCurrentIndexRef.current = startCurrent;
      replayEndCurrentIndexRef.current = endCurrent;
      replayNeedsMoreFutureRef.current = awaitingFuture;
      replayFinishedNotifiedRef.current = !hasPlayableCandles;
      setReplayAwaitingFuture(awaitingFuture);

      isReplayModeRef.current = true;
      setIsReplayMode(true);
      setIsPlaying(false);
      const initialBalance = Number(detail.initial_balance ?? INITIAL_BACKTEST_BALANCE);
      resetBacktestAccount(Number.isFinite(initialBalance) ? initialBalance : INITIAL_BACKTEST_BALANCE);
      disableAutomaticDrawings();
      if (typeof stateRef !== "undefined" && stateRef.current) {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
      }
      if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
      if (typeof subChartRef !== "undefined") subChartRef.current?.clearCrosshairPosition?.();
      if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
      currentIndexRef.current = startCurrent;
      setCurrentIndex(startCurrent);
      setReplayBounds({ startCurrent, endCurrent });
      syncDisplayedData(data, startCurrent, true, true);

      const startCandle = data[startBarIndex];
      if (startCandle?.time != null) {
        applyReplayEventsUpTo(startCandle.time);
      }

      if (options?.restarted) {
        toast.success("已从头开始回放");
      } else if (options?.announce) {
        if (!hasPlayableCandles) {
          toast("回放已结束：原回测未推进 K 线");
        } else if (timeline.recoveredFromEvents) {
          toast.success("已从成交记录恢复回放，可播放或步进查看成交");
        } else {
          toast.success("已还原回测，可播放或步进查看成交");
        }
      }
      return true;
    },
    [
      applyReplayEventsUpTo,
      disableAutomaticDrawings,
      resetBacktestAccount,
      syncDisplayedData,
    ]
  );

  useEffect(() => {
    if (isDataLoading || !fullDataRef.current.length) return;

    if (isBacktestMode) {
      if (dataMode !== "history") { setIsBacktestMode(false); return; }
      if (wasBacktestModeRef.current) return;

      let cancelled = false;
      let preparing = false;
      const controller = new AbortController();
      const enterBacktest = async () => {
        const replayDetail = replayDetailRef.current;
        if (replayDetail) {
          backtestSampleRef.current = null;
          const replayTimeline = resolveReplayTimeline(replayDetail);
          const startUnix = replayTimeline.startUnix;
          const hasStart = findCandleIndexByTime(
            fullDataRef.current,
            startUnix
          );
          if (hasStart < 0) {
            historyLoadingRef.current = true;
            setIsHistoryLoading(true);
            setHistoryLoadKind("window");
            try {
              const aroundTime =
                startUnix ?? replayDetail.start_bar_time ?? undefined;
              const page = await fetchSymbolPage({
                outputsize: KLINE_PAGE_SIZE,
                aroundTime,
                beforeCount: Math.max(0, INITIAL_VISIBLE_COUNT - 1),
              });
              if (cancelled || !isBacktestModeRef.current) return;
              const data = normalizeCandles(page.rawCandles);
              if (!data.length) {
                throw new Error("无法加载该回测起点附近的 K 线");
              }
              applyCandlePage(page, data, { shouldReplace: true });
            } catch (error: any) {
              if (cancelled) return;
              toast.error(error?.message || "当前 K 线无法覆盖该回测起点，无法还原播放");
              replayDetailRef.current = null;
              replayEventsRef.current = [];
              replayAllEventsRef.current = [];
              replayCursorUnixRef.current = null;
              replayStartCurrentIndexRef.current = 0;
              replayEndCurrentIndexRef.current = 0;
              replayNeedsMoreFutureRef.current = false;
              setReplayAwaitingFuture(false);
              setReplayBounds({ startCurrent: 0, endCurrent: 0 });
              isReplayModeRef.current = false;
              setIsReplayMode(false);
              setIsBacktestMode(false);
              return;
            } finally {
              if (!cancelled) {
                historyLoadingRef.current = false;
                setIsHistoryLoading(false);
                setHistoryLoadKind(null);
              }
            }
          }

          if (cancelled || !isBacktestModeRef.current) return;
          if (!applyReplayWindow(replayDetail, { announce: true })) {
            toast.error("当前 K 线无法覆盖该回测起点，无法还原播放");
            replayDetailRef.current = null;
            replayEventsRef.current = [];
            replayAllEventsRef.current = [];
            replayCursorUnixRef.current = null;
            replayStartCurrentIndexRef.current = 0;
            replayEndCurrentIndexRef.current = 0;
            replayNeedsMoreFutureRef.current = false;
            setReplayAwaitingFuture(false);
            setReplayBounds({ startCurrent: 0, endCurrent: 0 });
            isReplayModeRef.current = false;
            setIsReplayMode(false);
            setIsBacktestMode(false);
            return;
          }

          wasBacktestModeRef.current = true;
          clientSessionIdRef.current = null;
          pendingSessionStartRef.current = null;
          return;
        }

        preparing = true;
        setIsPreparingBacktest(true);
        historyLoadingRef.current = true;
        setIsHistoryLoading(true);
        setHistoryLoadKind("window");
        setIsPlaying(false);
        try {
          const { page, data, currentIndex: localCurrent } = await prepareRandomBacktestStart(
            (params) => fetchKlinePage(
              (input, init) => customFetch(input, { ...init, signal: controller.signal }),
              { symbol, ...params }
            ),
            timeframe,
            KLINE_PAGE_SIZE
          );
          if (cancelled || !isBacktestModeRef.current) return;

          wasBacktestModeRef.current = true;
          backtestCompletionRequestedRef.current = false;
          isReplayModeRef.current = false;
          setIsReplayMode(false);
          clientSessionIdRef.current =
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `session-${Date.now()}`;
          resetBacktestAccount();
          disableAutomaticDrawings();
          if (typeof stateRef !== "undefined" && stateRef.current) {
            stateRef.current.isHovering = false;
            stateRef.current.lastHoveredTime = null;
          }
          if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
          if (typeof subChartRef !== "undefined") subChartRef.current?.clearCrosshairPosition?.();
          if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
          applyCandlePage(page, data, {
            shouldReplace: true,
            shouldFitContent: true,
            currentIndex: localCurrent,
          });
        } catch (error: any) {
          if (cancelled) return;
          controller.abort();
          toast.error(error?.message || "定位回测起点失败", {
            duration: 12000,
            style: { maxWidth: 560, whiteSpace: "pre-line" },
          });
          wasBacktestModeRef.current = false;
          clientSessionIdRef.current = null;
          pendingSessionStartRef.current = null;
          setIsBacktestMode(false);
          return;
        } finally {
          if (!cancelled) {
            preparing = false;
            setIsPreparingBacktest(false);
            historyLoadingRef.current = false;
            setIsHistoryLoading(false);
            setHistoryLoadKind(null);
          }
        }

        if (cancelled || !isBacktestModeRef.current) return;

        const startCandle =
          fullDataRef.current[currentIndexRef.current - 1];
        if (startCandle?.time == null) {
          wasBacktestModeRef.current = false;
          clientSessionIdRef.current = null;
          pendingSessionStartRef.current = null;
          setIsBacktestMode(false);
          return;
        }

        // 延迟到首次下单再建 session，避免无成交回测占历史名额
        pendingSessionStartRef.current = {
          client_session_id:
            clientSessionIdRef.current ?? `session-${Date.now()}`,
          symbol,
          interval: getIntervalByTimeframe(timeframe),
          timeframe,
          start_bar_time: startCandle.time,
          start_bar_index:
            loadedOffsetRef.current + currentIndexRef.current - 1,
          initial_visible_bars: INITIAL_VISIBLE_COUNT,
          cursor_bar_time: startCandle.time,
          cursor_bar_index:
            loadedOffsetRef.current + currentIndexRef.current - 1,
          initial_balance: INITIAL_BACKTEST_BALANCE,
        };
        backtestSampleRef.current = { start: { ...pendingSessionStartRef.current }, endIndex: totalCandlesRef.current };
      };

      void enterBacktest();
      return () => {
        cancelled = true;
        controller.abort();
        if (preparing) {
          setIsPreparingBacktest(false);
          historyLoadingRef.current = false;
          setIsHistoryLoading(false);
          setHistoryLoadKind(null);
        }
      };
    }

    if (wasBacktestModeRef.current) {
      backtestSampleRef.current = null;
      if (!isReplayModeRef.current) {
        // 无下单则从未 startSession，completeSession 会因无 publicId 直接跳过
        requestBacktestCompletion();
      } else {
        pendingSessionStartRef.current = null;
      }
      wasBacktestModeRef.current = false;
      clientSessionIdRef.current = null;
      isReplayModeRef.current = false;
      setIsReplayMode(false);
      replayDetailRef.current = null;
      replayEventsRef.current = [];
      replayAllEventsRef.current = [];
      replayCursorUnixRef.current = null;
      replayStartCurrentIndexRef.current = 0;
      replayEndCurrentIndexRef.current = 0;
      replayNeedsMoreFutureRef.current = false;
      replayFinishedNotifiedRef.current = false;
      setReplayAwaitingFuture(false);
      setReplayBounds({ startCurrent: 0, endCurrent: 0 });
      resetBacktestAccount();
      setIsPlaying(false);
      disableAutomaticDrawings();
      clearClosedTradeMarkers();
      if (typeof stateRef !== "undefined" && stateRef.current) {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
      }
      if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
      if (typeof subChartRef !== "undefined") subChartRef.current?.clearCrosshairPosition?.();
      if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
      void restoreLatestWindow();
      return;
    }

    setIsPlaying(false);
    disableAutomaticDrawings();
    clearClosedTradeMarkers();

    const nextCurrentIndex = fullDataRef.current.length;
    currentIndexRef.current = nextCurrentIndex;
    setCurrentIndex(nextCurrentIndex);
    // This runs after every load. The loader has already placed the viewport
    // (newest bars, or the timeframe-switch anchor); keep it rather than
    // jumping back to the newest candles.
    syncDisplayedData(fullDataRef.current, nextCurrentIndex, false, false, {
      shouldFocusLatest: false,
      preserveVisibleRange: true,
    });
  }, [
    applyCandlePage,
    applyReplayWindow,
    disableAutomaticDrawings,
    clearClosedTradeMarkers,
    customFetch,
    fetchSymbolPage,
    isBacktestMode,
    isDataLoading,
    resetBacktestAccount,
    requestBacktestCompletion,
    restoreLatestWindow,
    dataMode,
    symbol,
    syncDisplayedData,
    timeframe,
  ]);

  useEffect(() => {
    const detail = pendingReplayRef.current;
    if (dataMode !== "history") return;
    if (!detail) return;
    if (pendingMarketChange) return;
    if (isBacktestMode) return;

    const nextTimeframe =
      detail.timeframe || getTimeframeByInterval(detail.interval);
    const onTargetMarket =
      symbol === detail.symbol && timeframe === nextTimeframe;

    if (!onTargetMarket) {
      if (symbol !== detail.symbol) setSymbol(detail.symbol);
      if (timeframe !== nextTimeframe) setTimeframe(nextTimeframe);
      return;
    }

    const hasTargetMarketData =
      loadedMarketRef.current.symbol === detail.symbol &&
      loadedMarketRef.current.timeframe === nextTimeframe;
    // An outstanding history/latest-window request must finish before resetting
    // the replay cursor, otherwise its response can overwrite the restored start.
    if (isDataLoadingRef.current || historyLoadingRef.current) {
      return;
    }

    if (dataError) {
      pendingReplayRef.current = null;
      setReplayingSessionId(null);
      toast.error(dataError || "无法加载该回测对应的 K 线数据");
      return;
    }

    if (!hasTargetMarketData || !fullDataRef.current.length) {
      return;
    }

    pendingReplayRef.current = null;
    replayDetailRef.current = detail;
    isReplayModeRef.current = true;
    setIsReplayMode(true);
    setReplayingSessionId(null);
    setIsBacktestMode(true);
  }, [
    dataError,
    isBacktestMode,
    isDataLoading,
    isHistoryLoading,
    pendingReplayToken,
    dataMode,
    pendingMarketChange,
    symbol,
    timeframe,
    totalCandles,
  ]);

  useEffect(() => {
    const onPageHide = () => {
      requestBacktestCompletion();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [requestBacktestCompletion]);

  const applyIndicatorConfig = () => {
    const nextConfig = cloneIndicatorConfig(draftConfig);
    const currentEmaIds = nextConfig.emas.map((e) => e.id);
    if (
      selectedIndicatorRef.current.kind === "ema" &&
      !currentEmaIds.includes(selectedIndicatorRef.current.id)
    ) {
      selectedIndicatorRef.current = { kind: null, id: null };
    }
    if (
      !nextConfig.macd.enabled &&
      (selectedIndicatorRef.current.kind === "macd" ||
        selectedIndicatorRef.current.kind === "signal")
    ) {
      selectedIndicatorRef.current = { kind: null, id: null };
    }
    if (
      !nextConfig.bollinger.enabled &&
      selectedIndicatorRef.current.kind === "bollinger"
    ) {
      selectedIndicatorRef.current = { kind: null, id: null };
    }

    indConfigRef.current = nextConfig;
    recomputeIndicators(fullDataRef.current, chartWindowRef.current);
    updateLiquidityOverlay(fullDataRef.current, currentIndexRef.current, nextConfig);
    setIndConfig(nextConfig);
    setDraftConfig(nextConfig);
    setIsIndicatorModalOpen(false);

    volumeSeriesRef.current?.setData(
      buildVolumeData(sliceChartWindow(fullDataRef.current, chartWindowRef.current), CHART_WINDOW_BARS, nextConfig.volume)
    );

    if (chartRef.current) {
      Object.keys(emaSeriesRefs.current).forEach((id) => {
        if (!currentEmaIds.includes(id)) {
          chartRef.current.removeSeries(emaSeriesRefs.current[id]);
          delete emaSeriesRefs.current[id];
          delete fullEmaDataRef.current[id];
        }
      });
      nextConfig.emas.forEach((ema) => {
        let series = emaSeriesRefs.current[ema.id];
        if (!series) {
          series = chartRef.current.addSeries(LineSeries, {
            color: ema.color,
            lineWidth: ema.lineWidth,
            priceScaleId: "right",
            lastValueVisible: false,
            priceLineVisible: false,
            title: "",
            priceFormat: {
              type: "price",
              precision: priceDecimals,
              minMove: 1 / Math.pow(10, priceDecimals),
            },
          });
          emaSeriesRefs.current[ema.id] = series;
        } else {
          series.applyOptions({ color: ema.color, lineWidth: ema.lineWidth });
        }
        series.setData(
          sliceChartWindow(fullEmaDataRef.current[ema.id], chartWindowRef.current, indicatorOffsetRef.current)
        );
      });

      if (nextConfig.bollinger.enabled) {
        BOLLINGER_LINE_DEFINITIONS.forEach(({ key, colorKey }) => {
          let series = bollingerSeriesRefs.current[key];
          if (!series) {
            series = chartRef.current.addSeries(LineSeries, {
              color: nextConfig.bollinger[colorKey],
              lineWidth: nextConfig.bollinger.lineWidth,
              priceScaleId: "right",
              lastValueVisible: false,
              priceLineVisible: false,
              title: "",
              priceFormat: {
                type: "price",
                precision: priceDecimals,
                minMove: 1 / Math.pow(10, priceDecimals),
              },
            });
            bollingerSeriesRefs.current[key] = series;
          } else {
            series.applyOptions({
              color: nextConfig.bollinger[colorKey],
              lineWidth: nextConfig.bollinger.lineWidth,
            });
          }
          series.setData(
            toBollingerLineData(
              sliceChartWindow(fullBollingerDataRef.current, chartWindowRef.current, indicatorOffsetRef.current),
              key
            )
          );
        });
      } else {
        BOLLINGER_LINE_DEFINITIONS.forEach(({ key }) => {
          const series = bollingerSeriesRefs.current[key];
          if (!series) return;
          chartRef.current.removeSeries(series);
          delete bollingerSeriesRefs.current[key];
        });
      }
    }

    if (
      macdHistSeriesRef.current &&
      macdLineSeriesRef.current &&
      macdSignalSeriesRef.current
    ) {
      macdHistSeriesRef.current.applyOptions({
        visible: nextConfig.macd.enabled,
      });
      macdLineSeriesRef.current.applyOptions({
        visible: nextConfig.macd.enabled,
        color: nextConfig.macd.macdColor,
        lineWidth: nextConfig.macd.lineWidth,
      });
      macdSignalSeriesRef.current.applyOptions({
        visible: nextConfig.macd.enabled,
        color: nextConfig.macd.signalColor,
        lineWidth: nextConfig.macd.lineWidth,
      });
      replaceMacdSeriesData({
        chart: subChartRef.current,
        hist: macdHistSeriesRef.current,
        line: macdLineSeriesRef.current,
        signal: macdSignalSeriesRef.current,
        data: sliceChartWindow(fullMacdDataRef.current, chartWindowRef.current, indicatorOffsetRef.current),
        histColors: nextConfig.macd.histColors,
        crosshairTime: stateRef.current.isHovering ? stateRef.current.lastHoveredTime : null,
      });
    }
    if (chartRef.current)
      chartRef.current.priceScale("right").applyOptions({
        scaleMargins: {
          top: 0.1,
          bottom: nextConfig.macd.enabled ? 0.25 : 0.1,
        },
      });

    applyIndicatorSelectionStyles(nextConfig);

    updateLegend(undefined, nextConfig);
  };

  // ================= 1. 初始化主图表与全量交互逻辑 =================
  useEffect(() => {
    if (!isMounted || !chartContainerRef.current) return;

    const visibleCount =
      currentIndexRef.current ||
      Math.min(INITIAL_VISIBLE_COUNT, fullDataRef.current.length);

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: "solid", color: "#111827" },
        textColor: "#9ca3af",
      },
      localization: {
        timeFormatter: formatChartTimeLabel,
      },
      grid: {
        vertLines: { color: "#1f2937" },
        horzLines: { color: "#1f2937" },
      },
      crosshair: { mode: 0 },
      // Inertia also retains the old logical origin after a pointer is released.
      kineticScroll: { mouse: false, touch: false },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight,
      timeScale: {
        tickMarkFormatter: formatChartTimeLabel,
        tickMarkMaxCharacterLength: 16,
      },
      rightPriceScale: { autoScale: isRightPriceAutoScaleEnabled, minimumWidth: 80 },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#ef4444",
      borderVisible: false,
      wickUpColor: "#10b981",
      wickDownColor: "#ef4444",
      priceLineVisible: false,
      priceFormat: {
        type: "price",
        precision: priceDecimals,
        minMove: 1 / Math.pow(10, priceDecimals),
      },
    });
    chartWindowRef.current = selectChartWindow(visibleCount);
    recomputeIndicators(fullDataRef.current, chartWindowRef.current);
    series.setData(sliceChartWindow(fullDataRef.current, chartWindowRef.current));

    indConfig.emas.forEach((ema) => {
      const emaSeries = chart.addSeries(LineSeries, {
        color: ema.color,
        lineWidth: ema.lineWidth,
        priceScaleId: "right",
        lastValueVisible: false,
        priceLineVisible: false,
        title: "",
        priceFormat: {
          type: "price",
          precision: priceDecimals,
          minMove: 1 / Math.pow(10, priceDecimals),
        },
      });
      emaSeries.setData(
        sliceChartWindow(fullEmaDataRef.current[ema.id] || [], chartWindowRef.current, indicatorOffsetRef.current)
      );
      emaSeriesRefs.current[ema.id] = emaSeries;
    });

    if (indConfig.bollinger.enabled) {
      BOLLINGER_LINE_DEFINITIONS.forEach(({ key, colorKey }) => {
        const bollingerSeries = chart.addSeries(LineSeries, {
          color: indConfig.bollinger[colorKey],
          lineWidth: indConfig.bollinger.lineWidth,
          priceScaleId: "right",
          lastValueVisible: false,
          priceLineVisible: false,
          title: "",
          priceFormat: {
            type: "price",
            precision: priceDecimals,
            minMove: 1 / Math.pow(10, priceDecimals),
          },
        });
        bollingerSeries.setData(
          toBollingerLineData(
            sliceChartWindow(fullBollingerDataRef.current, chartWindowRef.current, indicatorOffsetRef.current),
            key
          )
        );
        bollingerSeriesRefs.current[key] = bollingerSeries;
      });
    }
    applyIndicatorSelectionStyles();

    chartRef.current = chart;
    seriesRef.current = series;
    updateLiquidityOverlay(fullDataRef.current, currentIndexRef.current, indConfigRef.current);
    const sessionBreaksPrimitive = new SessionBreaksPrimitive();
    sessionBreaksPrimitiveRef.current = sessionBreaksPrimitive;
    series.attachPrimitive(sessionBreaksPrimitive);
    sessionBreaksPrimitive.setCandles(
      sliceChartWindow(fullDataRef.current, chartWindowRef.current),
      sessionBreaksEnabledRef.current && timeframeSeconds(timeframeRef.current) < 86400
    );
    seriesMarkersRef.current = createSeriesMarkers(
      series,
      closedTradeMarkersRef.current,
      { zOrder: "top", autoScale: true }
    );
    const tradeConnection = new TradeConnectionPrimitive();
    series.attachPrimitive(tradeConnection);
    tradeConnectionRef.current = tradeConnection;
    const focusedTrade = () => tradesRef.current.find((trade) => trade.id === focusedTradeIdRef.current) ?? null;
    const clearTradeConnection = () => tradeConnection.setTrade(focusedTrade());

    const handleResize = () => {
      if (chartRef.current && chartContainerRef.current)
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
    };
    window.addEventListener("resize", handleResize);
    let ro = null;
    if (chartContainerRef.current) {
      ro = new ResizeObserver(() => handleResize());
      ro.observe(chartContainerRef.current);
    }

    const crosshairMoveHandler = (param) => {
      const hoveredMarker = !isSyncingCrosshairRef.current && param.point
        ? resolveTradeMarkerHit(chart, series, fullDataRef.current, markerTradesRef.current, param)
        : null;
      const hoveredTrade = hoveredMarker
        ? tradesRef.current.find((trade) => String(trade.id) === hoveredMarker.tradeId)
        : null;
      tradeConnection.setTrade(hoveredTrade?.status === "Closed" ? hoveredTrade : focusedTrade());
      if (!isSyncingCrosshairRef.current && !chartViewportSyncRef.current) {
        if (!param.time) {
          stateRef.current.isHovering = false;
          stateRef.current.lastHoveredTime = null;
          updateLegend(null);
        } else if (param.sourceEvent || stateRef.current.isHovering) {
          stateRef.current.isHovering = true;
          stateRef.current.lastHoveredTime = param.time;
          updateLegend(param.time);
        }
      }

      const isSyncedMove = isSyncingCrosshairRef.current;
      if (!isSyncedMove && !chartViewportSyncRef.current) {
        const syncedTime = stateRef.current.isHovering ? param.time : null;
        isSyncingCrosshairRef.current = true;
        try {
          const candle = findPointByTime(fullDataRef.current, syncedTime);
          applySyncedCrosshair(
            volumeChartRef.current,
            volumeSeriesRef.current,
            syncedTime,
            candle?.volume
          );
          if (syncedTime) {
            const macdPoint = findPointByTime(
              fullMacdDataRef.current,
              syncedTime
            );
            applySyncedCrosshair(
              subChartRef.current,
              macdLineSeriesRef.current,
              syncedTime,
              macdPoint?.macd ?? 0
            );
          } else {
            applySyncedCrosshair(
              subChartRef.current,
              macdLineSeriesRef.current,
              null,
              null
            );
          }
        } finally {
          isSyncingCrosshairRef.current = false;
        }
      }

      if (!param.point || isSyncedMove) return;
      const state = stateRef.current;
      const time = param.time;
      let price = series.coordinateToPrice(param.point.y);

      const dragTime =
        time || chart.timeScale().coordinateToTime(param.point.x) ||
        (state.activeLine?.type === "zone" ? state.activeLine.p1.time : null);
      if (magnetRef.current && dragTime && price !== null) {
        const candle = fullDataRef.current[exactCandleIndex(fullDataRef.current, dragTime)];
        if (candle) {
          const yO = series.priceToCoordinate(candle.open);
          const yH = series.priceToCoordinate(candle.high);
          const yL = series.priceToCoordinate(candle.low);
          const yC = series.priceToCoordinate(candle.close);
          if (yO !== null && yH !== null && yL !== null && yC !== null) {
            const threshold = 15;
            const dists = [
              { p: candle.open, d: Math.abs(param.point.y - yO) },
              { p: candle.high, d: Math.abs(param.point.y - yH) },
              { p: candle.low, d: Math.abs(param.point.y - yL) },
              { p: candle.close, d: Math.abs(param.point.y - yC) },
            ];
            dists.sort((a, b) => a.d - b.d);
            if (dists[0].d < threshold) {
              price = dists[0].p;
            }
          }
        }
      }

      if (dragTime && price !== null)
        state.currentLogical = { time: dragTime, price };

      if (state.draggingOrderLine && price !== null) {
        const line = orderPriceLineFor(state.draggingOrderLine);
        if (line) {
          line.applyOptions({ price: price });
          state.draggingOrderLinePrice = price;
        }
        return;
      }

      if (state.mode === "draw" && state.isDrawing && state.activeLine) {
        state.activeLine.updatePoint(2, state.currentLogical);
      } else if (
        state.mode === "idle" &&
        state.dragPointIndex !== null &&
        state.activeLine
      ) {
        if (state.dragPointIndex === "body") {
          const dx = param.point.x - state.dragStartX;
          const dy = param.point.y - state.dragStartY;

          const time1 =
            chart.timeScale().coordinateToTime(state.dragStartCoords.x1 + dx) ||
            state.dragStartP1.time;
          const price1 = series.coordinateToPrice(
            state.dragStartCoords.y1 + dy
          );

          const time2 =
            chart.timeScale().coordinateToTime(state.dragStartCoords.x2 + dx) ||
            state.dragStartP2.time;
          const price2 = series.coordinateToPrice(
            state.dragStartCoords.y2 + dy
          );

          if (price1 !== null && price2 !== null) {
            state.activeLine.updatePoint(1, { time: time1, price: price1 });
            state.activeLine.updatePoint(2, { time: time2, price: price2 });
          }
        } else {
          if (dragTime && price !== null)
            state.activeLine.updatePoint(state.dragPointIndex, {
              time: dragTime,
              price,
            });
        }
      } else if (state.mode === "idle" && !state.dragPointIndex) {
        let foundTrendlineHover = false;
        let foundOrderLineHover = null;
        let hoverType = null;

        const visibleOpenTrades = tradesRef.current.filter(
          (t) => t.status === "Open" && t.visibleOnChart !== false
        );
        for (const trade of visibleOpenTrades) {
          if (trade.sl !== null) {
            const slY = series.priceToCoordinate(trade.sl);
            if (slY !== null && Math.abs(param.point.y - slY) < 6) {
              foundOrderLineHover = { id: trade.id, type: "sl" };
              break;
            }
          }
          if (trade.tp !== null) {
            const tpY = series.priceToCoordinate(trade.tp);
            if (tpY !== null && Math.abs(param.point.y - tpY) < 6) {
              foundOrderLineHover = { id: trade.id, type: "tp" };
              break;
            }
          }
        }

        // Nearby risk lines remain draggable; an exact entry-line hit takes
        // precedence when it is closer to the pointer than the risk line.
        if (foundOrderLineHover && hoveredMarker?.kind === "entry" && hoveredTrade?.status === "Open") {
          const entryY = series.priceToCoordinate(hoveredTrade.entry);
          const riskTrade = visibleOpenTrades.find((trade) => trade.id === foundOrderLineHover.id);
          const riskY = riskTrade ? series.priceToCoordinate(riskTrade[foundOrderLineHover.type]) : null;
          if (entryY !== null && riskY !== null && Math.abs(param.point.y - entryY) < Math.abs(param.point.y - riskY)) {
            foundOrderLineHover = null;
          }
        }

        if (!foundOrderLineHover) {
          // Pending order lines: the dashed entry line and its SL/TP.
          for (const order of pendingOrdersRef.current) {
            const hits = [
              ["pending", order.price],
              ["pendingSl", order.sl],
              ["pendingTp", order.tp],
            ] as const;
            const hit = hits.find(([, price]) => {
              if (price == null) return false;
              const y = series.priceToCoordinate(price);
              return y !== null && Math.abs(param.point.y - y) < 6;
            });
            if (hit) {
              foundOrderLineHover = { id: order.id, type: hit[0] };
              break;
            }
          }
        }

        if (!foundOrderLineHover) {
          for (const line of state.lines) {
            const coordinates = line.getCoordinates();
            if (!coordinates) {
              line.setHoveredPoint(null);
              continue;
            }
            const { x1, x2, y1, y2 } = coordinates;

            const px = param.point.x,
              py = param.point.y;

            if (line.type === "rectangle" || line.type === "zone") {
              if (Math.hypot(px - x1, py - y1) < 10) {
                line.setHoveredPoint(1);
                foundTrendlineHover = true;
                hoverType = "handle";
                break;
              }
              if (Math.hypot(px - x2, py - y2) < 10) {
                line.setHoveredPoint(2);
                foundTrendlineHover = true;
                hoverType = "handle";
                break;
              }
              if (Math.hypot(px - x1, py - y2) < 10) {
                line.setHoveredPoint(3);
                foundTrendlineHover = true;
                hoverType = "handle";
                break;
              }
              if (Math.hypot(px - x2, py - y1) < 10) {
                line.setHoveredPoint(4);
                foundTrendlineHover = true;
                hoverType = "handle";
                break;
              }
            } else {
              if (Math.hypot(px - x1, py - y1) < 10) {
                line.setHoveredPoint(1);
                foundTrendlineHover = true;
                hoverType = "handle";
                break;
              }
              if (Math.hypot(px - x2, py - y2) < 10) {
                line.setHoveredPoint(2);
                foundTrendlineHover = true;
                hoverType = "handle";
                break;
              }
            }

            // The volume profile is a composite shape.  Treat its histogram
            // panel as the body too, so it can be selected and removed just
            // like the line itself.
            if (line.type === "volumeProfile" && line.config?.profile?.bins?.length) {
              const profileY = line.config.profile.bins
                .flatMap((bin) => [series.priceToCoordinate(bin.low), series.priceToCoordinate(bin.high)])
                .filter((value) => value != null);
              const profileTop = profileY.length ? Math.min(...profileY) - 8 : 0;
              const profileBottom = profileY.length ? Math.max(...profileY) + 8 : chartContainerRef.current?.clientHeight ?? 0;
              const profileRight = Math.max(x1, x2);
              const profileWidth = Math.max(
                80,
                Math.min(240, Number(line.config?.profileSettings?.maxWidth) || 180)
              );
              const profileLeft = Math.max(0, profileRight - profileWidth);
              if (px >= profileLeft && px <= profileRight && py >= profileTop && py <= profileBottom) {
                line.setHoveredPoint("body");
                foundTrendlineHover = true;
                hoverType = "body";
                break;
              }
            }

            if (line.type === "rectangle" || line.type === "zone") {
              const minX = Math.min(x1, x2),
                maxX = Math.max(x1, x2);
              const minY = Math.min(y1, y2),
                maxY = Math.max(y1, y2);
              if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
                line.setHoveredPoint("body");
                foundTrendlineHover = true;
                hoverType = "body";
                break;
              }
            } else {
              if (
                distToSegmentSquared(
                  { x: px, y: py },
                  { x: x1, y: y1 },
                  { x: x2, y: y2 }
                ) < 36
              ) {
                line.setHoveredPoint("body");
                foundTrendlineHover = true;
                hoverType = "body";
                break;
              }
            }
            line.setHoveredPoint(null);
          }
        } else {
          for (const line of state.lines) line.setHoveredPoint(null);
        }

        state.hoveredOrderLine = foundOrderLineHover;

        if (chartContainerRef.current) {
          const hoveredOpenEntry =
            hoveredMarker?.kind === "entry" &&
            tradesRef.current.some(
              (trade) =>
                String(trade.id) === hoveredMarker.tradeId &&
                trade.status === "Open"
            );

          if (foundOrderLineHover) {
            chartContainerRef.current.style.cursor = "ns-resize";
          } else if (foundTrendlineHover) {
            chartContainerRef.current.style.cursor =
              hoverType === "body" ? "move" : "grab";
          } else if (hoveredOpenEntry) {
            chartContainerRef.current.style.cursor = "pointer";
          } else if (
            state.mode === "idle" &&
            param.point &&
            hitTestFairValueGap(param.point.x, param.point.y)
          ) {
            chartContainerRef.current.style.cursor = "pointer";
          } else {
            chartContainerRef.current.style.cursor =
              state.mode === "draw" ? "crosshair" : "default";
          }
        }
      }
    };

    const clickHandler = (param) => {
      const state = stateRef.current;
      if (state.mode === "draw") {
        hideCandleTooltip();
        if (state.drawType === "zone") {
          if (!param.point) return;
          const time = param.time || chart.timeScale().coordinateToTime(param.point.x) || state.activeLine?.p1.time;
          const price = magnetRef.current && state.currentLogical?.time === time
            ? state.currentLogical.price
            : series.coordinateToPrice(param.point.y);
          if (time == null || price == null) return;
          state.currentLogical = { time, price };
        }
        if (!state.currentLogical) return;
        if (!state.isDrawing) {
          const newLine = new ShapePrimitive(
            state.currentLogical,
            state.currentLogical,
            state.drawType
          );
          if (state.drawType === "volumeProfile") {
            // Keep a snapshot so the profile remains stable while panning or
            // while later history pages are loaded.
            newLine.setProfileCandles?.([...fullDataRef.current]);
          }
          series.attachPrimitive(newLine);
          state.activeLine = newLine;
          state.isDrawing = true;
          state.lines.push(newLine);
        } else {
          state.activeLine?.updatePoint(2, state.currentLogical);
          if (state.activeLine?.type === "zone" && state.activeLine.p1.price === state.activeLine.p2.price) return;
          state.isDrawing = false;
          state.activeLine = null;
          setMode("idle");
          state.mode = "idle";
          setLines([...state.lines]);
        }
        return;
      }

      const markerHit = resolveTradeMarkerHit(
        chart,
        series,
        fullDataRef.current,
        markerTradesRef.current,
        param
      );
      // A risk-line click/drag must not open an adjacent entry's dialog.
      if (state.hoveredOrderLine || state.draggingOrderLine) {
        hideCandleTooltip();
        return;
      }
      if (markerHit) {
        hideCandleTooltip();
        if (markerHit.kind === "entry") {
          openTradeManagementRef.current?.(markerHit.tradeId);
        }
        return;
      }

      const hoveredShape = state.lines.find(
        (line) => line.hoveredPoint !== null
      );
      if (hoveredShape) {
        hideCandleTooltip();
        setSelectedShape(hoveredShape);
        setSelectedIndicator(null);
        selectFairValueGap(null);
        return;
      }

      if (!param.point) {
        clearAllSelections();
        return;
      }

      const clickedTime =
        param.time || chart.timeScale().coordinateToTime(param.point.x);
      const clickedEmaId = clickedTime
        ? findClosestEmaAtPoint(clickedTime, param.point.y)
        : null;
      const clickedBollingerLine = clickedTime
        ? findClosestBollingerAtPoint(clickedTime, param.point.y)
        : null;

      if (clickedEmaId) {
        hideCandleTooltip();
        setSelectedShape(null);
        selectFairValueGap(null);
        setSelectedIndicator({ kind: "ema", id: clickedEmaId });
        return;
      }

      if (clickedBollingerLine) {
        hideCandleTooltip();
        setSelectedShape(null);
        selectFairValueGap(null);
        setSelectedIndicator({
          kind: "bollinger",
          id: clickedBollingerLine,
        });
        return;
      }

      const clickedFvg = hitTestFairValueGap(param.point.x, param.point.y);
      if (clickedFvg) {
        hideCandleTooltip();
        setSelectedShape(null);
        setSelectedIndicator(null);
        selectFairValueGap(clickedFvg.id);
        return;
      }

      clearAllSelections();

      if (state.hoveredOrderLine) return;
      if (param.hoveredObjectId) return;

      let candleData = param.seriesData?.get(series);
      if (!candleData || candleData.open == null) {
        candleData = clickedTime
          ? fullDataRef.current[exactCandleIndex(fullDataRef.current, clickedTime)]
          : null;
      }
      if (!candleData || candleData.open == null) return;

      const nextTooltip = {
        data: candleData,
        point: { x: param.point.x, y: param.point.y },
        left: param.point.x + CANDLE_TOOLTIP_OFFSET.x,
        top: param.point.y,
      };
      candleTooltipRef.current = nextTooltip;
      setCandleTooltip(nextTooltip);
    };

    const mousedownHandler = (e) => {
      if (e.button === 2) return;
      setContextMenu(null);

      const state = stateRef.current;
      if (state.mode !== "idle") return;

      if (state.hoveredOrderLine) {
        state.draggingOrderLine = state.hoveredOrderLine;
        state.draggingOrderLinePrice = null;
        state.draggingOrderLineStartY = e.clientY;
        chart.applyOptions({ handleScroll: false, handleScale: false });
        return;
      }

      for (const line of state.lines) {
        if (line.hoveredPoint !== null) {
          setSelectedShape(line);
          setSelectedIndicator(null);
          selectFairValueGap(null);
          state.dragPointIndex = line.hoveredPoint;
          state.activeLine = line;

          if (line.hoveredPoint === "body") {
            state.dragStartX =
              e.clientX -
              chartContainerRef.current.getBoundingClientRect().left;
            state.dragStartY =
              e.clientY - chartContainerRef.current.getBoundingClientRect().top;
            state.dragStartP1 = { ...line.p1 };
            state.dragStartP2 = { ...line.p2 };
            state.dragStartCoords = {
              x1: chart.timeScale().timeToCoordinate(line.p1.time),
              y1: series.priceToCoordinate(line.p1.price),
              x2: chart.timeScale().timeToCoordinate(line.p2.time),
              y2: series.priceToCoordinate(line.p2.price),
            };
          }

          chart.applyOptions({ handleScroll: false, handleScale: false });
          if (chartContainerRef.current)
            chartContainerRef.current.style.cursor =
              line.hoveredPoint === "body" ? "move" : "grabbing";
          break;
        }
      }
    };

    const mouseupHandler = (e) => {
      const state = stateRef.current;

      if (state.draggingOrderLine) {
        const { id, type } = state.draggingOrderLine;
        const isPending = String(type).startsWith("pending");
        // A press that barely moves is a click: it opens the pending order.
        const moved = Math.abs((e?.clientY ?? state.draggingOrderLineStartY) - state.draggingOrderLineStartY) >= 3;
        if (isPending && type === "pending" && !moved) {
          const order = pendingOrdersRef.current.find((item) => item.id === id);
          if (order) orderPriceLineFor(state.draggingOrderLine)?.applyOptions({ price: order.price });
          openPendingManagementRef.current(id);
        } else if (state.draggingOrderLinePrice !== null) {
          if (isPending) updatePendingPriceRef.current(id, type, state.draggingOrderLinePrice);
          else updateTradePriceRef.current(id, type, state.draggingOrderLinePrice);
        }
        state.draggingOrderLine = null;
        state.draggingOrderLinePrice = null;
        chart.applyOptions({ handleScroll: true, handleScale: true });
        if (chartContainerRef.current)
          chartContainerRef.current.style.cursor = state.hoveredOrderLine
            ? "ns-resize"
            : "default";
        return;
      }

      if (state.dragPointIndex !== null) {
        state.dragPointIndex = null;
        state.activeLine = null;
        setLines([...state.lines]);
        chart.applyOptions({ handleScroll: true, handleScale: true });
        if (chartContainerRef.current)
          chartContainerRef.current.style.cursor = "default";
      }
    };

    const contextMenuHandler = (e) => {
      e.preventDefault();
      e.stopPropagation();

      // A right click is an explicit cancel gesture while drawing. Do not
      // open the chart context menu until the chart is back in pointer mode.
      if (stateRef.current.mode === "draw") {
        cancelPendingDrawing();
        setMode("idle");
        stateRef.current.mode = "idle";
        setContextMenu(null);
        return;
      }

      hideCandleTooltip();
      ignoreContextMenuCloseRef.current = true;
      window.setTimeout(() => {
        ignoreContextMenuCloseRef.current = false;
      }, 0);

      const menuWidth = 240;
      const chartRect = chartContainerRef.current?.getBoundingClientRect();
      const localX = chartRect ? e.clientX - chartRect.left : -1;
      const localY = chartRect ? e.clientY - chartRect.top : -1;
      const pointerPrice = chartRect ? series.coordinateToPrice(localY) : null;
      const hoveredShape = stateRef.current.lines.find(
        (l) => l.hoveredPoint !== null
      );
      const hitFvg =
        !hoveredShape && chartRect
          ? hitTestFairValueGap(localX, localY, {
              width: chartRect.width,
              height: chartRect.height,
            })
          : null;
      const menuHeight = hitFvg ? 212 : 132;
      const x = Math.max(
        8,
        Math.min(e.clientX, window.innerWidth - menuWidth - 8)
      );
      const y = Math.max(
        8,
        Math.min(e.clientY, window.innerHeight - menuHeight - 8)
      );

      if (hoveredShape) {
        setSelectedShape(hoveredShape);
        setSelectedIndicator(null);
        selectFairValueGap(null);
        setContextMenu({
          kind: "shape",
          x,
          y,
          shapeId: hoveredShape.id,
        });
        return;
      }

      if (hitFvg) {
        setSelectedShape(null);
        setSelectedIndicator(null);
        selectFairValueGap(hitFvg.id);
      }

      setContextMenu({
        kind: "chart",
        x,
        y,
        price: pointerPrice != null && Number.isFinite(pointerPrice) && pointerPrice > 0 ? Number(pointerPrice) : null,
        fvg: hitFvg
          ? {
              id: hitFvg.id,
              frozen: Boolean(hitFvg.frozen),
              direction: hitFvg.direction,
              timeframeLabel: hitFvg.sourceTimeframe || timeframeRef.current,
            }
          : null,
      });
    };

    const hideMenuOnClick = (event) => {
      if (event?.button === 2 || ignoreContextMenuCloseRef.current) return;
      setContextMenu(null);
    };

    const handleKeyDown = (e) => {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.tagName === "SELECT"
      )
        return;

      if (e.key === "Escape") {
        if (stateRef.current.mode === "draw") {
          cancelPendingDrawing();
          setMode("idle");
          stateRef.current.mode = "idle";
          return;
        }
        if (selectedFairValueGapRef.current) {
          selectFairValueGap(null);
          return;
        }
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        let hoveredShapeIndex = stateRef.current.lines.findIndex(
          (l) => l.hoveredPoint !== null
        );
        if (hoveredShapeIndex === -1 && selectedShapeIdRef.current) {
          hoveredShapeIndex = stateRef.current.lines.findIndex(
            (l) => l.id === selectedShapeIdRef.current
          );
        }
        if (hoveredShapeIndex !== -1) {
          const shape = stateRef.current.lines[hoveredShapeIndex];
          if (selectedShapeIdRef.current === shape.id) setSelectedShape(null);
          detachShapeFromMainSeries(shape);
          stateRef.current.lines.splice(hoveredShapeIndex, 1);
          stateRef.current.activeLine = null;
          stateRef.current.dragPointIndex = null;
          setLines([...stateRef.current.lines]);
          return;
        }
        if (selectedFairValueGapRef.current?.frozen) {
          toggleFreezeFairValueGapById(selectedFairValueGapRef.current.id);
        }
      }
    };

    // Double-clicking a drawing is a shortcut for "样式配置" in its context menu.
    const dblClickHandler = () => {
      const state = stateRef.current;
      if (state.mode !== "idle") return;
      const hoveredShape = state.lines.find((line) => line.hoveredPoint !== null);
      if (!hoveredShape) return;
      hideCandleTooltip();
      setContextMenu(null);
      setSelectedShape(hoveredShape);
      setSelectedIndicator(null);
      setShapeConfigModal({ visible: true, shapeId: hoveredShape.id });
    };

    chart.subscribeCrosshairMove(crosshairMoveHandler);
    chart.subscribeClick(clickHandler);
    chart.subscribeDblClick(dblClickHandler);

    const handleVisibleLogicalRangeChange = (range) => {
      if (!range || chartPanGuardRef.current?.isActive() || preserveVisibleRangeRef.current || chartViewportSyncRef.current) return;
      if (isDataLoadingRef.current) return;
      syncTradeMarkers(tradesRef.current);
      shiftChartWindowRef.current(range);
      const loadedCount = fullDataRef.current.length;
      const loadedEnd = loadedOffsetRef.current + loadedCount;
      const atLoadedRightEdge = chartWindowRef.current.to >= loadedCount &&
        range.to > chartWindowRef.current.to - chartWindowRef.current.from - KLINE_HISTORY_EDGE_BARS;
      if (
        !isBacktestModeRef.current &&
        atLoadedRightEdge &&
        totalCandlesRef.current > 0 &&
        loadedEnd < totalCandlesRef.current
      ) {
        void loadFutureHistoryRef.current();
      }
      if (preserveVisibleRangeRef.current || !shouldLoadOlderKlines(range, chartWindowRef.current.from)) return;
      void loadOlderHistoryRef.current();
    };
    resumeChartViewportRef.current = () => handleVisibleLogicalRangeChange(chart.timeScale().getVisibleLogicalRange());
    chart
      .timeScale()
      .subscribeVisibleLogicalRangeChange(handleVisibleLogicalRangeChange);

    const containerEl = chartContainerRef.current;
    if (containerEl) {
      containerEl.addEventListener("mouseleave", clearTradeConnection);
      containerEl.addEventListener("mousedown", mousedownHandler);
      containerEl.addEventListener("contextmenu", contextMenuHandler);
    }
    window.addEventListener("mouseup", mouseupHandler);
    window.addEventListener("click", hideMenuOnClick);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      resumeChartViewportRef.current = () => {};
      window.removeEventListener("resize", handleResize);
      if (ro) ro.disconnect();
      chart.unsubscribeCrosshairMove(crosshairMoveHandler);
      chart.unsubscribeClick(clickHandler);
      chart.unsubscribeDblClick(dblClickHandler);
      chart
        .timeScale()
        .unsubscribeVisibleLogicalRangeChange(handleVisibleLogicalRangeChange);
      if (containerEl) {
        containerEl.removeEventListener("mouseleave", clearTradeConnection);
        containerEl.removeEventListener("mousedown", mousedownHandler);
        containerEl.removeEventListener("contextmenu", contextMenuHandler);
      }
      window.removeEventListener("mouseup", mouseupHandler);
      window.removeEventListener("click", hideMenuOnClick);
      window.removeEventListener("keydown", handleKeyDown);
      stopAutomaticTrading();
      resetAutomaticPensState();
      resetAutomaticSegmentsState();
      clearSupportResistance();
      clearFairValueGaps();
      series.detachPrimitive(tradeConnection);
      if (liquidityPrimitiveRef.current) series.detachPrimitive(liquidityPrimitiveRef.current);
      liquidityPrimitiveRef.current = null;
      if (sessionBreaksPrimitiveRef.current) series.detachPrimitive(sessionBreaksPrimitiveRef.current);
      sessionBreaksPrimitiveRef.current = null;
      tradeConnectionRef.current = null;
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      seriesMarkersRef.current = null;
      emaSeriesRefs.current = {};
      bollingerSeriesRefs.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isMounted,
    applyIndicatorSelectionStyles,
    clearAllSelections,
    cancelPendingDrawing,
    detachShapeFromMainSeries,
    findClosestBollingerAtPoint,
    findClosestEmaAtPoint,
    resetAutomaticPensState,
    resetAutomaticSegmentsState,
    clearSupportResistance,
    clearFairValueGaps,
    hitTestFairValueGap,
    selectFairValueGap,
    toggleFreezeFairValueGapById,
    stopAutomaticTrading,
    setSelectedIndicator,
    setSelectedShape,
    updateLiquidityOverlay,
  ]);

  // Swap in the saved drawings of the active data mode and symbol.
  useEffect(() => {
    const series = seriesRef.current;
    if (!isMounted || !series) return;
    const sameSeries = drawingsSeriesRef.current === series;
    const scope = drawingsScopeRef.current;
    if (sameSeries && scope?.mode === dataMode && scope.symbol === symbol) return;
    drawingsSeriesRef.current = series;
    cancelPendingDrawing();
    setSelectedShape(null);
    setShapeConfigModal({ visible: false, shapeId: null });
    // A recreated chart already dropped the old series and its primitives.
    if (sameSeries) stateRef.current.lines.forEach((line) => detachShapeFromMainSeries(line));
    const restored = loadSymbolDrawings(dataMode, symbol)
      .map((snapshot) => ShapePrimitive.deserialize(snapshot))
      .filter(Boolean);
    restored.forEach((shape) => series.attachPrimitive(shape));
    stateRef.current.lines = restored;
    drawingsScopeRef.current = { mode: dataMode, symbol };
    pendingDrawingReanchorRef.current = restored.length
      ? { staleData: fullDataRef.current }
      : null;
    setLines([...restored]);
  }, [isMounted, dataMode, symbol, cancelPendingDrawing, setSelectedShape, detachShapeFromMainSeries]);

  useEffect(() => {
    const scope = drawingsScopeRef.current;
    if (!scope) return;
    const state = stateRef.current;
    const shapes = state.lines
      .filter((line) => !(state.isDrawing && line === state.activeLine))
      .map((line) => line.serialize());
    if (!saveSymbolDrawings(scope.mode, scope.symbol, shapes) && !drawingsSaveWarnedRef.current) {
      drawingsSaveWarnedRef.current = true;
      toast.error("绘图保存失败：浏览器存储空间不足或不可用");
    }
  }, [lines]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.applyOptions({
      rightPriceScale: { autoScale: isRightPriceAutoScaleEnabled },
    });
  }, [isRightPriceAutoScaleEnabled]);

  // Run after chart creation and replay initialization. Refs hold the newly revealed
  // cursor even when those effects updated it before the next React render.
  useEffect(() => {
    if (automaticRunRef.current?.suppress) return;
    if (!isMounted || isDataLoading || isDataLoadingRef.current || dataError || !seriesRef.current || historyLoadingRef.current) return;
    if (loadedMarketRef.current.symbol !== symbol || loadedMarketRef.current.timeframe !== timeframe) return;
    if (isBacktestMode && !wasBacktestModeRef.current) return;
    updateSupportResistance(fullDataRef.current, currentIndexRef.current, loadedOffsetRef.current > 0);
    updateFairValueGaps();
  }, [isMounted, currentIndex, isDataLoading, isHistoryLoading, dataError, isBacktestMode, symbol, timeframe, marketDataEpoch, updateSupportResistance, updateFairValueGaps]);

  // 分笔动能暂时停用，同时停止行情订阅、计算和图表高亮。
  // const {
  //   snapshot: penMomentumSnapshot,
  //   selectedPair: selectedMomentumPair,
  //   selectDirection: selectMomentumDirection,
  // } = usePenMomentum({
  //   seriesRef,
  //   config: indConfig.penMomentum,
  //   ready: isMounted && !isDataLoading && !dataError,
  //   marketKey: `${symbol}:${timeframe}`,
  // });

  // ================= 2. 初始化副图表 (MACD) =================
  useEffect(() => {
    if (!isMounted || !indConfig.macd.enabled || !subChartContainerRef.current)
      return;
    const subChart = createChart(subChartContainerRef.current, {
      layout: {
        background: { type: "solid", color: "#111827" },
        textColor: "#9ca3af",
      },
      localization: {
        timeFormatter: formatChartTimeLabel,
      },
      grid: {
        vertLines: { color: "#1f2937" },
        horzLines: { color: "#1f2937" },
      },
      crosshair: { mode: 0 },
      kineticScroll: { mouse: false, touch: false },
      width: subChartContainerRef.current.clientWidth,
      height: subChartContainerRef.current.clientHeight,
      timeScale: {
        visible: true,
        borderColor: "#374151",
        tickMarkFormatter: formatChartTimeLabel,
        tickMarkMaxCharacterLength: 16,
      },
      rightPriceScale: { borderColor: "#374151", minimumWidth: 80 },
    });

    const macdHist = subChart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
      title: "",
    });
    const macdLine = subChart.addSeries(LineSeries, {
      color: indConfig.macd.macdColor,
      lineWidth: indConfig.macd.lineWidth,
      lastValueVisible: false,
      priceLineVisible: false,
      title: "",
      priceFormat: {
        type: "price",
        precision: priceDecimals,
        minMove: 1 / Math.pow(10, priceDecimals),
      },
    });
    const signalLine = subChart.addSeries(LineSeries, {
      color: indConfig.macd.signalColor,
      lineWidth: indConfig.macd.lineWidth,
      lastValueVisible: false,
      priceLineVisible: false,
      title: "",
      priceFormat: {
        type: "price",
        precision: priceDecimals,
        minMove: 1 / Math.pow(10, priceDecimals),
      },
    });

    const currentMacdData = sliceChartWindow(fullMacdDataRef.current, chartWindowRef.current, indicatorOffsetRef.current);
    macdHist.setData(
      currentMacdData.map((d) => ({
        time: d.time,
        value: d.hist,
        color: indConfig.macd.histColors[d.colorType],
      }))
    );
    macdLine.setData(
      currentMacdData.map((d) => ({ time: d.time, value: d.macd }))
    );
    signalLine.setData(
      currentMacdData.map((d) => ({ time: d.time, value: d.signal }))
    );

    subChartRef.current = subChart;
    macdHistSeriesRef.current = macdHist;
    macdLineSeriesRef.current = macdLine;
    macdSignalSeriesRef.current = signalLine;
    applyIndicatorSelectionStyles();

    const subCrosshairMoveHandler = (param) => {
      if (isSyncingCrosshairRef.current || chartViewportSyncRef.current || isCrosshairRefreshEcho(param)) return;
      if (param.time) {
        stateRef.current.isHovering = true;
        stateRef.current.lastHoveredTime = param.time;
        updateLegend(param.time);
      } else {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
        updateLegend(null);
      }

      isSyncingCrosshairRef.current = true;
      try {
        const volumeCandle = findPointByTime(fullDataRef.current, param.time);
        applySyncedCrosshair(
          volumeChartRef.current,
          volumeSeriesRef.current,
          param.time,
          volumeCandle?.volume
        );
        if (param.time) {
          const candle = findPointByTime(fullDataRef.current, param.time);
          applySyncedCrosshair(
            chartRef.current,
            seriesRef.current,
            param.time,
            candle?.close
          );
        } else {
          applySyncedCrosshair(chartRef.current, seriesRef.current, null, null);
        }
      } finally {
        isSyncingCrosshairRef.current = false;
      }
    };
    subChart.subscribeCrosshairMove(subCrosshairMoveHandler);

    const subClickHandler = (param) => {
      if (!param.point) {
        clearAllSelections();
        return;
      }

      const clickedTime =
        param.time || subChart.timeScale().coordinateToTime(param.point.x);
      const clickedMacdKind = clickedTime
        ? findClosestMacdAtPoint(clickedTime, param.point.y)
        : null;

      if (clickedMacdKind) {
        setSelectedShape(null);
        setSelectedIndicator({ kind: clickedMacdKind });
      } else {
        clearAllSelections();
      }
    };
    subChart.subscribeClick(subClickHandler);

    let isSyncingMain = false;
    let isSyncingSub = false;
    if (chartRef.current) {
      const mainTimeScale = chartRef.current.timeScale();
      const subTimeScale = subChart.timeScale();
      const initialRange = mainTimeScale.getVisibleLogicalRange();
      if (initialRange) {
        subTimeScale.setVisibleLogicalRange(initialRange);
      }
      const syncToSub = (logicalRange) => {
        if (!logicalRange || isSyncingMain || chartViewportSyncRef.current) return;
        isSyncingSub = true;
        subTimeScale.setVisibleLogicalRange(logicalRange);
        isSyncingSub = false;
      };
      const syncToMain = (logicalRange) => {
        if (!logicalRange || isSyncingSub || chartViewportSyncRef.current) return;
        isSyncingMain = true;
        mainTimeScale.setVisibleLogicalRange(logicalRange);
        isSyncingMain = false;
      };
      mainTimeScale.subscribeVisibleLogicalRangeChange(syncToSub);
      subTimeScale.subscribeVisibleLogicalRangeChange(syncToMain);
      subChart.timeScaleSyncCleanup = () => {
        mainTimeScale.unsubscribeVisibleLogicalRangeChange(syncToSub);
        subTimeScale.unsubscribeVisibleLogicalRangeChange(syncToMain);
      };
    }

    const handleResize = () => {
      if (subChartRef.current && subChartContainerRef.current)
        subChartRef.current.applyOptions({
          width: subChartContainerRef.current.clientWidth,
          height: subChartContainerRef.current.clientHeight,
        });
    };
    window.addEventListener("resize", handleResize);
    let ro = null;
    if (subChartContainerRef.current) {
      ro = new ResizeObserver(() => handleResize());
      ro.observe(subChartContainerRef.current);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      if (ro) ro.disconnect();
      subChart.unsubscribeCrosshairMove(subCrosshairMoveHandler);
      subChart.unsubscribeClick(subClickHandler);
      if (subChart.timeScaleSyncCleanup) subChart.timeScaleSyncCleanup();
      subChart.remove();
      subChartRef.current = null;
      macdHistSeriesRef.current = null;
      macdLineSeriesRef.current = null;
      macdSignalSeriesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isMounted,
    indConfig.macd.enabled,
    applyIndicatorSelectionStyles,
    clearAllSelections,
    findClosestMacdAtPoint,
    setSelectedIndicator,
    setSelectedShape,
  ]);

  // ================= 3. 初始化副图表 (交易量) =================
  useEffect(() => {
    const container = volumeChartContainerRef.current;
    const mainChart = chartRef.current;
    if (!isMounted || !indConfig.volume.enabled || !container || !mainChart)
      return;

    const volumeChart = createChart(container, {
      layout: {
        background: { type: "solid", color: "#111827" },
        textColor: "#9ca3af",
      },
      localization: {
        timeFormatter: formatChartTimeLabel,
      },
      grid: {
        vertLines: { color: "#1f2937" },
        horzLines: { color: "#1f2937" },
      },
      crosshair: { mode: 0 },
      kineticScroll: { mouse: false, touch: false },
      width: container.clientWidth,
      height: container.clientHeight,
      timeScale: {
        borderColor: "#374151",
        tickMarkFormatter: formatChartTimeLabel,
        tickMarkMaxCharacterLength: 16,
      },
      rightPriceScale: {
        borderColor: "#374151",
        minimumWidth: 80,
        scaleMargins: { top: 0.25, bottom: 0 },
      },
    });
    const volumeSeries = volumeChart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
      base: 0,
    });
    volumeSeries.setData(
      buildVolumeData(sliceChartWindow(fullDataRef.current, chartWindowRef.current), CHART_WINDOW_BARS, indConfigRef.current.volume)
    );
    volumeChartRef.current = volumeChart;
    volumeSeriesRef.current = volumeSeries;

    const crosshairMoveHandler = (param) => {
      if (isSyncingCrosshairRef.current || chartViewportSyncRef.current || isCrosshairRefreshEcho(param)) return;
      if (param.time) {
        stateRef.current.isHovering = true;
        stateRef.current.lastHoveredTime = param.time;
        updateLegend(param.time);
      } else {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
        updateLegend(null);
      }

      isSyncingCrosshairRef.current = true;
      try {
        const candle = findPointByTime(fullDataRef.current, param.time);
        const macdPoint = findPointByTime(fullMacdDataRef.current, param.time);
        applySyncedCrosshair(
          chartRef.current, seriesRef.current, param.time, candle?.close
        );
        applySyncedCrosshair(
          subChartRef.current, macdLineSeriesRef.current, param.time, macdPoint?.macd
        );
      } finally {
        isSyncingCrosshairRef.current = false;
      }
    };
    volumeChart.subscribeCrosshairMove(crosshairMoveHandler);

    const mainTimeScale = mainChart.timeScale();
    const volumeTimeScale = volumeChart.timeScale();
    const initialRange = mainTimeScale.getVisibleLogicalRange();
    if (initialRange) volumeTimeScale.setVisibleLogicalRange(initialRange);
    let isSyncingRange = false;
    const syncRange = (target, range) => {
      if (!range || isSyncingRange || chartViewportSyncRef.current) return;
      isSyncingRange = true;
      try {
        target.setVisibleLogicalRange(range);
      } finally {
        isSyncingRange = false;
      }
    };
    const syncToVolume = (range) => syncRange(volumeTimeScale, range);
    const syncToMain = (range) => syncRange(mainTimeScale, range);
    mainTimeScale.subscribeVisibleLogicalRangeChange(syncToVolume);
    volumeTimeScale.subscribeVisibleLogicalRangeChange(syncToMain);

    const handleResize = () => volumeChart.applyOptions({
      width: container.clientWidth,
      height: container.clientHeight,
    });
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    return () => {
      observer.disconnect();
      mainTimeScale.unsubscribeVisibleLogicalRangeChange(syncToVolume);
      volumeTimeScale.unsubscribeVisibleLogicalRangeChange(syncToMain);
      volumeChart.unsubscribeCrosshairMove(crosshairMoveHandler);
      volumeChart.remove();
      volumeChartRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [isMounted, indConfig.volume.enabled, updateLegend]);

  // ================= 业务逻辑 =================
  const handleNextCandle = useCallback(() => {
    if (restartingBacktestRef.current) return;
    const currentIndex = currentIndexRef.current;
    const sampleEnd = backtestSampleRef.current?.endIndex ?? totalCandlesRef.current;
    if (!isReplayModeRef.current && sampleEnd > 0 && loadedOffsetRef.current + currentIndex >= sampleEnd) {
      setIsPlaying(false);
      return;
    }
    if (isDataLoadingRef.current || !seriesRef.current) return;
    const replayEndCurrent = replayEndCurrentIndexRef.current;
    const loadedEnd = loadedOffsetRef.current + fullDataRef.current.length;
    const hasMoreFuture =
      sampleEnd > 0 && loadedEnd < sampleEnd;
    const remaining = fullDataRef.current.length - currentIndex;
    if (!automaticRunRef.current && remaining <= KLINE_FORWARD_PREFETCH_BARS && hasMoreFuture) {
      void loadFutureHistoryRef.current();
    }

    if (
      isReplayModeRef.current &&
      replayEndCurrent > 0 &&
      currentIndex >= replayEndCurrent
    ) {
      if (replayNeedsMoreFutureRef.current && hasMoreFuture) {
        void loadFutureHistoryRef.current();
        return;
      }
      setIsPlaying(false);
      if (!replayFinishedNotifiedRef.current) {
        replayFinishedNotifiedRef.current = true;
        toast("回放已结束，可点击从头播放再看一遍");
      }
      return;
    }

    if (currentIndex >= fullDataRef.current.length) {
      if (hasMoreFuture) {
        void loadFutureHistoryRef.current();
        return;
      }
      setIsPlaying(false);
      return;
    }

    const nextCandle = fullDataRef.current[currentIndex];
    if (!automaticRunRef.current?.suppress) {
      if (typeof stateRef !== "undefined" && stateRef.current) {
        stateRef.current.isHovering = false;
        stateRef.current.lastHoveredTime = null;
      }
      if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
      subChartRef.current?.clearCrosshairPosition?.();
      if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
      const window = chartWindowRef.current;
      if (currentIndex < window.from || currentIndex > window.to || currentIndex + 1 - window.from > CHART_WINDOW_BARS) {
        syncDisplayedData(fullDataRef.current, currentIndex + 1, true, true);
      } else {
        chartWindowRef.current = { ...window, to: currentIndex + 1 };
        const cached = fullEmaDataRef.current[indConfig.emas[0]?.id] ?? (indConfig.macd.enabled ? fullMacdDataRef.current : indConfig.bollinger.enabled ? fullBollingerDataRef.current : null);
        if (cached && currentIndex - indicatorOffsetRef.current >= cached.length) recomputeIndicators(fullDataRef.current, chartWindowRef.current);
        seriesRef.current.update(nextCandle);
        volumeSeriesRef.current?.update(toVolumePoint(nextCandle, indConfig.volume));
        sessionBreaksPrimitiveRef.current?.setCandles(
          sliceChartWindow(fullDataRef.current, chartWindowRef.current),
          sessionBreaksEnabledRef.current && timeframeSeconds(timeframeRef.current) < 86400
        );

        indConfig.emas.forEach((ema) => {
          const nextEma = fullEmaDataRef.current[ema.id][currentIndex - indicatorOffsetRef.current];
          const series = emaSeriesRefs.current[ema.id];
          if (series && nextEma) series.update(nextEma);
        });

        if (indConfig.bollinger.enabled) {
          const nextBollinger = fullBollingerDataRef.current[currentIndex - indicatorOffsetRef.current];
          if (nextBollinger) {
            BOLLINGER_LINE_DEFINITIONS.forEach(({ key }) => {
              const series = bollingerSeriesRefs.current[key];
              if (!series) return;
              series.update(
                nextBollinger[key] == null
                  ? { time: nextBollinger.time }
                  : { time: nextBollinger.time, value: nextBollinger[key] }
              );
            });
          }
        }

        const nextMacd = fullMacdDataRef.current[currentIndex - indicatorOffsetRef.current];
        if (subChartRef.current && indConfig.macd.enabled && nextMacd) {
          if (macdHistSeriesRef.current)
            macdHistSeriesRef.current.update({
              time: nextMacd.time,
              value: nextMacd.hist,
              color: indConfig.macd.histColors[nextMacd.colorType],
            });
          if (macdLineSeriesRef.current)
            macdLineSeriesRef.current.update({
              time: nextMacd.time,
              value: nextMacd.macd,
            });
          if (macdSignalSeriesRef.current)
            macdSignalSeriesRef.current.update({
              time: nextMacd.time,
              value: nextMacd.signal,
            });
        }

      }
    }
    let newlyClosed: any[] = [];
    let balanceChange = 0;
    if (isReplayModeRef.current) {
      applyReplayEventsUpTo(nextCandle.time);
      if (replayEndCurrent > 0 && currentIndex + 1 >= replayEndCurrent) {
        if (replayNeedsMoreFutureRef.current && hasMoreFuture) {
          void loadFutureHistoryRef.current();
        } else if (!replayNeedsMoreFutureRef.current) {
          setIsPlaying(false);
          if (!replayFinishedNotifiedRef.current) {
            replayFinishedNotifiedRef.current = true;
            toast("回放已结束，可点击从头播放再看一遍");
          }
        }
      }
    } else {
      const nextTrades = tradesRef.current.map((trade) => {
        if (trade.status !== "Open") return trade;
        let closePrice = null;
        let reason = "";
        if (trade.automaticPen) {
          const exit = resolveAutomaticPenExit(trade, nextCandle);
          if (exit) { closePrice = exit.price; reason = exit.reason; }
        } else if (trade.type === "Buy") {
          if (trade.sl !== null && nextCandle.low <= trade.sl) {
            closePrice = trade.sl;
            reason = "SL Hit";
          } else if (trade.tp !== null && nextCandle.high >= trade.tp) {
            closePrice = trade.tp;
            reason = "TP Hit";
          }
        } else if (trade.type === "Sell") {
          if (trade.sl !== null && nextCandle.high >= trade.sl) {
            closePrice = trade.sl;
            reason = "SL Hit";
          } else if (trade.tp !== null && nextCandle.low <= trade.tp) {
            closePrice = trade.tp;
            reason = "TP Hit";
          }
        }
        if (closePrice !== null) {
          const closedTrade = closeTradeRecord(
            trade,
            closePrice,
            reason,
            nextCandle.time
          );
          newlyClosed.push(closedTrade);
          balanceChange += closedTrade.pnl;
          return closedTrade;
        }
        return trade;
      });
      settleClosedTrades(nextTrades, newlyClosed, balanceChange, currentIndex);
      // Pending orders fill after existing positions settle on this candle;
      // like market orders, their SL/TP apply from the next candle.
      fillPendingOrdersRef.current(nextCandle, currentIndex);
    }

    // Existing positions settle against this candle before entering at its close;
    // the new position must not hit SL/TP using prices from before its entry.
    currentIndexRef.current = currentIndex + 1;
    updateLiquidityOverlay(fullDataRef.current, currentIndexRef.current);
    updateFairValueGaps();
    updateAutomaticPensAfterCandle(nextCandle, !automaticRunRef.current?.suppress);
    if (!automaticRunRef.current?.suppress) updateAutomaticSegmentsAfterCandle();
    if (canPersistBacktestTrades()) {
      const event = advanceAutomaticTrading(nextCandle);
      if (event) {
        const failedTrades: TradePosition[] = [];
        const afterFailureExits = tradesRef.current.map((trade) => {
          if (!shouldExitAutomaticPenOnFailedBreakout(trade, event)) return trade;
          const closed = closeTradeRecord(trade, nextCandle.close, AUTOMATIC_PEN_FAILURE_REASON, nextCandle.time);
          failedTrades.push(closed);
          return closed;
        });
        if (failedTrades.length) {
          settleClosedTrades(afterFailureExits, failedTrades, failedTrades.reduce((sum, trade) => sum + trade.pnl, 0), currentIndex);
        }
        const shortExits: TradePosition[] = [];
        const afterShortExits = tradesRef.current.flatMap((trade) => {
          const units = automaticPenShortExitUnits(trade, event);
          if (units < 1) return [trade];
          const { closed, remaining } = closeTradeUnits(
            { ...trade, automaticPen: { ...trade.automaticPen!, shortExitDone: true } },
            units, nextCandle.close, nextCandle.time, AUTOMATIC_PEN_SHORT_EXIT_REASON,
          );
          shortExits.push(closed);
          return remaining ? [remaining, closed] : [closed];
        });
        if (shortExits.length) {
          settleClosedTrades(afterShortExits, shortExits, shortExits.reduce((sum, trade) => sum + trade.pnl, 0), currentIndex);
        }
        // Confirm pivots at this close; tightened stops apply from the next bar.
        const trailed = trailAutomaticPenStops(tradesRef.current, event, nextCandle.close, priceDecimals);
        if (trailed.changed.length) {
          commitTrades(trailed.trades);
          for (const trade of trailed.changed) {
            persistRef.current.recordModify({ client_trade_id: String(trade.id), kind: "sl",
              price: trade.sl, bar_time: nextCandle.time, bar_index: loadedOffsetRef.current + currentIndex });
          }
        }
        if (event.side) placeOrderRef.current(event.side, nextCandle, currentIndex, event);
      }
    }
    if (!automaticRunRef.current?.suppress) setCurrentIndex(currentIndex + 1);
  }, [
    applyReplayEventsUpTo,
    canPersistBacktestTrades,
    settleClosedTrades,
    advanceAutomaticTrading,
    commitTrades,
    priceDecimals,
    recomputeIndicators,
    syncDisplayedData,
    indConfig,
    updateAutomaticPensAfterCandle,
    updateAutomaticSegmentsAfterCandle,
    updateFairValueGaps,
  ]);

  const handleRunAutomaticTrading = useCallback(async (limit: number) => {
    if (restartingBacktestRef.current || !isAutomaticTradingEnabled || !automaticAccessRef.current || automaticRunRef.current || historyLoadingRef.current) return;
    setIsPlaying(false);
    const book = createAutomaticTradeBook(tradesRef.current);
    const penMode = automaticTradingConfigRef.current.penMode;
    const token = { cancelled: false, suppress: true, session: dataSessionRef.current, controller: new AbortController(), book };
    automaticRunRef.current = token;
    tradesRef.current = book.commit(tradesRef.current);
    const startBalance = balanceRef.current;
    const startTime = fullDataRef.current[currentIndexRef.current - 1]?.time ?? 0;
    const started = performance.now();
    const floating = () => {
      const price = fullDataRef.current[currentIndexRef.current - 1]?.close ?? 0;
      return tradesRef.current.reduce((sum, trade) => sum + (trade.status === "Open" ? (trade.type === "Buy" ? price - trade.entry : trade.entry - price) * trade.units : 0), 0);
    };
    let peak = startBalance + floating();
    let drawdown = 0;
    const sampleEnd = backtestSampleRef.current?.endIndex ?? totalCandlesRef.current;
    let progress = { processed: 0, target: Math.max(0, Math.min(limit, sampleEnd - loadedOffsetRef.current - currentIndexRef.current)), phase: "running" as const };
    let status: AutomaticRunView["status"] = "done";
    let message = "本次运行完成，可查看交易结果";
    const cancelled = () => token.cancelled || token.session !== dataSessionRef.current || !automaticAccessRef.current;
    persistRef.current.beginBatch();
    try {
      const result = await runAutomaticTradingBatch({
        limit,
        cursor: () => loadedOffsetRef.current + currentIndexRef.current,
        available: () => loadedOffsetRef.current + fullDataRef.current.length,
        total: () => sampleEnd,
        advance: () => {
          handleNextCandle();
          const equity = balanceRef.current + floating();
          peak = Math.max(peak, equity);
          drawdown = Math.max(drawdown, peak - equity);
        },
        loadMore: async () => {
          while (historyLoadingRef.current && !cancelled()) await new Promise((resolve) => setTimeout(resolve, 20));
          if (!cancelled()) await loadFutureHistoryRef.current();
        },
        cancelled,
        checkpoint: () => persistRef.current.waitForCapacity?.(),
        progress: (next) => { progress = next; setAutomaticRun({ ...next, penMode, status: "running" }); },
      });
      if (result.cancelled) { status = "cancelled"; message = "已停止，已处理的 K 线和交易结果均已保留"; }
    } catch (error) {
      status = "error";
      message = error instanceof Error ? error.message : "策略运行中断";
    }
    // Materialize history once, including partial fills, even on cancellation/error.
    if (token.session === dataSessionRef.current) tradesRef.current = book.snapshot();
    token.book = undefined;
    token.suppress = false;
    const sameSession = token.session === dataSessionRef.current;
    try {
      if (sameSession && isBacktestModeRef.current && seriesRef.current) {
        if (typeof stateRef !== "undefined" && stateRef.current) {
          stateRef.current.isHovering = false;
          stateRef.current.lastHoveredTime = null;
        }
        if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
        subChartRef.current?.clearCrosshairPosition?.();
        if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
        syncDisplayedData(fullDataRef.current, currentIndexRef.current, true, true);
        updateAutomaticSegmentsAfterCandle();
        setCurrentIndex(currentIndexRef.current);
        setTrades(tradesRef.current);
        setBalance(balanceRef.current);
        syncTradeMarkers(tradesRef.current);
      }
    } catch (error) { status = "error"; message = `计算已结束，图表刷新失败：${error instanceof Error ? error.message : "请重新加载"}`; }
    setAutomaticRun({ ...progress, penMode, phase: "saving", status: "running", message: "正在保存交易记录…" });
    try { await persistRef.current.endBatch(); } catch (error) {
      status = "error"; message = `计算结果已保留，但交易记录保存失败：${error instanceof Error ? error.message : "请检查网络"}`;
    }
    if (automaticRunRef.current === token) automaticRunRef.current = null;
    if (token.session !== dataSessionRef.current || !isBacktestModeRef.current) { setAutomaticRun(null); return; }
    const closed = tradesRef.current.filter((trade) => trade.status === "Closed" && trade.closeTime > startTime);
    setAutomaticRun({ ...progress, penMode, status, message, result: {
      realized: balanceRef.current - startBalance, floating: floating(), closed: closed.length,
      wins: closed.filter((trade) => trade.pnl > 0).length, drawdown, seconds: (performance.now() - started) / 1000,
    } });
  }, [handleNextCandle, isAutomaticTradingEnabled, syncDisplayedData, syncTradeMarkers, updateAutomaticSegmentsAfterCandle]);

  const handleStepPlayback = useCallback(() => {
    if (!wasBacktestModeRef.current) return;
    if (automaticRunRef.current) return;
    if (isAutomaticTradingEnabled) void handleRunAutomaticTrading(automaticTradingConfigRef.current.stepCandles);
    else handleNextCandle();
  }, [isAutomaticTradingEnabled, handleRunAutomaticTrading, handleNextCandle]);
  const handlePlaybackChange = useCallback((next: boolean | ((playing: boolean) => boolean)) => {
    if (!wasBacktestModeRef.current) return;
    if (restartingBacktestRef.current) return;
    if (automaticRunRef.current) { automaticRunRef.current.cancelled = true; automaticRunRef.current.controller.abort(); return; }
    const playing = typeof next === "function" ? next(isPlaying) : next;
    if (isAutomaticTradingEnabled && playing) void handleRunAutomaticTrading(Number.POSITIVE_INFINITY);
    else setIsPlaying(playing);
  }, [handleRunAutomaticTrading, isAutomaticTradingEnabled, isPlaying]);

  useEffect(() => {
    if (!canUseAutomaticDraw) return;

    const handleAutomaticDrawShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        restartingBacktestRef.current || isAutomaticConfigOpen || automaticRun !== null ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT"
      ) {
        return;
      }
      if (
        event.key.toLowerCase() === "f" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.repeat
      ) {
        event.preventDefault();
        handleToggleAutomaticPens();
        return;
      }
    };

    window.addEventListener("keydown", handleAutomaticDrawShortcut);
    return () =>
      window.removeEventListener("keydown", handleAutomaticDrawShortcut);
  }, [
    canUseAutomaticDraw,
    handleToggleAutomaticPens,
    isAutomaticConfigOpen,
    automaticRun,
  ]);

  useEffect(() => {
    const handleBacktestShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        restartingBacktestRef.current || isAutomaticConfigOpen || automaticRun !== null ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        !isBacktestMode
      ) {
        return;
      }

      const globalCurrentIndex = loadedOffset + currentIndex;
      const playbackLimit = isReplayMode
        ? replayAwaitingFuture
          ? Number.POSITIVE_INFINITY
          : replayBounds.endCurrent
        : backtestSampleRef.current?.endIndex ?? totalCandles;
      const canAdvancePlayback =
        playbackLimit > 0 &&
        (isReplayMode
          ? currentIndex < playbackLimit
          : globalCurrentIndex < playbackLimit);

      const key = event.key.toLowerCase();
      if (key === "d" && !isDataLoading && !isPlaying && canAdvancePlayback) {
        event.preventDefault();
        handleStepPlayback();
        return;
      }

      if (key === "p" && !isDataLoading && canAdvancePlayback) {
        event.preventDefault();
        handlePlaybackChange((playing) => !playing);
      }
    };

    window.addEventListener("keydown", handleBacktestShortcut);
    return () => window.removeEventListener("keydown", handleBacktestShortcut);
  }, [
    currentIndex,
    handleStepPlayback,
    handlePlaybackChange,
    isAutomaticConfigOpen,
    automaticRun,
    isBacktestMode,
    isDataLoading,
    isPlaying,
    isReplayMode,
    loadedOffset,
    replayAwaitingFuture,
    replayBounds.endCurrent,
    totalCandles,
  ]);

  useEffect(() => {
    let interval;
    if (isPlaying) interval = setInterval(handleNextCandle, 500);
    return () => clearInterval(interval);
  }, [isPlaying, handleNextCandle]);

  const handlePlaceOrder = (type, entryCandle = getActiveCandle(fullDataRef.current, currentIndexRef.current), barIndex = currentIndexRef.current - 1, automaticEvent?: AutomaticPenEvent) => {
    if (isBacktestModeRef.current && !wasBacktestModeRef.current) return;
    // Realtime orders are submitted only by the broker terminal with broker
    // quantity rules and explicit bid/ask. Never fall through to simulation.
    if (dataModeRef.current === "realtime") return;
    if ((!isBacktestMode && !realtimeReadyRef.current) || isReplayModeRef.current) return;
    if (!entryCandle || !Number.isFinite(entryCandle.close) || entryCandle.close <= 0) return;
    const entry = entryCandle.close;
    const config = automaticTradingConfigRef.current;
    const plan = automaticEvent ? planAutomaticPenOrder(automaticEvent, entry, config.firstOrderUnits, tradesRef.current, priceDecimals, config, balanceRef.current) : null;
    if (automaticEvent && !plan) return;
    const units = plan?.units ?? orderUnits;
    if (!Number.isSafeInteger(units) || units <= 0) {
      toast.error("交易数量必须为正整数");
      return;
    }

    const sl = plan ? plan.sl : slEnabled
      ? type === "Buy"
        ? entry - slDistance
        : entry + slDistance
      : null;
    const tp = plan ? plan.tp : tpEnabled
      ? type === "Buy"
        ? entry + tpDistance
        : entry - tpDistance
      : null;
    openSimulatedTrade({
      type,
      entry,
      sl,
      tp,
      units,
      entryCandle,
      barIndex,
      extra: plan ? { automaticPen: plan.automaticPen } : {},
      fundedBy: plan?.automaticPen.fundedBy,
    });
  };
  placeOrderRef.current = handlePlaceOrder;

  // Record a simulated fill: a market order, or a pending order reaching its price.
  const openSimulatedTrade = ({ type, entry, sl, tp, units, entryCandle, barIndex, extra = {}, fundedBy }: {
    type: "Buy" | "Sell"; entry: number; sl: number | null; tp: number | null; units: number;
    entryCandle: NormalizedCandle; barIndex: number; extra?: Record<string, unknown>; fundedBy?: string;
  }) => {
    const newTrade = {
      id: typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `trade-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      type,
      entry,
      sl,
      tp,
      units,
      ...extra,
      status: "Open",
      pnl: 0,
      visibleOnChart: true,
      entryTime: entryCandle.time,
      ...(!isBacktestModeRef.current && dataMode === "realtime"
        ? { realtimeQuoteTime: realtimeQuoteTimeRef.current ?? Date.now() / 1000,
            realtimeQuoteSequence: realtimeQuoteSequenceRef.current } : {}),
    };
    // Consume funding only after a valid order has actually been created.
    const previousTrades = fundedBy === undefined ? tradesRef.current : tradesRef.current.map((trade) =>
      String(trade.id) === fundedBy
        ? { ...trade, automaticPen: { ...trade.automaticPen, fundedChildId: newTrade.id } }
        : trade);
    commitTrades([newTrade, ...previousTrades]);
    syncTradeMarkers(tradesRef.current);
    if (canPersistBacktestTrades() && newTrade.entryTime != null) {
      const pendingStart = pendingSessionStartRef.current;
      if (pendingStart) {
        pendingSessionStartRef.current = null;
        persistRef.current.startSession(pendingStart);
      }
      persistRef.current.recordOpen({
        client_trade_id: String(newTrade.id),
        bar_time: newTrade.entryTime,
        bar_index: loadedOffsetRef.current + barIndex,
        side: toPersistSide(type),
        units,
        price: entry,
        sl_price: sl,
        tp_price: tp,
      });
    }
    return newTrade;
  };

  // ---- Pending orders ----
  const commitPendingOrders = (next: PendingOrder[]) => {
    simPendingOrdersRef.current = next;
    setSimPendingOrders(next);
  };
  const canTradeSimPending = () =>
    dataModeRef.current === "history" && isBacktestModeRef.current && wasBacktestModeRef.current && !isReplayModeRef.current;

  const placeSimPendingOrder = (draft: {
    type: "Buy" | "Sell"; price: number; units: number; sl: number | null; tp: number | null;
  }): string | null => {
    if (!canTradeSimPending()) return "仅在逐K回测中可挂单";
    const candle = getActiveCandle(fullDataRef.current, currentIndexRef.current);
    if (!candle?.close) return "暂无有效市价";
    const order: PendingOrder = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `pending-${Date.now()}`,
      type: draft.type,
      price: Number(draft.price.toFixed(priceDecimals)),
      units: draft.units,
      sl: draft.sl,
      tp: draft.tp,
      kind: "limit",
      createdTime: candle.time,
    };
    order.kind = pendingOrderKind(order.type, order.price, candle.close);
    const error = getPendingOrderError(order);
    if (error) return error;
    commitPendingOrders([...simPendingOrdersRef.current, order]);
    toast.success(`已挂${pendingOrderLabelZh(order)} ${order.units} Units @ ${order.price.toFixed(priceDecimals)}`);
    return null;
  };

  const updateSimPendingOrder = (
    id: string,
    patch: Partial<Pick<PendingOrder, "price" | "units" | "sl" | "tp">>
  ): string | null => {
    if (!canTradeSimPending()) return "仅在逐K回测中可修改挂单";
    const order = simPendingOrdersRef.current.find((item) => item.id === id);
    if (!order) return "挂单已成交或已撤销";
    const market = getActiveCandle(fullDataRef.current, currentIndexRef.current)?.close;
    if (!market) return "暂无有效市价";
    const next = { ...order, ...patch };
    next.price = Number(next.price.toFixed(priceDecimals));
    const error = getPendingOrderError(next);
    if (error) return error;
    // Moving the price across the market turns a limit into a stop (and back).
    next.kind = pendingOrderKind(next.type, next.price, market);
    commitPendingOrders(simPendingOrdersRef.current.map((item) => (item.id === id ? next : item)));
    return null;
  };

  const cancelSimPendingOrder = (id: string) => {
    const order = simPendingOrdersRef.current.find((item) => item.id === id);
    if (!order) return;
    commitPendingOrders(simPendingOrdersRef.current.filter((item) => item.id !== id));
    toast(`已撤销${pendingOrderLabelZh(order)} @ ${order.price.toFixed(priceDecimals)}`);
  };

  fillPendingOrdersRef.current = (candle, barIndex) => {
    const orders = simPendingOrdersRef.current;
    if (!orders.length || !canTradeSimPending()) return;
    const remaining: PendingOrder[] = [];
    const filled: string[] = [];
    for (const order of orders) {
      const fill = resolvePendingFill(order, candle);
      if (fill == null) {
        remaining.push(order);
        continue;
      }
      const entry = Number(fill.toFixed(priceDecimals));
      openSimulatedTrade({ type: order.type, entry, sl: order.sl, tp: order.tp, units: order.units, entryCandle: candle, barIndex });
      filled.push(`${pendingOrderLabel(order)} ${order.units} @ ${entry.toFixed(priceDecimals)}`);
    }
    if (!filled.length) return;
    commitPendingOrders(remaining);
    if (!automaticRunRef.current?.suppress) toast.success(`挂单成交：${filled.join("，")}`);
  };

  // Realtime pending orders are FXCM entry orders from the account snapshot.
  const brokerPending = useMemo(
    () => (broker.snapshot ? brokerPendingOrders(broker.snapshot.orders, broker.snapshot.instrument.symbol) : []),
    [broker.snapshot]
  );
  const pendingOrders = dataMode === "realtime"
    ? brokerPending
    : dataMode === "history" && isBacktestMode && !isReplayMode
      ? simPendingOrders
      : NO_PENDING_ORDERS;
  pendingOrdersRef.current = pendingOrders;
  const [brokerPendingDialog, setBrokerPendingDialog] = useState<
    { mode: "create"; side: "Buy" | "Sell"; price: number } | { mode: "manage"; id: string } | null
  >(null);

  const revertPendingLine = (id: string, line: "pending" | "pendingSl" | "pendingTp") => {
    const order = pendingOrdersRef.current.find((item) => item.id === id);
    const price = order ? (line === "pending" ? order.price : line === "pendingSl" ? order.sl : order.tp) : null;
    if (price != null) orderPriceLineFor({ id, type: line })?.applyOptions({ price });
  };

  updatePendingPriceRef.current = (id, line, rawPrice) => {
    if (dataModeRef.current === "realtime") {
      const digits = brokerRef.current.snapshot?.instrument.digits ?? priceDecimals;
      const rate = Number(rawPrice.toFixed(digits));
      const order = pendingOrdersRef.current.find((item) => item.id === id);
      if (!order?.brokerOrderId) return revertPendingLine(id, line);
      void brokerRef.current
        .send(line === "pending"
          ? { action: "entry_edit", order_id: order.brokerOrderId, rate }
          : { action: "entry_risk", order_id: order.brokerOrderId, kind: line === "pendingSl" ? "stop" : "limit", rate })
        .catch((error) => {
          revertPendingLine(id, line);
          toast.error(error.message);
        });
      return;
    }
    const patch = line === "pending" ? { price: rawPrice }
      : line === "pendingSl" ? { sl: Number(rawPrice.toFixed(priceDecimals)) }
      : { tp: Number(rawPrice.toFixed(priceDecimals)) };
    const error = updateSimPendingOrder(id, patch);
    if (error) {
      revertPendingLine(id, line);
      toast.error(error);
    }
  };

  openPendingManagementRef.current = (id) => {
    if (dataModeRef.current === "realtime") setBrokerPendingDialog({ mode: "manage", id });
    else if (canTradeSimPending()) setPendingDialog({ mode: "manage", id });
  };

  const canPlacePending = dataMode === "realtime"
    ? broker.ready
    : dataMode === "history" && isBacktestMode && !isReplayMode && !isDataLoading && !isPreparingBacktest && !dataError;
  // Kind preview: buys compare with the ask, sells with the bid in realtime.
  const pendingMarketPrice = (side: "Buy" | "Sell") => {
    if (dataMode === "realtime") {
      const instrument = broker.snapshot?.instrument;
      return instrument ? (side === "Buy" ? instrument.ask : instrument.bid) : 0;
    }
    return currentPrice;
  };

  const openPendingCreate = (side: "Buy" | "Sell", price: number) => {
    if (!canPlacePending || !Number.isFinite(price) || price <= 0) return;
    const digits = dataMode === "realtime" ? broker.snapshot?.instrument.digits ?? priceDecimals : priceDecimals;
    const rounded = Number(price.toFixed(digits));
    if (dataMode === "realtime") setBrokerPendingDialog({ mode: "create", side, price: rounded });
    else setPendingDialog({ mode: "create", side, price: rounded });
  };

  // Terminal "挂单" buttons place directly with the terminal's size and SL/TP.
  const placePendingFromTerminal = (side: "Buy" | "Sell", price: number) => {
    const brackets = pendingBracketsFromDistances(
      side, price, { enabled: slEnabled, distance: slDistance }, { enabled: tpEnabled, distance: tpDistance }, priceDecimals
    );
    const error = placeSimPendingOrder({ type: side, price, units: orderUnits, ...brackets });
    if (error) toast.error(error);
  };

  const handleMenuPending = (side: "Buy" | "Sell") => {
    const price = contextMenu?.price;
    setContextMenu(null);
    if (price != null) openPendingCreate(side, price);
  };

  const handleCloseMarket = (tradeId, unitsOverride?: number) => {
    if (dataModeRef.current === "realtime") { setManagedTradeId(tradeId); return; }
    if (isReplayModeRef.current) return;
    if (!isBacktestModeRef.current && !realtimeReadyRef.current) return;
    const activeCandle = getActiveCandle(
      fullDataRef.current,
      currentIndexRef.current
    );
    const closeTime = activeCandle?.time;
    const closePrice = activeCandle?.close || 0;
    if (closePrice <= 0) return;

    let newlyClosed: any[] = [];
    let balanceChange = 0;
    const trade = tradesRef.current.find((t) => String(t.id) === String(tradeId) && t.status === "Open");
    if (!trade) return;
    const units = unitsOverride ?? trade.units;
    if (!Number.isInteger(units) || units < 1 || units > trade.units) {
      toast.error("平仓数量超出剩余持仓，请重新选择");
      return;
    }
    const nextTrades = tradesRef.current.flatMap((t) => {
      if (t === trade) {
        const { closed, remaining } = closeTradeUnits(
          t,
          units,
          closePrice,
          closeTime
        );
        newlyClosed.push(closed);
        balanceChange += closed.pnl;
        return remaining ? [remaining, closed] : [closed];
      }
      return [t];
    });
    settleClosedTrades(nextTrades, newlyClosed, balanceChange);
  };

  const handleLocateTrade = useCallback((tradeId: unknown, endpoint?: "entry" | "exit") => {
    const chart = chartRef.current;
    if (!chart || isDataLoadingRef.current || automaticRunRef.current) return;
    const trade = tradesRef.current.find((item) => item.id === tradeId);
    if (!trade) return;
    let range = tradeFocusRange(endpoint ? { ...trade, status: "Open", entryTime: endpoint === "exit" ? trade.closeTime : trade.entryTime } : trade, fullDataRef.current,
      isBacktestModeRef.current ? currentIndexRef.current : fullDataRef.current.length);
    if (!range) { toast.error("当前已显示的行情中找不到该订单的完整交易区间"); return; }
    if (range.to - range.from >= CHART_WINDOW_BARS) {
      range = tradeFocusRange({ ...trade, status: "Open" }, fullDataRef.current, currentIndexRef.current);
      toast("订单跨度较长，已定位开仓位置；点击平仓价可定位出场");
    }
    setIsPlaying(false);
    focusedTradeIdRef.current = trade.id;
    setFocusedTradeId(trade.id);
    // Moving to the left edge is navigation, not a request to prepend history.
    preserveVisibleRangeRef.current = true;
    syncDisplayedData(fullDataRef.current, currentIndexRef.current, isBacktestModeRef.current, false, { focusRange: range });
    updateAutomaticSegmentsAfterCandle();
    chart.priceScale("right").applyOptions({ autoScale: true });
    setIsRightPriceAutoScaleEnabled(true);
    tradeConnectionRef.current?.setTrade(trade);
    requestAnimationFrame(() => { preserveVisibleRangeRef.current = false; });
  }, [syncDisplayedData, updateAutomaticSegmentsAfterCandle]);

  const handleOpenTradeManagement = (tradeId) => {
    if (dataModeRef.current === "realtime") { setManagedTradeId(tradeId); return; }
    if (isReplayModeRef.current || (!isBacktestModeRef.current && !realtimeReadyRef.current)) return;
    const trade = tradesRef.current.find(
      (item) => String(item.id) === String(tradeId) && item.status === "Open"
    );
    if (!trade) return;
    hideCandleTooltip();
    setManagedTradeId(trade.id);
  };
  openTradeManagementRef.current = handleOpenTradeManagement;

  const handleSaveTradeRisk = (tradeId, sl, tp) => {
    if (dataModeRef.current === "realtime") return "请通过福汇持仓管理提交修改";
    if (isReplayModeRef.current || (!isBacktestModeRef.current && !realtimeReadyRef.current)) return "当前不可修改持仓";
    const trade = tradesRef.current.find((t) => t.id === tradeId && t.status === "Open");
    if (!trade) return "该订单已平仓";
    const candle = getActiveCandle(fullDataRef.current, currentIndexRef.current);
    if (!candle) return "暂无有效行情";
    const error = getRiskPriceError(trade.type, "sl", sl, candle.close) || getRiskPriceError(trade.type, "tp", tp, candle.close);
    if (error) return error;
    commitTrades(tradesRef.current.map((t) => t === trade ? { ...t, sl, tp } : t));
    for (const [kind, price] of [["sl", sl], ["tp", tp]]) {
      if (!canPersistBacktestTrades() || trade[kind] === price) continue;
      persistRef.current.recordModify({ client_trade_id: String(trade.id), kind, price,
        bar_time: candle.time, bar_index: loadedOffsetRef.current + currentIndexRef.current - 1 });
    }
    toast.success("止损 / 止盈已保存");
    return null;
  };

  const forceCloseAllOpenTrades = useCallback(() => {
    if (dataModeRef.current === "realtime") return;
    const activeCandle = getActiveCandle(
      fullDataRef.current,
      currentIndexRef.current
    );
    const markPrice = activeCandle?.close || 0;
    if (markPrice <= 0) return;

    let newlyClosed: any[] = [];
    let balanceChange = 0;
    const nextTrades = tradesRef.current.map((t) => {
      if (t.status !== "Open") return t;
      const closedTrade = closeTradeRecord(
        t,
        markPrice,
        "Forced Market Close",
        activeCandle?.time
      );
      newlyClosed.push(closedTrade);
      balanceChange += closedTrade.pnl;
      return closedTrade;
    });
    settleClosedTrades(nextTrades, newlyClosed, balanceChange);
  }, [settleClosedTrades]);

  const captureTimeframeViewport = useCallback((): TimeframeViewportAnchor | null => {
    // A switch made while the previous one is still loading keeps that
    // handoff: the half-loaded chart does not describe what the user saw.
    const inFlight = inFlightViewportAnchorRef.current;
    if (inFlight && (isDataLoadingRef.current || realtimeAwaitingSnapshotRef.current || isRestoringViewportRef.current)) {
      return inFlight.sourceSymbol === symbol ? inFlight : null;
    }
    const chart = chartRef.current;
    const data = fullDataRef.current;
    if (!chart || !data.length) return null;
    const inBacktest = isBacktestModeRef.current;
    const requested = requestedFocusRangeRef.current;
    return captureTimeframeViewportAnchor({
      data,
      count: inBacktest ? currentIndexRef.current : data.length,
      windowFrom: requested ? 0 : chartWindowRef.current.from,
      logical: requested ?? chart.timeScale().getVisibleLogicalRange(),
      sourceSymbol: symbol,
      sourceTimeframe: timeframeRef.current,
      sourceBarSeconds: timeframeSeconds(timeframeRef.current),
      followVisibleTail: inBacktest,
    });
  }, [symbol]);

  // ---- Toolbar "locate": newest bar, or a chosen date/time ----
  const currentBarSpan = () => {
    const requested = requestedFocusRangeRef.current;
    if (requested) return Math.max(1, requested.to - requested.from);
    const logical = chartRef.current?.timeScale().getVisibleLogicalRange();
    return logical ? Math.max(1, logical.to - logical.from) : INITIAL_VISIBLE_COUNT;
  };
  // Same candle width as now, centred on the target bar (newest: right edge).
  const locateAnchor = (anchorTime: number): TimeframeViewportAnchor => ({
    sourceSymbol: symbol,
    sourceTimeframe: timeframeRef.current,
    anchorTime,
    barSpan: currentBarSpan(),
  });
  const isLocateBusy = () =>
    isDataLoadingRef.current || historyLoadingRef.current || isRestoringViewportRef.current ||
    Boolean(automaticRunRef.current) || restartingBacktestRef.current;

  const getLocateOptions = (): ChartLocateOptions | null => {
    const data = fullDataRef.current;
    const backtest = isBacktestModeRef.current;
    const realtime = dataModeRef.current === "realtime";
    const count = Math.min(backtest ? currentIndexRef.current : data.length, data.length);
    if (count <= 0) return null;
    const requested = requestedFocusRangeRef.current;
    const range = requested ? null : chartRef.current?.timeScale().getVisibleLogicalRange();
    const logical = requested ?? (range
      ? { from: chartWindowRef.current.from + range.from, to: chartWindowRef.current.from + range.to }
      : null);
    const centerIndex = logical
      ? Math.max(0, Math.min(count - 1, Math.round((logical.from + logical.to) / 2)))
      : count - 1;
    // History (and backtest) can page back to the database's first bar;
    // realtime pages back through FXCM, so its start is not known up front.
    const earliest = realtime ? null : earliestUnixRef.current ?? data[0].time;
    const latest = backtest || realtime ? data[count - 1].time : latestUnixRef.current ?? data[count - 1].time;
    return {
      minDate: earliest == null ? undefined : new Date(earliest * 1000).toISOString().slice(0, 10),
      maxDate: new Date(latest * 1000).toISOString().slice(0, 10),
      minutesOfDay: barMinutesOfDay(data, count),
      initialTime: data[centerIndex].time,
      latestLabel: backtest ? "跳到回测当前进度" : realtime ? "跳到最新实时K线" : "跳到最新K线",
    };
  };

  // History mode outside the loaded window: load one page around the target
  // from the database instead of paging through everything in between.
  const loadLocatePage = async (
    params: { aroundTime?: number; beforeCount?: number },
    resolveAnchor: (data: NormalizedCandle[]) => TimeframeViewportAnchor
  ) => {
    historyLoadingRef.current = true;
    setIsHistoryLoading(true);
    setHistoryLoadKind("locate");
    const session = dataSessionRef.current;
    try {
      const page = await fetchSymbolPage({ outputsize: KLINE_PAGE_SIZE, ...params });
      if (session !== dataSessionRef.current) return;
      const data = normalizeCandles(page.rawCandles);
      if (!data.length) {
        toast.error("该时间附近没有可用的K线");
        return;
      }
      applyCandlePage(page, data, { shouldReplace: true, viewportAnchor: resolveAnchor(data) });
    } catch (error) {
      if (session === dataSessionRef.current) toast.error((error as Error)?.message || "加载定位处的K线失败");
    } finally {
      if (session === dataSessionRef.current) {
        historyLoadingRef.current = false;
        setIsHistoryLoading(false);
        setHistoryLoadKind(null);
      }
    }
  };

  const jumpToLatestCandle = async () => {
    if (isLocateBusy()) {
      toast("K线正在加载，请稍后再定位");
      return;
    }
    const backtest = isBacktestModeRef.current;
    const loadedEnd = loadedOffsetRef.current + fullDataRef.current.length;
    const newest = locateAnchor(Number.POSITIVE_INFINITY);
    if (dataModeRef.current === "history" && !backtest && totalCandlesRef.current > loadedEnd) {
      await loadLocatePage({}, () => newest);
      return;
    }
    // Backtest: the newest revealed bar; realtime: the forming bar.
    syncDisplayedData(fullDataRef.current, currentIndexRef.current, backtest, false, { viewportAnchor: newest });
  };

  const jumpToCandleTime = async (requestedTime: number) => {
    if (isLocateBusy()) {
      toast("K线正在加载，请稍后再定位");
      return;
    }
    const backtest = isBacktestModeRef.current;
    const realtime = dataModeRef.current === "realtime";
    const session = dataSessionRef.current;
    const visibleCount = () => (backtest ? currentIndexRef.current : fullDataRef.current.length);
    let data = fullDataRef.current;
    if (!data.length || visibleCount() <= 0) return;
    let target = requestedTime;
    const revealedLast = data[visibleCount() - 1].time;
    if (backtest && target > revealedLast) {
      target = revealedLast;
      toast("逐K回测中只能定位到已揭示的K线，已跳到当前进度");
    }

    if (!realtime && !backtest && (target < data[0].time || target > data[data.length - 1].time)) {
      await loadLocatePage(
        { aroundTime: target, beforeCount: Math.floor(KLINE_PAGE_SIZE / 2) },
        (page) => locateAnchor(page[nearestCandleIndex(page, page.length, target)].time)
      );
      return;
    }

    if (target < data[0].time) {
      // Realtime and backtest keep one continuous series: page back to it.
      isRestoringViewportRef.current = true;
      setIsRestoringViewport(true);
      try {
        for (let page = 0; page < REALTIME_ANCHOR_MAX_PAGES && fullDataRef.current[0].time > target; page++) {
          await chartPanGuardRef.current?.whenIdle();
          if (session !== dataSessionRef.current) return;
          if (await loadOlderHistoryRef.current() !== "loaded") break;
        }
      } finally {
        if (session === dataSessionRef.current) {
          isRestoringViewportRef.current = false;
          setIsRestoringViewport(false);
        }
      }
      if (session !== dataSessionRef.current) return;
      if (fullDataRef.current[0].time > target) toast("目标时间早于可加载的历史，已跳到最早的K线");
    }

    data = fullDataRef.current;
    const index = nearestCandleIndex(data, visibleCount(), target);
    if (index < 0) return;
    syncDisplayedData(data, currentIndexRef.current, backtest, false, {
      viewportAnchor: locateAnchor(data[index].time),
    });
  };

  const applyMarketChange = useCallback(
    (kind: "symbol" | "timeframe" | "dataMode", value: string) => {
      if (kind === "dataMode") {
        pendingTimeframeViewportRef.current = null;
        pendingBacktestTimeframeChangeRef.current = null;
        setManagedTradeId(null);
        setBrokerCloseAll(null);
        setPendingTradeClose(null);
        pendingReplayRef.current = null;
        setReplayingSessionId(null);
        setIsBacktestHistoryOpen(false);
        // Change both in the same render so history never requests live-only M1.
        setTimeframe(resolveTimeframeForMode(timeframeRef.current, value as MarketDataMode));
        dataModeRef.current = value as MarketDataMode;
        setDataMode(value as MarketDataMode);
        return;
      }
      if (kind === "symbol") {
        pendingTimeframeViewportRef.current = null;
        pendingBacktestTimeframeChangeRef.current = null;
        setSymbol(value);
        return;
      }
      if (!isSupportedTimeframe(value, dataModeRef.current)) return;
      pendingTimeframeViewportRef.current = captureTimeframeViewport();
      if (isBacktestModeRef.current && dataModeRef.current === "history") {
        if (!pendingBacktestTimeframeChangeRef.current) {
          const bars = fullDataRef.current;
          const active = bars[currentIndexRef.current - 1];
          if (!active || isDataLoadingRef.current) return;
          const sourceTimeframe = timeframeRef.current;
          const seconds = timeframeSeconds(sourceTimeframe);
          const endAt = (count: number) => bars[count - 1] == null ? null
            : backtestBarEnd(bars[count - 1].time, seconds, bars[count]?.time);
          const aligned = alignedBacktestCursorRef.current;
          const completedEnd = backtestBarEnd(active.time, seconds, bars[currentIndexRef.current]?.time);
          const cursorEnd = aligned?.open === active.time ? Math.max(completedEnd, aligned.end) : completedEnd;
          const replaying = isReplayModeRef.current;
          const futureCursor = replayCursorUnixRef.current;
          pendingBacktestTimeframeChangeRef.current = {
            sourceSymbol: symbol,
            sourceTimeframe, cursorOpen: active.time, cursorEnd,
            replayStartEnd: replaying ? endAt(replayStartCurrentIndexRef.current) : null,
            replayEnd: replaying
              ? (replayNeedsMoreFutureRef.current && futureCursor != null
                  ? switchedReplayEndRef.current ?? backtestBarEnd(futureCursor, seconds)
                  : endAt(replayEndCurrentIndexRef.current))
              : null,
          };
        }
      } else {
        pendingBacktestTimeframeChangeRef.current = null;
      }
      setTimeframe(value);
    },
    [captureTimeframeViewport]
  );

  const requestMarketChange = useCallback(
    (kind: "symbol" | "timeframe" | "dataMode", value: string) => {
      if (kind === "dataMode" && value === "realtime" && !realtimeAvailable) return;
      if (kind === "dataMode" && value === dataMode) return;
      if (kind === "symbol" && value === symbol) return;
      if (kind === "timeframe" && value === timeframe) return;

      // Broker positions survive chart/mode changes. Switching views is never
      // authorization to close an external position.
      if (dataModeRef.current === "realtime") {
        if (kind === "dataMode") { balanceRef.current = INITIAL_BACKTEST_BALANCE; setBalance(INITIAL_BACKTEST_BALANCE); }
        applyMarketChange(kind, value);
        return;
      }

      const openCount = tradesRef.current.filter(
        (t) => t.status === "Open"
      ).length;

      // A timeframe switch within the same instrument is part of the same
      // simulated session. Pause playback while the new candles load, but do
      // not complete the session or ask the user to close its positions.
      if (kind === "timeframe" && isBacktestMode) {
        setIsPlaying(false);
        applyMarketChange(kind, value);
        return;
      }

      if (isBacktestMode || openCount > 0) {
        if (openCount > 0) {
          setPendingMarketChange({
            kind,
            value,
            openCount,
            wasBacktestMode: isBacktestMode,
          });
          return;
        }

        // 切换品种时无未平仓：先退出回测，再切换。
        setIsPlaying(false);
        requestBacktestCompletion();
        setIsBacktestMode(false);
        applyMarketChange(kind, value);
        return;
      }

      applyMarketChange(kind, value);
    },
    [
      applyMarketChange,
      isBacktestMode,
      requestBacktestCompletion,
      symbol,
      timeframe,
      dataMode,
      realtimeAvailable,
    ]
  );

  const handleSyncLatestKline = useCallback(async () => {
    if (dataModeRef.current === "realtime" || isSyncingLatest || isBacktestMode) return;

    const interval = getIntervalByTimeframe(timeframe);
    setIsSyncingLatest(true);
    try {
      const response = await customFetch(
        `/api/market_master/sync/latest?symbol=${encodeURIComponent(
          symbol
        )}&interval=${encodeURIComponent(interval)}`,
        { method: "POST" }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const statusMessage =
          response.status === 401
            ? "请先登录后再同步最新 K 线"
            : response.status === 403
              ? "仅超级管理员可同步最新 K 线"
              : payload?.message ||
                payload?.error ||
                payload?.detail ||
                "同步最新 K 线失败";
        throw new Error(statusMessage);
      }

      const result = payload?.data || {};
      const rowsUpserted = Number(result.rows_upserted || 0);
      if (rowsUpserted > 0) {
        toast.success(
          `已将 ${symbol} ${timeframe} 同步到最新，写入 ${rowsUpserted} 根 K 线`
        );
      } else {
        toast.success(`${symbol} ${timeframe} 已是最新`);
      }
      setMarketDataEpoch((current) => current + 1);
    } catch (error: any) {
      toast.error(error?.message || "同步最新 K 线失败");
    } finally {
      setIsSyncingLatest(false);
    }
  }, [customFetch, isBacktestMode, isSyncingLatest, symbol, timeframe]);

  const exitKlineRepairSelect = useCallback(() => {
    setIsRepairSelecting(false);
    setPendingRepairRange(null);
    if (stateRef.current.mode === "repairSelect") {
      stateRef.current.mode = "idle";
      setMode("idle");
    }
  }, []);

  const handleBeginKlineRepair = useCallback(() => {
    if (
      isRepairingKline ||
      isSyncingLatest ||
      isBacktestMode ||
      isDataLoading ||
      dataError ||
      totalCandles === 0
    ) {
      return;
    }
    if (isRepairSelecting) {
      exitKlineRepairSelect();
      return;
    }
    hideCandleTooltip();
    setPendingRepairRange(null);
    setIsRepairSelecting(true);
    setMode("repairSelect");
    stateRef.current.mode = "repairSelect";
  }, [
    dataError,
    exitKlineRepairSelect,
    hideCandleTooltip,
    isBacktestMode,
    isDataLoading,
    isRepairSelecting,
    isRepairingKline,
    isSyncingLatest,
    totalCandles,
  ]);

  const resolveRepairTimeAtX = useCallback((x: number) => {
    const chart = chartRef.current;
    if (!chart) return null;
    const timeScale = chart.timeScale?.();
    if (!timeScale) return null;
    const time = timeScale.coordinateToTime(x);
    if (typeof time === "number") return time;
    const logical = timeScale.coordinateToLogical?.(x);
    if (logical == null) return null;
    const logicalTime = timeScale.logicalToTime?.(logical);
    return typeof logicalTime === "number" ? logicalTime : null;
  }, []);

  const resolveRepairXAtTime = useCallback((time: number) => {
    const chart = chartRef.current;
    if (!chart) return null;
    const x = chart.timeScale?.().timeToCoordinate(time);
    return typeof x === "number" ? x : null;
  }, []);

  const handleConfirmKlineRepair = useCallback(async () => {
    if (!pendingRepairRange || isRepairingKline) return;
    const interval = getIntervalByTimeframe(timeframe);
    const startDate = new Date(pendingRepairRange.from * 1000).toISOString();
    const endDate = new Date(pendingRepairRange.to * 1000).toISOString();
    setIsRepairingKline(true);
    try {
      const response = await customFetch(
        `/api/market_master/sync/repair?symbol=${encodeURIComponent(
          symbol
        )}&interval=${encodeURIComponent(
          interval
        )}&start_date=${encodeURIComponent(
          startDate
        )}&end_date=${encodeURIComponent(endDate)}`,
        { method: "POST" }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const statusMessage =
          response.status === 401
            ? "请先登录后再修复 K 线"
            : response.status === 403
              ? "仅超级管理员可修复 K 线"
              : payload?.message ||
                payload?.error ||
                payload?.detail ||
                "修复框选 K 线失败";
        throw new Error(statusMessage);
      }

      const result = payload?.data || {};
      const inserted = Number(result.rows_inserted || 0);
      const updated = Number(result.rows_updated || 0);
      const deleted = Number(result.rows_deleted || 0);
      if (inserted + updated + deleted > 0) {
        toast.success(
          `${symbol} ${timeframe} 已按福汇新数据修复：新增 ${inserted}，更新 ${updated}，删除 ${deleted}`
        );
        setMarketDataEpoch((current) => current + 1);
      } else {
        toast.success(`${symbol} ${timeframe} 框选区间与福汇数据一致，无需覆盖`);
      }
      exitKlineRepairSelect();
    } catch (error: any) {
      toast.error(error?.message || "修复框选 K 线失败");
    } finally {
      setIsRepairingKline(false);
    }
  }, [
    customFetch,
    exitKlineRepairSelect,
    isRepairingKline,
    pendingRepairRange,
    symbol,
    timeframe,
  ]);

  useEffect(() => {
    exitKlineRepairSelect();
  }, [symbol, timeframe]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isBacktestMode) exitKlineRepairSelect();
  }, [exitKlineRepairSelect, isBacktestMode]);

  const handleExitBacktest = useCallback(() => {
    forceCloseAllOpenTrades();
    requestBacktestCompletion();
    setIsPlaying(false);
    setIsBacktestMode(false);
  }, [forceCloseAllOpenTrades, requestBacktestCompletion]);

  const handleRestartReplay = useCallback(() => {
    const detail = replayDetailRef.current;
    if (!detail || !isReplayModeRef.current) return;
    applyReplayWindow(detail, { restarted: true });
  }, [applyReplayWindow]);

  const handleRestartBacktest = useCallback(async () => {
    const sample = backtestSampleRef.current;
    if (!sample || !automaticAccessRef.current || !isBacktestModeRef.current || isReplayModeRef.current ||
      automaticRunRef.current || restartingBacktestRef.current || isDataLoadingRef.current || historyLoadingRef.current) return;
    // The first strategy activation is the comparison baseline, even if the user
    // inspected/stepped the random sample before enabling automatic entries.
    const startTime = sample.automatic?.cursorTime ?? sample.start.start_bar_time;
    const startIndex = exactCandleIndex(fullDataRef.current, startTime);
    if (startIndex < 0) { toast.error("当前行情已不包含原样本起点，请重新进入回测"); return; }
    const session = dataSessionRef.current;
    const pendingStart = pendingSessionStartRef.current;
    const completionRequested = backtestCompletionRequestedRef.current;
    const resumeAutomatic = isAutomaticTradingEnabled;
    restartingBacktestRef.current = true;
    setIsRestartingBacktest(true);
    setIsPlaying(false);
    try {
      forceCloseAllOpenTrades();
      requestBacktestCompletion();
      await persistRef.current.endBatch();
    } catch (error) {
      if (session === dataSessionRef.current && backtestSampleRef.current === sample) {
        backtestCompletionRequestedRef.current = completionRequested;
        pendingSessionStartRef.current = pendingStart;
        toast.error(`上一轮记录保存失败，尚未重置：${error instanceof Error ? error.message : "请检查网络"}`);
      }
      restartingBacktestRef.current = false;
      setIsRestartingBacktest(false);
      return;
    }
    try {
      if (session !== dataSessionRef.current || backtestSampleRef.current !== sample || !isBacktestModeRef.current || isReplayModeRef.current || !seriesRef.current) return;
      resetBacktestAccount(sample.start.initial_balance);
      disableAutomaticDrawings();
      resetSupportResistance();
      resetFairValueGaps();
      stateRef.current.isHovering = false;
      stateRef.current.lastHoveredTime = null;
      if (typeof chartRef !== "undefined") chartRef.current?.clearCrosshairPosition?.();
      if (typeof subChartRef !== "undefined") subChartRef.current?.clearCrosshairPosition?.();
      if (typeof volumeChartRef !== "undefined") volumeChartRef.current?.clearCrosshairPosition?.();
      currentIndexRef.current = startIndex + 1;
      setCurrentIndex(startIndex + 1);
      setAutomaticRun(null);
      const clientId = crypto.randomUUID();
      clientSessionIdRef.current = clientId;
      backtestCompletionRequestedRef.current = false;
      pendingSessionStartRef.current = { ...sample.start, client_session_id: clientId,
        start_bar_time: startTime, cursor_bar_time: startTime,
        start_bar_index: loadedOffsetRef.current + startIndex, cursor_bar_index: loadedOffsetRef.current + startIndex };
      syncDisplayedData(fullDataRef.current, startIndex + 1, true, true);
      if (resumeAutomatic) toggleAutomaticTrading(sample.automatic?.contextTime, sample.automatic?.atrWarmupStartTime);
      toast.success("已回到同一样本起点，可调整策略参数后再次播放");
    } catch (error) {
      toast.error(`回测重置失败：${error instanceof Error ? error.message : "请重新加载"}`);
    } finally {
      restartingBacktestRef.current = false;
      setIsRestartingBacktest(false);
    }
  }, [isAutomaticTradingEnabled, forceCloseAllOpenTrades, requestBacktestCompletion, resetBacktestAccount, disableAutomaticDrawings,
    resetSupportResistance, resetFairValueGaps, syncDisplayedData, toggleAutomaticTrading]);

  const restoreReplayDetail = useCallback((detail) => {
    // A history request can finish after the user has switched to realtime.
    if (dataModeRef.current !== "history") return;
    if (!isSupportedTimeframe(detail.timeframe || getTimeframeByInterval(detail.interval), "history")) {
      throw new Error("历史模式已移除 m1 周期，原回测记录仍保留，但无法还原播放");
    }
    setIsBacktestHistoryOpen(false);
    setReplayingSessionId(detail.public_id);
    pendingReplayRef.current = detail;
    setPendingReplayToken((token) => token + 1);
    if (isBacktestMode) handleExitBacktest();
  }, [handleExitBacktest, isBacktestMode]);

  const handleReplaySession = useCallback(
    async (publicId: string) => {
      if (!user || dataModeRef.current !== "history") return;
      setIsBacktestHistoryOpen(false);
      setReplayingSessionId(publicId);
      try {
        const detail = await persistRef.current.getSession(publicId);
        if (!detail?.public_id) {
          throw new Error("回测记录不存在");
        }
        restoreReplayDetail(detail);
      } catch (error: any) {
        pendingReplayRef.current = null;
        setReplayingSessionId(null);
        toast.error(error?.message || "加载回测记录失败");
      }
    },
    [restoreReplayDetail, user]
  );

  const confirmPendingMarketChange = useCallback(() => {
    if (!pendingMarketChange) return;
    const { kind, value, wasBacktestMode } = pendingMarketChange;
    forceCloseAllOpenTrades();
    setIsPlaying(false);
    if (wasBacktestMode) {
      requestBacktestCompletion();
      setIsBacktestMode(false);
    }
    applyMarketChange(kind, value);
    setPendingMarketChange(null);
  }, [
    applyMarketChange,
    forceCloseAllOpenTrades,
    pendingMarketChange,
    requestBacktestCompletion,
  ]);

  const cancelPendingMarketChange = useCallback(() => {
    if (pendingReplayRef.current) {
      pendingReplayRef.current = null;
      setReplayingSessionId(null);
    }
    setPendingMarketChange(null);
  }, []);

  const toggleTradeVisibility = (tradeId) => {
    commitTrades(
      tradesRef.current.map((t) =>
        t.id === tradeId
          ? { ...t, visibleOnChart: t.visibleOnChart === false ? true : false }
          : t
      )
    );
  };

  useEffect(() => {
    if (!seriesRef.current) return;
    const series = seriesRef.current;
    const visibleOpenTradeIds = trades
      .filter((t) => t.status === "Open" && t.visibleOnChart !== false)
      .map((t) => String(t.id));

    Object.keys(orderLinesRef.current).forEach((id) => {
      if (!visibleOpenTradeIds.includes(id)) {
        const lines = orderLinesRef.current[id];
        if (lines.entry) series.removePriceLine(lines.entry);
        if (lines.sl) series.removePriceLine(lines.sl);
        if (lines.tp) series.removePriceLine(lines.tp);
        delete orderLinesRef.current[id];
      }
    });

    trades
      .filter((t) => t.status === "Open" && t.visibleOnChart !== false)
      .forEach((trade) => {
        let lines = orderLinesRef.current[trade.id];
        if (!lines) {
          const entryLine = series.createPriceLine({
            // Price-line hits expose this ID via hoveredObjectId, sharing the
            // entry marker's existing hover and order-management click path.
            id: `${trade.id}-entry`,
            price: trade.entry,
            color: trade.type === "Buy" ? "#10b981" : "#ef4444",
            lineWidth: 2,
            lineStyle: 0,
            axisLabelVisible: true,
            title: `${trade.type} ${trade.units}`,
          });
          lines = { entry: entryLine, sl: null, tp: null };
          orderLinesRef.current[trade.id] = lines;
        }
        lines.entry.applyOptions({ id: `${trade.id}-entry`, lineStyle: 0, title: `${trade.type} ${trade.units}` });
        if (trade.sl !== null) {
          if (!lines.sl) {
            lines.sl = series.createPriceLine({
              price: trade.sl,
              color: "#ef4444",
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: `SL`,
            });
          } else {
            lines.sl.applyOptions({ price: trade.sl });
          }
        } else if (lines.sl) {
          series.removePriceLine(lines.sl);
          lines.sl = null;
        }

        if (trade.tp !== null) {
          if (!lines.tp) {
            lines.tp = series.createPriceLine({
              price: trade.tp,
              color: "#10b981",
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: `TP`,
            });
          } else {
            lines.tp.applyOptions({ price: trade.tp });
          }
        } else if (lines.tp) {
          series.removePriceLine(lines.tp);
          lines.tp = null;
        }
      });
  }, [trades]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const lines = pendingLinesRef.current;
    const live = new Set(pendingOrders.map((order) => order.id));
    for (const id of Object.keys(lines)) {
      if (live.has(id)) continue;
      for (const line of Object.values(lines[id])) if (line) series.removePriceLine(line);
      delete lines[id];
    }
    const dragging = stateRef.current.draggingOrderLine;
    for (const order of pendingOrders) {
      const color = order.type === "Buy" ? "#10b981" : "#ef4444";
      const entry = lines[order.id] ?? (lines[order.id] = { entry: null, sl: null, tp: null });
      const sync = (key: "entry" | "sl" | "tp", lineType: string, price: number | null, options: Record<string, unknown>) => {
        // Leave the line being dragged where the pointer put it.
        if (dragging?.id === order.id && dragging.type === lineType) return;
        if (price == null) {
          if (entry[key]) series.removePriceLine(entry[key]);
          entry[key] = null;
        } else if (!entry[key]) {
          entry[key] = series.createPriceLine({ price, axisLabelVisible: true, ...options });
        } else {
          entry[key].applyOptions({ price, ...options });
        }
      };
      sync("entry", "pending", order.price, {
        color, lineWidth: 1, lineStyle: 2, title: `${pendingOrderLabel(order)} ${order.units}`,
      });
      sync("sl", "pendingSl", order.sl, { color: "#ef4444", lineWidth: 1, lineStyle: 3, title: "挂单 SL" });
      sync("tp", "pendingTp", order.tp, { color: "#10b981", lineWidth: 1, lineStyle: 3, title: "挂单 TP" });
    }
  }, [pendingOrders]);

  const openTrades = trades.filter((t) => t.status === "Open");

  // After the realtime snapshot is on screen, page back through FXCM until a
  // full page of history is loaded and, after a timeframe switch, until the
  // switched-from viewport is covered. Prepending preserves the visible
  // range, so this runs in the background unless `viewportReady` is false.
  const prefetchRealtimeHistory = async (
    session: number,
    anchor: TimeframeViewportAnchor | null,
    viewportReady: boolean
  ) => {
    const active = () => session === dataSessionRef.current && dataModeRef.current === "realtime";
    for (let page = 0; page < REALTIME_ANCHOR_MAX_PAGES && active(); page++) {
      const data = fullDataRef.current;
      const needsAnchor = anchor != null &&
        !timeframeViewportIsLoaded(data, anchor, realtimeHasMoreHistoryRef.current);
      if (!needsAnchor && data.length >= KLINE_PAGE_SIZE) break;
      await chartPanGuardRef.current?.whenIdle();
      if (!active()) return;
      if (await loadOlderHistoryRef.current() !== "loaded") break;
    }
    if (!active()) return;
    if (anchor && anchor.sourceTimeframe !== timeframeRef.current) {
      // Snap drawings once the history around them is loaded.
      stateRef.current.lines.forEach((line: { reanchorTimes?: (candles: any[]) => void }) => {
        line.reanchorTimes?.(fullDataRef.current);
      });
      setLines([...stateRef.current.lines]);
    }
    if (anchor && !viewportReady) {
      syncDisplayedData(fullDataRef.current, currentIndexRef.current, false, false, {
        viewportAnchor: anchor,
      });
    }
    inFlightViewportAnchorRef.current = null;
    isRestoringViewportRef.current = false;
    setIsRestoringViewport(false);
  };

  // Realtime mode is sourced entirely from the FXCM snapshot and stream.
  // There is deliberately no database candle seed on this path.
  const { status: realtimeStatus, ready: realtimeReady } = useRealtimeMarket({
    enabled: isMounted && realtimeAvailable && dataMode === "realtime" && !isBacktestMode && !isReplayMode && !dataError,
    paused: isHistoryLoading || isSyncingLatest || isRepairingKline ||
      loadedMarketRef.current.symbol !== symbol || loadedMarketRef.current.timeframe !== timeframe,
    symbol,
    interval: getIntervalByTimeframe(timeframe),
    seed: null,
    onEvent: (event) => {
      const expectedInterval = getIntervalByTimeframe(timeframe);
      if ((event.streamSymbol && event.streamSymbol !== symbol) ||
          (event.streamInterval && event.streamInterval !== expectedInterval) ||
          (event.interval && event.interval !== expectedInterval)) return;
      const isRealtimeBootstrap = event.type === "snapshot" &&
        realtimeAwaitingSnapshotRef.current &&
        loadedMarketRef.current.symbol === symbol &&
        loadedMarketRef.current.timeframe === timeframe;
      if (dataMode !== "realtime" || isBacktestModeRef.current ||
          (!isRealtimeBootstrap && isDataLoadingRef.current) || historyLoadingRef.current ||
          loadedMarketRef.current.symbol !== symbol || loadedMarketRef.current.timeframe !== timeframe) return;
      if (!event.candles?.length) return;
      const incoming = normalizeCandles(event.candles);
      if (!incoming.length) return;

      // A provider snapshot with the wrong bar spacing is unsafe to merge:
      // it produces an apparently valid chart with the previous timeframe's
      // candles (the exact failure seen during H1 -> D1). Reject it before it
      // can contaminate the new realtime series.
      if (event.type === "snapshot" && incoming.length >= 3) {
        const expectedSeconds = timeframeSeconds(timeframe);
        const deltas = incoming.slice(1)
          .map((candle, index) => candle.time - incoming[index].time)
          .filter((delta) => Number.isFinite(delta) && delta > 0)
          .sort((a, b) => a - b);
        const medianDelta = deltas.length
          ? deltas[Math.floor(deltas.length / 2)]
          : expectedSeconds;
        if (medianDelta < expectedSeconds * 0.5 || medianDelta > expectedSeconds * 3) {
          throw new Error(`FXCM 返回的 ${timeframe} snapshot 周期间隔不一致，已拒绝写入图表`);
        }
      }

      if (isRealtimeBootstrap) {
        const first = incoming[0];
        const last = incoming[incoming.length - 1];
        // The SSE snapshot is only the current realtime window. Older history
        // remains available through the direct FXCM history endpoint.
        realtimeHasMoreHistoryRef.current = incoming.length > 0;
        const preservedViewport = realtimeBootstrapViewportRef.current;
        // The snapshot is short so the stream is live quickly. Restore the
        // switched-from viewport now only if the snapshot already holds it;
        // otherwise page back first, under a loading overlay.
        const viewportReady = preservedViewport == null ||
          timeframeViewportIsLoaded(incoming, preservedViewport, true);
        applyCandlePage(
          {
            rawCandles: event.candles,
            assetType: null,
            currency: null,
            exchange: "FXCM",
            latestClose: last.close,
            total: incoming.length,
            offset: 0,
            hasMoreHistory: false,
            hasMoreFuture: false,
            earliest: new Date(first.time * 1000).toISOString(),
            latest: new Date(last.time * 1000).toISOString(),
          },
          incoming,
          {
            isInitialPage: true,
            shouldFocusLatest: true,
            preserveRiskSettings: true,
            viewportAnchor: viewportReady ? preservedViewport ?? undefined : undefined,
          }
        );
        if (!viewportReady) {
          isRestoringViewportRef.current = true;
          setIsRestoringViewport(true);
        }
        realtimeBootstrapViewportRef.current = null;
        realtimeAwaitingSnapshotRef.current = false;
        isDataLoadingRef.current = false;
        setIsDataLoading(false);
        latestUnixRef.current = last.time;
        setRealtimeRevision((revision) => revision + 1);
        void prefetchRealtimeHistory(dataSessionRef.current, preservedViewport, viewportReady);
        return;
      }

      const previousLength = fullDataRef.current.length;
      const added = applyRealtimeCandles(fullDataRef.current, incoming);
      if (event.quote) {
        realtimeQuoteTimeRef.current = event.quote.timestamp;
        realtimeQuoteSequenceRef.current = event.quote.sequence;
      }
      currentIndexRef.current = fullDataRef.current.length;
      setCurrentIndex(currentIndexRef.current);
      totalCandlesRef.current += added;
      setTotalCandles(totalCandlesRef.current);
      latestUnixRef.current = fullDataRef.current.at(-1)?.time ?? null;
      if (!chartPanGuardRef.current?.isActive()) {
        const range = chartRef.current?.timeScale().getVisibleLogicalRange();
        const window = chartWindowRef.current;
        const followsLatest = range && window.from + range.to >= previousLength - 2;
        syncDisplayedData(fullDataRef.current, currentIndexRef.current, false, false, {
          shouldFocusLatest: false,
          focusRange: range ? {
            from: window.from + range.from + (followsLatest ? added : 0),
            to: window.from + range.to + (followsLatest ? added : 0),
          } : undefined,
        });
        updateAutomaticSegmentsAfterCandle();
      }
      updateSupportResistance(fullDataRef.current, currentIndexRef.current, loadedOffsetRef.current > 0);
      updateFairValueGaps();
      setRealtimeRevision((revision) => revision + 1);
    },
  });
  realtimeReadyRef.current = realtimeReady;
  const totalFloatingPnl = dataMode === "realtime" ? broker.snapshot?.account.gross_pl ?? 0 : openTrades.reduce((acc, t) => {
    const pnl =
      t.type === "Buy"
        ? (currentPrice - t.entry) * t.units
        : (t.entry - currentPrice) * t.units;
    return acc + pnl;
  }, 0);

  const setDrawingTool = useCallback((type) => {
    if (stateRef.current.mode === "draw" && stateRef.current.drawType === type) {
      cancelPendingDrawing();
      setMode("idle");
      stateRef.current.mode = "idle";
      setContextMenu(null);
      return;
    }

    hideCandleTooltip();
    cancelPendingDrawing();
    clearAllSelections();
    setIsRepairSelecting(false);
    setPendingRepairRange(null);
    setMode("draw");
    setDrawType(type);
    stateRef.current.mode = "draw";
    stateRef.current.drawType = type;
  }, [hideCandleTooltip, cancelPendingDrawing, clearAllSelections]);

  useEffect(() => {
    const handleDrawingShortcuts = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        !["r", "e"].includes(event.key.toLowerCase()) ||
        event.ctrlKey || event.metaKey || event.altKey || event.repeat ||
        event.isComposing || event.defaultPrevented ||
        restartingBacktestRef.current || isAutomaticConfigOpen || automaticRun !== null ||
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" || target?.isContentEditable
      ) return;

      event.preventDefault();
      setDrawingTool(event.key.toLowerCase() === "e" ? "volumeProfile" : "zone");
    };

    window.addEventListener("keydown", handleDrawingShortcuts);
    return () => window.removeEventListener("keydown", handleDrawingShortcuts);
  }, [setDrawingTool, isAutomaticConfigOpen, automaticRun]);

  const handleMenuDelete = () => {
    if (!contextMenu?.shapeId || !seriesRef.current) return;
    const shape = stateRef.current.lines.find(
      (l) => l.id === contextMenu.shapeId
    );
    if (shape) {
      if (selectedShapeIdRef.current === shape.id) setSelectedShape(null);
      detachShapeFromMainSeries(shape);
      stateRef.current.lines = stateRef.current.lines.filter(
        (l) => l.id !== contextMenu.shapeId
      );
      setLines([...stateRef.current.lines]);
    }
    setContextMenu(null);
  };

  const handleMenuCloseAll = () => {
    setContextMenu(null);
    if (dataModeRef.current === "realtime") {
      const snapshot = brokerRef.current.snapshot;
      if (snapshot && brokerRef.current.ready) setBrokerCloseAll({accountId: snapshot.account.id, symbol: snapshot.instrument.symbol,
        positions: snapshot.positions.filter(p => p.symbol === snapshot.instrument.symbol)});
      return;
    }
    if (isReplayModeRef.current) return;
    const openCount = tradesRef.current.filter(
      (trade) => trade.status === "Open"
    ).length;
    if ((!isBacktestMode && !realtimeReadyRef.current) || openCount === 0) return;
    setPendingTradeClose({ kind: "all", openCount });
  };

  const cancelPendingTradeClose = () => setPendingTradeClose(null);

  const confirmPendingTradeClose = () => {
    if (!pendingTradeClose) return;
    if (pendingTradeClose.kind === "single") {
      handleCloseMarket(pendingTradeClose.tradeId, pendingTradeClose.units);
    } else {
      forceCloseAllOpenTrades();
    }
    setPendingTradeClose(null);
  };

  const handleMenuConfig = () => {
    if (contextMenu?.shapeId) {
      setShapeConfigModal({ visible: true, shapeId: contextMenu.shapeId });
    }
    setContextMenu(null);
  };

  const updateShapeConfig = (field, value) => {
    const shapeIndex = stateRef.current.lines.findIndex(
      (l) => l.id === shapeConfigModal.shapeId
    );
    if (shapeIndex !== -1) {
      const shape = stateRef.current.lines[shapeIndex];
      if (shape.type === "volumeProfile" && field === "profileSettings") {
        shape.updateConfig({ profileSettings: value });
        shape.refreshVolumeProfile?.();
      } else {
        shape.updateConfig({ [field]: value });
      }
      if (field === "color" && (shape.type === "rectangle" || shape.type === "zone")) {
        shape.updateConfig({ fillBaseColor: value });
      }
      shape.requestUpdate?.();
      setLines([...stateRef.current.lines]);
    }
  };

  const openAiModal = useCallback((payload: any) => {
    setAiReviewModal({
      ...createInitialAiReviewModal(),
      ...payload,
      visible: true,
    });
  }, []);

  const handleAIReview = (trade = null) => {
    if (trade) {
      openAiModal({
        type: "single",
        title: "单笔交易深度诊断",
        trade,
        loading: true,
      });
      setTimeout(() => {
        setAiReviewModal((prev) => ({
          ...prev,
          text: buildSingleTradeDiagnosis(trade),
          loading: false,
        }));
      }, MOCK_AI_DELAY_MS.singleTrade);
      return;
    }

    const closedTrades = trades.filter((t) => t.status === "Closed");
    if (closedTrades.length < PROFILE_MIN_CLOSED_TRADES) {
      openAiModal({
        type: "profile",
        title: "数据样本不足",
        text: PROFILE_INSUFFICIENT_TEXT,
        loading: false,
      });
      return;
    }

    openAiModal({
      type: "profile",
      title: "AI 交易习惯画像报告",
      loading: true,
    });

    setTimeout(() => {
      setAiReviewModal((prev) => ({
        ...prev,
        text: buildProfileDiagnosis(closedTrades),
        loading: false,
      }));
    }, MOCK_AI_DELAY_MS.profile);
  };

  const handleAIChartAnalysis = () => {
    if (isAIAnalyzing || !seriesRef.current) return;
    setIsAIAnalyzing(true);

    openAiModal({
      type: "insight",
      title: "AI 盘面深度扫描中...",
      loading: true,
    });

    setTimeout(() => {
      const insight = buildChartInsight(
        fullDataRef.current,
        currentIndexRef.current,
        priceDecimals
      );

      if (!insight.ok) {
        setIsAIAnalyzing(false);
        openAiModal({
          type: "insight",
          title: "数据不足",
          text: insight.message,
          loading: false,
        });
        return;
      }

      const resistanceShape = new ShapePrimitive(
        insight.zones.resistance.p1,
        insight.zones.resistance.p2,
        "rectangle"
      );
      resistanceShape.updateConfig(AI_ZONE_STYLES.resistance);

      const supportShape = new ShapePrimitive(
        insight.zones.support.p1,
        insight.zones.support.p2,
        "rectangle"
      );
      supportShape.updateConfig(AI_ZONE_STYLES.support);

      seriesRef.current.attachPrimitive(resistanceShape);
      seriesRef.current.attachPrimitive(supportShape);
      stateRef.current.lines.push(resistanceShape, supportShape);
      setLines([...stateRef.current.lines]);

      setIsAIAnalyzing(false);
      openAiModal({
        type: "insight",
        title: "AI 盘面形态与趋势识别",
        text: insight.report,
        loading: false,
      });
    }, MOCK_AI_DELAY_MS.chart);
  };

  const setInteractionMode = (nextMode: string) => {
    cancelPendingDrawing();
    if (nextMode !== "repairSelect") {
      setIsRepairSelecting(false);
      setPendingRepairRange(null);
    }
    setMode(nextMode);
    stateRef.current.mode = nextMode;
    if (nextMode !== "idle") hideCandleTooltip();
  };

  const clearManualLines = () => {
    cancelPendingDrawing();
    setSelectedShape(null);
    stateRef.current.lines.forEach((line) => detachShapeFromMainSeries(line));
    stateRef.current.lines = [];
    setLines([]);
  };

  const formatVal = (val) => (val != null ? val.toFixed(priceDecimals) : "-");

  if (!isMounted) return null;

  return (
    <div className="flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-gray-950 font-sans text-gray-200">
      {isRestartingBacktest && <div role="dialog" aria-modal="true" aria-label="正在重置回测" tabIndex={-1}
        ref={(element) => element?.focus()} onKeyDown={(event) => { event.preventDefault(); event.stopPropagation(); }}
        className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60">
        <div role="status" className="rounded-xl border border-gray-700 bg-gray-900 px-6 py-5 text-sm text-gray-200">正在保存上一轮结果并重置回测…</div>
      </div>}
      {isAutomaticConfigOpen && canUseAutomaticTrading && <AutomaticTradingConfigModal config={automaticTradingConfig} enabled={isAutomaticTradingEnabled} balance={balance} penModeLocked={trades.length > 0}
        onApply={applyAutomaticTradingConfig} onClose={() => setIsAutomaticConfigOpen(false)} onDisable={() => { if (isAutomaticTradingEnabled) toggleAutomaticTrading(); setIsAutomaticConfigOpen(false); }} />}
      {automaticRun && <AutomaticTradingRunDialog run={automaticRun} onStop={() => { if (automaticRunRef.current) { automaticRunRef.current.cancelled = true; automaticRunRef.current.controller.abort(); } }} onClose={() => setAutomaticRun(null)} />}
      <MarketMasterOverlays
        aiReviewModal={aiReviewModal}
        applyIndicatorConfig={applyIndicatorConfig}
        canCloseAllOpenTrades={
          (isBacktestMode || (dataMode === "realtime" && broker.ready)) && !isReplayMode && openTrades.length > 0
        }
        contextMenu={contextMenu}
        draftConfig={draftConfig}
        handleAddDraftEma={handleAddDraftEma}
        handleIndDragStart={handleIndDragStart}
        handleMenuCloseAll={handleMenuCloseAll}
        handleMenuPending={handleMenuPending}
        pendingMenu={{
          enabled: canPlacePending,
          disabledReason: dataMode === "realtime"
            ? "等待福汇账户连接后可挂单"
            : isReplayMode ? "回放模式下不可挂单" : "请先开启逐K回测后再挂单",
          buyKind: contextMenu?.price != null && pendingMarketPrice("Buy") > 0
            ? pendingOrderKind("Buy", contextMenu.price, pendingMarketPrice("Buy")) : null,
          sellKind: contextMenu?.price != null && pendingMarketPrice("Sell") > 0
            ? pendingOrderKind("Sell", contextMenu.price, pendingMarketPrice("Sell")) : null,
        }}
        frozenFairValueGapCount={frozenFairValueGapCount}
        handleMenuToggleFreezeFvg={handleMenuToggleFreezeFvg}
        handleMenuClearAllFrozenFvgs={handleMenuClearAllFrozenFvgs}
        handleMenuConfig={handleMenuConfig}
        handleMenuDelete={handleMenuDelete}
        handleRemoveDraftEma={handleRemoveDraftEma}
        handleUpdateDraftEma={handleUpdateDraftEma}
        indConfig={indConfig}
        indicatorModalPos={indicatorModalPos}
        isIndicatorModalOpen={isIndicatorModalOpen}
        priceDecimals={priceDecimals}
        selectedIndTab={selectedIndTab}
        setAiReviewModal={setAiReviewModal}
        setDraftConfig={setDraftConfig}
        setIsIndicatorModalOpen={setIsIndicatorModalOpen}
        setSelectedIndTab={setSelectedIndTab}
        setShapeConfigModal={setShapeConfigModal}
        shapeConfigModal={shapeConfigModal}
        stateRef={stateRef}
        updateShapeConfig={updateShapeConfig}
      />

      <TopBar
        dataMode={dataMode}
        realtimeAvailable={realtimeAvailable}
        realtimeChecking={realtimeChecking}
        realtimeAvailabilityStatus={realtimeAvailabilityStatus}
        onRetryRealtime={() => {
          setRealtimeChecking(true);
          setRealtimeAvailabilityStatus("正在检测本地实时服务…");
          setRealtimeCapabilityAttempt((attempt) => attempt + 1);
        }}
        realtimeStatus={realtimeStatus}
        accountCurrency={dataMode === "realtime" ? broker.snapshot?.account.currency : "USD"}
        onDataModeChange={(nextMode: MarketDataMode) => requestMarketChange("dataMode", nextMode)}
        symbol={symbol}
        setSymbol={(nextSymbol: string) =>
          requestMarketChange("symbol", nextSymbol)
        }
        timeframe={timeframe}
        setTimeframe={(nextTimeframe: string) =>
          requestMarketChange("timeframe", nextTimeframe)
        }
        timeframeOptions={getTimeframeOptions(dataMode)}
        mode={mode}
        setMode={setInteractionMode}
        drawType={drawType}
        setDrawingTool={setDrawingTool}
        isMagnetEnabled={isMagnetEnabled}
        setIsMagnetEnabled={setIsMagnetEnabled}
        isRightPriceAutoScaleEnabled={isRightPriceAutoScaleEnabled}
        setIsRightPriceAutoScaleEnabled={setIsRightPriceAutoScaleEnabled}
        isSwingPointsEnabled={isSwingPointsEnabled}
        setIsSwingPointsEnabled={setIsSwingPointsEnabled}
        isSessionBreaksEnabled={isSessionBreaksEnabled}
        onToggleSessionBreaks={handleToggleSessionBreaks}
        getLocateOptions={getLocateOptions}
        onJumpToLatest={jumpToLatestCandle}
        onJumpToTime={jumpToCandleTime}
        sessionBreaksSupported={timeframeSeconds(timeframe) < 86400}
        handleAIChartAnalysis={handleAIChartAnalysis}
        isAIAnalyzing={isAIAnalyzing}
        setIsIndicatorModalOpen={setIsIndicatorModalOpen}
        isAutomaticPensEnabled={isAutomaticPensEnabled}
        onToggleAutomaticPens={handleToggleAutomaticPens}
        penMode={automaticTradingConfig.penMode}
        onPenModeChange={handlePenModeChange}
        penModeLocked={isBacktestMode && trades.length > 0}
        automaticPenCount={automaticPenCount}
        isAutomaticSegmentsEnabled={isAutomaticSegmentsEnabled}
        onToggleAutomaticSegments={handleToggleAutomaticSegments}
        automaticSegmentCount={automaticSegmentCount}
        isAutomaticSegmentBusy={isAutomaticSegmentBusy}
        onToggleSupportResistance={handleToggleSupportResistance}
        isSupportResistanceEnabled={isSupportResistanceEnabled}
        supportResistanceCount={supportResistanceSnapshot?.zones.length ?? 0}
        isSupportResistanceBusy={isSupportResistanceBusy || supportResistanceHistory.loading}
        supportResistanceError={supportResistanceHistory.error}
        onToggleFairValueGaps={handleToggleFairValueGaps}
        isFairValueGapsEnabled={isFairValueGapsEnabled}
        fairValueGapCount={fairValueGapCount}
        onFreezeFairValueGapAction={handleFreezeFairValueGapAction}
        selectedFairValueGap={selectedFairValueGap}
        frozenFairValueGapCount={frozenFairValueGapCount}
        frozenFairValueGapSummary={frozenFairValueGapSummary}
        clearLines={clearManualLines}
        isBacktestMode={isBacktestMode}
        setIsBacktestMode={(enabled: boolean) => {
          if (!enabled || dataModeRef.current === "history") setIsBacktestMode(enabled);
        }}
        onExitBacktest={handleExitBacktest}
        currentIndex={loadedOffset + currentIndex}
        totalCandles={isBacktestMode && !isReplayMode ? backtestSampleRef.current?.endIndex ?? totalCandles : totalCandles}
        handleNextCandle={handleStepPlayback}
        automaticStepCandles={automaticTradingConfig.stepCandles}
        isAutomaticTradingEnabled={isAutomaticTradingEnabled}
        onToggleAutomaticTrading={handleToggleAutomaticTrading}
        isPlaying={isPlaying}
        setIsPlaying={handlePlaybackChange}
        isDataLoading={isDataLoading || isPreparingBacktest}
        isHistoryLoading={isHistoryLoading}
        dataError={dataError}
        onSyncLatest={handleSyncLatestKline}
        isSyncingLatest={isSyncingLatest}
        onStartKlineRepair={handleBeginKlineRepair}
        isRepairSelecting={isRepairSelecting}
        isRepairingKline={isRepairingKline}
        // Shown balance moves with open positions: FXCM equity in realtime,
        // closed-trade balance plus floating P/L in history mode.
        balance={dataMode === "realtime" ? broker.snapshot?.account.equity ?? balance + totalFloatingPnl : balance + totalFloatingPnl}
        totalFloatingPnl={totalFloatingPnl}
        minBacktestCandles={MIN_BACKTEST_CANDLES}
        initialVisibleCount={INITIAL_VISIBLE_COUNT}
        minForwardCandles={MIN_FORWARD_CANDLES}
        onOpenBacktestHistory={() => setIsBacktestHistoryOpen(true)}
        isReplayMode={isReplayMode}
        isReplayFinished={
          isReplayMode &&
          replayBounds.endCurrent > 0 &&
          currentIndex >= replayBounds.endCurrent &&
          !replayAwaitingFuture
        }
        replayPlayed={Math.max(0, currentIndex - replayBounds.startCurrent)}
        replayTotal={Math.max(
          0,
          replayBounds.endCurrent - replayBounds.startCurrent
        )}
        onRestartReplay={handleRestartReplay}
        onRestartBacktest={handleRestartBacktest}
        canRestartBacktest={Boolean(backtestSampleRef.current)}
        isRestartingBacktest={isRestartingBacktest}
        isAutomaticRunBusy={automaticRun?.status === "running"}
      />

      <MarketWorkspace
        brokerTrading={dataMode === "realtime" ? broker : undefined}
        isRealtimeMode={dataMode === "realtime" && !isBacktestMode}
        onOpenBrokerHistory={() => setIsBrokerHistoryOpen(true)}
        brokerHistoryLoading={broker.historyLoading}
        isAutomaticTradingEnabled={isAutomaticTradingEnabled}
        bottomPanelHeight={bottomPanelHeight}
        canPlaceOrder={
          (isBacktestMode || realtimeReady) && !isReplayMode && !isDataLoading && !isPreparingBacktest && !dataError
        }
        isReplayMode={isReplayMode}
        candleTooltip={candleTooltip}
        candleTooltipElRef={candleTooltipElRef}
        chartContainerRef={chartContainerRef}
        currentPrice={currentPrice}
        dataError={dataError}
        drawType={drawType}
        formatValue={formatVal}
        handleAIReview={handleAIReview}
        handleCloseMarket={handleCloseMarket}
        onManageTrade={handleOpenTradeManagement}
        onLocateTrade={handleLocateTrade}
        focusedTradeId={focusedTradeId}
        handleCloseAll={handleMenuCloseAll}
        openTradeCount={openTrades.length}
        handlePlaceOrder={handlePlaceOrder}
        hideCandleTooltip={hideCandleTooltip}
        indConfig={indConfig}
        isBottomPanelOpen={isBottomPanelOpen}
        isDataLoading={isDataLoading || isPreparingBacktest}
        isRestoringViewport={isRestoringViewport}
        pendingOrders={dataMode === "history" ? pendingOrders : undefined}
        onPlacePending={dataMode === "history" ? placePendingFromTerminal : undefined}
        onManagePending={(id) => openPendingManagementRef.current(id)}
        onCancelPending={cancelSimPendingOrder}
        isHistoryLoading={isHistoryLoading}
        historyLoadKind={historyLoadKind}
        isMaximized={isMaximized}
        isRightPanelOpen={isRightPanelOpen}
        layoutRef={layoutRef}
        legendData={legendData}
        mainColumnRef={mainColumnRef}
        mode={mode}
        orderUnits={orderUnits}
        priceDecimals={priceDecimals}
        rightPanelWidth={rightPanelWidth}
        riskInputStep={activeInstrumentProfile.inputStep}
        setIsBottomPanelOpen={setIsBottomPanelOpen}
        setIsRightPanelOpen={setIsRightPanelOpen}
        setOrderUnits={setOrderUnits}
        setSlDistance={setSlDistance}
        setSlEnabled={setSlEnabled}
        setTpDistance={setTpDistance}
        setTpEnabled={setTpEnabled}
        slDistance={slDistance}
        slEnabled={slEnabled}
        startBottomPanelResize={startBottomPanelResize}
        startRightPanelResize={startRightPanelResize}
        subChartContainerRef={subChartContainerRef}
        volumeChartContainerRef={volumeChartContainerRef}
        symbol={symbol}
        toggleTradeVisibility={toggleTradeVisibility}
        totalCandles={totalCandles}
        tpDistance={tpDistance}
        tpEnabled={tpEnabled}
        trades={trades}
      >
        {isSupportResistanceEnabled && <SupportResistancePanel
          snapshot={supportResistanceSnapshot}
          decimals={priceDecimals}
          automatic={isSupportResistanceAutomatic}
          history={supportResistanceHistory}
          onRetryHistory={retrySupportResistanceHistory}
        />}
        {/* 分笔动能暂时停用。
        {indConfig.penMomentum.enabled && !isDataLoading && !dataError && <PenMomentumPanel
          snapshot={penMomentumSnapshot}
          config={indConfig.penMomentum}
          selectedPair={selectedMomentumPair}
          onSelect={selectMomentumDirection}
          decimals={priceDecimals}
        />}
        */}
        <KlineRepairSelectOverlay
          active={isRepairSelecting}
          symbol={symbol}
          timeframe={timeframe}
          isSubmitting={isRepairingKline}
          pendingRange={pendingRepairRange}
          resolveTimeAtX={resolveRepairTimeAtX}
          resolveXAtTime={resolveRepairXAtTime}
          onRangeSelected={setPendingRepairRange}
          onCancel={exitKlineRepairSelect}
          onConfirm={handleConfirmKlineRepair}
          onClearPending={() => setPendingRepairRange(null)}
        />
      </MarketWorkspace>

      {dataMode === "history" && <>
      <BacktestHistoryModal
        isOpen={isBacktestHistoryOpen}
        onClose={() => setIsBacktestHistoryOpen(false)}
        onReplay={handleReplaySession}
        replayingId={replayingSessionId}
      />
      <Suspense fallback={null}>
        <BacktestShareLinkHandler onReplay={restoreReplayDetail} isReplayMode={isReplayMode} />
      </Suspense>
      </>}

      <PendingMarketChangeDialog
        pendingChange={pendingMarketChange}
        onCancel={cancelPendingMarketChange}
        onConfirm={confirmPendingMarketChange}
      />

      <TradeCloseConfirmDialog
        pendingClose={pendingTradeClose}
        currentPrice={currentPrice}
        priceDecimals={priceDecimals}
        onCancel={cancelPendingTradeClose}
        onConfirm={confirmPendingTradeClose}
      />
      {dataMode === "realtime" && managedTradeId != null && <BrokerTradeManagement key={managedTradeId} broker={broker} tradeId={String(managedTradeId)}
        draft={brokerRiskDraft?.tradeId === String(managedTradeId) ? brokerRiskDraft : undefined} onDismiss={() => setManagedTradeId(null)} />}
      {dataMode === "realtime" && brokerCloseAll && <BrokerCloseAllDialog broker={broker} selection={brokerCloseAll} onDismiss={() => setBrokerCloseAll(null)} />}
      {dataMode === "realtime" && isBrokerHistoryOpen && <BrokerTradeHistoryModal broker={broker} onClose={() => setIsBrokerHistoryOpen(false)} />}
      {dataMode === "history" && isBacktestMode && !isReplayMode && trades.some((trade) => trade.id === managedTradeId && trade.status === "Open") && (
        <TradeManagementDialog
          key={managedTradeId}
          trade={trades.find((trade) => trade.id === managedTradeId && trade.status === "Open")}
          symbol={symbol}
          currentPrice={currentPrice}
          priceDecimals={priceDecimals}
          riskInputStep={activeInstrumentProfile.inputStep}
          defaultSlDistance={activeInstrumentProfile.sl}
          defaultTpDistance={activeInstrumentProfile.tp}
          onDismiss={() => setManagedTradeId(null)}
          onSaveRisk={handleSaveTradeRisk}
          onCloseUnits={handleCloseMarket}
        />
      )}
      {dataMode === "history" && isBacktestMode && !isReplayMode && pendingDialog && (() => {
        const order = pendingDialog.mode === "manage"
          ? simPendingOrders.find((item) => item.id === pendingDialog.id)
          : undefined;
        if (pendingDialog.mode === "manage" && !order) return null;
        const side = order?.type ?? (pendingDialog.mode === "create" ? pendingDialog.side : "Buy");
        const price = order?.price ?? (pendingDialog.mode === "create" ? pendingDialog.price : 0);
        // A new order starts from the terminal's size and SL/TP distances.
        const brackets = order
          ? { sl: order.sl, tp: order.tp }
          : pendingBracketsFromDistances(
              side, price, { enabled: slEnabled, distance: slDistance }, { enabled: tpEnabled, distance: tpDistance }, priceDecimals
            );
        return (
          <TradeManagementDialog
            key={order?.id ?? `new:${side}:${price}`}
            trade={{
              id: order?.id ?? "new-pending",
              type: side,
              entry: price,
              units: order?.units ?? orderUnits,
              sl: brackets.sl,
              tp: brackets.tp,
              status: "Open",
              pnl: 0,
              entryTime: 0,
            }}
            symbol={symbol}
            currentPrice={currentPrice}
            priceDecimals={priceDecimals}
            riskInputStep={activeInstrumentProfile.inputStep}
            defaultSlDistance={activeInstrumentProfile.sl}
            defaultTpDistance={activeInstrumentProfile.tp}
            onDismiss={() => setPendingDialog(null)}
            onSaveRisk={() => null}
            onCloseUnits={() => {}}
            pending={{
              mode: pendingDialog.mode,
              onSubmit: (draft) => order
                ? updateSimPendingOrder(order.id, draft)
                : placeSimPendingOrder({ type: side, ...draft }),
              onCancelOrder: order
                ? () => {
                    cancelSimPendingOrder(order.id);
                    setPendingDialog(null);
                  }
                : undefined,
            }}
          />
        );
      })()}
      {dataMode === "realtime" && brokerPendingDialog && (
        <BrokerPendingOrderDialog
          key={brokerPendingDialog.mode === "manage" ? brokerPendingDialog.id : `new:${brokerPendingDialog.side}:${brokerPendingDialog.price}`}
          broker={broker}
          target={brokerPendingDialog}
          onDismiss={() => setBrokerPendingDialog(null)}
        />
      )}
    </div>
  );
}
