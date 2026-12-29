/**
 * Shared export engine for Karat evaluation reports (Markdown .md + print-ready A4 PDF).
 * The CMS supplies private candidate details only for direct administrator exports.
 */
import type {
  KaratEvaluationReport,
  KaratSharedReport,
} from "@/interfaces/karat";

export type ExportableKaratReport = KaratEvaluationReport | KaratSharedReport;

export interface KaratExportOptions {
  candidateName?: string;
  candidateEmail?: string;
  candidatePhone?: string | null;
  candidateDepartment?: string | null;
  candidateSpm?: string | null;
  includeTranscript?: boolean;
}

const DIM_META: { key: string; label: string; desc: string }[] = [
  {
    key: "problem_solving",
    label: "Problem Solving & Design",
    desc: "需求澄清、方案拆解与边界处理",
  },
  {
    key: "working_code",
    label: "Working Code & Tests",
    desc: "代码可运行性、隐藏用例通过率与清晰度",
  },
  {
    key: "complexity_analysis",
    label: "Technical Discussion & Trade-offs",
    desc: "技术问答深度、工程权衡与边界思考",
  },
  {
    key: "autonomy_pacing",
    label: "Autonomy & Pacing",
    desc: "独立解题能力、Hint 依赖度与时间把控",
  },
  {
    key: "english_communication",
    label: "English Speaking & Reading",
    desc: "口语表达清晰度、术语与长题干审题",
  },
];

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function safeFilename(raw: string): string {
  return (
    raw
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 64) || "karat_report"
  );
}

function escapeHtml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function verdictLabel(v: string): string {
  if (v === "strong") return "高分达标 (Strong)";
  if (v === "adequate") return "基本过关 (Adequate)";
  if (v === "weak") return "有待加强 (Needs Work)";
  return "未作答 / 跳过";
}

function partStatusLabel(st: string): string {
  if (st === "completed") return "已完成";
  if (st === "partial") return "部分通过";
  return "未作答";
}

function tierColor(rec: string): { bg: string; fg: string; border: string } {
  switch (rec) {
    case "Fast Track":
      return { bg: "#ecfdf5", fg: "#047857", border: "#6ee7b7" };
    case "Invite to Next Round":
      return { bg: "#f0f9ff", fg: "#0369a1", border: "#7dd3fc" };
    case "Requires Further Review":
      return { bg: "#fffbeb", fg: "#b45309", border: "#fcd34d" };
    default:
      return { bg: "#fff1f2", fg: "#be123c", border: "#fda4af" };
  }
}

function resolveCandidateName(
  report: ExportableKaratReport,
  opts?: KaratExportOptions
): string {
  if (opts?.candidateName) return opts.candidateName;
  if ("candidate_name" in report && report.candidate_name) {
    return report.candidate_name;
  }
  return "";
}

function candidateDetails(opts?: KaratExportOptions) {
  return [
    opts?.candidateDepartment,
    opts?.candidateSpm && `SPM：${opts.candidateSpm}`,
    opts?.candidatePhone,
    opts?.candidateEmail,
  ].filter(Boolean).join(" · ");
}

