import type { SkillCategory } from '../../i18n/types';

export interface Point { readonly x: number; readonly y: number }
export interface Rect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** Cell pitch. Cells draw 113x129 so neighbours share a hairline. */
export const CELL = { width: 112, height: 128 } as const;

const COLUMNS = 15;
const AI_ROW = 6;

/** Gutters added after a column: between the blocks of the table. */
const GUTTER_AFTER: Readonly<Record<number, number>> = { 2: 22, 7: 12, 12: 22 };
const AI_ROW_GAP = 62;

/** Left edge of a column, 1 to 15. */
export function columnX(column: number): number {
  let x = 0;
  for (let c = 1; c < column; c++) x += CELL.width + (GUTTER_AFTER[c] ?? 0);
  return x;
}

/** Top edge of a row, 1 to 5. Row 6 is the AI row. */
export function rowY(row: number): number {
  return row <= 5 ? (row - 1) * CELL.height : 5 * CELL.height + AI_ROW_GAP;
}

export const SHEET = { width: columnX(COLUMNS) + CELL.width, height: rowY(AI_ROW) + CELL.height } as const;

export const AI_STRIP_X = 302;

type Slot = readonly [column: number, row: number];

function grid(c0: number, c1: number, r0: number, r1: number): Slot[] {
  const slots: Slot[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) slots.push([c, r]);
  return slots;
}

export const PLACEMENT: Readonly<Record<SkillCategory, ReadonlyArray<Slot>>> = {
  frontend: grid(3, 7, 3, 5),
  backend: grid(8, 12, 3, 5),
  mobile: [[1, 1], [1, 2], [2, 2], [1, 3], [2, 3]],
  tools: grid(1, 2, 4, 5),
  devops: [[15, 1], [13, 2], [14, 2], [15, 2], [13, 3], [14, 3], [15, 3]],
  cloud: [[13, 4], [14, 4], [15, 4], [13, 5], [14, 5]],
  ai: [[0, AI_ROW], [1, AI_ROW], [2, AI_ROW], [3, AI_ROW], [4, AI_ROW], [5, AI_ROW]],
};

export function cellPosition(category: SkillCategory, slot: number): Point {
  const [column, row] = PLACEMENT[category][slot];
  if (category === 'ai') return { x: AI_STRIP_X + slot * CELL.width, y: rowY(AI_ROW) };
  return { x: columnX(column), y: rowY(row) };
}

export function blockBounds(category: SkillCategory): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  PLACEMENT[category].forEach((_, slot) => {
    const { x, y } = cellPosition(category, slot);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + CELL.width);
    y1 = Math.max(y1, y + CELL.height);
  });
  return { x0, y0, x1, y1 };
}

export interface GridRange { readonly c0: number; readonly c1: number; readonly r0: number; readonly r1: number }

/** Column and row span of a series on the table. `null` for the AI row ("Row *"). */
export function seriesRange(category: SkillCategory): GridRange | null {
  if (category === 'ai') return null;
  const slots = PLACEMENT[category];
  const columns = slots.map(([c]) => c);
  const rows = slots.map(([, r]) => r);
  return { c0: Math.min(...columns), c1: Math.max(...columns), r0: Math.min(...rows), r1: Math.max(...rows) };
}

export const CAPTIONS: Readonly<Record<SkillCategory, { readonly x: number; readonly y: number; readonly stacked?: true; readonly width?: number; readonly alignEnd?: true }>> = {
  frontend: { x: 246, y: 235 },
  backend: { x: 818, y: 235 },
  mobile: { x: 122, y: 84, stacked: true },
  devops: { x: 1400, y: 107 },
  tools: { x: 0, y: 652 },
  cloud: { x: 1400, y: 652 },
  ai: { x: 0, y: 760, width: 258, alignEnd: true },
};

export const FURNITURE = {
  intro: { x: 246, y: -4, w: 589 },
  key: { x: 869, y: 0, w: 509, h: 236 },
  legend: { x: 869, y: 2, w: 509 },
  /** Sits on the sheet's bottom edge (y + h = SHEET.height) and grows upward. */
  note: { x: 1010, y: 702, w: 726, h: 128 },
  /** Highest top a grown note may reach: the band above `note` down to here is clear of every block and caption. */
  noteTopLimit: 668,
  aiLead: { x: 268, y: 766, w: 26 },
  registration: [[-40, -40], [1776, -40], [-40, 870], [1776, 870]],
} as const;

export interface RulerMark { readonly label: string; readonly at: number; readonly index: number }

export function rulerMarks(): { columns: RulerMark[]; columnEdges: number[]; rows: RulerMark[]; rowEdges: number[] } {
  const columns: RulerMark[] = [];
  const columnEdges: number[] = [];
  for (let c = 1; c <= COLUMNS; c++) {
    columns.push({ label: String(c).padStart(2, '0'), at: columnX(c) + CELL.width / 2, index: c });
    columnEdges.push(columnX(c));
    if (c === 2 || c === 7 || c === 12 || c === COLUMNS) columnEdges.push(columnX(c) + CELL.width);
  }
  const rows: RulerMark[] = [];
  const rowEdges: number[] = [];
  for (let r = 1; r <= AI_ROW; r++) {
    rows.push({ label: r === AI_ROW ? '*' : String(r), at: rowY(r) + CELL.height / 2, index: r });
    rowEdges.push(rowY(r));
    if (r === 5 || r === AI_ROW) rowEdges.push(rowY(r) + CELL.height);
  }
  return { columns, columnEdges, rows, rowEdges };
}
