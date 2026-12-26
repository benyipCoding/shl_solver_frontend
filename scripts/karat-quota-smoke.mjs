// Run against the local Next.js frontend. No backend, AI or voice requests leave the browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.CMS_PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ channel: process.env.CMS_BROWSER || "msedge" });
const base = new URL(process.env.CMS_BASE_URL || "http://localhost:3000");
const user = { id: 20, username: "Learner", email: "learner@example.com" };
const profile = {
  domain: "backend", level: "mid", language: "python", interview_language: "zh",
  template_type: "coding_1", mode: "practice", hint_count: 0,
};
const history = [
  { ...profile, session_uid: "active", question_title: "进行中", phase: "DISCUSSION" },
  { ...profile, session_uid: "old", question_title: "上一场", phase: "COMPLETED", overall_score: 85 },
];
const report = {
  ...history[1], karat_recommendation: "Fast Track", dimension_scores: {},
  executive_summary: "Review", transcript: [], part_breakdown: [], duration_used_seconds: 1000,
};
let quota = {
  limit: 5, used: 4, remaining: 1, timezone: "Asia/Shanghai", resets_at: "2027-01-02T00:00:00+08:00",
};
const options = {
  domains: [{ key: "backend", label: "后端工程", default_language: "python", languages: ["python"] }],
  levels: [{ key: "mid", label: "Mid" }],
  templates: [{ key: "coding_1", label: "1 道代码题", duration_seconds: 2700, max_coding_parts: 1 }],
  models: [{ key: "test", name: "Test" }],
  defaults: { interviewer_model_key: "test", evaluator_model_key: "test" },
  question_sets: [],
};

try {
  // Test reset in a client timezone different from the server's calendar day.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/New_York" });
  await context.addInitScript((profile) => localStorage.setItem("user_info", JSON.stringify(profile)), user);
  const creates = [];
  const errors = [];
  await context.route("**/*", async (route) => {
    const request = route.request();
    const { pathname, origin } = new URL(request.url());
    if (origin !== base.origin) return route.abort();
    if (!pathname.startsWith("/api/")) return route.continue();
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (pathname === "/api/karat/options") return reply({ ...options, daily_session_quota: quota });
    if (pathname === "/api/karat/session-quota") return reply(quota);
    if (pathname === "/api/karat/history") return reply(history);
    if (pathname === "/api/karat/sessions/old/report") return reply(report);
    if (pathname === "/api/karat/sessions") {
      creates.push(request.postDataJSON());
      if (!quota.remaining) return reply({ error: "今日已创建 5 场考试，请明天再试。" }, 429);
      return reply({ session_uid: "new" });
    }
    if (pathname === "/api/karat/sessions/new") return reply({ error: "Test session" }, 404);
    return reply({ code: 200, data: pathname.endsWith("/user/me") ? user : {} });
  });

  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2027-01-01T23:58:00+08:00") });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const empty = page.getByText("今天的 5 次开考机会已用完", { exact: true });
  await page.goto(new URL("/karat", base).href);
  await page.getByText("今日剩余 1 / 5 次开考机会").waitFor();
  assert.ok(await button("开始全中文模拟").isEnabled());
  assert.ok(await button("Redo").isEnabled());
  // Another tab used the last slot. The UI must honor the authoritative rejection.
  quota = { ...quota, used: 5, remaining: 0 };
  await button("Redo").click();
  await page.getByText("今日已创建 5 场考试，请明天再试。").waitFor();
  await empty.waitFor();
  assert.equal(creates[0].redo_from_session_uid, "old");
  assert.ok(await button("今日开考次数已用完").isDisabled());
  assert.ok(await button("Redo").isDisabled());
  assert.equal(await page.getByRole("link", { name: "继续考试" }).getAttribute("href"), "/karat/session/active");
  await page.getByText(/每天北京时间 00:00 重置/).waitFor();
  assert.ok(await empty.evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth));

  await page.reload();
  await empty.waitFor();
  assert.ok(await button("Redo").isDisabled());
  const midnight = "2027-01-03T00:00:00+08:00";
  quota = { ...quota, used: 0, remaining: 5, resets_at: midnight };
  await page.clock.fastForward(125000);
  await page.getByText("今日剩余 5 / 5 次开考机会").waitFor();
  assert.ok(await button("开始全中文模拟").isEnabled());
  assert.ok(await button("Redo").isEnabled());

  quota = { ...quota, used: 5, remaining: 0 };
  await page.getByRole("link", { name: "深度复盘" }).click();
  await page.waitForURL("**/karat/report/old");
  await empty.waitFor();
  for (const name of ["切全英文 Redo", "复盘后再考一次"]) {
    const redo = button(name);
    assert.ok(await redo.isDisabled());
    assert.ok(await redo.evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth));
  }
  assert.equal(creates.length, 1);
  quota = { ...quota, used: 0, remaining: 5, resets_at: "2027-01-04T00:00:00+08:00" };
  await page.clock.fastForward(86400000);
  await page.getByText("今日剩余 5 / 5 次开考机会").waitFor();
  await button("切全英文 Redo").click();
  await page.waitForURL("**/karat/session/new");
  assert.equal(creates.length, 2);
  assert.equal(creates[1].interview_language, "en");
  assert.equal(creates[1].redo_from_session_uid, "old");
  assert.deepEqual(errors, []);
  console.log("Karat daily quota, 429, resume, lobby and report Redo, and Shanghai midnight reset passed");
} finally {
  await browser.close();
}
