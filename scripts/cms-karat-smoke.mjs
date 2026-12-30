// Run with the local frontend and Playwright. All API requests use fictional fixtures.
// Set CMS_BASE_URL to the dev server and CMS_PLAYWRIGHT_MODULE to an optional external installation.
// Set CMS_MOBILE_ENGINE=webkit or chromium to load directly in an iPhone or Android context.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const loadModule = createRequire(import.meta.url);
const { chromium, webkit, devices } = loadModule(process.env.CMS_PLAYWRIGHT_MODULE || "playwright");
const cardSelector = "ul.karat-cards > li";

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
  session_uid: "session-" + i, user_id: i + 2, username: "林晓 " + (i + 1),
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

const maintenance = {
  models: [{ key: "model-a", name: "Model A" }, { key: "model-b", name: "Model B" }],
  default_model: "model-a", task: null,
};
const submissions = [];
const decisions = [];
const requests = Array.from({ length: 3 }, (_, index) => ({
  id: 100 + index, user_id: 200 + index, username: "申请人" + index, email,
  quota_date: "2026-12-01", sessions_today: 5 * (index + 1), status: "pending",
  created_at: "2026-12-01T15:05:00Z", reviewed_at: null, reviewer_username: null,
}));
const inspection = ["needs_repair", "healthy", "needs_repair"].map((state, index) => ({
  id: index + 1, state, domain: ["data", "frontend", "backend"][index],
  title: ["Survey ETL", "Async Queue", "Order reconciliation"][index],
  level: "junior", disabled: index === 2, languages: [index === 1 ? "javascript" : "python"],
  questions: 3, parts: index === 0 ? 2 : 3, new_id: null,
  issues: index === 0 ? ["缺少第三阶段"] : index === 2 ? ["缺少排错代码"] : [],
}));

async function mockApi(route) {
  const request = route.request();
  const { pathname, searchParams } = new URL(request.url());
  const reply = (data) => route.fulfill({ json: { code: 200, data } });
  if (pathname.endsWith("/user/me")) return reply(admin);
  if (pathname.endsWith("/karat/filter-options")) {
    return reply({ current_admin: { ...admin, user_id: admin.id }, spms: [], departments: [] });
  }
  if (pathname.endsWith("/karat/overview")) return reply(overview);
  if (pathname.endsWith("/karat/quota-reset-requests")) {
    const status = searchParams.get("status");
    const page = Number(searchParams.get("page"));
    const page_size = Number(searchParams.get("page_size"));
    const filtered = requests.filter((item) => status === "all" || item.status === status);
    return reply({
      page, page_size, total: filtered.length, items: filtered.slice((page - 1) * page_size, page * page_size),
      pending_count: requests.filter((item) => item.status === "pending").length,
    });
  }
  if (pathname.includes("/karat/quota-reset-requests/") && request.method() === "PATCH") {
    const item = requests.find((entry) => entry.id === Number(pathname.split("/").pop()));
    const body = request.postDataJSON();
    decisions.push({ id: item.id, ...body });
    if (item.id === 102) {
      item.status = "expired";
      return route.fulfill({ json: { code: 409, message: "申请已经过期" } });
    }
    Object.assign(item, {
      status: body.decision, reviewed_at: "2026-12-01T15:06:00Z", reviewer_username: admin.username,
    });
    return reply({ id: item.id, status: item.status });
  }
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
  if (pathname.endsWith("/karat/question-sets/maintenance")) {
    if (request.method() === "POST") {
      const body = request.postDataJSON();
      submissions.push(body);
      maintenance.task = {
        action: body.action, task_id: "job-" + submissions.length, status: "PENDING",
        created_at: "2026-12-01T10:00:00Z", model_key: body.model_key || null,
        selected_ids: body.question_set_ids || [1, 2, 3],
        items: inspection.map((item) => body.action === "scan" || body.question_set_ids.includes(item.id)
          ? { ...item, state: "pending", issues: [] } : item),
      };
    } else if (maintenance.task?.status === "PENDING") {
      maintenance.task.status = "COMPLETED";
      maintenance.task.items = structuredClone(inspection);
      if (maintenance.task.action === "repair") {
        Object.assign(maintenance.task.items[0], { state: "repaired", new_id: 61, issues: [], parts: 3 });
        sets[0].verification_status = "superseded";
      }
    }
    return reply(maintenance);
  }
  if (pathname.includes("/karat/question-sets/") && request.method() === "PATCH") {
    const item = sets.find((q) => q.id === Number(pathname.split("/").pop()));
    item.verification_status = request.postDataJSON().verification_status;
    return reply(item);
  }
  return reply({});
}

