import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadModule(relativePath, dependencies = {}) {
  const target = { exports: {} };
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), "utf8");
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    {
      module: target,
      exports: target.exports,
      require: (name) => {
        assert.ok(name in dependencies, `unexpected dependency ${name}`);
        return dependencies[name];
      },
    }
  );
  return target.exports;
}

const backtestTimeframeModule = loadModule("./backtest-timeframe.ts");
const fvgModule = loadModule("./fair-value-gaps.ts", {
  "./backtest-timeframe": backtestTimeframeModule,
});
const {
  FVG_COLORS,
  DEFAULT_FVG_MIN_GAP_ATR_RATIO,
  resolveVisibleFairValueGapBounds,
  detectVisibleFairValueGaps,
  createFrozenFairValueGapRecord,
  summarizeFrozenFairValueGaps,
  evaluateFrozenFairValueGaps,
  mergeFairValueGapLayers,
  areFairValueGapZonesEqual,
} = fvgModule;
const { FairValueGapsPrimitive } = loadModule("./fair-value-gaps-primitive.ts", {
  "./fair-value-gaps": fvgModule,
});

const plain = (value) => JSON.parse(JSON.stringify(value));
const bar = (time, open, high, low, close) => ({ time, open, high, low, close });

test("detects bullish and bearish 3-candle FVGs with exact lower/upper/CE boundaries", () => {
  const candles = [
    bar(1, 100, 102, 99, 101),   // C1 bullish
    bar(2, 101, 110, 101, 109),  // C2 bullish impulse
    bar(3, 109, 112, 106, 111),  // C3 bullish -> gap [102, 106], CE = 104
    bar(4, 111, 113, 109, 110),  // neutral
    bar(5, 110, 111, 108, 109),  // C1 bearish
    bar(6, 109, 109, 98, 99),    // C2 bearish impulse (also mitigates bullish FVG at time 6!)
    bar(7, 99, 103, 97, 98),     // C3 bearish -> gap [103, 108], CE = 105.5
  ];

  const zones = detectVisibleFairValueGaps(candles, 0, candles.length, {
    minGapAtrRatio: 0,
  });

  assert.equal(zones.length, 2);

  assert.equal(zones[0].direction, "bullish");
  assert.equal(zones[0].startTime, 1);
  assert.equal(zones[0].impulseTime, 2);
  assert.equal(zones[0].confirmTime, 3);
  assert.equal(zones[0].lower, 102);
  assert.equal(zones[0].upper, 106);
  assert.equal(zones[0].ce, 104);
  assert.equal(zones[0].mitigated, true);
  assert.equal(zones[0].mitigatedTime, 6);

  assert.equal(zones[1].direction, "bearish");
  assert.equal(zones[1].startTime, 5);
  assert.equal(zones[1].impulseTime, 6);
  assert.equal(zones[1].confirmTime, 7);
  assert.equal(zones[1].lower, 103);
  assert.equal(zones[1].upper, 108);
  assert.equal(zones[1].ce, 105.5);
  assert.equal(zones[1].mitigated, false);
  assert.equal(zones[1].mitigatedTime, null);
});

test("partial mitigation keeps FVG open; full penetration truncates at the first mitigating candle", () => {
  const candles = [
    bar(1, 100, 102, 99, 101),
    bar(2, 101, 110, 101, 109),
    bar(3, 109, 112, 106, 111),  // bullish FVG [102, 106]
    bar(4, 111, 112, 104, 108),  // touches CE (104), partial fill -> still open
    bar(5, 108, 109, 102.01, 107), // almost filled -> still open
    bar(6, 107, 108, 102, 105),  // exact touch of lower=102 -> fully mitigated at time 6
    bar(7, 105, 106, 100, 101),  // deeper later bar must not replace first mitigation time
  ];

  // Before bar 6 is revealed: still unmitigated
  const beforeFill = detectVisibleFairValueGaps(candles, 0, 5, { minGapAtrRatio: 0 });
  assert.equal(beforeFill.length, 1);
  assert.equal(beforeFill[0].mitigated, false);
  assert.equal(beforeFill[0].mitigatedTime, null);

  // Once bar 6 and 7 are revealed: mitigated at first full fill (time 6)
  const afterFill = detectVisibleFairValueGaps(candles, 0, 7, { minGapAtrRatio: 0 });
  assert.equal(afterFill.length, 1);
  assert.equal(afterFill[0].mitigated, true);
  assert.equal(afterFill[0].mitigatedTime, 6);
});

