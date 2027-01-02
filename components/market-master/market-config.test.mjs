import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = fs.readFileSync(new URL("./market-config.ts", import.meta.url), "utf8");
const target = { exports: {} };
const storage = new Map();
vm.runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText,
  {
    exports: target.exports,
    module: target,
    window: {},
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  }
);
const {
  createDefaultIndicatorConfig, cloneIndicatorConfig,
  loadPersistedIndicatorConfig, persistIndicatorConfig, isCrosshairRefreshEcho,
  replaceMacdSeriesData,
} = target.exports;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("M1 is available only in realtime while every other timeframe stays available", () => {
  const { getTimeframeOptions, getIntervalByTimeframe } = target.exports;
  const history = plain(getTimeframeOptions("history"));
  const realtime = plain(getTimeframeOptions("realtime"));
  assert.equal(history[0].value, "m5");
  assert.equal(realtime[0].value, "m1");
  assert.deepEqual(history, realtime.slice(1));
  assert.equal(getIntervalByTimeframe("m1"), "1min");
});

test("saved M1 restores as M5 in history and remains M1 in realtime", () => {
  const { persistLastTimeframe, resolveLastTimeframe, LAST_TIMEFRAME_STORAGE_KEY } = target.exports;
  persistLastTimeframe("m1");
  assert.equal(resolveLastTimeframe(), "m5");
  assert.equal(resolveLastTimeframe("realtime"), "m1");
  persistLastTimeframe("H4");
  assert.equal(resolveLastTimeframe(), "H4");
  storage.set(LAST_TIMEFRAME_STORAGE_KEY, "invalid");
  assert.equal(resolveLastTimeframe(), "D1");
  storage.delete(LAST_TIMEFRAME_STORAGE_KEY);
});

