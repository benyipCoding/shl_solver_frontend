"use client";

import { useState } from "react";
import {
  Check,
  RotateCcw,
  StepForward,
  Sparkles,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import styles from "./atelier.module.css";

export type AtelierModuleId = "market" | "shl" | "excel" | "doctor" | "ff14" | "karat";

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  label: string;
}

const MARKET_CANDLES: Candle[] = [
  { open: 2618, high: 2627, low: 2612, close: 2624, label: "08:00" },
  { open: 2624, high: 2631, low: 2619, close: 2621, label: "12:00" },
  { open: 2621, high: 2636, low: 2618, close: 2634, label: "16:00" },
  { open: 2634, high: 2642, low: 2628, close: 2630, label: "20:00" },
  { open: 2630, high: 2648, low: 2629, close: 2645, label: "00:00" },
  { open: 2645, high: 2652, low: 2639, close: 2641, label: "04:00" },
  { open: 2641, high: 2659, low: 2640, close: 2656, label: "08:00" },
  { open: 2656, high: 2663, low: 2649, close: 2651, label: "12:00" },
  { open: 2651, high: 2671, low: 2650, close: 2668, label: "16:00" },
  { open: 2668, high: 2678, low: 2661, close: 2675, label: "20:00" },
  { open: 2675, high: 2684, low: 2667, close: 2671, label: "00:00" },
  { open: 2671, high: 2692, low: 2669, close: 2688, label: "04:00" },
];