test("lightweight ATR filter removes tiny noise gaps while preserving meaningful FVGs", () => {
  // 14 bars with constant range 10 -> ATR14 = 10, default threshold = 0.2 * 10 = 2.0
  const warmup = Array.from({ length: 14 }, (_, i) =>
    bar(i + 1, 100, 105, 95, 100)
  );
  const noiseAndSignal = [
    ...warmup,
    // Tiny bullish gap: C1.high = 105 (bar 14), C2 = bar 15, C3.low = 106 -> gap = 1.0 (< 2.0)
    bar(15, 100, 108, 100, 107),
    bar(16, 107, 112, 106, 111),
    // Meaningful bullish gap: C1.high = 112 (bar 16), C2 = bar 17, C3.low = 117 -> gap = 5.0 (>= ~2.0)
    // Keep bar 17 low <= bar 15 high (108) so bar 15..17 does not form an overlapping FVG.
    bar(17, 111, 120, 108, 119),
    bar(18, 119, 123, 117, 122),
  ];

  const filtered = detectVisibleFairValueGaps(
    noiseAndSignal,
    13, // starts at bar 14; ATR warms up from bars 1..14!
    noiseAndSignal.length
  );
  assert.equal(DEFAULT_FVG_MIN_GAP_ATR_RATIO, 0.2);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].startTime, 16);
  assert.equal(filtered[0].lower, 112);
  assert.equal(filtered[0].upper, 117);
  assert.equal(filtered[0].ce, 114.5);

  const unfiltered = detectVisibleFairValueGaps(
    noiseAndSignal,
    13,
    noiseAndSignal.length,
    { minGapAtrRatio: 0 }
  );
  assert.equal(unfiltered.length, 2);
});

test("strictly excludes candles beyond visibleEnd (never leaks future backtest bars)", () => {
  const candles = [
    bar(1, 100, 102, 99, 101),
    bar(2, 101, 110, 101, 109),
    bar(3, 109, 112, 106, 111), // bullish FVG [102, 106]
    bar(4, 111, 112, 95, 96),   // unrevealed future bar that would mitigate it
    bar(5, 96, 97, 80, 82),     // unrevealed future bar
    bar(6, 82, 85, 78, 80),     // unrevealed future bearish FVG
  ];

  const revealedOnly = detectVisibleFairValueGaps(candles, 0, 3, { minGapAtrRatio: 0 });
  assert.equal(revealedOnly.length, 1);
  assert.equal(revealedOnly[0].mitigated, false);
  assert.equal(revealedOnly[0].mitigatedTime, null);
});

test("resolveVisibleFairValueGapBounds clamps logical range to chart window and revealedCount", () => {
  assert.deepEqual(
    plain(resolveVisibleFairValueGapBounds({ from: 500, to: 1000 }, { from: -10.4, to: 42.2 }, 1000)),
    { visibleStart: 489, visibleEnd: 544 }
  );
  // In backtest mode with right whitespace, visibleEnd must never exceed revealedCount.
  assert.deepEqual(
    plain(resolveVisibleFairValueGapBounds({ from: 0, to: 200 }, { from: 120.5, to: 230.8 }, 200)),
    { visibleStart: 120, visibleEnd: 200 }
  );
  // Null logicalRange falls back cleanly to the chart window clamped by revealedCount.
  assert.deepEqual(
    plain(resolveVisibleFairValueGapBounds({ from: 100, to: 300 }, null, 250)),
    { visibleStart: 100, visibleEnd: 250 }
  );
  assert.deepEqual(
    plain(resolveVisibleFairValueGapBounds({ from: 0, to: 100 }, { from: 0, to: 50 }, 0)),
    { visibleStart: 0, visibleEnd: 0 }
  );
});