// Exercise the real mode/replay handlers: filtering the dropdown alone would
// still allow a live M1 selection or an old saved replay to request history M1.
const pageSource = fs.readFileSync(new URL("./MarketMasterPage.tsx", import.meta.url), "utf8");
const pageAst = ts.createSourceFile("page.tsx", pageSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function pageHandler(name, context) {
  let handler;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(pageAst) === name) {
      handler = node.initializer.arguments[0].getText(pageAst);
    }
    ts.forEachChild(node, visit);
  }
  visit(pageAst);
  assert.ok(handler, `missing ${name}`);
  return vm.runInNewContext(ts.transpileModule(`(${handler})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText, { ...target.exports, ...context });
}

test("switching from realtime M1 changes the timeframe before enabling history", () => {
  const changes = [];
  const context = {
    timeframeRef: { current: "m1" }, dataModeRef: { current: "realtime" },
    pendingTimeframeViewportRef: { current: {} }, pendingBacktestTimeframeChangeRef: { current: {} },
    pendingReplayRef: { current: null },
    setManagedTradeId() {}, setBrokerCloseAll() {}, setPendingTradeClose() {},
    setReplayingSessionId() {}, setIsBacktestHistoryOpen() {},
    setTimeframe: (value) => changes.push(["timeframe", value]),
    setDataMode: (value) => changes.push(["mode", value]),
  };
  const apply = pageHandler("applyMarketChange", context);
  apply("dataMode", "history");
  assert.deepEqual(changes, [["timeframe", "m5"], ["mode", "history"]]);
  assert.equal(context.dataModeRef.current, "history");
  changes.length = 0;
  apply("timeframe", "m1");
  assert.deepEqual(changes, []);
});

test("realtime mode still accepts M1 timeframe changes", () => {
  const changes = [];
  const apply = pageHandler("applyMarketChange", {
    dataModeRef: { current: "realtime" }, isBacktestModeRef: { current: false },
    pendingTimeframeViewportRef: { current: null }, pendingBacktestTimeframeChangeRef: { current: null },
    captureTimeframeViewport: () => null, setTimeframe: (value) => changes.push(value),
  });
  apply("timeframe", "m1");
  assert.deepEqual(changes, ["m1"]);
});

test("old M1 replay records and share links cannot reactivate history M1", () => {
  const context = {
    dataModeRef: { current: "history" }, pendingReplayRef: { current: null },
    setIsBacktestHistoryOpen() {}, setReplayingSessionId() {}, setPendingReplayToken() {},
    isBacktestMode: false,
  };
  const restore = pageHandler("restoreReplayDetail", context);
  assert.throws(() => restore({ public_id: "old-m1", timeframe: "m1", interval: "1min" }), /m1/);
  assert.throws(() => restore({ public_id: "old-m1", interval: "1min" }), /m1/);
  assert.equal(context.pendingReplayRef.current, null);
  const supported = { public_id: "m5", timeframe: "m5", interval: "5min" };
  restore(supported);
  assert.equal(context.pendingReplayRef.current, supported);
});

test("old saved indicator settings gain disabled volume without losing existing indicators", () => {
  const legacy = createDefaultIndicatorConfig();
  delete legacy.volume;
  legacy.macd.enabled = true;
  legacy.macd.fast = 8;
  storage.set("marketMasterIndicatorConfig", JSON.stringify(legacy));
  const restored = loadPersistedIndicatorConfig();
  assert.deepEqual(plain(restored.volume), plain(createDefaultIndicatorConfig().volume));
  assert.equal(restored.macd.enabled, true);
  assert.equal(restored.macd.fast, 8);
});

test("volume enablement and colors persist while draft edits stay isolated", () => {
  const original = createDefaultIndicatorConfig();
  const draft = cloneIndicatorConfig(original);
  draft.volume.enabled = true;
  draft.volume.upColor = "#abcdef";
  draft.volume.downColor = "#123456";
  assert.equal(original.volume.enabled, false);
  assert.equal(original.volume.upColor, "#10b981");
  persistIndicatorConfig(draft);
  assert.deepEqual(plain(loadPersistedIndicatorConfig()), plain(draft));
});

// 分笔动能暂时停用，相关配置测试随实现一起保留。
// test("legacy indicator settings gain disabled pen momentum and edits persist independently", () => {
//   const legacy = createDefaultIndicatorConfig();
//   delete legacy.penMomentum;
//   legacy.macd.enabled = true;
//   storage.set("marketMasterIndicatorConfig", JSON.stringify(legacy));
//   const restored = loadPersistedIndicatorConfig();
//   assert.equal(restored.macd.enabled, true);
//   assert.deepEqual(plain(restored.penMomentum), plain(createDefaultIndicatorConfig().penMomentum));
//   const draft = cloneIndicatorConfig(restored);
//   draft.penMomentum = { enabled: true, atrPeriod: 20, weakThreshold: 0.8, includeDeveloping: false };
//   assert.equal(restored.penMomentum.enabled, false);
//   persistIndicatorConfig(draft);
//   assert.deepEqual(plain(loadPersistedIndicatorConfig().penMomentum), plain(draft.penMomentum));
// });

// test("invalid saved momentum settings are restored to usable defaults", () => {
//   storage.set("marketMasterIndicatorConfig", JSON.stringify({ penMomentum: { enabled: true, atrPeriod: -2, weakThreshold: "invalid" } }));
//   const config = loadPersistedIndicatorConfig().penMomentum;
//   assert.equal(config.atrPeriod, 14);
//   assert.equal(config.weakThreshold, 0.5);
//   assert.equal(config.includeDeveloping, true);
// });

test("realtime data refresh echoes do not drive the main crosshair, user moves and mouse leave do", () => {
  // Lightweight Charts re-fires crosshairMove after setData with the saved point and no sourceEvent.
  assert.equal(isCrosshairRefreshEcho({ time: 1, point: { x: 10, y: 20 } }), true);
  assert.equal(isCrosshairRefreshEcho({ time: 1, point: { x: 10, y: 20 }, sourceEvent: { clientX: 1 } }), false);
  assert.equal(isCrosshairRefreshEcho({}), false); // mouse leave: clear the main crosshair
});

test("MACD data is swapped with the crosshair hidden, then the synced crosshair returns", () => {
  const calls = [];
  const chart = {
    clearCrosshairPosition: () => calls.push("clear"),
    setCrosshairPosition: (price, time, series) => calls.push(`cross ${series.name} ${time} ${price}`),
  };
  const series = (name) => ({ name, setData: (rows) => calls.push(`${name} ${rows.length}`) });
  const [hist, line, signal] = [series("hist"), series("line"), series("signal")];
  const data = [
    { time: 1, hist: 0.5, macd: 2, signal: 1.5, colorType: "positiveGrowing" },
    { time: 2, hist: -0.5, macd: 1, signal: 1.5, colorType: "negativeFalling" },
  ];
  replaceMacdSeriesData({ chart, hist, line, signal, data, histColors: {}, crosshairTime: 2 });
  // Hiding the crosshair before the first setData avoids Lightweight Charts'
  // mid-update hit test that throws "Value is null".
  assert.deepEqual(calls, ["clear", "hist 2", "line 2", "signal 2", "cross line 2 1"]);

  calls.length = 0;
  replaceMacdSeriesData({ chart, hist, line, signal, data, histColors: {}, crosshairTime: 99 });
  assert.deepEqual(calls, ["clear", "hist 2", "line 2", "signal 2"]);
  calls.length = 0;
  replaceMacdSeriesData({ chart, hist, line, signal, data: [], histColors: {} });
  assert.deepEqual(calls, ["clear", "hist 0", "line 0", "signal 0"]);
  calls.length = 0;
  replaceMacdSeriesData({ chart, hist: null, line, signal, data, histColors: {} });
  assert.deepEqual(calls, []);
});

test("legend defaults to the latest candle when not hovering and on backtest next-candle steps", () => {
  const candles = [
    { time: 1710403200, open: 2150.1, high: 2155.4, low: 2148.2, close: 2153.0, volume: 100 },
    { time: 1710417600, open: 2153.0, high: 2160.8, low: 2151.5, close: 2158.6, volume: 150 },
    { time: 1710432000, open: 2158.6, high: 2165.2, low: 2156.9, close: 2162.4, volume: 210 },
  ];
  const exactCandleIndex = (list, time) => list.findIndex((item) => item.time === time);
  let latestLegend = null;
  let clearedMain = 0;
  let clearedSub = 0;
  let clearedVol = 0;
  const context = {
    exactCandleIndex,
    indConfigRef: { current: createDefaultIndicatorConfig() },
    currentIndexRef: { current: 2 },
    fullDataRef: { current: candles },
    indicatorOffsetRef: { current: 0 },
    fullMacdDataRef: { current: [] },
    fullEmaDataRef: { current: {} },
    fullBollingerDataRef: { current: [] },
    stateRef: { current: { isHovering: false, lastHoveredTime: null, mode: "idle", dragPointIndex: null, lines: [] } },
    setLegendData: (value) => {
      latestLegend = value;
    },
    isSyncingCrosshairRef: { current: false },
    chartViewportSyncRef: { current: false },
    chartRef: { current: { clearCrosshairPosition: () => { clearedMain += 1; } } },
    subChartRef: { current: { clearCrosshairPosition: () => { clearedSub += 1; } } },
    volumeChartRef: { current: { clearCrosshairPosition: () => { clearedVol += 1; } } },
    seriesRef: { current: { update() {} } },
    volumeSeriesRef: { current: null },
    macdLineSeriesRef: { current: null },
    markerTradesRef: { current: [] },
    tradesRef: { current: [] },
    pendingOrdersRef: { current: [] },
    chartContainerRef: { current: null },
    magnetRef: { current: false },
    resolveTradeMarkerHit: () => null,
    tradeConnection: { setTrade() {} },
    focusedTrade: () => null,
    chart: { timeScale: () => ({ coordinateToTime: () => null }) },
    series: { coordinateToPrice: () => 2150, priceToCoordinate: () => 50 },
    restartingBacktestRef: { current: false },
    backtestSampleRef: { current: null },
    totalCandlesRef: { current: candles.length },
    isReplayModeRef: { current: false },
    loadedOffsetRef: { current: 0 },
    isDataLoadingRef: { current: false },
    replayEndCurrentIndexRef: { current: 0 },
    KLINE_FORWARD_PREFETCH_BARS: 400,
    automaticRunRef: { current: null },
    chartWindowRef: { current: { from: 0, to: 2 } },
    CHART_WINDOW_BARS: 2000,
    indConfig: createDefaultIndicatorConfig(),
    sessionBreaksPrimitiveRef: { current: null },
    sessionBreaksEnabledRef: { current: false },
    timeframeRef: { current: "H4" },
    timeframeSeconds: () => 14400,
    settleClosedTrades() {},
    fillPendingOrdersRef: { current() {} },
    updateLiquidityOverlay() {},
    updateFairValueGaps() {},
    updateAutomaticPensAfterCandle() {},
    updateAutomaticSegmentsAfterCandle() {},
    canPersistBacktestTrades: () => false,
    setCurrentIndex: (next) => {
      context.currentIndexRef.current = next;
      updateLegend();
    },
  };

  const updateLegend = pageHandler("updateLegend", context);
  context.updateLegend = updateLegend;

  // 1. Initially (no hovered candle), legend shows the latest revealed candle (index 1).
  updateLegend();
  assert.equal(latestLegend.time, candles[1].time);
  assert.equal(latestLegend.close, candles[1].close);

  // 2. Hovering an older candle (index 0) via user pointer event displays that candle.
  let mainCrosshairHandler;
  function findMainCrosshair(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(pageAst) === "crosshairMoveHandler" && !mainCrosshairHandler) {
      mainCrosshairHandler = node.initializer.getText(pageAst);
    }
    ts.forEachChild(node, findMainCrosshair);
  }
  findMainCrosshair(pageAst);
  assert.ok(mainCrosshairHandler, "missing crosshairMoveHandler");
  const onCrosshairMove = vm.runInNewContext(
    ts.transpileModule(`(${mainCrosshairHandler})`, {
      compilerOptions: { target: ts.ScriptTarget.ES2020 },
    }).outputText,
    { ...target.exports, ...context }
  );

  onCrosshairMove({ time: candles[0].time, point: { x: 20, y: 30 }, sourceEvent: { clientX: 20 } });
  assert.equal(context.stateRef.current.isHovering, true);
  assert.equal(latestLegend.time, candles[0].time);
  assert.equal(latestLegend.close, candles[0].close);

  // 3. Moving pointer off candles (empty chart margin or mouse leave -> no param.time) reverts to latest candle.
  onCrosshairMove({ point: { x: 500, y: 30 }, sourceEvent: { clientX: 500 } });
  assert.equal(context.stateRef.current.isHovering, false);
  assert.equal(context.stateRef.current.lastHoveredTime, null);
  assert.equal(latestLegend.time, candles[1].time);
  assert.equal(latestLegend.close, candles[1].close);

  // 4. Synthetic chart refresh echo while not hovering does not hijack legend away from latest candle.
  onCrosshairMove({ time: candles[0].time, point: { x: 20, y: 30 } });
  assert.equal(context.stateRef.current.isHovering, false);
  assert.equal(latestLegend.time, candles[1].time);

  // 5. In bar-by-bar backtest mode, even if pointer was hovering candle[0], triggering next candle
  //    clears hover state/crosshairs and immediately displays the newly revealed latest candle (index 2).
  onCrosshairMove({ time: candles[0].time, point: { x: 20, y: 30 }, sourceEvent: { clientX: 20 } });
  assert.equal(latestLegend.time, candles[0].time);

  const handleNextCandle = pageHandler("handleNextCandle", context);
  handleNextCandle();
  assert.equal(context.currentIndexRef.current, 3);
  assert.equal(context.stateRef.current.isHovering, false);
  assert.equal(context.stateRef.current.lastHoveredTime, null);
  assert.equal(clearedMain, 1);
  assert.equal(clearedSub, 1);
  assert.equal(clearedVol, 1);
  assert.equal(latestLegend.time, candles[2].time);
  assert.equal(latestLegend.open, candles[2].open);
  assert.equal(latestLegend.close, candles[2].close);
});

test("MarketWorkspace top-left legend renders K-line time along with symbol and OHLC values", () => {
  const workspaceSource = fs.readFileSync(new URL("./MarketWorkspace.tsx", import.meta.url), "utf8");
  const Empty = () => null;
  const workspaceModule = { exports: {} };
  const stubs = {
    react: { ...React, default: React },
    "react/jsx-runtime": {
      jsx: (type, props, key) => React.createElement(type, key !== undefined ? { ...props, key } : props),
      jsxs: (type, props, key) => React.createElement(type, key !== undefined ? { ...props, key } : props),
      Fragment: React.Fragment,
    },
    "./market-config": target.exports,
    "./TradeHistory": { TradeHistory: Empty },
    "./TradeTerminal": { TradeTerminal: Empty },
    "./BrokerTradeTerminal": { BrokerTradeTerminal: Empty },
    "@/hooks/useChartPaneHeights": {
      useChartPaneHeights: () => ({
        draggingPane: null,
        endPaneResize() {},
        heights: {},
        movePaneResize() {},
        paneRef: () => () => {},
        resetPaneHeight() {},
        startPaneResize: () => () => {},
      }),
    },
  };
  vm.runInNewContext(
    ts.transpileModule(workspaceSource, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.React,
      },
    }).outputText,
    {
      React,
      exports: workspaceModule.exports,
      module: workspaceModule,
      require: (id) => {
        if (id in stubs) return stubs[id];
        throw new Error(`unexpected require ${id}`);
      },
    }
  );
  const { MarketWorkspace } = workspaceModule.exports;
  const html = renderToStaticMarkup(
    React.createElement(MarketWorkspace, {
      bottomPanelHeight: 200,
      canPlaceOrder: true,
      candleTooltip: null,
      candleTooltipElRef: { current: null },
      chartContainerRef: { current: null },
      currentPrice: 2158.6,
      dataError: "",
      drawType: "line",
      formatValue: (v) => Number(v).toFixed(2),
      handleAIReview() {},
      handleCloseMarket() {},
      onManageTrade() {},
      onLocateTrade() {},
      focusedTradeId: null,
      handleCloseAll() {},
      openTradeCount: 0,
      handlePlaceOrder() {},
      hideCandleTooltip() {},
      indConfig: createDefaultIndicatorConfig(),
      isBottomPanelOpen: false,
      isDataLoading: false,
      isHistoryLoading: false,
      isMaximized: false,
      isRightPanelOpen: false,
      layoutRef: { current: null },
      legendData: {
        time: 1710417600, // 2024-03-14 12:00 UTC
        open: 2153.0,
        high: 2160.8,
        low: 2151.5,
        close: 2158.6,
        volume: 150,
        emas: [],
        bollinger: null,
        macd: 0,
        signal: 0,
        hist: 0,
      },
      mainColumnRef: { current: null },
      mode: "idle",
      orderUnits: 1,
      priceDecimals: 2,
      rightPanelWidth: 360,
      riskInputStep: "0.1",
      setIsBottomPanelOpen() {},
      setIsRightPanelOpen() {},
      setOrderUnits() {},
      setSlDistance() {},
      setSlEnabled() {},
      setTpDistance() {},
      setTpEnabled() {},
      slDistance: 10,
      slEnabled: false,
      startBottomPanelResize() {},
      startRightPanelResize() {},
      subChartContainerRef: { current: null },
      volumeChartContainerRef: { current: null },
      symbol: "XAU/USD",
      toggleTradeVisibility() {},
      totalCandles: 100,
      tpDistance: 20,
      tpEnabled: false,
      trades: [],
    })
  );
  assert.match(html, /XAU\/USD/);
  assert.match(html, /2024-03-14 12:00/);
  assert.match(html, /2153\.00/);
  assert.match(html, /2160\.80/);
  assert.match(html, /2151\.50/);
  assert.match(html, /2158\.60/);
});
