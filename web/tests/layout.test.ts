import assert from "node:assert/strict";
import { test } from "node:test";
import { fit, inReadingOrder, nextRow, place } from "../lib/playground/layout.ts";

const at = (id: string, col: number, row: number, w = 4, h = 2) => ({ id, col, row, w, h });

test("격자 밖으로 나가지 않는다", () => {
  assert.deepEqual(fit({ col: 11, row: -3, w: 6, h: 0 }), { col: 7, row: 1, w: 6, h: 1 });
});

test("겹치는 블록만 아래로 민다", () => {
  const result = place([at("a", 1, 1), at("b", 5, 1), at("c", 9, 1)], "a", { col: 5, row: 1, w: 4, h: 2 });
  assert.deepEqual(result.map((item) => [item.id, item.col, item.row]), [["a", 5, 1], ["b", 5, 3], ["c", 9, 1]]);
});

test("밀린 블록이 다시 겹치면 이어서 민다", () => {
  const result = place([at("a", 1, 1), at("b", 1, 3), at("c", 1, 5)], "a", { col: 1, row: 2, w: 4, h: 2 });
  assert.deepEqual(result.map((item) => item.row), [2, 4, 6]);
});

test("비워 둔 자리는 당기지 않는다", () => {
  const result = place([at("a", 1, 1), at("b", 1, 10)], "a", { col: 5, row: 1, w: 4, h: 2 });
  assert.equal(result[1].row, 10);
});

test("다음 줄과 읽는 순서", () => {
  const items = [at("a", 1, 5), at("b", 7, 1), at("c", 1, 1)];
  assert.equal(nextRow(items), 7);
  assert.equal(nextRow([]), 1);
  assert.deepEqual(inReadingOrder(items).map((item) => item.id), ["c", "b", "a"]);
});
