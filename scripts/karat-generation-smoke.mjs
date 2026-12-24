// Run against a local Next.js server. All API calls use fixtures, including AI and sandbox tasks.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const loadModule = createRequire(import.meta.url);
const { chromium } = loadModule(process.env.CMS_PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ channel: process.env.CMS_BROWSER || "msedge" });

try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const user = { id: 25, username: "Learner", email: "example@example.com" };
  await context.addInitScript((profile) => {
    localStorage.setItem("user_info", JSON.stringify(profile));
  }, user);
  const options = {
    domains: [
      { key: "backend", label: "后端工程", default_language: "python", languages: ["python", "java"] },
      { key: "data", label: "数据工程", default_language: "sql", languages: ["sql", "python"] },
    ],
    levels: [{ key: "mid", label: "Mid" }],
    templates: [1, 2, 3].map((n) => ({
      key: "coding_" + n, label: n + " 道代码题", duration_seconds: 2700, max_coding_parts: n,
    })),
    models: [{ key: "test", name: "Test" }],
    defaults: { interviewer_model_key: "test", evaluator_model_key: "test" },
    question_sets: [],
  };
  const submitted = [];
  let polls = 0;
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (pathname === "/api/karat/options") return reply(options);
    if (pathname === "/api/karat/history") return reply([]);
    if (pathname === "/api/karat/question-sets/generate") {
      submitted.push(request.postDataJSON());
      return reply({ task_id: "task-" + submitted.length, status: "PENDING" });
    }
    if (pathname.startsWith("/api/karat/task/")) {
      if (++polls === 1) return reply({}, 503);
      if (polls === 2) return reply({ status: "PROCESSING" });
      if (pathname.endsWith("/task-3")) {
        return reply({ status: "FAILED", error: "题组未通过校验，请重试" });
      }
      const id = submitted.length;
      const { language, domain, level } = submitted.at(-1);
      options.question_sets.push({ id, title: "Task " + id, domain, level, supported_languages: [language] });
      return reply({ status: "COMPLETED", result: { question_set_id: id } });
    }
    if (pathname === "/api/karat/sessions") return reply({ error: "Test only" }, 400);
    return reply({ code: 200, data: pathname.endsWith("/user/me") ? user : {} });
  });
  await page.goto((process.env.CMS_BASE_URL || "http://localhost:3000") + "/karat");
  const language = page.getByLabel("编程语言", { exact: true });
  const selection = page.getByLabel("套题选择", { exact: true });
  const topic = page.getByPlaceholder(/输入考点主题/);
  const generate = page.getByRole("button", { name: "AI 生成新题", exact: true });
  await language.selectOption("java");
  await topic.fill("  cache  ");
  await generate.click();
  await page.getByText("新题通过校验", { exact: false }).waitFor();
  assert.deepEqual(submitted, [
    { domain: "backend", level: "mid", language: "java", focus_topic: "cache", model_key: "test" },
  ]);
  assert.equal(await selection.inputValue(), "1");
  assert.equal(await topic.inputValue(), "");
  const start = page.waitForRequest((req) => req.url().endsWith("/api/karat/sessions"));
  await page.getByRole("button", { name: "开始全中文模拟" }).click();
  const session = (await start).postDataJSON();
  assert.equal(session.language, "java");
  assert.equal(session.template_type, "coding_1");
  assert.equal(session.question_set_id, 1);

  await page.getByRole("button", { name: "数据工程" }).click();
  await generate.click();
  await topic.fill("下一套题");
  await language.selectOption("python");
  await page.getByText("新题已入库，已保留当前考试配置").waitFor();
  assert.equal(submitted[1].language, "sql");
  assert.equal(await language.inputValue(), "python");
  assert.equal(await topic.inputValue(), "下一套题");
  await language.selectOption("sql");
  assert.equal(await selection.inputValue(), "");
  await selection.selectOption("2");

  await generate.click();
  await page.getByText("题组未通过校验，请重试").waitFor();
  assert.equal(await selection.inputValue(), "2");
  assert.equal(await topic.inputValue(), "下一套题");
  assert.equal(await generate.isEnabled(), true);
  assert.deepEqual(errors, []);
  console.log("Karat generation, polling recovery, language selection and failure handling passed");
} finally {
  await browser.close();
}