function MarketSandbox({ onInteract }: { onInteract: () => void }) {
  const [visibleCount, setVisibleCount] = useState(8);
  const [side, setSide] = useState<"long" | "short">("long");
  const entryPrice = MARKET_CANDLES[5].close;
  const shown = MARKET_CANDLES.slice(0, visibleCount);
  const latest = shown[shown.length - 1];
  const rawDiff = latest.close - entryPrice;
  const signedDiff = side === "long" ? rawDiff : -rawDiff;
  const pct = ((signedDiff / entryPrice) * 100).toFixed(2);
  const isGain = signedDiff >= 0;

  const minPrice = 2608;
  const maxPrice = 2698;
  const toY = (price: number) =>
    134 - ((price - minPrice) / (maxPrice - minPrice)) * 116;

  return (
    <div className={styles.sandboxInner}>
      <div className={styles.sandboxStatusBar}>
        <div className={styles.sandboxTicker}>
          <span className={styles.monoBadge}>XAU/USD</span>
          <span className={styles.monoMuted}>H4 逐K回放</span>
        </div>
        <div
          className={styles.pnlReadout}
          data-positive={isGain}
          aria-live="polite"
        >
          {isGain ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
          <span>
            {latest.close.toFixed(1)} ({isGain ? "+" : ""}
            {pct}%)
          </span>
        </div>
      </div>

      <div className={styles.chartFrame}>
        <svg
          viewBox="0 0 360 150"
          className={styles.marketSvg}
          role="img"
          aria-label="XAU/USD 交互式 K 线回放示意图"
        >
          {[32, 66, 100, 134].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="360"
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeDasharray="2 4"
            />
          ))}
          {/* Support trendline */}
          <line
            x1="20"
            y1={toY(2614)}
            x2="340"
            y2={toY(2668)}
            stroke="#0f766e"
            strokeWidth="1.2"
            strokeDasharray="4 3"
            strokeOpacity="0.7"
          />
          {/* Entry horizontal reference */}
          <line
            x1="0"
            y1={toY(entryPrice)}
            x2="360"
            y2={toY(entryPrice)}
            stroke="#d64927"
            strokeWidth="1"
            strokeDasharray="2 2"
            strokeOpacity="0.55"
          />
          {shown.map((candle, i) => {
            const x = 22 + i * 28;
            const bull = candle.close >= candle.open;
            const bodyTop = toY(Math.max(candle.open, candle.close));
            const bodyBottom = toY(Math.min(candle.open, candle.close));
            const bodyHeight = Math.max(bodyBottom - bodyTop, 3);
            const color = bull ? "#0f766e" : "#d64927";
            return (
              <g key={i}>
                <line
                  x1={x}
                  y1={toY(candle.high)}
                  x2={x}
                  y2={toY(candle.low)}
                  stroke={color}
                  strokeWidth="1.4"
                />
                <rect
                  x={x - 6}
                  y={bodyTop}
                  width="12"
                  height={bodyHeight}
                  rx="1.5"
                  fill={bull ? color : "#fbf8f2"}
                  stroke={color}
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className={styles.sandboxControls}>
        <div className={styles.segmentGroup} role="group" aria-label="模拟方向">
          <button
            type="button"
            className={side === "long" ? styles.segmentActive : ""}
            onClick={() => {
              onInteract();
              setSide("long");
            }}
          >
            做多模拟
          </button>
          <button
            type="button"
            className={side === "short" ? styles.segmentActive : ""}
            onClick={() => {
              onInteract();
              setSide("short");
            }}
          >
            做空模拟
          </button>
        </div>

        <div className={styles.controlCluster}>
          <button
            type="button"
            className={styles.stepButton}
            disabled={visibleCount >= MARKET_CANDLES.length}
            onClick={() => {
              onInteract();
              setVisibleCount((c) => Math.min(c + 1, MARKET_CANDLES.length));
            }}
          >
            <StepForward size={13} />
            推进 +1K ({visibleCount}/{MARKET_CANDLES.length})
          </button>
          <button
            type="button"
            className={styles.iconActionBtn}
            aria-label="重置 K 线回放"
            onClick={() => {
              onInteract();
              setVisibleCount(6);
            }}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

type ShlChoice = "A" | "B" | "C";

function ShlCellGlyph({
  rotation,
  dots,
  accent,
}: {
  rotation: number;
  dots: number;
  accent?: boolean;
}) {
  return (
    <svg viewBox="0 0 36 36" className={styles.shlGlyph} aria-hidden="true">
      <g transform={`rotate(${rotation} 18 18)`}>
        <path
          d="M18 6 L29 27 L7 27 Z"
          fill={accent ? "#d64927" : "none"}
          fillOpacity={accent ? 0.16 : 0}
          stroke={accent ? "#d64927" : "#171513"}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <line
          x1="18"
          y1="6"
          x2="18"
          y2="14"
          stroke={accent ? "#d64927" : "#171513"}
          strokeWidth="1.7"
        />
      </g>
      {Array.from({ length: dots }, (_, i) => (
        <circle
          key={i}
          cx={18 + (i - (dots - 1) / 2) * 6.5}
          cy="32"
          r="1.9"
          fill={accent ? "#d64927" : "#5b21b6"}
        />
      ))}
    </svg>
  );
}

function ShlSandbox({ onInteract }: { onInteract: () => void }) {
  const [choice, setChoice] = useState<ShlChoice | null>(null);
  const solved = choice === "B";

  const matrix = [
    { rot: 0, dots: 1 },
    { rot: 90, dots: 2 },
    { rot: 180, dots: 3 },
    { rot: 90, dots: 1 },
    { rot: 180, dots: 2 },
    { rot: 270, dots: 3 },
    { rot: 180, dots: 1 },
    { rot: 270, dots: 2 },
  ];

  const options: { key: ShlChoice; rot: number; dots: number }[] = [
    { key: "A", rot: 90, dots: 3 },
    { key: "B", rot: 0, dots: 3 },
    { key: "C", rot: 0, dots: 2 },
  ];

  return (
    <div className={styles.sandboxInner}>
      <div className={styles.sandboxStatusBar}>
        <div className={styles.sandboxTicker}>
          <span className={styles.monoBadge}>MATRIX 3×3</span>
          <span className={styles.monoMuted}>规律推理试玩</span>
        </div>
        <span className={styles.monoMuted}>
          {choice === null
            ? "点选右下角缺失项"
            : solved
              ? "规律命中 ✓"
              : "再观察旋转角度"}
        </span>
      </div>

      <div className={styles.shlLayout}>
        <div className={styles.shlMatrix} aria-label="逻辑推理矩阵">
          {matrix.map((cell, i) => (
            <div key={i} className={styles.shlCell}>
              <ShlCellGlyph rotation={cell.rot} dots={cell.dots} />
            </div>
          ))}
          <div
            className={`${styles.shlCell} ${styles.shlTargetCell}`}
            data-solved={solved}
          >
            {solved ? (
              <ShlCellGlyph rotation={0} dots={3} accent />
            ) : (
              <span className={styles.shlQuestion}>?</span>
            )}
          </div>
        </div>

        <div className={styles.shlOptionsCol}>
          <p className={styles.shlHintLabel}>选择补全图形</p>
          <div className={styles.shlChoices}>
            {options.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={styles.shlOptionBtn}
                data-selected={choice === opt.key}
                data-correct={choice === opt.key && opt.key === "B"}
                onClick={() => {
                  onInteract();
                  setChoice(opt.key);
                }}
              >
                <span className={styles.shlOptionKey}>{opt.key}</span>
                <ShlCellGlyph rotation={opt.rot} dots={opt.dots} />
              </button>
            ))}
          </div>
          <div className={styles.shlTrace} aria-live="polite">
            <Sparkles size={13} />
            <span>
              {solved
                ? "推理链：同行顺时针 +90°，底部点数依次 1→2→3，故缺项为 0° + 3点。"
                : choice
                  ? "提示：横向每格顺时针转 90°（180°→270°→0°），且点数递增至 3。"
                  : "观察每行图形的旋转步长与圆点数量变化。"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

type ExcelMode = "raw" | "sort" | "highlight" | "avg";

const EXCEL_ROWS = [
  { region: "华东区", rev: 184, growth: 24.6, orders: 612 },
  { region: "华南区", rev: 142, growth: 11.2, orders: 498 },
  { region: "华北区", rev: 218, growth: 31.4, orders: 705 },
  { region: "西南区", rev: 96, growth: 6.8, orders: 340 },
];

function ExcelSandbox({ onInteract }: { onInteract: () => void }) {
  const [mode, setMode] = useState<ExcelMode>("highlight");

  const rows =
    mode === "sort"
      ? [...EXCEL_ROWS].sort((a, b) => b.rev - a.rev)
      : EXCEL_ROWS;

  const formulaMap: Record<ExcelMode, string> = {
    raw: "RAW_TABLE(A1:D5)",
    sort: "=SORT(A2:D5, 2, -1) // 按营收降序",
    highlight: "=FILTER(A2:D5, C2:C5 > 20%) // 高增长标亮",
    avg: "=ROUND(B2:B5*10000/D2:D5, 0) // 自动算客单",
  };

  return (
    <div className={styles.sandboxInner}>
      <div className={styles.sandboxStatusBar}>
        <div className={styles.sandboxTicker}>
          <span className={styles.monoBadge}>fx</span>
          <span className={styles.excelFormula}>{formulaMap[mode]}</span>
        </div>
      </div>

      <div className={styles.excelTableWrap}>
        <table className={styles.excelTable}>
          <thead>
            <tr>
              <th>区域</th>
              <th>营收(万)</th>
              <th>环比</th>
              <th>{mode === "avg" ? "客单价(¥)" : "订单数"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const hot = mode === "highlight" && row.growth > 20;
              const avgTicket = Math.round((row.rev * 10000) / row.orders);
              return (
                <tr key={row.region} data-hot={hot}>
                  <td>{row.region}</td>
                  <td className={styles.monoCell}>¥{row.rev}</td>
                  <td
                    className={styles.monoCell}
                    data-accent={hot ? "true" : undefined}
                  >
                    +{row.growth}%
                  </td>
                  <td className={styles.monoCell}>
                    {mode === "avg" ? `¥${avgTicket}` : row.orders}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={styles.sandboxControls}>
        <div className={styles.pillRow} role="group" aria-label="自然语言表格指令">
          {(
            [
              ["highlight", "高亮高增长"],
              ["sort", "按营收降序"],
              ["avg", "算平均客单"],
            ] as [ExcelMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={mode === key ? styles.pillBtnActive : styles.pillBtn}
              onClick={() => {
                onInteract();
                setMode(key);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const BIOMARKERS = [
  {
    code: "HGB",
    name: "血红蛋白",
    value: "146 g/L",
    range: "120–160",
    pos: 62,
    status: "normal" as const,
    plain: "携氧能力良好，处于理想参考区间内。",
  },
  {
    code: "WBC",
    name: "白细胞计数",
    value: "6.4 ×10⁹/L",
    range: "3.5–9.5",
    pos: 48,
    status: "normal" as const,
    plain: "免疫细胞水平平稳，未见明显感染提示。",
  },
  {
    code: "ALT",
    name: "谷丙转氨酶",
    value: "54 U/L",
    range: "9–50",
    pos: 86,
    status: "high" as const,
    plain: "略高于上限，常见于近期熬夜、饮酒或轻度疲劳，建议复查并注意作息。",
  },
];

function DoctorSandbox({ onInteract }: { onInteract: () => void }) {
  const [plainMode, setPlainMode] = useState(true);

  return (
    <div className={styles.sandboxInner}>
      <div className={styles.sandboxStatusBar}>
        <div className={styles.sandboxTicker}>
          <span className={styles.monoBadge}>LAB REPORT</span>
          <span className={styles.monoMuted}>体检指标对照</span>
        </div>
        <div className={styles.segmentGroup} role="group" aria-label="解读视角">
          <button
            type="button"
            className={plainMode ? styles.segmentActive : ""}
            onClick={() => {
              onInteract();
              setPlainMode(true);
            }}
          >
            通俗解读
          </button>
          <button
            type="button"
            className={!plainMode ? styles.segmentActive : ""}
            onClick={() => {
              onInteract();
              setPlainMode(false);
            }}
          >
            参考区间
          </button>
        </div>
      </div>

      <div className={styles.bioList}>
        {BIOMARKERS.map((item) => (
          <div
            key={item.code}
            className={styles.bioRow}
            data-status={item.status}
          >
            <div className={styles.bioHeader}>
              <div>
                <strong>{item.name}</strong>
                <span className={styles.bioCode}>{item.code}</span>
              </div>
              <span className={styles.bioValue}>
                {item.value}
                {item.status === "high" && <em>↑ 偏高</em>}
              </span>
            </div>
            {plainMode ? (
              <p className={styles.bioPlain}>{item.plain}</p>
            ) : (
              <div className={styles.rangeTrack}>
                <div className={styles.rangeBand} />
                <span
                  className={styles.rangePin}
                  style={{ left: `${item.pos}%` }}
                />
                <span className={styles.rangeLabel}>参考 {item.range}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const FF14_PARTY = [
  { job: "蝰蛇剑士", role: "近战", rdps: 29480, parse: 99, align: 96, color: "#b45309" },
  { job: "绘灵法师", role: "法系", rdps: 28910, parse: 96, align: 94, color: "#5b21b6" },
  { job: "绝枪战士", role: "防护", rdps: 18640, parse: 91, align: 89, color: "#1d4ed8" },
  { job: "贤者", role: "治疗", rdps: 12190, parse: 94, align: 92, color: "#0f766e" },
];

function Ff14Sandbox({ onInteract }: { onInteract: () => void }) {
  const [view, setView] = useState<"rdps" | "burst">("rdps");

  return (
    <div className={styles.sandboxInner}>
      <div className={styles.sandboxStatusBar}>
        <div className={styles.sandboxTicker}>
          <span className={styles.monoBadge}>FF LOGS</span>
          <span className={styles.monoMuted}>高难零式 · 08:42 击杀</span>
        </div>
        <div className={styles.segmentGroup} role="group" aria-label="战斗视角">
          <button
            type="button"
            className={view === "rdps" ? styles.segmentActive : ""}
            onClick={() => {
              onInteract();
              setView("rdps");
            }}
          >
            rDPS 榜
          </button>
          <button
            type="button"
            className={view === "burst" ? styles.segmentActive : ""}
            onClick={() => {
              onInteract();
              setView("burst");
            }}
          >
            120s 爆发
          </button>
        </div>
      </div>

      <div className={styles.raidList}>
        {FF14_PARTY.map((member) => {
          const width =
            view === "rdps"
              ? `${Math.round((member.rdps / 31000) * 100)}%`
              : `${member.align}%`;
          return (
            <div key={member.job} className={styles.raidRow}>
              <div className={styles.raidMeta}>
                <span className={styles.parseNum} style={{ color: member.color }}>
                  {member.parse}
                </span>
                <span className={styles.raidJob}>{member.job}</span>
                <span className={styles.raidRole}>{member.role}</span>
                <span className={styles.raidStat}>
                  {view === "rdps"
                    ? `${member.rdps.toLocaleString()} rDPS`
                    : `${member.align}% 对齐率`}
                </span>
              </div>
              <div className={styles.raidBarTrack}>
                <div
                  className={styles.raidBarFill}
                  style={{ width, background: member.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.raidFoot}>
        <Check size={13} />
        <span>
          {view === "rdps"
            ? "团辅覆盖率 97.4%，整体输出高于同层 94% 队伍。"
            : "02:00 / 04:00 / 06:00 团辅窗口同步误差 < 1.2s。"}
        </span>
      </div>
    </div>
  );
}

function KaratSandbox({ onInteract }: { onInteract: () => void }) {
  const [step, setStep] = useState<"discussion" | "coding" | "report">("discussion");
  return (
    <div className={styles.sandboxInner}>
      <div className={styles.sandboxStatusBar}>
        <div className={styles.sandboxTicker}>
          <span className={styles.monoBadge}>KARAT STUDIO</span>
          <span className={styles.monoMuted}>60:00 全英文技术面</span>
        </div>
        <span className={styles.monoBadge}>Invite to Next Round</span>
      </div>
      <div className="flex gap-2 my-3">
        {(["discussion", "coding", "report"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setStep(tab);
              onInteract();
            }}
            className="px-2.5 py-1 rounded text-xs font-medium border border-current/20"
            style={{ opacity: step === tab ? 1 : 0.55 }}
          >
            {tab === "discussion"
              ? "1. 英文问答"
              : tab === "coding"
                ? "2. 递进编码"
                : "3. 评级复盘"}
          </button>
        ))}
      </div>
      <div className="text-xs leading-relaxed opacity-85 space-y-1.5">
        {step === "discussion" && (
          <p>
            IE (EN): &quot;If an employee badge is revoked, how would you invalidate Redis permission caches immediately?&quot;
          </p>
        )}
        {step === "coding" && (
          <p>
            Part 1 → Part 2 → Part 3 progressive specs unlocked sequentially with live Python/JS/TS execution &amp; Big-O probe.
          </p>
        )}
        {step === "report" && (
          <p>
            输出 Karat 四档评级、隐藏测试用例得分、地道工程英语升级建议及 Redo 进步对比。
          </p>
        )}
      </div>
    </div>
  );
}

export default function AtelierSandbox({
  moduleId,
  onInteract,
}: {
  moduleId: AtelierModuleId;
  onInteract: () => void;
}) {
  if (moduleId === "market") return <MarketSandbox onInteract={onInteract} />;
  if (moduleId === "shl") return <ShlSandbox onInteract={onInteract} />;
  if (moduleId === "excel") return <ExcelSandbox onInteract={onInteract} />;
  if (moduleId === "doctor") return <DoctorSandbox onInteract={onInteract} />;
  if (moduleId === "karat") return <KaratSandbox onInteract={onInteract} />;
  return <Ff14Sandbox onInteract={onInteract} />;
}
