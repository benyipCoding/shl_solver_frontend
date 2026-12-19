"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  LayoutGrid,
  List,
  Pause,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import UserHeaderActions from "@/components/common/UserHeaderActions";
import { HOME_MODULES } from "./modules";
import AtelierSandbox, { type AtelierModuleId } from "./AtelierSandbox";
import styles from "./atelier.module.css";

const MINERAL_ACCENTS: Record<AtelierModuleId, string> = {
  market: "#0f766e",
  shl: "#5b21b6",
  excel: "#15803d",
  doctor: "#1d4ed8",
  ff14: "#b45309",
  karat: "#047857",
};

const INTENT_KEYWORDS: Record<AtelierModuleId, string[]> = {
  market: [
    "k线",
    "行情",
    "回放",
    "交易",
    "回测",
    "黄金",
    "外汇",
    "策略",
    "复盘",
    "market",
    "xau",
  ],
  shl: [
    "shl",
    "逻辑",
    "推理",
    "矩阵",
    "笔试",
    "测评",
    "题目",
    "图形",
    "解题",
    "reasoning",
  ],
  excel: [
    "excel",
    "表格",
    "公式",
    "报表",
    "筛选",
    "汇总",
    "数据",
    "csv",
    "xlsx",
    "sheet",
  ],
  doctor: [
    "化验",
    "验单",
    "体检",
    "健康",
    "血常规",
    "指标",
    "报告",
    "医生",
    "医疗",
    "doctor",
    "alt",
  ],
  ff14: [
    "ff14",
    "logs",
    "dps",
    "战斗",
    "零式",
    "副本",
    "团辅",
    "爆发",
    "输出",
    "游戏",
    "职业",
  ],
  karat: [
    "karat",
    "面试",
    "口语",
    "英文",
    "模拟",
    "编码",
    "算法",
    "前端",
    "后端",
    "interview",
  ],
};

const QUICK_INTENTS: { label: string; moduleId: AtelierModuleId }[] = [
  { label: "复盘黄金 K 线", moduleId: "market" },
  { label: "解一道 SHL 图形题", moduleId: "shl" },
  { label: "对话整理 Excel 表", moduleId: "excel" },
  { label: "读懂体检化验单", moduleId: "doctor" },
  { label: "分析 FF14 战斗日志", moduleId: "ff14" },
  { label: "模拟全英文 Karat 技术面", moduleId: "karat" },
];

const CATEGORIES = ["全部工具", "数据分析", "智能辅助", "游戏娱乐"] as const;

const SCENARIOS = [
  {
    code: "SCENARIO 01 · 量化与数据",
    title: "盘前行情演练与表格洞察",
    description:
      "先在真实 K 线上推演支撑位与进出场节奏，再用自然语言整理交易日志与财务表格，形成数据闭环。",
    links: [
      { label: "Market Master", href: "/market-master" },
      { label: "Excel 数据助手", href: "/excel_workbench" },
    ],
  },
  {
    code: "SCENARIO 02 · 思维与推理",
    title: "复杂题型与测评冲刺",
    description:
      "面对高密度图形规律、数字推理或逻辑矩阵，把直觉拆解为可验证的推理步骤，快速建立稳定手感。",
    links: [
      { label: "SHL 逻辑解题", href: "/shl_solver" },
      { label: "Karat 模拟面试", href: "/karat" },
    ],
  },
  {
    code: "SCENARIO 03 · 生活与热爱",
    title: "健康解读与高难团队复盘",
    description:
      "无论是一纸看不懂的体检化验单，还是零式副本里的 120 秒爆发轴，AI 都能把专业数据翻译成清晰行动。",
    links: [
      { label: "智能验单助手", href: "/ai_doctor" },
      { label: "FF14 战斗分析器", href: "/ff14" },
    ],
  },
] as const;