test("areFairValueGapZonesEqual detects structural changes accurately", () => {
  const base = [
    {
      id: "fvg_bullish_1_3",
      direction: "bullish",
      startTime: 1,
      impulseTime: 2,
      confirmTime: 3,
      mitigatedTime: null,
      lower: 102,
      upper: 106,
      ce: 104,
      mitigated: false,
      atrRatio: 1,
    },
  ];
  assert.equal(areFairValueGapZonesEqual(base, structuredClone(base)), true);
  assert.equal(
    areFairValueGapZonesEqual(base, [{ ...base[0], mitigated: true, mitigatedTime: 6 }]),
    false
  );
  assert.equal(areFairValueGapZonesEqual(base, []), false);
});

test("uses distinct teal/pink palette separate from candles and existing overlays", () => {
  assert.equal(FVG_COLORS.bullish, "#2dd4bf");
  assert.equal(FVG_COLORS.bearish, "#f472b6");
  const existingColors = new Set([
    "#10b981", // candle up / buy
    "#ef4444", // candle down / sell
    "#60a5fa", // support
    "#c084fc", // resistance / manual zone
    "#2962ff", // manual drawings
    "#ffff00", // automatic pens
    "#00ff00", // automatic segments
    "#f59e0b", // above liquidity / boll middle / VP
    "#38bdf8", // below liquidity / boll outer
  ]);
  assert.equal(existingColors.has(FVG_COLORS.bullish), false);
  assert.equal(existingColors.has(FVG_COLORS.bearish), false);
});

