import type { LineItemBudgetDto } from "@nirman/shared";

const DAY = 86_400_000;
const GRID_WIDTH = 100;

function day(value: string | null): number {
  return value ? Date.parse(value.slice(0, 10)) / DAY : NaN;
}

export function timelineRows(projectStart: string, projectEnd: string, items: LineItemBudgetDto[]) {
  const dates = [day(projectStart), day(projectEnd), ...items.flatMap((item) => [day(item.startDate), day(item.dueDate)])].filter(Number.isFinite);
  const first = Math.min(...dates);
  const last = Math.max(...dates);
  const span = last - first + 1;
  const rows = items.map((item) => {
    const start = day(item.startDate);
    const end = day(item.dueDate);
    const firstColumn = 1 + Math.floor((start - first) / span * GRID_WIDTH);
    const endColumn = 1 + Math.ceil((end - first + 1) / span * GRID_WIDTH);
    return { item, columns: start <= end ? `${firstColumn} / ${endColumn}` : null };
  });
  return {
    rows,
    start: dates.length ? new Date(first * DAY).toISOString() : null,
    end: dates.length ? new Date(last * DAY).toISOString() : null,
  };
}
