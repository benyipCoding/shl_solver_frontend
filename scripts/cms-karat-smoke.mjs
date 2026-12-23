// Run with the local frontend and Playwright. All API requests use fictional fixtures.
// Set CMS_BASE_URL to the dev server and CMS_PLAYWRIGHT_MODULE to an optional external installation.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const loadModule = createRequire(import.meta.url);
const { chromium } = loadModule(process.env.CMS_PLAYWRIGHT_MODULE || "playwright");

const admin = { id: 1, username: "管理员", email: "admin@example.com", is_superuser: true, is_staff: true };
const email = "a-long-email-address-for-the-learner-table@example.com";
const title = "数据管道延迟分析与异常订单排查";
const overview = {
  total_sessions: 40, unique_users: 18, completed_sessions: 30, active_sessions: 8,
  abandoned_sessions: 2, completion_rate: 75, avg_score: 83, pass_rate: 65,
  redo_sessions: 5, redo_rate: 12.5, redo_avg_delta: 8, avg_latency_ms: 1320,
  p95_latency_ms: 2780, debrief_adoption_rate: 65, avg_tokens_per_session: 12480,
  stalled_sessions: 2, high_latency_sessions: 1, high_hint_sessions: 2,
  zero_code_run_coding_sessions: 1, failed_eval_tasks: 0, failed_gen_tasks: 0,
  debrief_chat_messages_total: 0, recent_coach_questions: [],
  funnel: [{ key: "started", label: "已开考", rate: 100, count: 40 }],
  dimension_averages: { working_code: 3 }, interview_language_breakdown: [], mode_breakdown: [],
  daily_trend: [{ date: "2026-10-01", started: 20, completed: 18, avg_score: 80 }],
  top_learners: [{ user_id: 2, username: "林晓", email, total_sessions: 20,
    zh_sessions: 12, en_sessions: 8, best_score: 97, score_lift: 12, debrief_questions: 3 }],
  domain_stats: ["data", "backend"].map((domain, i) => ({
    domain, sessions: 16 + 8 * i, completion_rate: 75, avg_score: 83, avg_hints: 1,
  })),
};
const sessions = Array.from({ length: 40 }, (_, i) => ({
  session_uid: "session-" + i, username: "林晓 " + (i + 1),
  email: i === 0 ? email : "learner" + i + "@example.com",
  question_title: title, domain: "data", level: "junior", interview_language: "zh",
  language: "java", mode: "practice", unlocked_part: 3, phase: "COMPLETED",
  duration_used_seconds: 2300, is_redo: i === 0, is_shared: true, share_token: "example",
  karat_recommendation: i === 0 ? "Requires Further Review" : "Fast Track",
  friction_flags: i === 0 ? ["含AI辅助作答", "复制题干", "频繁切屏", "外部粘贴"] : [],
  overall_score: 85, avg_latency_ms: 1400, code_run_count: 5, turn_count: 30,
  debrief_question_count: 2, hint_count: 3, total_tokens: 5300, created_at: "2026-10-01T11:05:00Z",
}));
const sets = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1, title, title_zh: title + (i + 1),
  slug: "test-question-set-with-long-unbroken-content-" + i,
  domain: i % 2 ? "backend" : "data", level: "junior", is_seeded: true,
  verification_status: "verified", sessions_count: i + 3, completion_rate: 57,
  avg_score: 66, avg_hints: 1, avg_unlocked_part: 2,
}));

async function mockApi(route) {
  const request = route.request();
  const { pathname, searchParams } = new URL(request.url());
  const reply = (data) => route.fulfill({ json: { code: 200, data } });
  if (pathname.endsWith("/user/me")) return reply(admin);
  if (pathname.endsWith("/karat/overview")) return reply(overview);
  if (pathname.endsWith("/karat/sessions")) {
    const page = Number(searchParams.get("page"));
    return reply({
      items: sessions.slice(20 * (page - 1), 20 * page),
      pagination: { page, page_size: 20, total: 40, total_pages: 2 },
    });
  }
  if (pathname.includes("/karat/sessions/")) {
    return reply({
      session: sessions[0], accent: "us", speech_rate: "normal", evaluation: {},
      transcript: [], code_snapshots: [{ id: 1, part_number: 1, language: "java",
        trigger_type: "run", code: "int result = " + "1 + ".repeat(70) + "0;" }],
    });
  }
  if (pathname.endsWith("/karat/question-sets")) return reply(sets);
  if (pathname.includes("/karat/question-sets/") && request.method() === "PATCH") {
    const item = sets.find((q) => q.id === Number(pathname.split("/").pop()));
    item.verification_status = request.postDataJSON().verification_status;
    return reply(item);
  }
  return reply({});
}