async function checkQuotaInbox(page, shot) {
  const open = page.getByRole("button", { name: /额度重置申请.*3.*待处理/ });
  await open.click();
  const inbox = page.getByRole("dialog", { name: "开考额度重置申请" });
  const button = (name) => inbox.getByRole("button", { name, exact: true }).first();
  await inbox.getByText("申请人0").waitFor();
  await inbox.getByText("申请时当天已开考 10 场").waitFor();
  assert.ok(await inbox.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await button("同意重置").click();
  await shot("quota-inbox");
  await button("取消").click();
  assert.equal(decisions.length, 0);
  await button("同意重置").click();
  await button("确认重置").click();
  await inbox.getByText("待处理 2 条").waitFor();
  await button("拒绝").click();
  await button("确认拒绝").click();
  await inbox.getByText("待处理 1 条").waitFor();
  await button("同意重置").click();
  await button("确认重置").click();
  await inbox.getByText("申请已经过期").waitFor();
  await inbox.getByText("暂无待处理申请").waitFor();
  await button("查看全部记录").click();
  const rows = inbox.getByRole("listitem");
  for (const decision of ["已同意", "已拒绝", "已过期"]) {
    await rows.getByText(decision, { exact: true }).waitFor();
  }
  assert.equal(await rows.getByRole("button").count(), 0);
  await inbox.getByLabel("申请状态").selectOption("rejected");
  await rows.getByText("申请人1").waitFor();
  assert.equal(await rows.count(), 1);
  await button("关闭申请列表").click();
  await inbox.waitFor({ state: "hidden" });
  assert.deepEqual(decisions, [
    { id: 100, decision: "approved" }, { id: 101, decision: "rejected" }, { id: 102, decision: "approved" },
  ]);
}

async function checkCards(list, expected) {
  const cards = list.locator(cardSelector);
  // Tab activation renders its empty state before the data request resolves.
  await cards.nth(expected - 1).waitFor();
  assert.equal(await cards.count(), expected);
  assert.equal(await list.locator("table, thead, .karat-scrollbar").count(), 0);
  assert.ok(await list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "card list overflow");
  assert.ok(await cards.evaluateAll((items) => items.every((item, i) =>
    item.scrollWidth <= item.clientWidth + 1 &&
    (!i || item.getBoundingClientRect().top >= items[i - 1].getBoundingClientRect().bottom - 1)
  )), "cards must stack vertically and contain their content");
}

async function checkPageScroll(page, table) {
  const viewport = table.locator(".karat-viewport");
  await table.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
  const start = await page.evaluate(() => window.scrollY);
  const box = await viewport.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 120);
  await page.mouse.wheel(0, 560);
  await page.waitForFunction((y) => window.scrollY > y + 500, start);
  assert.ok(await viewport.evaluate((el) =>
    el.scrollHeight <= el.clientHeight + 1 && el.scrollTop === 0
  ), "the page should be the only vertical scroll area");

  const nav = await page.locator("[data-cms-shell] header").first().boundingBox();
  const controls = table.locator(".karat-scroll-tools");
  const tools = await controls.count() ? await controls.boundingBox() : null;
  const header = await table.locator("thead th").first().boundingBox();
  if (tools) assert.ok(Math.abs(tools.y - nav.y - nav.height) < 1, "slider should stay below navigation");
  assert.ok(Math.abs(header.y - nav.y - nav.height - (tools?.height || 0)) < 1,
    "column headers should stay below navigation and slider");
}

