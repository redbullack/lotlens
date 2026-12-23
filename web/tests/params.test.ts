import assert from "node:assert/strict";
import { test } from "node:test";
import { pageItems } from "../lib/params.ts";

test("쪽이 적으면 모두 보여준다", () => {
  assert.deepEqual(pageItems(1, 1), [1]);
  assert.deepEqual(pageItems(3, 7), [1, 2, 3, 4, 5, 6, 7]);
});

test("쪽이 많으면 늘 7칸이고 처음, 끝, 현재 쪽이 들어 있다", () => {
  for (let page = 1; page <= 20; page++) {
    const items = pageItems(page, 20);
    assert.equal(items.length, 7);
    for (const expected of [1, page, 20]) assert.ok(items.includes(expected));
  }
  assert.deepEqual(pageItems(10, 20), [1, null, 9, 10, 11, null, 20]);
});
