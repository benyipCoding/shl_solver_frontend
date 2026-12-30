// Run against the local Next.js frontend. No backend, AI or voice requests leave the browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.CMS_PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ channel: process.env.CMS_BROWSER || "msedge" });
const base = new URL(process.env.CMS_BASE_URL || "http://localhost:3000");
const user = { id: 20, username: "Learner", email: "learner@example.com" };
const profilePath = "/api/karat/profile";
let candidate = { user_id: user.id, username: user.username, email: user.email };
const profileUpdates = [];
const departments = [{ id: 7, name: "公司 A" }];
const spms = [{ user_id: 25, display_name: "王经理 (A10)", real_name: "王经理", username: "wang", employee_id: "A10" }];
let releaseSummary;
const summaryGate = new Promise((resolve) => { releaseSummary = resolve; });
let failEditor = true;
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
  latest_request: null, notification: null,
};
const resetPath = "/api/karat/session-quota/reset-requests";
const accepted = "你的开考额度重置申请已通过。";
const rejected = "你的开考额度重置申请未通过。";
let requests = 0;
const acknowledged = [];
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
    const { pathname, origin, searchParams } = new URL(request.url());
    if (origin !== base.origin) return route.abort();
    if (!pathname.startsWith("/api/")) return route.continue();
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (pathname === profilePath) {
      if (request.method() === "PUT") {
        const patch = request.postDataJSON();
        profileUpdates.push(patch);
        candidate = { ...candidate, ...patch };
        return reply(candidate);
      }
      if (searchParams.get("include_options") === "false") {
        await summaryGate;
        return reply({ profile: candidate, departments: [], spms: [] });
      }
      if (failEditor) return reply({ error: "暂时无法读取档案" }, 503);
      return reply({ profile: candidate, departments, spms });
    }
    if (pathname === "/api/karat/options") return reply({ ...options, daily_session_quota: quota });
    if (pathname === "/api/karat/session-quota") return reply(quota);
    if (pathname === resetPath && request.method() === "POST") {
      quota = {
        ...quota,
        latest_request: {
          id: ++requests, status: "pending", created_at: "2027-01-01T23:58:05+08:00", reviewed_at: null,
        },
      };
      return reply(quota);
    }
    if (pathname.startsWith(resetPath + "/") && pathname.endsWith("/read") && request.method() === "POST") {
      const id = Number(pathname.split("/").at(-2));
      acknowledged.push(id);
      if (quota.notification?.id === id) quota = { ...quota, notification: null };
      return reply({ id });
    }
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
  const apply = button("申请重置");
  const pending = page.getByText(/重置申请已提交，等待管理员审核/);
  const summaryRequested = page.waitForRequest((r) => r.url().endsWith(profilePath + "?include_options=false"));
  await page.goto(new URL("/karat", base).href);
  await summaryRequested;
  await page.getByText("今日剩余 1 / 5 次开考机会").waitFor();
  assert.equal(await apply.count(), 0);
  assert.ok(await button("开始全中文模拟").isEnabled());
  assert.ok(await button("Redo").isEnabled());
  // A slow profile summary must not block rendering the lobby.
  const profileButton = button("编辑考生资料与关联SPM");
  assert.ok((await profileButton.textContent()).includes("考生资料 / 关联SPM"));
  const editor = page.getByRole("dialog", { name: "Karat 考生资料" });
  assert.equal(await editor.count(), 0);
  assert.ok(await profileButton.evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth));
  releaseSummary();
  await page.getByText("考生资料 / 关联SPM（待完善）").waitFor({ state: "attached" });

  // Starting an exam without required identity fields opens the modal instead of creating a session.
  await button("开始全中文模拟").click();
  await editor.getByText(/Karat 模拟考内测阶段仅面向/).waitFor();
  await editor.getByText(/直属上级 SPM/).waitFor();
  await editor.getByText("暂时无法读取档案").waitFor();
  assert.equal(creates.length, 0);
  assert.equal(await button("保存并开始考试").count(), 0);
  failEditor = false;
  await button("重新加载").click();
  await button("保存并开始考试").click();
  await editor.getByText("请填写真实姓名和手机号后再继续。").waitFor();
  await editor.getByLabel(/真实姓名（必填）/).fill(" 李明 ");
  await button("保存并开始考试").click();
  await editor.getByText("请填写手机号后再继续。").waitFor();
  assert.equal(profileUpdates.length, 0);
  await button("取消").click();
  await editor.waitFor({ state: "hidden" });
  assert.equal(creates.length, 0);

  // Another tab used the last slot. Saving from a pending Redo auto-submits the pending exam and honors 429.
  quota = { ...quota, used: 5, remaining: 0 };
  await button("Redo").click();
  await editor.getByLabel(/真实姓名（必填）/).fill(" 李明 ");
  await editor.getByLabel(/手机号（必填）/).fill("13800138000");
  await editor.getByLabel("工号（选填）").fill("A123");
  await editor.getByLabel("公司 / 部门（选填）").selectOption({ label: "公司 A" });
  await editor.getByLabel("直属上级 SPM（选填）").selectOption("25");
  assert.ok(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await button("保存并开始考试").click();
  await editor.waitFor({ state: "hidden" });
  assert.deepEqual(profileUpdates, [{
    real_name: "李明", phone: "13800138000", employee_id: "A123", department_id: 7, spm_user_id: 25,
  }]);
  await page.getByText("今日已创建 5 场考试，请明天再试。").waitFor();
  await empty.waitFor();
  assert.equal(creates.length, 1);
  assert.equal(creates[0].redo_from_session_uid, "old");

  // Manual profile edits keep optional fields clearable, enforce required fields, and do not launch a session.
  await profileButton.click();
  const phone = editor.getByLabel(/手机号（必填）/);
  await phone.waitFor();
  assert.equal(await phone.inputValue(), "13800138000");
  assert.equal(await editor.getByLabel("直属上级 SPM（选填）").inputValue(), "25");
  await phone.clear();
  await button("保存资料").click();
  await editor.getByText("请填写手机号后再继续。").waitFor();
  await phone.fill("13800138000");
  await editor.getByLabel("工号（选填）").clear();
  await button("保存资料").click();
  await editor.waitFor({ state: "hidden" });
  assert.deepEqual(profileUpdates[1], { employee_id: null });
  assert.equal(creates.length, 1);
  assert.ok(await button("今日开考次数已用完").isDisabled());
  assert.ok(await button("Redo").isDisabled());
  assert.equal(await page.getByRole("link", { name: "继续考试" }).getAttribute("href"), "/karat/session/active");
  await page.getByText(/每天北京时间 00:00 重置/).waitFor();
  assert.ok(await empty.evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth));

  assert.ok(await apply.evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth));
  await apply.click();
  await pending.waitFor();
  assert.equal(await apply.count(), 0);
  await page.reload();
  await pending.waitFor();
  assert.equal(requests, 1);
  assert.ok(await button("Redo").isDisabled());
  // Approval must restore all attempts in the same browser on the same calendar day.
  quota = {
    ...quota, used: 0, remaining: 5,
    latest_request: { ...quota.latest_request, status: "approved", reviewed_at: "2027-01-01T23:58:30+08:00" },
    notification: { id: 1, status: "approved", message: accepted },
  };
  const readApproval = page.waitForRequest((r) => r.url().endsWith(resetPath + "/1/read"));
  await page.clock.fastForward(31000);
  await readApproval;
  await page.getByText(accepted).waitFor();
  await page.getByText("今日剩余 5 / 5 次开考机会").waitFor();
  assert.equal(await apply.count(), 0);
  assert.ok(await button("Redo").isEnabled());
  assert.ok(await button("开始全中文模拟").isEnabled());
  quota = { ...quota, used: 5, remaining: 0 };
  await page.reload();
  await apply.click();
  await pending.waitFor();
  assert.equal(requests, 2);
  // A rejection is shown once on the next visit, then acknowledged even when quota stays at zero.
  quota = {
    ...quota,
    latest_request: { ...quota.latest_request, status: "rejected", reviewed_at: "2027-01-01T23:59:00+08:00" },
    notification: { id: 2, status: "rejected", message: rejected },
  };
  const readRejection = page.waitForRequest((r) => r.url().endsWith(resetPath + "/2/read"));
  await page.reload();
  await readRejection;
  await page.getByText(rejected).waitFor();
  assert.ok(await apply.isEnabled());
  assert.ok(await button("Redo").isDisabled());
  await page.reload();
  await empty.waitFor();
  assert.equal(await page.getByText(rejected).count(), 0);
  assert.deepEqual(acknowledged, [1, 2]);
  await apply.click();
  await pending.waitFor();
  assert.equal(requests, 3);
  const midnight = "2027-01-03T00:00:00+08:00";
  quota = { ...quota, used: 0, remaining: 5, resets_at: midnight, latest_request: null };
  await page.clock.fastForward(125000);
  await page.getByText("今日剩余 5 / 5 次开考机会").waitFor();
  assert.ok(await button("开始全中文模拟").isEnabled());
  assert.ok(await button("Redo").isEnabled());

  // Admin exam ban disables creating new exams/Redo while keeping ongoing active sessions accessible.
  quota = { ...quota, is_exam_banned: true };
  await page.reload();
  await page.getByText("当前账号已暂停创建新考试", { exact: true }).waitFor();
  assert.ok(await button("已暂停创建新考试").isDisabled());
  assert.ok(await button("Redo").isDisabled());
  assert.equal(await apply.count(), 0);
  assert.equal(await page.getByRole("link", { name: "继续考试" }).getAttribute("href"), "/karat/session/active");
  quota = { ...quota, is_exam_banned: false };

  quota = { ...quota, used: 5, remaining: 0 };
  await page.getByRole("link", { name: "深度复盘" }).click();
  await page.waitForURL("**/karat/report/old");
  await empty.waitFor();
  assert.ok(await apply.isEnabled());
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
  console.log("Karat optional profile, quota, 429, resume, Redo, reset requests, decisions and Shanghai midnight passed");
} finally {
  await browser.close();
}
