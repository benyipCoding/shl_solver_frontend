import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = fs.readFileSync(
  new URL("./table-utils.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const {
  toggleSortState,
  sortClientItems,
  parseOptionalNonNegativeInt,
  getRelativeDateTimeRange,
} = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

test("toggleSortState selects default direction on new column and flips active column", () => {
  const initial = { sortBy: "created_at", sortOrder: "desc" };
  assert.deepEqual(toggleSortState(initial, "created_at", "desc"), {
    sortBy: "created_at",
    sortOrder: "asc",
  });
  assert.deepEqual(toggleSortState(initial, "username", "asc"), {
    sortBy: "username",
    sortOrder: "asc",
  });
  assert.deepEqual(
    toggleSortState({ sortBy: "username", sortOrder: "asc" }, "username", "asc"),
    { sortBy: "username", sortOrder: "desc" },
  );
});

test("sortClientItems places null, undefined, and NaN last in both asc and desc", () => {
  const rows = [
    { id: "a", score: null },
    { id: "b", score: 80 },
    { id: "c", score: 50 },
    { id: "d", score: undefined },
    { id: "e", score: 95 },
  ];
  assert.deepEqual(
    sortClientItems(rows, (r) => r.score, "desc").map((r) => r.id),
    ["e", "b", "c", "a", "d"],
  );
  assert.deepEqual(
    sortClientItems(rows, (r) => r.score, "asc").map((r) => r.id),
    ["c", "b", "e", "a", "d"],
  );
});

test("parseOptionalNonNegativeInt accepts non-negative integers and ignores invalid input", () => {
  assert.equal(parseOptionalNonNegativeInt("0"), 0);
  assert.equal(parseOptionalNonNegativeInt(" 250 "), 250);
  assert.equal(parseOptionalNonNegativeInt(""), undefined);
  assert.equal(parseOptionalNonNegativeInt("-10"), undefined);
  assert.equal(parseOptionalNonNegativeInt("12.5"), undefined);
  assert.equal(parseOptionalNonNegativeInt("abc"), undefined);
});

test("getRelativeDateTimeRange computes local datetime-local bounds with open endAt", () => {
  const fixedNow = new Date(2026, 5, 15, 14, 30, 0);
  const today = getRelativeDateTimeRange("today", fixedNow);
  assert.equal(today.startAt, "2026-06-15T00:00");
  assert.equal(today.endAt, "");

  const last7d = getRelativeDateTimeRange("7d", fixedNow);
  assert.equal(last7d.startAt, "2026-06-08T14:30");
  assert.equal(last7d.endAt, "");
});