async function main() {
  const out = process.env.CMS_SCREENSHOTS;
  if (out) await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CMS_BROWSER || "msedge" });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    await context.route("**/api/**", mockApi);
    await context.addInitScript((user) => {
      localStorage.setItem("user_info", JSON.stringify(user));
      localStorage.setItem("theme", "light");
    }, admin);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const main = page.locator(".karat-insights");
    const button = (name) => main.getByRole("button", { name }).first();
    const shot = async (name) => {
      if (out) await page.screenshot({ path: path.join(out, name + ".png") });
    };
    const resize = async (width, height = 844) => {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
        "page overflow at width " + width);
      if (width < 768) {
        assert.ok(await main.locator(".karat-viewport").evaluateAll((nodes) =>
          nodes.every((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
        ), "cards overflow at width " + width);
      }
    };

    await page.goto((process.env.CMS_BASE_URL || "http://localhost:3000") + "/cms/karat");
    await main.locator('[data-table="domains"]').waitFor();
    await resize(320, 640);
    await shot("mobile-overview");
    await main.locator('[aria-label="岗位方向排序字段"]').selectOption("sessions");
    assert.match(await main.locator('[data-table="domains"] tbody tr').first().innerText(), /后端/);
    await main.locator('[data-table="domains"] tbody tr').last().tap();
    const sessionsTable = main.locator('[data-table="sessions"]');
    await sessionsTable.waitFor();
    await button("筛选").tap();
    assert.equal(await main.getByLabel("岗位方向", { exact: true }).inputValue(), "data");
    await button("重置").tap();
    await button("收起").tap();
    await resize(1440, 900);
    await shot("desktop-sessions");
    const viewport = sessionsTable.locator(".karat-viewport");
    const slider = sessionsTable.getByRole("slider");
    const row = sessionsTable.locator("tbody tr").first();
    const position = async (el) => (await el.boundingBox()).x;
    const identity = await position(row.locator("td").first());
    const action = await position(row.locator("td").last());
    await button("场次明细向右滚动").click();
    assert.ok(await viewport.evaluate((el) => el.scrollLeft > 0 && el.scrollTop === 0));
    await button("场次明细向左滚动").click();
    const track = await slider.boundingBox();
    await page.mouse.move(track.x + 20, track.y + track.height / 2);
    await page.mouse.down();
    await page.mouse.move(track.x + track.width / 2, track.y + track.height / 2, { steps: 5 });
    await page.mouse.up();
    assert.ok(await viewport.evaluate((el) => el.scrollLeft > 0 && el.scrollTop === 0));
    await slider.press("End");
    assert.ok(await viewport.evaluate((el) => Math.abs(el.scrollWidth - el.clientWidth - el.scrollLeft) < 1));
    assert.ok(Math.abs((await position(row.locator("td").first())) - identity) < 1);
    assert.ok(Math.abs((await position(row.locator("td").last())) - action) < 1);
    await shot("desktop-shifted");
    await viewport.evaluate((el) => el.scrollTo(0, 420));
    await page.waitForFunction(() => document.querySelector('.karat-scrollbar').value === "0");
    const header = await sessionsTable.locator("thead th").first().boundingBox();
    assert.ok(Math.abs(header.y - (await viewport.boundingBox()).y) < 1);
    await button("筛选 题目").click();
    await page.getByText("筛选题目与考试配置").waitFor();
    await page.keyboard.press("Escape");
    await button("下一页").click();
    await row.getByText("林晓 21").waitFor();
    assert.equal(await viewport.evaluate((el) => el.scrollTop), 0);
    await button("上一页").click();
    await row.getByText("林晓 1", { exact: true }).waitFor();
    await resize(1920, 1080);
    assert.ok((await main.boundingBox()).width > 1280);
    await resize(2560, 1080);
    assert.equal(await slider.count(), 0);
    await resize(1024, 768);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("compact-desktop");
    await button("筛选").click();
    await main.getByLabel("考次", { exact: true }).waitFor();
    await button("收起").click();
    for (const width of [1280, 768, 430, 375, 320, 390]) await resize(width);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("mobile-sessions");
    const sorted = page.waitForRequest((request) => request.url().includes("sort_by=overall_score"));
    await main.getByLabel("场次明细排序字段").selectOption("overall_score");
    await sorted;
    await row.getByText("回放").tap();
    const dialog = page.getByRole("dialog");
    const tabs = dialog.getByLabel("场次回放内容");
    await tabs.waitFor();
    await resize(320, 568);
    await shot("mobile-drawer");
    await dialog.getByText("五维评分 & 考官总评").scrollIntoViewIfNeeded();
    assert.ok((await tabs.boundingBox()).y >= 0);
    for (const tab of ["integrity", "transcript", "code", "coach", "debrief", "overview"]) {
      await tabs.selectOption(tab);
      assert.ok(await dialog.evaluate((el) => Array.from(el.querySelectorAll("div")).every((d) =>
        d.scrollWidth <= d.clientWidth + 1 || getComputedStyle(d).overflowX !== "auto"
      )), "drawer overflow on " + tab);
    }
    await dialog.getByRole("button", { name: "关闭", exact: true }).tap();
    await row.getByText("回放").scrollIntoViewIfNeeded();
    await shot("mobile-actions");
    await button("下一页").tap();
    await row.getByText("林晓 21").waitFor();
    assert.ok((await row.boundingBox()).y < 200);
    await button("题库管理").tap();
    const bank = main.locator('[data-table="bank"]');
    await bank.waitFor();
    await resize(320, 640);
    await button("筛选").tap();
    await shot("mobile-filters");
    await main.getByLabel("题组方向").selectOption("data");
    assert.equal(await bank.locator("tbody tr").count(), 30);
    await button("收起").tap();
    await main.getByLabel("题库健康度排序字段").selectOption("sessions_count");
    assert.match(await bank.locator("tbody tr").first().innerText(), /分析与异常订单排查59/);
    await button("停用").tap();
    await button("启用").waitFor();
    await main.getByRole("searchbox").fill("no match");
    await bank.getByText("没有匹配筛选条件的题组。").waitFor();
    await main.getByRole("searchbox").fill("");
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await resize(390);
    await shot("mobile-bank");
    await resize(1280);
    await bank.getByRole("slider").press("End");
    assert.ok(await bank.locator(".karat-viewport").evaluate((el) =>
      el.scrollLeft > 0 && el.scrollTop === 0 && el.scrollHeight > el.clientHeight));
    await shot("desktop-bank");
    assert.deepEqual(errors, []);
    console.log("Karat CMS layout, scrolling, mobile actions and replay passed");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
