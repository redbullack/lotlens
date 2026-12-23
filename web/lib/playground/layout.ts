/** 12열 격자 위의 자리. col과 row는 1부터 센다. */
export type Place = { col: number; row: number; w: number; h: number };
type Placed = Place & { id: string };

export const COLUMNS = 12;
export const ROW_HEIGHT = 40;
export const GAP = 16;

/** 세로 h칸이 차지하는 높이(px) */
export const heightOf = (h: number) => h * ROW_HEIGHT + (h - 1) * GAP;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(Math.round(value), min), max);

/** 격자 밖으로 나가지 않게 맞춘다. */
export function fit({ col, row, w, h }: Place): Place {
  const width = clamp(w, 1, COLUMNS);
  return { col: clamp(col, 1, COLUMNS - width + 1), row: clamp(row, 1, 200), w: width, h: clamp(h, 1, 40) };
}

const overlaps = (a: Place, b: Place) => a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h;

/** 블록 하나를 옮기고, 겹치는 블록은 아래로 민다. 겹치지 않는 블록과 일부러 비운 자리는 그대로 둔다. */
export function place<Item extends Placed>(items: Item[], id: string, next: Place): Item[] {
  const moved = items.find((item) => item.id === id);
  if (!moved) return items;
  const settled: Item[] = [{ ...moved, ...fit(next) }];
  for (const item of items.filter((other) => other.id !== id).sort((a, b) => a.row - b.row || a.col - b.col)) {
    let row = item.row;
    for (;;) {
      const blocker = settled.find((other) => overlaps({ ...item, row }, other));
      if (!blocker) break;
      row = blocker.row + blocker.h;
    }
    settled.push(row === item.row ? item : { ...item, row });
  }
  return items.map((item) => settled.find((other) => other.id === item.id)!);
}

/** 맨 아래 다음 줄 */
export const nextRow = (items: Place[]) => items.reduce((max, item) => Math.max(max, item.row + item.h), 1);

/** 한 줄로 쌓을 때와 코드로 내보낼 때의 순서 */
export const inReadingOrder = <Item extends Place>(items: Item[]) => [...items].sort((a, b) => a.row - b.row || a.col - b.col);
