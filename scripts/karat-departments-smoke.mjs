// Run against a local frontend with CMS_BASE_URL and optional CMS_PLAYWRIGHT_MODULE.
// All browser API traffic is mocked with fictional accounts and departments.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const loadModule = createRequire(import.meta.url);
const { chromium, webkit, devices } = loadModule(process.env.CMS_PLAYWRIGHT_MODULE || "playwright");
const url = new URL("/cms/karat-departments", process.env.CMS_BASE_URL || "http://localhost:3000");
const endpoint = "/api/admin/karat/departments";
const admin = { id: 1, username: "测试管理员", email: "test@example.org", is_superuser: true };
const manager = { ...admin, is_superuser: false, is_karat_admin: true };
const learner = { ...manager, is_karat_admin: false };
const button = (root, name) => root.getByRole("button", { name, exact: true });

async function checkAccess(browser, user, mobile, theme = "light") {
  const context = await browser.newContext({
    ...(mobile || { viewport: { width: 1440, height: 900 } }),
    serviceWorkers: "block",
  });
  const departments = [{
    id: 11, name: "示例公司", description: "LongDepartmentDescription".repeat(6),
    sort_order: 0, is_active: true, member_count: 7, created_at: "2026-12-01T00:00:00Z",
  }];
  const requests = [];
  const errors = [];
  try {
    // The cached role may be stale. Only /user/me grants access to this page.
    await context.addInitScript(({ cached, theme }) => {
      localStorage.setItem("user_info", JSON.stringify(cached));
      localStorage.setItem("theme", theme);
    }, { cached: admin, theme });
    await context.route("**/*", (route) => {
      const request = route.request();
      const { origin, pathname } = new URL(request.url());
      if (origin !== url.origin) return route.abort();
      if (!pathname.startsWith("/api/")) return route.continue();
      const reply = (data) => route.fulfill({ json: { code: 200, data } });
      if (pathname === "/api/user/me") return reply(user);
      if (pathname.endsWith("/karat/filter-options")) {
        return reply({ current_admin: { ...user, user_id: user.id }, departments: [], spms: [] });
      }
      if (pathname.endsWith("/karat/overview")) {
        return reply({
          total_sessions: 0, unique_users: 0, avg_tokens_per_session: 0,
          funnel: [], dimension_averages: {}, interview_language_breakdown: [],
          mode_breakdown: [], domain_stats: [], daily_trend: [], top_learners: [],
          recent_coach_questions: [],
        });
      }
      if (pathname.endsWith("/karat/quota-reset-requests")) return reply({ pending_count: 0, items: [] });
      if (!pathname.startsWith(endpoint)) return reply({});
      const method = request.method();
      const body = request.postData() ? request.postDataJSON() : null;
      requests.push({ method, pathname, body });
      if (!user.is_superuser) return route.fulfill({ status: 403, json: { code: 403 } });
      if (pathname === endpoint && method === "GET") return reply(departments);
      if (pathname === endpoint && method === "POST") {
        const created = { ...body, id: 12, member_count: 0, created_at: "2026-12-02T00:00:00Z" };
        departments.push(created);
        return reply(created);
      }
      const index = departments.findIndex((item) => pathname === endpoint + "/" + item.id);
      if (index !== -1 && method === "PATCH") return reply(Object.assign(departments[index], body));
      if (index !== -1 && method === "DELETE") {
        const [removed] = departments.splice(index, 1);
        return reply({ id: removed.id, deleted: true });
      }
      return route.fulfill({ status: 404, json: { code: 404 } });
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.goto(url.href);
    if (user.is_superuser) {
      await checkCrud(page, requests, mobile, theme);
    } else {
      const destination = user.is_karat_admin ? "/cms/karat" : "/";
      await page.waitForURL(new URL(destination, url).href);
      if (user.is_karat_admin) await page.locator(".karat-insights").waitFor();
      assert.equal(await page.locator('a[href="/cms/karat-departments"]').count(), 0);
      assert.deepEqual(requests, [], "department API called before role verification");
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function checkFocusedField(field, theme) {
  await field.focus();
  const contrast = await field.evaluate((input) => {
    // Convert Tailwind's OKLCH colors to sRGB before comparing luminance.
    const ctx = document.createElement("canvas").getContext("2d");
    const luminance = (color) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (byte) => {
        const s = byte / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(input);
    return (luminance(style.color) + 0.05) / (luminance(style.backgroundColor) + 0.05);
  });
  assert.ok((theme === "dark" ? contrast : 1 / contrast) >= 4.5, `Unreadable focused field in ${theme} mode: ${field}`);
}

async function checkCrud(page, requests, mobile, theme) {
  const main = page.locator("#cms-main");
  const table = main.locator('table[aria-label="Karat 部门与公司"]');
  const rows = table.locator("tbody tr");
  const row = (name) => rows.filter({ has: page.getByText(name, { exact: true }) });
  await row("示例公司").waitFor();
  assert.ok(requests.some((entry) => entry.method === "GET" && entry.pathname === endpoint));
  if (!mobile) await page.getByRole("link", { name: "Karat 部门管理" }).waitFor();
  const search = main.getByRole("searchbox");
  await search.fill("不存在的公司");
  await checkFocusedField(search, theme);
  await main.getByText("没有匹配的部门记录。").waitFor();
  await button(main, "新增部门 / 公司").click();
  const create = page.getByRole("dialog", { name: "新增部门或公司" });
  await create.waitFor();
  assert.ok(await create.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), "form overflow");
  assert.ok(await create.getByRole("checkbox").isChecked());
  const initial = { name: "公司甲", description: "测试批次", sort_order: -5, is_active: true };
  await create.getByLabel(/公司名称/).fill(" 公司甲 ");
  await create.getByLabel(/备注说明/).fill(initial.description);
  await create.getByRole("spinbutton").fill(String(initial.sort_order));
  for (const field of await create.locator('input:not([type="checkbox"])').all()) {
    await checkFocusedField(field, theme);
  }
  await button(create, "立即创建").click();
  await row(initial.name).waitFor();
  assert.equal(await search.inputValue(), "");
  assert.equal(await rows.count(), 2);
  assert.equal(await rows.first().locator("td").first().innerText(), initial.name);

  await button(row(initial.name), "编辑").click();
  const edit = page.getByRole("dialog", { name: "编辑部门或公司" });
  assert.equal(await edit.getByLabel(/备注说明/).inputValue(), initial.description);
  const renamed = "示例研发部-" + "ExampleTeam".repeat(6);
  await edit.getByLabel(/公司名称/).fill(renamed);
  await checkFocusedField(edit.getByLabel(/公司名称/), theme);
  await button(edit, "保存修改").click();
  const current = row(renamed);
  await current.waitFor();
  if (mobile) {
    assert.ok(await page.evaluate((width) => Math.abs(innerWidth - width) <= 1 &&
      document.documentElement.scrollWidth <= width + 1, mobile.viewport.width), "phone page overflow");
    assert.ok(await table.evaluate((node) =>
      node.scrollWidth <= node.parentElement.clientWidth + 1 &&
      Array.from(node.querySelectorAll("tbody tr")).every((r) => r.scrollWidth <= r.clientWidth + 1)
    ), "phone department list overflow");
  }
  await button(current, "停用").click();
  await current.getByText("已停用", { exact: true }).waitFor();
  await button(current, "启用").click();
  await current.getByText("启用中", { exact: true }).waitFor();
  for (const accept of [false, true]) {
    const confirmation = page.waitForEvent("dialog");
    const click = button(current, "删除").click();
    const dialog = await confirmation;
    const prompt = dialog.message();
    if (accept) await dialog.accept();
    else await dialog.dismiss();
    await click;
    assert.ok(prompt.includes(renamed) && prompt.includes("0 名用户"), "deletion warning");
    if (!accept) assert.equal(requests.filter((r) => r.method === "DELETE").length, 0);
  }
  await current.waitFor({ state: "detached" });
  assert.equal(await rows.count(), 1);
  await row("示例公司").waitFor();
  const item = endpoint + "/12";
  assert.deepEqual(requests.filter((r) => r.method !== "GET"), [
    { method: "POST", pathname: endpoint, body: initial },
    { method: "PATCH", pathname: item, body: { ...initial, name: renamed } },
    { method: "PATCH", pathname: item, body: { is_active: false } },
    { method: "PATCH", pathname: item, body: { is_active: true } },
    { method: "DELETE", pathname: item, body: null },
  ]);
}

const engine = process.env.CMS_MOBILE_ENGINE;
const browser = engine === "webkit" ? await webkit.launch() :
  await chromium.launch({ channel: process.env.CMS_BROWSER || (engine ? undefined : "msedge") });
try {
  await checkAccess(browser, admin);
  await checkAccess(browser, admin, undefined, "dark");
  const phone = devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"];
  await checkAccess(browser, admin, { ...phone, viewport: { width: 360, height: 800 } }, "dark");
  await checkAccess(browser, manager);
  await checkAccess(browser, learner);
  console.log("Karat department CRUD, focused input contrast, desktop and mobile layout, manager and learner redirects passed");
} finally {
  await browser.close();
}