test("primitive draws unmitigated zone to right edge, truncates mitigated zone, draws CE dashed line, and repaints on detach", () => {
  const zones = [
    {
      id: "fvg_bullish_10_12",
      direction: "bullish",
      startTime: 10,
      impulseTime: 11,
      confirmTime: 12,
      mitigatedTime: null,
      lower: 100,
      upper: 110,
      ce: 105,
      mitigated: false,
      atrRatio: 1.2,
    },
    {
      id: "fvg_bearish_20_22",
      direction: "bearish",
      startTime: 20,
      impulseTime: 21,
      confirmTime: 22,
      mitigatedTime: 25,
      lower: 120,
      upper: 130,
      ce: 125,
      mitigated: true,
      atrRatio: 0.9,
    },
  ];

  const primitive = new FairValueGapsPrimitive(zones);
  let updateRequests = 0;
  const xByTime = { 10: 100, 20: 200, 25: 320 };
  const chart = {
    timeScale: () => ({
      timeToCoordinate: (time) => xByTime[time] ?? null,
      getVisibleRange: () => ({ from: 1, to: 40 }),
    }),
  };
  const series = {
    priceToCoordinate: (price) => 500 - price * 2,
  };

  primitive.attached({ chart, series, requestUpdate: () => { updateRequests += 1; } });
  assert.equal(updateRequests, 1);

  const fillRects = [];
  const ceLines = [];
  let dash = [];
  let lastMove = null;
  let currentStroke = "";
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    save() {},
    restore() {},
    setLineDash(next) { dash = [...next]; },
    fillRect(x, y, w, h) {
      fillRects.push({ x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect() {},
    beginPath() { currentStroke = ""; },
    moveTo(x, y) { lastMove = { x, y }; },
    lineTo(x, y) {
      currentStroke = this.strokeStyle;
      if (dash.length > 0 && lastMove) {
        ceLines.push({
          x1: lastMove.x,
          y1: lastMove.y,
          x2: x,
          y2: y,
          dash: [...dash],
          color: currentStroke,
        });
      }
    },
    stroke() {},
    measureText(text) { return { width: text.length * 6 }; },
    fillText() {},
  };

  const target = {
    useMediaCoordinateSpace: (cb) => cb({ context: ctx, mediaSize: { width: 800, height: 600 } }),
  };

  // Pane view 0 is the background box + CE dashed line layer
  primitive.paneViews()[0].renderer().draw(target);

  assert.equal(fillRects.length, 2);
  // Mitigated bearish zone renders first, truncated at x=320 (width 120)
  assert.equal(fillRects[0].color, FVG_COLORS.bearish);
  assert.equal(fillRects[0].x, 200);
  assert.equal(fillRects[0].w, 120);
  // Unmitigated bullish zone renders second, extending to mediaSize.width=800 (width 700)
  assert.equal(fillRects[1].color, FVG_COLORS.bullish);
  assert.equal(fillRects[1].x, 100);
  assert.equal(fillRects[1].w, 700);

  // Two CE dashed midlines matching each zone's exact horizontal extent and midpoint y
  assert.equal(ceLines.length, 2);
  assert.deepEqual(ceLines[0], { x1: 200, y1: 250.5, x2: 320, y2: 250.5, dash: [3, 3], color: FVG_COLORS.bearish });
  assert.deepEqual(ceLines[1], { x1: 100, y1: 290.5, x2: 800, y2: 290.5, dash: [5, 4], color: FVG_COLORS.bullish });

  // Detaching requests a repaint to immediately clear the canvas
  primitive.detached();
  assert.equal(updateRequests, 2);
});

test("real market fixture yields valid CE midpoints and chronologically valid mitigation times", () => {
  const fixture = JSON.parse(
    fs.readFileSync(new URL("./fixtures/gbp-usd-h4-202107.json", import.meta.url), "utf8")
  );
  const candles = fixture.candles;
  const visibleStart = Math.max(0, candles.length - 150);
  const zones = detectVisibleFairValueGaps(candles, visibleStart, candles.length);

  assert.ok(zones.length > 0, "expected real fixture slice to produce FVGs");
  for (const zone of zones) {
    assert.ok(zone.upper > zone.lower);
    assert.ok(zone.ce > zone.lower && zone.ce < zone.upper);
    assert.ok(zone.startTime < zone.impulseTime && zone.impulseTime < zone.confirmTime);
    if (zone.mitigated) {
      assert.ok(zone.mitigatedTime > zone.confirmTime);
    } else {
      assert.equal(zone.mitigatedTime, null);
    }
  }
});

test("individually frozen H1 FVG survives switch to m15, ignores constituent formation bars, and dynamically truncates on subsequent m15 fill", () => {
  const h1 = (hour, open, high, low, close) =>
    bar(hour * 3600, open, high, low, close);
  // Two H1 bullish FVGs: user cherry-picks ONLY the second one [2640, 2648] to freeze!
  const h1Candles = [
    h1(5, 2610, 2615, 2609, 2614),
    h1(6, 2614, 2628, 2613, 2626),
    h1(7, 2626, 2630, 2622, 2628), // first FVG [2615, 2622] (NOT frozen by user)
    h1(8, 2628, 2636, 2627, 2635),
    h1(9, 2635, 2640, 2634, 2639),
    h1(10, 2639, 2652, 2638, 2650),
    h1(11, 2650, 2654, 2648, 2652), // second FVG [2640, 2648], CE = 2644 (selected & frozen)
    h1(12, 2652, 2655, 2649, 2653),
  ];

  const h1Zones = detectVisibleFairValueGapList(h1Candles);
  function detectVisibleFairValueGapList(bars) {
    return detectVisibleFairValueGaps(bars, 0, bars.length, {
      minGapAtrRatio: 0,
    });
  }
  assert.ok(h1Zones.length > 1, "expected multiple H1 FVGs before cherry-picking");
  const targetZone = h1Zones.find(
    (zone) => zone.lower === 2640 && zone.upper === 2648
  );
  assert.ok(targetZone, "expected target H1 FVG [2640, 2648]");

  const selectedRecord = createFrozenFairValueGapRecord(
    targetZone,
    "H1",
    3600,
    h1Candles,
    h1Candles.length
  );
  assert.equal(selectedRecord.sourceTimeframe, "H1");
  assert.equal(selectedRecord.confirmEndTime, 12 * 3600);
  assert.equal(summarizeFrozenFairValueGaps([selectedRecord]), "H1·1");

  // Multi-timeframe summary supports cherry-picking across H4 + H1
  const h4Record = { ...selectedRecord, id: "fvg_bullish_1_2", sourceTimeframe: "H4" };
  assert.equal(
    summarizeFrozenFairValueGaps([h4Record, selectedRecord, selectedRecord]),
    "H4·1 H1·2"
  );

  // Switch to m15: constituent bars inside 10:00..11:45 dipped to 2638 (<= 2640) while forming C2!
  // They must NOT falsely mitigate the H1 FVG.
  const m15 = (hour, minute, open, high, low, close) =>
    bar(hour * 3600 + minute * 60, open, high, low, close);
  const m15Candles = [
    m15(10, 0, 2639, 2642, 2638, 2641),  // inside C2 (low 2638 <= 2640, before confirmEndTime 12:00)
    m15(10, 15, 2641, 2652, 2641, 2650),
    m15(11, 45, 2651, 2654, 2648, 2652), // last constituent bar of C3
    m15(12, 0, 2652, 2653, 2644, 2647),  // dips to CE (2644) -> partial touch, still open!
    m15(12, 15, 2647, 2650, 2640.5, 2649), // dips near lower (2640.5) -> still open!
    m15(12, 30, 2649, 2649, 2639.8, 2642), // fully penetrates lower=2640 at 12:30!
    m15(12, 45, 2642, 2645, 2635, 2637), // later deeper bar must not overwrite 12:30
  ];

  // Only the 1 cherry-picked H1 FVG renders on m15 (not the unselected first H1 FVG!)
  const openOnM15 = evaluateFrozenFairValueGaps([selectedRecord], m15Candles, 5);
  assert.equal(openOnM15.length, 1);
  assert.equal(openOnM15[0].frozen, true);
  assert.equal(openOnM15[0].sourceTimeframe, "H1");
  assert.equal(openOnM15[0].mitigated, false);
  assert.equal(openOnM15[0].mitigatedTime, null);

  // Once 12:30 is revealed: dynamically truncates at 12:30 m15 bar
  const filledOnM15 = evaluateFrozenFairValueGaps([selectedRecord], m15Candles, m15Candles.length);
  assert.equal(filledOnM15[0].mitigated, true);
  assert.equal(filledOnM15[0].mitigatedTime, 12 * 3600 + 30 * 60);
});

test("mergeFairValueGapLayers deduplicates on source timeframe and overlays both layers on finer timeframe", () => {
  const baseZone = {
    id: "fvg_bullish_100_300",
    direction: "bullish",
    startTime: 100,
    impulseTime: 200,
    confirmTime: 300,
    mitigatedTime: null,
    lower: 2640,
    upper: 2648,
    ce: 2644,
    mitigated: false,
    atrRatio: 1.5,
  };
  const frozenH1 = [{ ...baseZone, frozen: true, sourceTimeframe: "H1" }];
  const liveH1 = [baseZone, { ...baseZone, id: "fvg_bearish_500_700", direction: "bearish" }];
  const liveM15 = [{ ...baseZone, id: "fvg_bullish_315_345", lower: 2642, upper: 2645, ce: 2643.5 }];

  // Viewing H1: duplicate ID is removed so the frozen zone is not painted twice
  const onH1 = mergeFairValueGapLayers(frozenH1, liveH1, "H1");
  assert.equal(onH1.length, 2);
  assert.equal(onH1[0].frozen, true);
  assert.equal(onH1[1].id, "fvg_bearish_500_700");

  // Viewing m15: both frozen H1 zone and live m15 zone render simultaneously
  const onM15 = mergeFairValueGapLayers(frozenH1, liveM15, "m15");
  assert.equal(onM15.length, 2);
  assert.equal(onM15[0].sourceTimeframe, "H1");
  assert.equal(onM15[1].id, "fvg_bullish_315_345");
  assert.equal(Boolean(onM15[1].frozen), false);
});

test("primitive projects cross-timeframe timestamps via windowCandles and renders frozen timeframe badges", () => {
  const frozenZone = {
    id: "fvg_bullish_915_945",
    direction: "bullish",
    startTime: 9 * 3600 + 15 * 60, // 09:15 (between H1 bars 09:00 and 10:00)
    impulseTime: 9 * 3600 + 30 * 60,
    confirmTime: 9 * 3600 + 45 * 60,
    mitigatedTime: null,
    lower: 2640,
    upper: 2650,
    ce: 2645,
    mitigated: false,
    atrRatio: 1.4,
    frozen: true,
    sourceTimeframe: "m15",
  };
  const h1WindowBars = [{ time: 9 * 3600 }, { time: 10 * 3600 }, { time: 11 * 3600 }];
  const xByTime = { [9 * 3600]: 140, [10 * 3600]: 220, [11 * 3600]: 300 };

  const primitive = new FairValueGapsPrimitive();
  primitive.attached({
    chart: {
      timeScale: () => ({
        timeToCoordinate: (t) => xByTime[t] ?? null,
        getVisibleRange: () => ({ from: 9 * 3600, to: 11 * 3600 }),
      }),
    },
    series: { priceToCoordinate: (p) => (2700 - p) * 4 },
    requestUpdate() {},
  });
  primitive.setZones([frozenZone], h1WindowBars);

  const rects = [];
  const texts = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    save() {},
    restore() {},
    setLineDash() {},
    fillRect(x, y, w, h) { rects.push({ x, y, w, h }); },
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    measureText(text) { return { width: text.length * 6 }; },
    fillText(text) { texts.push(text); },
  };
  const target = {
    useMediaCoordinateSpace: (cb) => cb({ context: ctx, mediaSize: { width: 800, height: 600 } }),
  };

  primitive.paneViews()[0].renderer().draw(target);
  assert.equal(rects.length, 1);
  // 09:15 snapped cleanly to 09:00 H1 bar at x=140 and extended to right edge 800
  assert.equal(rects[0].x, 140);
  assert.equal(rects[0].w, 660);

  primitive.paneViews()[1].renderer().draw(target);
  assert.ok(texts.includes("❄ m15 FVG ↑"));
  assert.ok(texts.includes("m15 CE"));
});

test("primitive hitTest prefers inner LTF FVG over outer HTF FVG and draws corner anchors when selected", () => {
  const outerH1 = {
    id: "fvg_bullish_h1_outer",
    direction: "bullish",
    startTime: 10,
    impulseTime: 11,
    confirmTime: 12,
    mitigatedTime: null,
    lower: 2630,
    upper: 2660,
    ce: 2645,
    mitigated: false,
    atrRatio: 2.0,
    frozen: true,
    sourceTimeframe: "H1",
  };
  const innerM15 = {
    id: "fvg_bullish_m15_inner",
    direction: "bullish",
    startTime: 20,
    impulseTime: 21,
    confirmTime: 22,
    mitigatedTime: null,
    lower: 2640,
    upper: 2648,
    ce: 2644,
    mitigated: false,
    atrRatio: 1.1,
  };

  let updateCalls = 0;
  const xByTime = { 10: 100, 20: 300 };
  const primitive = new FairValueGapsPrimitive([outerH1, innerM15]);
  primitive.attached({
    chart: {
      timeScale: () => ({
        timeToCoordinate: (t) => xByTime[t] ?? null,
        getVisibleRange: () => ({ from: 1, to: 50 }),
        width: () => 800,
      }),
    },
    // y(2660)=160, y(2630)=280 -> outer box [100..800] x [160..280]
    // y(2648)=208, y(2640)=240 -> inner box [300..800] x [208..240]
    series: { priceToCoordinate: (p) => (2700 - p) * 4 },
    requestUpdate() { updateCalls += 1; },
  });

  // Clicking inside the smaller inner m15 box selects innerM15, not outerH1
  assert.equal(primitive.findZoneAtPoint(400, 220, { width: 800, height: 600 })?.id, "fvg_bullish_m15_inner");
  // Clicking in the outer H1 box outside innerM15 selects outerH1
  assert.equal(primitive.findZoneAtPoint(180, 180, { width: 800, height: 600 })?.id, "fvg_bullish_h1_outer");
  // Clicking empty space returns null
  assert.equal(primitive.findZoneAtPoint(50, 50, { width: 800, height: 600 }), null);

  // Selecting outerH1 triggers repaint and draws 4 corner anchor squares
  const beforeSelect = updateCalls;
  primitive.setSelectedZoneId("fvg_bullish_h1_outer");
  assert.equal(updateCalls, beforeSelect + 1);

  const anchorSquares = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    save() {},
    restore() {},
    setLineDash() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    rect(x, y, w, h) { anchorSquares.push({ x, y, w, h }); },
    fill() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    measureText(text) { return { width: text.length * 6 }; },
    fillText() {},
  };
  primitive.paneViews()[1].renderer().draw({
    useMediaCoordinateSpace: (cb) => cb({ context: ctx, mediaSize: { width: 800, height: 600 } }),
  });
  assert.equal(anchorSquares.length, 4);
});