async function checkFirstResult(table) {
  const header = await table.locator("thead th").first().boundingBox();
  const row = await table.locator("tbody tr").first().boundingBox();
  assert.ok(row.y >= header.y + header.height - 1 && row.y < 200,
    "the first result should be visible below the column headers");
}

async function checkPhone({ page, main, button, resize, shot, device, engine }) {
  const { width, height } = device.screen;
  const sessionsList = main.locator('[data-table="sessions"]');
  const bank = main.locator('[data-table="bank"]');
  const firstSession = sessionsList.locator(cardSelector).first();
  const firstSet = bank.locator(cardSelector).first();
  // Initial render must work without firing a resize event first.
  await button("场次明细").tap();
  await checkCards(sessionsList, 20);
  assert.ok(await page.evaluate((w) => Math.abs(window.innerWidth - w) <= 1 &&
    document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, width),
  "initial phone viewport must fit the device");
  assert.ok((await firstSession.innerText()).includes(email));
  assert.match(await firstSession.innerText(), /阶段 \/ 进度/);
  assert.match(await firstSession.innerText(), /85 分/);
  await firstSession.getByRole("button", { name: "回放" }).waitFor();
  const sorted = page.waitForRequest((r) => r.url().includes("sort_by=overall_score"));
  await main.getByLabel("场次明细排序字段").selectOption("overall_score");
  await sorted;
  await shot(engine + "-sessions-portrait");

  // A landscape phone crosses the desktop width breakpoint while still using touch.
  await resize(height, width);
  await checkCards(sessionsList, 20);
  assert.equal(await main.getByLabel("场次明细排序字段").inputValue(), "overall_score");
  await firstSession.getByRole("button", { name: "回放" }).tap();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "关闭", exact: true }).tap();
  await dialog.waitFor({ state: "hidden" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await button(/题库健康度与管理|题库管理/).tap();
  await checkCards(bank, 60);
  await main.getByLabel("题库健康度排序字段").selectOption("sessions_count");
  assert.ok((await firstSet.innerText()).includes(title + "60"));
  assert.match(await firstSet.innerText(), /使用场次/);
  await shot(engine + "-bank-landscape");
  await resize(width, height);
  await checkCards(bank, 60);
  assert.equal(await main.getByLabel("题库健康度排序字段").inputValue(), "sessions_count");
  await firstSet.getByRole("button", { name: "停用" }).tap();
  await firstSet.getByRole("button", { name: "启用" }).waitFor();
  await shot(engine + "-bank-portrait");
  await page.evaluate(() => window.scrollTo(0, 0));
  // A previous visit can briefly show cached cards before the refresh starts.
  const refreshed = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith("/karat/sessions"));
  await button("场次明细").tap();
  await refreshed;
  await checkCards(sessionsList, 20);
}

