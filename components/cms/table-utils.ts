export type SortOrder = "asc" | "desc";

export interface SortState<T extends string = string> {
  sortBy: T | "";
  sortOrder: SortOrder;
}

export function toggleSortState<T extends string>(
  current: SortState<T>,
  nextKey: T,
  defaultOrder: SortOrder = "desc",
): SortState<T> {
  if (current.sortBy === nextKey) {
    return {
      sortBy: nextKey,
      sortOrder: current.sortOrder === "desc" ? "asc" : "desc",
    };
  }
  return {
    sortBy: nextKey,
    sortOrder: defaultOrder,
  };
}

export function compareNullableValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  order: SortOrder,
): number {
  const aMissing =
    a === null || a === undefined || (typeof a === "number" && Number.isNaN(a));
  const bMissing =
    b === null || b === undefined || (typeof b === "number" && Number.isNaN(b));

  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  let diff = 0;
  if (typeof a === "number" && typeof b === "number") {
    diff = a - b;
  } else {
    diff = String(a).localeCompare(String(b), "zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
  }

  return order === "asc" ? diff : -diff;
}

export function sortClientItems<T>(
  items: readonly T[],
  getValue: (item: T) => string | number | null | undefined,
  order: SortOrder,
): T[] {
  return [...items].sort((a, b) =>
    compareNullableValues(getValue(a), getValue(b), order),
  );
}

export function parseOptionalNonNegativeInt(
  raw: string | undefined,
): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return undefined;
  return parsed;
}

const pad2 = (value: number) => String(value).padStart(2, "0");

export function toDateTimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export type RelativeDatePreset = "today" | "24h" | "7d" | "30d";

export function getRelativeDateTimeRange(
  preset: RelativeDatePreset,
  now: Date = new Date(),
): { startAt: string; endAt: string } {
  const start = new Date(now.getTime());
  if (preset === "today") {
    start.setHours(0, 0, 0, 0);
  } else if (preset === "24h") {
    start.setTime(now.getTime() - 24 * 60 * 60 * 1000);
  } else if (preset === "7d") {
    start.setTime(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else {
    start.setTime(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return {
    startAt: toDateTimeLocalValue(start),
    endAt: "",
  };
}