function DraftArtwork({ id }: { id: AtelierModuleId }) {
  if (id === "market") {
    return (
      <svg viewBox="0 0 220 120" fill="none" aria-hidden="true">
        {[24, 56, 88].map((y) => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="220"
            y2={y}
            stroke="currentColor"
            strokeDasharray="3 5"
            strokeOpacity="0.45"
          />
        ))}
        {Array.from({ length: 14 }, (_, i) => {
          const y = 82 - i * 3.2 + Math.sin(i * 1.2) * 10;
          return (
            <g key={i}>
              <line
                x1={14 + i * 15}
                y1={y - 12}
                x2={14 + i * 15}
                y2={y + 22}
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <rect
                x={10 + i * 15}
                y={y}
                width="8"
                height={i % 3 === 0 ? 12 : 8}
                rx="1"
                fill={i % 3 === 0 ? "none" : "currentColor"}
                stroke="currentColor"
                strokeWidth="1.2"
              />
            </g>
          );
        })}
      </svg>
    );
  }
  if (id === "shl") {
    return (
      <svg viewBox="0 0 110 90" fill="none" aria-hidden="true">
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <rect
              key={`${r}-${c}`}
              x={14 + c * 28}
              y={8 + r * 26}
              width="22"
              height="20"
              rx="3"
              stroke="currentColor"
              strokeWidth="1.3"
              fill={r === c ? "currentColor" : "none"}
              fillOpacity={r === c ? 0.25 : 0}
              strokeDasharray={r === 2 && c === 2 ? "3 2" : undefined}
            />
          ))
        )}
      </svg>
    );
  }
  if (id === "excel") {
    return (
      <svg viewBox="0 0 110 90" fill="none" aria-hidden="true">
        <rect
          x="10"
          y="10"
          width="90"
          height="70"
          rx="5"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <line x1="10" y1="28" x2="100" y2="28" stroke="currentColor" strokeWidth="1.2" />
        <line x1="10" y1="46" x2="100" y2="46" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" />
        <line x1="10" y1="64" x2="100" y2="64" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" />
        <line x1="42" y1="10" x2="42" y2="80" stroke="currentColor" strokeWidth="1.2" />
        <line x1="72" y1="10" x2="72" y2="80" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" />
        <rect x="44" y="30" width="26" height="14" fill="currentColor" fillOpacity="0.24" />
      </svg>
    );
  }
  if (id === "doctor") {
    return (
      <svg viewBox="0 0 120 90" fill="none" aria-hidden="true">
        <path
          d="M4 52 H32 L42 36 L52 68 L64 18 L76 74 L86 46 L94 52 H116"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="64" cy="18" r="4" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 110 90" fill="none" aria-hidden="true">
      <circle cx="55" cy="45" r="32" stroke="currentColor" strokeWidth="1.2" strokeDasharray="4 4" />
      <circle cx="55" cy="45" r="18" stroke="currentColor" strokeWidth="1.4" />
      <line x1="55" y1="6" x2="55" y2="84" stroke="currentColor" strokeWidth="1.1" />
      <line x1="16" y1="45" x2="94" y2="45" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}

export default function HomeV3() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const [motionPaused, setMotionPaused] = useState(false);
  const [intentText, setIntentText] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("全部工具");
  const [viewMode, setViewMode] = useState<"gallery" | "index">("gallery");
  const [searchQuery, setSearchQuery] = useState("");

  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Match free-text intent to the best module
  const matchedModuleIndex = useMemo(() => {
    const cleaned = intentText.trim().toLowerCase();
    if (!cleaned) return null;
    let bestIdx = 0;
    let bestScore = 0;
    HOME_MODULES.forEach((mod, index) => {
      const id = mod.id as AtelierModuleId;
      const haystack = `${mod.name} ${mod.english} ${mod.description} ${mod.short} ${mod.tags.join(" ")}`.toLowerCase();
      let score = 0;
      if (haystack.includes(cleaned)) score += 6;
      for (const kw of INTENT_KEYWORDS[id]) {
        if (cleaned.includes(kw) || kw.includes(cleaned)) score += 4;
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = index;
      }
    });
    return bestScore > 0 ? bestIdx : null;
  }, [intentText]);

  const effectiveIndex = matchedModuleIndex ?? activeIndex;
  const displayedModule = HOME_MODULES[effectiveIndex];
  const displayedId = displayedModule.id as AtelierModuleId;
  const displayedAccent = MINERAL_ACCENTS[displayedId];

  // Auto-cycle workbench gently until user interacts or pauses
  useEffect(() => {
    if (!autoCycle || motionPaused || matchedModuleIndex !== null) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HOME_MODULES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [autoCycle, motionPaused, matchedModuleIndex]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialogRef.current?.open) {
          dialogRef.current.close();
        } else {
          setSearchQuery("");
          dialogRef.current?.showModal();
          searchInputRef.current?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredModules = HOME_MODULES.filter(
    (mod) => category === "全部工具" || mod.category === category
  );

  const searchResults = HOME_MODULES.filter((mod) => {
    const id = mod.id as AtelierModuleId;
    const text = `${mod.name} ${mod.english} ${mod.description} ${mod.short} ${mod.tags.join(" ")} ${INTENT_KEYWORDS[id].join(" ")}`.toLowerCase();
    return text.includes(searchQuery.trim().toLowerCase());
  });

  const openSearch = () => {
    setSearchQuery("");
    dialogRef.current?.showModal();
    searchInputRef.current?.focus();
  };

  const selectModuleByIndex = (index: number) => {
    setAutoCycle(false);
    setActiveIndex(index);
  };

  const handleQuickIntent = (label: string, moduleId: AtelierModuleId) => {
    setAutoCycle(false);
    setIntentText(label);
    const idx = HOME_MODULES.findIndex((m) => m.id === moduleId);
    if (idx >= 0) setActiveIndex(idx);
  };

  const handleIntentSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    router.push(displayedModule.href);
  };

  return (
    <div className={styles.atelier} data-paused={motionPaused}>
      <a className={styles.skipLink} href="#directory">
        跳转到工具图谱
      </a>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="AI Hub 首页">
            <span className={styles.brandStamp} aria-hidden="true">
              <Compass size={18} strokeWidth={1.9} />
            </span>
            <span className={styles.brandWord}>
              <strong>AI HUB</strong>
              <small>ATELIER · EDITION 03</small>
            </span>
          </Link>

          <nav className={styles.nav} aria-label="主导航">
            <a href="#sandbox">实时沙盒</a>
            <a href="#directory">工具图谱</a>
            <a href="#scenarios">应用场景</a>
          </nav>

          <div className={styles.headerActions}>
            <button
              type="button"
              onClick={openSearch}
              className={styles.searchTrigger}
              aria-label="搜索工具（Ctrl 或 Command 加 K）"
            >
              <Search size={14} />
              <span>检索工具</span>
              <kbd>⌘K</kbd>
            </button>
            <UserHeaderActions />
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {/* Editorial Hero + Interactive Instrument Workbench */}
        <section id="sandbox" className={styles.hero} aria-labelledby="atelier-hero-title">
          <div className={styles.heroLeft}>
            <div className={styles.issueStamp}>
              <span className={styles.issueDot} aria-hidden="true" />
              <span>ISSUE 03 · 灵感工坊 · LIVE WORKBENCH</span>
            </div>

            <h1 id="atelier-hero-title" className={styles.heroTitle}>
              把复杂思考
              <br />
              化作<span className={styles.heroAccent}>顺手器物</span>。
            </h1>

            <p className={styles.heroLead}>
              不必在零散脚本与繁琐窗口间切换。在这里，行情复盘、逻辑推理、表格对话、化验单解读与战斗分析被精工收录于同一张桌面——右侧即可直接试玩。
            </p>

            {/* Interactive Intent Launcher */}
            <form className={styles.intentBox} onSubmit={handleIntentSubmit}>
              <div className={styles.intentTop}>
                <span className={styles.intentTopLabel}>
                  <Sparkles size={13} />
                  你现在想处理什么？
                </span>
                <span className={styles.intentMatchPill}>
                  匹配：{displayedModule.name}
                </span>
              </div>

              <div className={styles.intentInputRow}>
                <label htmlFor="atelier-intent" className={styles.srOnly}>
                  输入你想完成的任务，自动匹配工具
                </label>
                <input
                  id="atelier-intent"
                  type="text"
                  value={intentText}
                  onChange={(e) => {
                    setAutoCycle(false);
                    setIntentText(e.target.value);
                  }}
                  placeholder="试试输入：黄金K线、SHL逻辑、Excel公式、体检报告、FF14..."
                  autoComplete="off"
                />
                <button type="submit" className={styles.intentLaunchBtn}>
                  直接进入
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className={styles.intentChips} aria-label="快捷意图示例">
                {QUICK_INTENTS.map((item) => {
                  const isActive = displayedId === item.moduleId;
                  return (
                    <button
                      key={item.moduleId}
                      type="button"
                      className={`${styles.intentChip} ${isActive ? styles.intentChipActive : ""}`}
                      onClick={() => handleQuickIntent(item.label, item.moduleId)}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </form>

            <div className={styles.heroMetrics}>
              <div className={styles.heroMetricItem}>
                <strong>05</strong>
                <span>独立精工工作台</span>
              </div>
              <div className={styles.heroMetricItem}>
                <strong>LIVE</strong>
                <span>首页即刻交互试玩</span>
              </div>
              <div className={styles.heroMetricItem}>
                <strong>⌘K</strong>
                <span>全站键盘一键直达</span>
              </div>
            </div>
          </div>

          {/* Right: Live Specimen Workbench */}
          <div className={styles.workbenchWrap}>
            <span className={`${styles.cornerMark} ${styles.cornerTL}`} aria-hidden="true">
              + FIG.{displayedModule.number}
            </span>
            <span className={`${styles.cornerMark} ${styles.cornerTR}`} aria-hidden="true">
              INTERACTIVE SPECIMEN +
            </span>

            <div
              className={styles.workbench}
              style={{ "--stage-accent": displayedAccent } as CSSProperties}
            >
              <div className={styles.workbenchTop}>
                <div className={styles.workbenchTitleGroup}>
                  <span className={styles.workbenchLed} aria-hidden="true" />
                  <span className={styles.workbenchCode}>
                    SPECIMEN {displayedModule.number} / {displayedModule.english}
                  </span>
                </div>
                <button
                  type="button"
                  className={styles.cycleToggle}
                  aria-pressed={autoCycle && !motionPaused}
                  onClick={() => {
                    setIntentText("");
                    setAutoCycle((v) => !v);
                  }}
                >
                  {autoCycle && !motionPaused ? (
                    <>
                      <Pause size={11} /> 自动巡展中
                    </>
                  ) : (
                    <>
                      <Play size={11} /> 开启巡展
                    </>
                  )}
                </button>
              </div>

              {/* 01 - 05 Module Dial */}
              <div className={styles.moduleTabs} role="tablist" aria-label="选择试玩模块">
                {HOME_MODULES.map((mod, idx) => {
                  const id = mod.id as AtelierModuleId;
                  const active = idx === effectiveIndex;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`${styles.moduleTab} ${active ? styles.moduleTabActive : ""}`}
                      style={{ "--tab-color": MINERAL_ACCENTS[id] } as CSSProperties}
                      onClick={() => {
                        setIntentText("");
                        selectModuleByIndex(idx);
                      }}
                    >
                      <span className={styles.tabNum}>{mod.number}</span>
                      <span className={styles.tabName}>{mod.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Live Interactive Demo Stage */}
              <div className={styles.workbenchStage} role="tabpanel">
                <AtelierSandbox
                  moduleId={displayedId}
                  onInteract={() => setAutoCycle(false)}
                />
              </div>

              <div className={styles.workbenchFoot}>
                <div className={styles.workbenchMeta}>
                  <h2>{displayedModule.name}</h2>
                  <p>{displayedModule.short}</p>
                </div>
                <Link
                  href={displayedModule.href}
                  prefetch={false}
                  className={styles.stageCta}
                >
                  启动工作台
                  <ArrowUpRight size={15} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Directory Section with Gallery / Index Switcher */}
        <section
          id="directory"
          className={styles.directorySection}
          aria-labelledby="directory-title"
        >
          <div className={styles.sectionHeader}>
            <div>
              <p className={styles.sectionEyebrow}>CATALOGUE · 01—05</p>
              <h2 id="directory-title">全部工具图谱</h2>
            </div>
          </div>

          <div className={styles.directoryControls}>
            <div className={styles.filterGroup} role="group" aria-label="按分类筛选工具">
              {CATEGORIES.map((cat) => {
                const count =
                  cat === "全部工具"
                    ? HOME_MODULES.length
                    : HOME_MODULES.filter((m) => m.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={category === cat}
                    onClick={() => setCategory(cat)}
                    className={`${styles.filterBtn} ${category === cat ? styles.filterBtnActive : ""}`}
                  >
                    <span>{cat}</span>
                    <span className={styles.filterCount}>0{count}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.viewSwitch} role="group" aria-label="切换目录视图">
              <button
                type="button"
                aria-pressed={viewMode === "gallery"}
                onClick={() => setViewMode("gallery")}
                className={viewMode === "gallery" ? styles.viewSwitchActive : ""}
              >
                <LayoutGrid size={13} />
                画册视图
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "index"}
                onClick={() => setViewMode("index")}
                className={viewMode === "index" ? styles.viewSwitchActive : ""}
              >
                <List size={13} />
                索引视图
              </button>
            </div>
          </div>

          {viewMode === "gallery" ? (
            <div className={styles.galleryGrid} aria-live="polite">
              {filteredModules.map((mod) => {
                const id = mod.id as AtelierModuleId;
                const ink = MINERAL_ACCENTS[id];
                const isFeatured =
                  mod.id === "market" && category === "全部工具";
                return (
                  <Link
                    key={mod.id}
                    href={mod.href}
                    prefetch={false}
                    className={`${styles.specimenCard} ${isFeatured ? styles.specimenFeatured : ""}`}
                    style={{ "--card-ink": ink } as CSSProperties}
                  >
                    <div className={styles.cardHead}>
                      <div className={styles.cardIndex}>
                        <span className={styles.cardIconBox}>
                          <mod.icon size={19} strokeWidth={1.7} />
                        </span>
                        <div>
                          <span className={styles.cardNumber}>NO.{mod.number}</span>
                          <span className={styles.cardCategory}>{mod.category}</span>
                        </div>
                      </div>
                      <ArrowUpRight size={18} className={styles.cardArrow} />
                    </div>

                    <div className={styles.cardBody}>
                      <h3>{mod.name}</h3>
                      <p>{mod.description}</p>
                    </div>

                    <div className={styles.cardTags}>
                      {mod.tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>

                    <div className={styles.cardDraftArt}>
                      <DraftArtwork id={id} />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className={styles.ledgerList} aria-live="polite">
              {filteredModules.map((mod) => {
                const id = mod.id as AtelierModuleId;
                return (
                  <Link
                    key={mod.id}
                    href={mod.href}
                    prefetch={false}
                    className={styles.ledgerRow}
                    style={{ "--row-ink": MINERAL_ACCENTS[id] } as CSSProperties}
                  >
                    <span className={styles.ledgerNum}>/{mod.number}</span>
                    <div className={styles.ledgerTitle}>
                      <span
                        className={styles.cardIconBox}
                        style={
                          {
                            "--card-ink": MINERAL_ACCENTS[id],
                          } as CSSProperties
                        }
                      >
                        <mod.icon size={18} strokeWidth={1.7} />
                      </span>
                      <div>
                        <strong>{mod.name}</strong>
                        <small>{mod.english}</small>
                      </div>
                    </div>
                    <p className={styles.ledgerDesc}>{mod.description}</p>
                    <div className={styles.ledgerTags}>
                      {mod.tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                    <ArrowUpRight size={18} className={styles.ledgerArrow} />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Scenario Strips */}
        <section
          id="scenarios"
          className={styles.scenarioSection}
          aria-labelledby="scenarios-title"
        >
          <div className={styles.sectionHeader}>
            <div>
              <p className={styles.sectionEyebrow}>WORKFLOWS · 场景索引</p>
              <h2 id="scenarios-title">从真实问题出发</h2>
            </div>
          </div>

          <div className={styles.scenarioGrid}>
            {SCENARIOS.map((item) => (
              <article key={item.code} className={styles.scenarioCard}>
                <span className={styles.scenarioStep}>{item.code}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <div className={styles.scenarioLinks}>
                  {item.links.map((link) => (
                    <Link key={link.href} href={link.href} prefetch={false}>
                      {link.label}
                      <ArrowUpRight size={13} />
                    </Link>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Footer Colophon */}
        <footer className={styles.footer}>
          <div className={styles.footerLeft}>
            <Compass size={16} />
            <span>AI HUB · ATELIER</span>
          </div>

          <div className={styles.footerLinks}>
            {HOME_MODULES.map((mod) => (
              <Link key={mod.id} href={mod.href} prefetch={false}>
                {mod.name}
              </Link>
            ))}
          </div>

          <button
            type="button"
            className={styles.motionToggle}
            aria-pressed={motionPaused}
            onClick={() => setMotionPaused((v) => !v)}
          >
            {motionPaused ? <Play size={12} /> : <Pause size={12} />}
            {motionPaused ? "恢复巡展动效" : "暂停巡展动效"}
          </button>
        </footer>
      </main>

      {/* Command Palette Dialog */}
      <dialog
        ref={dialogRef}
        className={styles.commandDialog}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const links = Array.from(
            dialogRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []
          );
          if (links.length === 0) return;
          const current = links.indexOf(
            document.activeElement as HTMLAnchorElement
          );
          const next =
            current < 0
              ? event.key === "ArrowDown"
                ? 0
                : links.length - 1
              : (current + (event.key === "ArrowDown" ? 1 : links.length - 1)) %
                links.length;
          links[next]?.focus();
        }}
        aria-labelledby="atelier-cmd-title"
      >
        <div>
          <div className={styles.commandHeader}>
            <Search size={18} />
            <label
              id="atelier-cmd-title"
              className={styles.srOnly}
              htmlFor="atelier-cmd-input"
            >
              搜索并打开工具
            </label>
            <input
              id="atelier-cmd-input"
              ref={searchInputRef}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  dialogRef.current
                    ?.querySelector<HTMLAnchorElement>("a")
                    ?.click();
                }
              }}
              placeholder="输入工具名、关键词或场景，例如：K线、SHL、体检…"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="关闭搜索"
            >
              <X size={17} />
            </button>
          </div>

          <div className={styles.commandResults}>
            <p>
              {searchQuery
                ? `FOUND ${searchResults.length} MATCHES`
                : "QUICK LAUNCH · 05 TOOLS"}
            </p>
            {searchResults.map((mod) => {
              const id = mod.id as AtelierModuleId;
              return (
                <Link
                  key={mod.id}
                  href={mod.href}
                  prefetch={false}
                  className={styles.commandItem}
                  onClick={() => dialogRef.current?.close()}
                >
                  <span
                    className={styles.commandIcon}
                    style={{ color: MINERAL_ACCENTS[id] }}
                  >
                    <mod.icon size={19} />
                  </span>
                  <div>
                    <strong>{mod.name}</strong>
                    <small>{mod.short}</small>
                  </div>
                  <ArrowUpRight size={15} className={styles.commandArrow} />
                </Link>
              );
            })}
            {searchResults.length === 0 && (
              <div className={styles.noResults}>
                没有匹配的工具，试试输入「行情」「逻辑」「表格」「体检」或「FF14」。
              </div>
            )}
          </div>

          <div className={styles.commandFooter}>
            <span>↑ ↓ 切换 · Enter 进入</span>
            <span>ESC 关闭</span>
          </div>
        </div>
      </dialog>
    </div>
  );
}