async function checkKaratAdmin(browser, url, device) {
  const context = await browser.newContext({
    ...(device || { viewport: { width: 1440, height: 900 } }),
    serviceWorkers: "block",
  });
  // A stale cached superuser must never expose controls or load privileged lists.
  await context.addInitScript((user) => {
    if (!localStorage.getItem("user_info")) localStorage.setItem("user_info", JSON.stringify(user));
  }, admin);
  const manager = { ...admin, is_superuser: false, is_staff: false, is_karat_admin: true };
  const calls = [];
  const errors = [];
  const session = { ...sessions[0], is_shared: false, share_token: null, phone: "13800000000" };
  const department = { id: 7, name: "公司 A", member_count: 0, is_active: true };
  const supervisor = { user_id: manager.id, username: manager.username, display_name: "王经理", subordinate_count: 0 };
  const scope = [];
  const edits = [];
  const banLogs = [];
  await context.route("**/*", (route) => {
    const request = route.request();
    const { pathname, origin, searchParams } = new URL(request.url());
    if (origin !== url.origin) return route.abort();
    if (!pathname.startsWith("/api/")) return route.continue();
    const reply = (data) => route.fulfill({ json: { code: 200, data } });
    if (pathname === "/api/user/me") return reply(manager);
    if (pathname.startsWith("/api/admin/")) calls.push(request.method() + " " + pathname);
    if (pathname.endsWith("/karat/filter-options")) {
      return reply({
        current_admin: { ...manager, user_id: manager.id },
        spms: [supervisor],
        departments: [department],
        banned_users_count: session.is_exam_banned ? 1 : 0,
      });
    }
    if (pathname.endsWith("/karat/exam-bans")) {
      const view = searchParams.get("view") || "banned";
      const banned_users = session.is_exam_banned
        ? [{ ...session, total_sessions: 1, active_sessions: 0 }]
        : [];
      return reply({
        banned_count: banned_users.length,
        banned_users: view === "banned" ? banned_users : [],
        logs: view === "logs" ? banLogs : [],
        total: view === "banned" ? banned_users.length : banLogs.length,
        page: 1,
        page_size: 20,
      });
    }
    if (pathname.endsWith("/users/2/exam-ban")) {
      if (request.method() === "PUT") {
        const body = request.postDataJSON();
        const now = "2026-12-30T15:00:00Z";
        Object.assign(session, {
          is_exam_banned: body.banned,
          exam_ban_reason: body.banned ? body.reason : null,
          exam_banned_at: body.banned ? now : null,
          exam_banned_by_user_id: body.banned ? manager.id : null,
          exam_banned_by_name: body.banned ? supervisor.display_name : null,
        });
        banLogs.unshift({
          id: banLogs.length + 1,
          target_user_id: 2,
          target_username: session.username,
          target_email: session.email,
          target_real_name: session.real_name,
          target_phone: session.phone,
          target_employee_id: session.employee_id,
          target_department_name: session.department_name,
          target_spm_display_name: session.spm_display_name,
          operator_user_id: manager.id,
          operator_display_name: supervisor.display_name,
          operator_role: "karat_admin",
          action: body.banned ? "ban" : "unban",
          reason: body.reason,
          created_at: now,
        });
      }
      return reply({
        candidate: { ...session, total_sessions: 1, active_sessions: 1 },
        logs: banLogs,
      });
    }
    if (pathname.endsWith("/karat/overview") || pathname.endsWith("/karat/sessions")) {
      const params = new URL(request.url()).searchParams;
      scope.push([pathname.split("/").pop(), params.get("spm_filter"), params.get("department_filter")]);
    }
    if (pathname.endsWith("/users/2/profile")) {
      if (request.method() === "PUT") {
        const edit = request.postDataJSON();
        edits.push(edit);
        supervisor.subordinate_count = 1;
        return reply(Object.assign(session, edit, {
          department_name: department.name, spm_display_name: supervisor.display_name,
        }));
      }
      return reply({ profile: session, departments: [department], spms: [supervisor] });
    }
    if (pathname.endsWith("/sessions/session-0/report")) {
      return reply({ ...sessions[0], transcript: [], part_breakdown: [], dimension_scores: {} });
    }
    if (pathname.endsWith("/sessions/session-0/share") && request.method() === "DELETE") {
      return reply({ is_shared: false });
    }
    if (pathname.endsWith("/sessions/session-0")) {
      return reply({ session, accent: "us", speech_rate: "normal", transcript: [], code_snapshots: [], evaluation: {} });
    }
    if (pathname.endsWith("/sessions/session-0/share") && request.method() === "POST") {
      return reply({ is_shared: true, share_token: "test-link" });
    }
    return mockApi(route);
  });
  const page = await context.newPage();
  // Capture the printable document without sending a print job to the system.
  await page.addInitScript(() => {
    window.print = () => {};
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(new URL("/cms/users", url).href);
    await page.waitForURL(url.href);
    const main = page.locator(".karat-insights");
    await main.locator('[data-table="domains"]').waitFor();
    if (device) await page.getByRole("button", { name: "打开导航菜单" }).click();
    const nav = page.getByRole("navigation", { name: "后台导航" });
    assert.deepEqual(await nav.getByRole("link").allTextContents(), ["Karat 洞察"]);
    if (device) await page.getByRole("button", { name: "关闭菜单" }).click();
    await main.getByRole("button", { name: /额度重置/ }).waitFor();
    assert.equal(await main.getByRole("link", { name: "管理部门" }).count(), 0);
    assert.deepEqual(scope.at(-1), ["overview", "mine", "all"]);
    await main.getByRole("button", { name: "我的考生", exact: true, pressed: true }).waitFor();
    await main.getByRole("button", { name: "查找全部考生" }).waitFor();
    await main.getByRole("button", { name: /场次明细/ }).first().click();
    const rows = main.locator('[data-table="sessions"]');
    await rows.waitFor();
    assert.deepEqual(scope.at(-1), ["sessions", "mine", "all"]);
    const checkScope = async (action, spm, dept) => {
      const responses = ["overview", "sessions"].map((key) => page.waitForResponse((res) => {
        const { pathname, searchParams } = new URL(res.url());
        return pathname.endsWith("/karat/" + key) &&
          searchParams.get("spm_filter") === spm && searchParams.get("department_filter") === dept;
      }));
      await action();
      await Promise.all(responses);
    };
    await checkScope(() => main.getByRole("button", { name: "全部考生" }).click(), "all", "all");
    await checkScope(() => main.getByLabel("按部门或公司筛选").selectOption("7"), "all", "7");
    await checkScope(() => main.getByLabel("按指定 SPM 筛选").selectOption("1"), "1", "7");
    await checkScope(() => main.getByRole("button", { name: "未关联 SPM" }).click(), "unassigned", "7");
    await main.locator('[data-table="sessions"]').getByRole("button", { name: "回放" }).first().click();
    const drawer = page.getByRole("dialog", { name: "Karat 场次全景回放" });
    await drawer.getByRole("button", { name: "编辑考生资料" }).click();
    const edit = page.getByRole("dialog", { name: "维护考生档案与上级归属" });
    await edit.getByLabel("真实姓名（选填）").fill("张晓");
    await edit.getByLabel("工号（选填）").fill("A-010");
    await edit.getByLabel("公司 / 部门（选填）").selectOption("7");
    await edit.getByRole("button", { name: "设为我的考生" }).click();
    assert.equal(await edit.getByLabel("直属上级 SPM（选填）").inputValue(), "1");
    assert.ok(await edit.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await edit.getByRole("button", { name: "保存更新" }).click();
    await edit.waitFor({ state: "hidden" });
    assert.deepEqual(edits, [{ real_name: "张晓", employee_id: "A-010", department_id: 7, spm_user_id: 1 }]);
    await drawer.getByText(/张晓.*A-010/).waitFor();
    await drawer.getByText(/SPM：王经理/).waitFor();
    await drawer.getByRole("button", { name: "禁止创建新考试" }).click();
    const banModal = page.getByRole("dialog", { name: "考生开考权限与审计追溯" });
    await banModal.getByText(/不受禁考影响/).waitFor();
    await banModal.getByLabel(/禁考原因备注/).fill("疑似外部乱填资料");
    await banModal.getByRole("button", { name: "确认禁止创建新考试" }).click();
    await banModal.getByText("当前处于禁考状态").waitFor();
    await banModal.getByText(/操作人：王经理/).waitFor();
    await banModal.getByRole("button", { name: "关闭", exact: true }).first().click();
    await banModal.waitFor({ state: "hidden" });
    await drawer.getByText(/当前账号已禁考 · 操作人：王经理/).waitFor();
    await drawer.getByRole("button", { name: "开启并复制分享链接" }).click();
    await drawer.getByRole("link", { name: "预览分享页" }).waitFor();
    await drawer.getByRole("button", { name: "关闭分享" }).click();
    await drawer.getByRole("button", { name: "开启并复制分享链接" }).waitFor();
    const download = page.waitForEvent("download");
    await drawer.getByRole("button", { name: "导出 MD" }).click();
    const report = await fs.readFile(await (await download).path(), "utf8");
    await drawer.getByRole("button", { name: "导出 PDF" }).click();
    const printable = await page.frameLocator('iframe[aria-hidden="true"]').locator("body").textContent();
    for (const text of ["张晓 · A-010", "公司 A", "王经理", "13800000000", email]) {
      assert.ok(report.includes(text), "Missing report metadata: " + text);
      assert.ok(printable.includes(text), "Missing printable report metadata: " + text);
    }
    await drawer.getByRole("button", { name: "关闭", exact: true }).click();
    await main.getByRole("button", { name: /禁考审计.*1/ }).click();
    const auditDrawer = page.getByRole("dialog", { name: "考生禁考管理与操作审计" });
    await auditDrawer.getByText("张晓").waitFor();
    await auditDrawer.getByText(/操作人：王经理/).waitFor();
    await auditDrawer.getByRole("button", { name: "管理 / 解除禁考" }).click();
    const unbanModal = page.getByRole("dialog", { name: "考生开考权限与审计追溯" });
    await unbanModal.getByLabel(/解除禁考备注/).fill("已核实身份");
    await unbanModal.getByRole("button", { name: "解除禁考（恢复开考）" }).click();
    await unbanModal.getByText("正常可开考").waitFor();
    await unbanModal.getByRole("button", { name: "关闭", exact: true }).first().click();
    await unbanModal.waitFor({ state: "hidden" });
    await auditDrawer.getByRole("button", { name: "操作审计流水", exact: true }).click();
    await auditDrawer.getByText("禁止创建新考试").waitFor();
    await auditDrawer.getByText("恢复开考权限").waitFor();
    await auditDrawer.getByText("已核实身份").waitFor();
    await auditDrawer.getByRole("button", { name: "关闭禁考审计抽屉" }).click();
    await auditDrawer.waitFor({ state: "hidden" });
    await main.getByRole("button", { name: /题库健康度与管理|题库管理/ }).first().click();
    const bank = main.locator('[data-table="bank"]');
    await bank.getByText(title + "1", { exact: true }).first().waitFor();
    await bank.getByRole("button", { name: "停用", exact: true }).first().waitFor();
    await main.getByText("AI 题库检查与修复", { exact: true }).waitFor();
    const allowed = new Set([
      "GET /api/admin/karat/overview", "GET /api/admin/karat/sessions",
      "GET /api/admin/karat/sessions/session-0", "POST /api/admin/karat/sessions/session-0/share",
      "GET /api/admin/karat/question-sets", "GET /api/admin/karat/question-sets/maintenance",
      "GET /api/admin/karat/filter-options", "GET /api/admin/karat/quota-reset-requests",
      "GET /api/admin/karat/users/2/profile", "PUT /api/admin/karat/users/2/profile",
      "GET /api/admin/karat/users/2/exam-ban", "PUT /api/admin/karat/users/2/exam-ban",
      "GET /api/admin/karat/exam-bans",
      "DELETE /api/admin/karat/sessions/session-0/share", "GET /api/admin/karat/sessions/session-0/report",
    ]);
    assert.deepEqual(new Set(calls), allowed);
    manager.is_karat_admin = false;
    await page.reload();
    await page.waitForURL(new URL("/", url).href);
    assert.equal(await main.count(), 0);
    const avatar = page.getByTitle(manager.username, { exact: true });
    await avatar.click();
    assert.equal(await page.getByRole("button", { name: /后台数据管理|Karat 洞察/ }).count(), 0);
    manager.is_karat_admin = true;
    await page.reload();
    await avatar.click();
    await page.getByRole("button", { name: "Karat 洞察", exact: true }).click();
    await page.waitForURL(url.href);
    await main.locator('[data-table="domains"]').waitFor();
    assert.deepEqual(new Set(calls), allowed);
    assert.deepEqual(errors, []);
    console.log("Karat navigation, team scope, profile edits, export, sharing and role revocation passed");
  } finally {
    await context.close();
  }
}

async function main() {
  const out = process.env.CMS_SCREENSHOTS;
  if (out) await fs.mkdir(out, { recursive: true });
  const engine = process.env.CMS_MOBILE_ENGINE;
  if (engine) assert.ok(["webkit", "chromium"].includes(engine), "Unsupported mobile engine");
  const device = engine && devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"];
  const url = new URL("/cms/karat", process.env.CMS_BASE_URL || "http://localhost:3000");
  const browser = engine === "webkit" ? await webkit.launch() :
    await chromium.launch({ channel: process.env.CMS_BROWSER || (engine ? undefined : "msedge") });
  try {
    await checkKaratAdmin(browser, url, device);
    const context = await browser.newContext({
      ...(device || { viewport: { width: 1440, height: 900 }, hasTouch: true }),
      serviceWorkers: "block",
    });
    await context.route("**/*", (route) => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin !== url.origin) return route.abort();
      return requestUrl.pathname.startsWith("/api/") ? mockApi(route) : route.continue();
    });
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
        await main.locator(".karat-cards").first().waitFor();
        assert.equal(await main.locator("[data-table] table").count(), 0);
        assert.ok(await main.locator(cardSelector).evaluateAll((nodes) =>
          nodes.every((el) => el.scrollWidth <= el.clientWidth + 1)
        ), "cards overflow at width " + width);
      }
    };

    await page.goto(url.href);
    await main.locator('[data-table="domains"]').waitFor();
    await checkQuotaInbox(page, shot);
    if (device) {
      await checkPhone({ page, main, button, resize, shot, device, engine });
      assert.deepEqual(errors, []);
      console.log("Karat CMS mobile cards, rotation, sorting and actions passed on " + engine);
      return;
    }
    await resize(320, 640);
    await shot("mobile-overview");
    await main.locator('[aria-label="岗位方向排序字段"]').selectOption("sessions");
    const domains = main.locator('[data-table="domains"]');
    await checkCards(domains, 2);
    await checkCards(main.locator('[data-table="learners"]'), 1);
    assert.match(await domains.locator(cardSelector).first().innerText(), /后端/);
    await domains.locator(cardSelector).last().tap();
    const sessionsTable = main.locator('[data-table="sessions"]');
    await sessionsTable.waitFor();
    await button("筛选").tap();
    assert.equal(await main.getByLabel("岗位方向", { exact: true }).inputValue(), "data");
    await main.getByRole("button", { name: "重置", exact: true }).tap();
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
    await checkPageScroll(page, sessionsTable);
    await shot("desktop-sessions-scrolled");
    await slider.press("Home");
    await page.waitForFunction(() => document.querySelector('.karat-scrollbar').value === "0");
    await button("筛选 题目").click();
    const filter = page.getByRole("dialog", { name: "筛选题目与考试配置" });
    await filter.waitFor();
    await page.evaluate(() => window.scrollBy({ top: 440, behavior: "instant" }));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const trigger = await button("筛选 题目").boundingBox();
    const popover = await filter.boundingBox();
    assert.ok(popover.y >= trigger.y + trigger.height && popover.y < trigger.y + trigger.height + 16,
      "the open filter should follow its pinned column");
    await page.keyboard.press("Escape");
    await button("下一页").click();
    await row.getByText("林晓 21").waitFor();
    await checkFirstResult(sessionsTable);
    await button("上一页").click();
    await row.getByText("林晓 1", { exact: true }).waitFor();
    await resize(1920, 1080);
    assert.ok((await main.boundingBox()).width > 1280);
    await resize(2560, 1080);
    assert.equal(await slider.count(), 0);
    await checkPageScroll(page, sessionsTable);
    await resize(1280, 480);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await button("筛选 题目").click();
    await page.getByRole("dialog", { name: "筛选题目与考试配置" }).getByLabel("岗位方向").selectOption("data");
    await row.getByText("林晓 1", { exact: true }).waitFor();
    await checkFirstResult(sessionsTable);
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
    await checkCards(sessionsTable, 20);
    const sessionCard = sessionsTable.locator(cardSelector).first();
    await sessionCard.getByText("回放").tap();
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
    await sessionCard.getByText("回放").scrollIntoViewIfNeeded();
    await shot("mobile-actions");
    await button("下一页").tap();
    await sessionCard.getByText("林晓 21").waitFor();
    assert.ok((await sessionCard.boundingBox()).y < 200);
    await button("题库管理").tap();
    const bank = main.locator('[data-table="bank"]');
    await bank.waitFor();
    await resize(320, 640);
    await button("筛选").tap();
    await shot("mobile-filters");
    await main.getByLabel("题组方向").selectOption("data");
    await checkCards(bank, 30);
    await button("收起").tap();
    await main.getByLabel("题库健康度排序字段").selectOption("sessions_count");
    assert.match(await bank.locator(cardSelector).first().innerText(), /分析与异常订单排查59/);
    await button("停用").tap();
    await button("启用").waitFor();
    await main.getByRole("searchbox").fill("no match");
    await bank.getByText("没有匹配筛选条件的题组。").waitFor();
    await main.getByRole("searchbox").fill("");
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await resize(390);
    await shot("mobile-bank");
    await resize(1280);
    await checkPageScroll(page, bank);
    await bank.getByRole("slider").press("End");
    assert.ok(await bank.locator(".karat-viewport").evaluate((el) =>
      el.scrollLeft > 0 && el.scrollTop === 0));
    await shot("desktop-bank");
    await bank.getByRole("button", { name: /按题组名称排序/ }).click();
    await bank.locator('th[aria-sort="ascending"]').waitFor();
    await checkFirstResult(bank);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const panel = main.locator("details").filter({ hasText: "AI 题库检查与修复" });
    await panel.locator("summary").click();
    await button("开始检查").click();
    await panel.getByText("缺少第三阶段").waitFor();
    assert.deepEqual(submissions, [{ action: "scan" }]);
    assert.equal(await panel.getByRole("checkbox").count(), 3);
    assert.equal(await panel.getByLabel("修复模型").inputValue(), "model-a");
    await panel.getByLabel("修复模型").selectOption("model-b");
    await panel.getByLabel("全选可修复题组").check();
    await panel.getByLabel("选择题组 #3").uncheck();
    await button("修复所选（1）").click();
    await panel.getByText(/确认使用 Model B 修复 1 套/).waitFor();
    await button("取消").click();
    assert.equal(submissions.length, 1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("desktop-maintenance");
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await resize(320, 700);
    await button("修复所选（1）").tap();
    await resize(390);
    await shot("mobile-maintenance");
    await button("确认修复").tap();
    await panel.getByText(/修复中 0 \/ 1/).waitFor();
    await button("场次明细").tap();
    await button("题库管理").tap();
    await panel.locator("summary").tap();
    await panel.getByText("已修复 → #61").waitFor();
    await bank.getByText("仅供回放").waitFor();
    await main.getByRole("searchbox").fill("#1");
    await checkCards(bank, 1);
    assert.equal(await bank.locator(cardSelector).getByRole("button").count(), 0);
    await main.getByRole("searchbox").fill("");
    assert.deepEqual(submissions, [{ action: "scan" }, {
      action: "repair", source_task_id: "job-1", model_key: "model-b", question_set_ids: [1],
    }]);
    assert.equal(await panel.getByLabel("选择题组 #1").count(), 0);
    await resize(320);
    assert.deepEqual(errors, []);
    console.log("Karat CMS quota decisions, layout, scrolling, mobile actions, replay and bank maintenance passed");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