function markdownCell(value: string) {
  return escapeHtml(value).replace(/[\r\n]+/g, " ").replace(/([\\|`*_[\]])/g, "\\$1");
}

export function buildKaratReportMarkdown(
  report: ExportableKaratReport,
  opts?: KaratExportOptions
): string {
  const includeTranscript = opts?.includeTranscript !== false;
  const candidateName = resolveCandidateName(report, opts);
  const lines: string[] = [];

  lines.push(`# Karat 模拟面试评估与深度复盘报告`);
  lines.push("");
  lines.push(`> **${report.question_title}**`);
  lines.push("");

  // Metadata table
  lines.push("| 项目 | 内容 |");
  lines.push("| --- | --- |");
  if (candidateName) {
    lines.push(`| 候选人 | ${markdownCell(candidateName)} |`);
    const details = candidateDetails(opts);
    if (details) lines.push(`| 归属与联系方式 | ${markdownCell(details)} |`);
  }
  lines.push(`| Karat 评级 | **${report.karat_recommendation}** |`);
  lines.push(`| 综合得分 | **${report.overall_score} / 100** |`);
  lines.push(
    `| 岗位方向 / 职级 / 语言 | ${report.domain.toUpperCase()} / ${report.level.toUpperCase()} / ${report.language.toUpperCase()} |`
  );
  lines.push(
    `| 考场模式 | ${report.interview_language === "zh" ? "全中文模拟" : "全英文模拟"} · ${report.mode === "exam" ? "全真无字幕" : "备考训练"} · ${report.coding_style === "debug_modify" ? "已有代码排错改造" : "从零递进实现"} |`
  );
  lines.push(
    `| 实际用时 / 提示次数 | ${fmtDuration(report.duration_used_seconds)} · Hint ×${report.hint_count} |`
  );
  if ((report.ai_assist_count ?? 0) > 0) {
    lines.push(
      `| 内置 AI 辅助标记 | 含 AI 辅助作答 ×${report.ai_assist_count}${report.ai_assisted_parts?.length ? `（涉及代码 Part ${report.ai_assisted_parts.join(", ")}）` : ""} |`
    );
  }
  if (report.integrity_summary) {
    const integ = report.integrity_summary;
    const detail =
      integ.away_count > 0 || integ.external_paste_count > 0
        ? `（切屏 ${integ.away_count} 次 / ${integ.away_total_seconds}s，外部粘贴 ${integ.external_paste_count} 次）`
        : "";
    lines.push(`| 专注度参考 | ${integ.integrity_label}${detail} |`);
  }
  lines.push(`| 生成时间 | ${fmtDate(report.created_at)} |`);
  lines.push("");

  // Executive Summary
  lines.push("## 综合评语（Executive Summary）");
  lines.push("");
  lines.push(report.executive_summary || "暂无评语。");
  lines.push("");

  // 5-Axis Dimension Scores
  lines.push("## 五维能力信号评分（1.0 – 4.0 Scale）");
  lines.push("");
  lines.push("| 维度 | 得分 | 说明 |");
  lines.push("| --- | --- | --- |");
  for (const dim of DIM_META) {
    const val = Number(report.dimension_scores?.[dim.key] ?? 0).toFixed(1);
    lines.push(`| ${dim.label} | **${val} / 4.0** | ${dim.desc} |`);
  }
  lines.push("");

  // Debrief: Pacing + Action Plan + Discussions
  const debrief = report.debrief;
  if (debrief?.pacing_diagnosis) {
    lines.push("## 考试节奏与时间分配诊断");
    lines.push("");
    lines.push(debrief.pacing_diagnosis);
    lines.push("");
  }

  if (debrief?.next_attempt_plan?.length) {
    lines.push("## 下次考试 Top 提分行动清单");
    lines.push("");
    for (const item of debrief.next_attempt_plan) {
      lines.push(`### [${item.priority}] ${item.title}（${item.category}）`);
      lines.push(`- **行动建议**：${item.action}`);
      if (item.karat_rule) {
        lines.push(`- **Karat 评分机制**：${item.karat_rule}`);
      }
      lines.push("");
    }
  }

  if (debrief?.discussion_reviews?.length) {
    lines.push("## 口语技术问答逐题复盘（Discussion Review）");
    lines.push("");
    debrief.discussion_reviews.forEach((dq, idx) => {
      lines.push(`### Q${idx + 1}: ${dq.topic} — ${verdictLabel(dq.verdict)}`);
      if (dq.prompt_zh) lines.push(`- **中文题干**：${dq.prompt_zh}`);
      if (dq.prompt_en) lines.push(`- **英文题干**：${dq.prompt_en}`);
      if (dq.candidate_answer_summary) {
        lines.push(`- **作答回顾**：${dq.candidate_answer_summary}`);
      }
      if (dq.covered_points?.length) {
        lines.push(`- **已命中采分点**：${dq.covered_points.join("；")}`);
      }
      if (dq.missed_points?.length) {
        lines.push(`- **遗漏采分点**：${dq.missed_points.join("；")}`);
      }
      if (dq.better_answer_zh) {
        lines.push(`- **中文高分示范**：${dq.better_answer_zh}`);
      }
      if (dq.better_answer_en) {
        lines.push(`- **英文高分口播范例**：${dq.better_answer_en}`);
      }
      if (dq.coaching_tip) {
        lines.push(`- **私教点拨**：${dq.coaching_tip}`);
      }
      lines.push("");
    });
  }

  // Coding Breakdown
  if (report.part_breakdown?.length) {
    lines.push("## 编程题精讲与代码对比");
    lines.push("");
    for (const part of report.part_breakdown) {
      const aiTag = report.ai_assisted_parts?.includes(part.part_number)
        ? " · [AI辅助代码]"
        : "";
      lines.push(
        `### Part ${part.part_number}: ${part.title}（${partStatusLabel(part.status)}${aiTag}）`
      );
      lines.push(
        `- 可见样例：**${part.visible_passed}/${part.visible_total}** · 隐藏用例：**${part.hidden_passed}/${part.hidden_total}**`
      );
      if (part.feedback) lines.push(`- **考官点评**：${part.feedback}`);
      if (part.approach_walkthrough) {
        lines.push(`- **参考思路精讲**：${part.approach_walkthrough}`);
      }
      if (part.improvement_tips?.length) {
        lines.push(`- **具体改进建议**：`);
        for (const tip of part.improvement_tips) {
          lines.push(`  - ${tip}`);
        }
      }
      if (part.failed_cases?.length) {
        lines.push(`- **未通过隐藏用例**：`);
        for (const fc of part.failed_cases) {
          lines.push(
            `  - \`${fc.name}\`: ${fc.error ? `Error: ${fc.error}` : `Expected ${fc.expected} vs Actual ${fc.actual}`}`
          );
        }
      }
      lines.push("");
      lines.push("#### 候选人提交代码");
      lines.push(`\`\`\`${report.language}`);
      lines.push((part.candidate_code || "// (未作答)").trimEnd());
      lines.push("```");
      lines.push("");
      if (part.reference_solution?.trim()) {
        lines.push("#### 参考实现");
        lines.push(`\`\`\`${report.language}`);
        lines.push(part.reference_solution.trimEnd());
        lines.push("```");
        lines.push("");
      }
    }
  }

  // English / Communication Diagnostics
  if (report.english_diagnostics) {
    lines.push("## 口语表达与审题诊断");
    lines.push("");
    lines.push(`- **流畅度与 Think Aloud**：${report.english_diagnostics.fluency_summary}`);
    lines.push(`- **专业术语评估**：${report.english_diagnostics.vocabulary_feedback}`);
    if (report.english_diagnostics.speaking_upgrades?.length) {
      lines.push("");
      lines.push("### 地道表达升级建议");
      for (const u of report.english_diagnostics.speaking_upgrades) {
        lines.push(`- 原话：“${u.original_quote}”`);
        lines.push(`  - 推荐：“${u.improved_expression}”`);
        lines.push(`  - 说明：${u.reason}`);
      }
    }
    if (report.english_diagnostics.reading_misses?.length) {
      lines.push("");
      lines.push("### 审题漏点追踪");
      for (const m of report.english_diagnostics.reading_misses) {
        lines.push(`- Part ${m.part_number} · **${m.missed_constraint}**：${m.impact}`);
      }
    }
    lines.push("");
  }

  // Transcript
  if (includeTranscript && report.transcript?.length) {
    lines.push(`## 完整面试逐字稿（共 ${report.transcript.length} 轮）`);
    lines.push("");
    for (const t of report.transcript) {
      const speaker =
        t.role === "interviewer" ? "Karat Interview Engineer" : "Candidate";
      const tags: string[] = [];
      if (t.hint_level > 0) tags.push(`Hint L${t.hint_level}`);
      if (t.ai_assisted) tags.push("AI辅助");
      const tagStr = tags.length ? ` [${tags.join(" · ")}]` : "";
      lines.push(
        `**[${fmtDuration(t.elapsed_seconds)} | ${t.phase}] ${speaker}${tagStr}:** ${t.text}`
      );
      lines.push("");
    }
  }

  return lines.join("\n");
}

export function downloadKaratReportMarkdown(
  report: ExportableKaratReport,
  opts?: KaratExportOptions
): void {
  const md = buildKaratReportMarkdown(report, opts);
  const candidateName = resolveCandidateName(report, opts);
  const datePart = (report.created_at || new Date().toISOString()).slice(0, 10);
  const namePrefix = candidateName ? `${candidateName}_` : "";
  const filename = `${safeFilename(`Karat_${namePrefix}${report.question_title}_${datePart}`)}.md`;

  const blob = new Blob(["\uFEFF" + md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildPrintableHtml(
  report: ExportableKaratReport,
  opts?: KaratExportOptions
): string {
  const includeTranscript = opts?.includeTranscript !== false;
  const candidateName = resolveCandidateName(report, opts);
  const tc = tierColor(report.karat_recommendation);
  const debrief = report.debrief;

  const dimCardsHtml = DIM_META.map((dim) => {
    const score = Number(report.dimension_scores?.[dim.key] ?? 0);
    const pct = Math.min(100, Math.max(0, (score / 4) * 100));
    const barColor =
      score >= 3.4
        ? "#10b981"
        : score >= 2.7
          ? "#0ea5e9"
          : score >= 2.0
            ? "#f59e0b"
            : "#f43f5e";
    return `
      <div class="dim-card">
        <div class="dim-head">
          <span class="dim-title">${escapeHtml(dim.label)}</span>
          <span class="dim-score">${score.toFixed(1)}</span>
        </div>
        <div class="dim-bar-track"><div class="dim-bar-fill" style="width:${pct}%;background:${barColor}"></div></div>
        <div class="dim-desc">${escapeHtml(dim.desc)}</div>
      </div>`;
  }).join("");

  const actionPlanHtml = debrief?.next_attempt_plan?.length
    ? `<section class="section">
        <h2>下次考试 Top ${debrief.next_attempt_plan.length} 提分行动清单</h2>
        <div class="grid-3">
          ${debrief.next_attempt_plan
            .map(
              (item) => `
            <div class="card">
              <div class="pill-row">
                <span class="badge badge-dark">${escapeHtml(item.priority)}</span>
                <span class="muted">${escapeHtml(item.category)}</span>
              </div>
              <h4>${escapeHtml(item.title)}</h4>
              <p>${escapeHtml(item.action)}</p>
              ${item.karat_rule ? `<div class="note-box"><strong>Karat 机制：</strong>${escapeHtml(item.karat_rule)}</div>` : ""}
            </div>`
            )
            .join("")}
        </div>
      </section>`
    : "";

  const discussionsHtml = debrief?.discussion_reviews?.length
    ? `<section class="section">
        <h2>口语技术问答逐题复盘</h2>
        ${debrief.discussion_reviews
          .map(
            (dq, idx) => `
          <div class="card break-avoid">
            <div class="row-between">
              <h3>Q${idx + 1}. ${escapeHtml(dq.topic)}</h3>
              <span class="badge badge-neutral">${escapeHtml(verdictLabel(dq.verdict))}</span>
            </div>
            ${dq.prompt_zh ? `<p class="prompt-box"><strong>题目：</strong>${escapeHtml(dq.prompt_zh)}${dq.prompt_en ? `<br/><span class="muted">${escapeHtml(dq.prompt_en)}</span>` : ""}</p>` : ""}
            ${dq.candidate_answer_summary ? `<p><strong>作答回顾：</strong>${escapeHtml(dq.candidate_answer_summary)}</p>` : ""}
            <div class="grid-2">
              <div class="subcard subcard-green">
                <div class="subcard-title">已命中采分点（${dq.covered_points.length}）</div>
                ${dq.covered_points.length ? `<ul>${dq.covered_points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : `<p class="muted">暂未命中核心采分点</p>`}
              </div>
              <div class="subcard subcard-amber">
                <div class="subcard-title">遗漏 / 待补充采分点（${dq.missed_points.length}）</div>
                ${dq.missed_points.length ? `<ul>${dq.missed_points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : `<p class="muted">核心采分点均已覆盖</p>`}
              </div>
            </div>
            ${dq.better_answer_zh ? `<div class="note-box"><strong>中文高分示范：</strong>${escapeHtml(dq.better_answer_zh)}</div>` : ""}
            ${dq.better_answer_en ? `<div class="note-box note-indigo"><strong>英文高分口播范例：</strong>${escapeHtml(dq.better_answer_en)}</div>` : ""}
          </div>`
          )
          .join("")}
      </section>`
    : "";

  const partsHtml = report.part_breakdown?.length
    ? `<section class="section">
        <h2>编程题精讲与代码对比</h2>
        ${report.part_breakdown
          .map((part) => {
            const aiPart = report.ai_assisted_parts?.includes(part.part_number);
            return `
            <div class="card">
              <div class="row-between">
                <h3>Part ${part.part_number}: ${escapeHtml(part.title)}</h3>
                <div class="pill-row">
                  ${aiPart ? `<span class="badge badge-amber">AI辅助代码</span>` : ""}
                  <span class="badge badge-neutral">${escapeHtml(partStatusLabel(part.status))}</span>
                  <span class="badge badge-mono">可见 ${part.visible_passed}/${part.visible_total}</span>
                  <span class="badge badge-mono">隐藏 ${part.hidden_passed}/${part.hidden_total}</span>
                </div>
              </div>
              ${part.feedback ? `<p><strong>考官点评：</strong>${escapeHtml(part.feedback)}</p>` : ""}
              ${part.approach_walkthrough ? `<div class="note-box"><strong>参考思路精讲：</strong>${escapeHtml(part.approach_walkthrough)}</div>` : ""}
              ${
                part.improvement_tips?.length
                  ? `<div class="subcard"><strong>具体改进建议：</strong><ul>${part.improvement_tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul></div>`
                  : ""
              }
              <div class="code-section">
                <div class="code-label">候选人提交代码（${escapeHtml(report.language.toUpperCase())}）</div>
                <pre class="code-block">${escapeHtml((part.candidate_code || "// (未作答)").trimEnd())}</pre>
              </div>
              ${
                part.reference_solution?.trim()
                  ? `<div class="code-section">
                      <div class="code-label">参考实现（${escapeHtml(report.language.toUpperCase())}）</div>
                      <pre class="code-block code-ref">${escapeHtml(part.reference_solution.trimEnd())}</pre>
                    </div>`
                  : ""
              }
            </div>`;
          })
          .join("")}
      </section>`
    : "";

  const englishHtml = report.english_diagnostics
    ? `<section class="section break-avoid">
        <h2>口语表达与审题诊断</h2>
        <div class="grid-2">
          <div class="card">
            <h4>流畅度与 Think Aloud 诊断</h4>
            <p>${escapeHtml(report.english_diagnostics.fluency_summary)}</p>
          </div>
          <div class="card">
            <h4>工程专业术语评估</h4>
            <p>${escapeHtml(report.english_diagnostics.vocabulary_feedback)}</p>
          </div>
        </div>
        ${
          report.english_diagnostics.speaking_upgrades?.length
            ? `<div class="card" style="margin-top:10px;">
                <h4>地道表达升级建议</h4>
                ${report.english_diagnostics.speaking_upgrades
                  .map(
                    (u) => `
                  <div class="upgrade-row">
                    <div class="muted">原话：“${escapeHtml(u.original_quote)}”</div>
                    <div style="color:#047857;font-weight:600;">推荐：“${escapeHtml(u.improved_expression)}”</div>
                    <div class="muted">${escapeHtml(u.reason)}</div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      </section>`
    : "";

  const transcriptHtml =
    includeTranscript && report.transcript?.length
      ? `<section class="section">
          <h2>完整面试逐字稿（${report.transcript.length} 轮）</h2>
          ${report.transcript
            .map((t) => {
              const speaker =
                t.role === "interviewer" ? "Karat Interview Engineer" : "Candidate";
              const tags: string[] = [];
              if (t.hint_level > 0) tags.push(`Hint L${t.hint_level}`);
              if (t.ai_assisted) tags.push("AI辅助");
              return `
              <div class="turn ${t.role === "interviewer" ? "turn-ie" : "turn-cand"}">
                <div class="turn-meta">
                  <strong>${escapeHtml(speaker)}${tags.length ? ` · ${escapeHtml(tags.join(" · "))}` : ""}</strong>
                  <span>${escapeHtml(fmtDuration(t.elapsed_seconds))} · ${escapeHtml(t.phase)}</span>
                </div>
                <div>${escapeHtml(t.text)}</div>
              </div>`;
            })
            .join("")}
        </section>`
      : "";

  const integrityNote = report.integrity_summary
    ? report.integrity_summary.integrity_level === "high" &&
      (report.ai_assist_count ?? 0) === 0
      ? `<span class="badge badge-green">独立专注完成</span>`
      : `<span class="badge badge-amber">专注度参考：切屏 ${report.integrity_summary.away_count}次(${report.integrity_summary.away_total_seconds}s) · 外部粘贴 ${report.integrity_summary.external_paste_count}次</span>`
    : "";

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>Karat 模拟面试评估报告 - ${escapeHtml(report.question_title)}</title>
  <style>
    @page { size: A4; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 13px;
      line-height: 1.6;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    h1 { font-size: 20px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 0 0 10px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0; color: #1e293b; }
    h3 { font-size: 14px; margin: 0; color: #0f172a; }
    h4 { font-size: 13px; margin: 0 0 6px; color: #0f172a; }
    p { margin: 6px 0; }
    ul { margin: 4px 0; padding-left: 18px; }
    li { margin: 3px 0; }
    .hero {
      border: 1.5px solid ${tc.border};
      background: ${tc.bg};
      border-radius: 12px;
      padding: 16px 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 16px;
    }
    .hero-main { flex: 1; min-width: 0; }
    .score-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 10px 18px;
      text-align: center;
      min-width: 112px;
    }
    .score-num { font-size: 28px; font-weight: 800; color: #4f46e5; line-height: 1.1; }
    .tier-pill {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      background: ${tc.fg};
      color: #ffffff;
      font-weight: 700;
      font-size: 12px;
    }
    .pill-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 6px; }
    .row-between { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 1px solid #cbd5e1; background: #ffffff; color: #334155; }
    .badge-dark { background: #1e293b; color: #ffffff; border-color: #1e293b; }
    .badge-amber { background: #fef3c7; color: #b45309; border-color: #fcd34d; }
    .badge-green { background: #d1fae5; color: #047857; border-color: #6ee7b7; }
    .badge-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #f8fafc; }
    .badge-neutral { background: #f1f5f9; }
    .muted { color: #64748b; font-size: 12px; }
    .section { margin-bottom: 18px; }
    .dims-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
    .dim-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #ffffff; }
    .dim-head { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; margin-bottom: 6px; }
    .dim-title { font-size: 11px; font-weight: 700; color: #1e293b; }
    .dim-score { font-size: 15px; font-weight: 800; font-family: ui-monospace, monospace; }
    .dim-bar-track { height: 6px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-bottom: 6px; }
    .dim-bar-fill { height: 100%; border-radius: 999px; }
    .dim-desc { font-size: 11px; color: #64748b; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; background: #ffffff; }
    .subcard { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; background: #f8fafc; margin-top: 8px; }
    .subcard-green { background: #ecfdf5; border-color: #a7f3d0; }
    .subcard-amber { background: #fffbeb; border-color: #fde68a; }
    .subcard-title { font-weight: 700; font-size: 12px; margin-bottom: 4px; }
    .prompt-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
    .note-box { background: #f8fafc; border-left: 3px solid #6366f1; padding: 8px 10px; border-radius: 4px; margin-top: 8px; }
    .note-indigo { background: #eef2ff; }
    .code-section { margin-top: 8px; }
    .code-label { font-size: 12px; font-weight: 700; color: #475569; margin-bottom: 4px; }
    .code-block {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 0;
    }
    .code-ref { background: #f0fdf4; border-color: #86efac; }
    .upgrade-row { border-top: 1px solid #e2e8f0; padding-top: 8px; margin-top: 8px; }
    .turn { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin-bottom: 6px; page-break-inside: avoid; }
    .turn-ie { background: #f8fafc; }
    .turn-cand { background: #eef2ff; border-color: #c7d2fe; margin-left: 18px; }
    .turn-meta { display: flex; justify-content: space-between; font-size: 11.5px; color: #475569; margin-bottom: 3px; }
    .break-avoid { page-break-inside: avoid; }
    .footer-meta { margin-top: 16px; padding-top: 8px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="hero">
    <div class="hero-main">
      <div class="pill-row">
        <span class="tier-pill">${escapeHtml(report.karat_recommendation)}</span>
        <span class="badge">${report.interview_language === "zh" ? "全中文模拟" : "全英文模拟"}</span>
        <span class="badge">${report.mode === "exam" ? "全真无字幕" : "备考训练"}</span>
        <span class="badge">${report.coding_style === "debug_modify" ? "已有代码排错改造" : "从零递进实现"}</span>
        ${(report.ai_assist_count ?? 0) > 0 ? `<span class="badge badge-amber">含 AI 辅助作答 ×${report.ai_assist_count}</span>` : ""}
        ${integrityNote}
      </div>
      <h1>${escapeHtml(report.question_title)}</h1>
      ${candidateName ? `<div>候选人：<strong>${escapeHtml(candidateName)}</strong></div>` : ""}
      ${candidateDetails(opts) ? `<div class="muted">${escapeHtml(candidateDetails(opts))}</div>` : ""}
      <div class="muted">
        ${escapeHtml(report.domain.toUpperCase())} / ${escapeHtml(report.level.toUpperCase())} / ${escapeHtml(report.language.toUpperCase())} · 用时 ${escapeHtml(fmtDuration(report.duration_used_seconds))} · Hint ×${report.hint_count} · ${escapeHtml(fmtDate(report.created_at))}
      </div>
      <p style="margin-top:8px;">${escapeHtml(report.executive_summary)}</p>
    </div>
    <div class="score-box">
      <div class="muted">综合得分</div>
      <div class="score-num">${report.overall_score}</div>
      <div class="muted">/ 100</div>
    </div>
  </div>

  <section class="section break-avoid">
    <h2>五维能力信号评分（Karat 1.0 – 4.0 Scale）</h2>
    <div class="dims-grid">${dimCardsHtml}</div>
  </section>

  ${
    debrief?.pacing_diagnosis
      ? `<section class="section break-avoid">
          <h2>Karat 考试节奏与时间分配诊断</h2>
          <p>${escapeHtml(debrief.pacing_diagnosis)}</p>
        </section>`
      : ""
  }

  ${actionPlanHtml}
  ${discussionsHtml}
  ${partsHtml}
  ${englishHtml}
  ${transcriptHtml}

  <div class="footer-meta">
    Karat AI Mock Interview Assessment Report · Generated on ${escapeHtml(fmtDate(new Date().toISOString()))}
  </div>
</body>
</html>`;
}

export function printKaratReportAsPdf(
  report: ExportableKaratReport,
  opts?: KaratExportOptions
): void {
  const html = buildPrintableHtml(report, opts);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    throw new Error("无法初始化 PDF 打印视图");
  }

  doc.open();
  doc.write(html);
  doc.close();

  const win = iframe.contentWindow;
  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 500);
  };
  win.onafterprint = cleanup;

  setTimeout(() => {
    win.focus();
    win.print();
    // Safety cleanup in case browser does not fire onafterprint
    setTimeout(cleanup, 60_000);
  }, 150);
}
