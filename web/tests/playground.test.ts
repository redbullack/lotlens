import assert from "node:assert/strict";
import { test } from "node:test";
import { nextId, parseBlocks, type Block } from "../lib/playground/blocks.ts";
import { toCode } from "../lib/playground/code.ts";
import { EXAMPLE } from "../lib/playground/example.ts";

const block = (change: Partial<Block>): Block => ({ id: "b1", kind: "button", col: 1, row: 1, w: 2, h: 1, props: { label: "저장", variant: "primary", onPress: "none", disabled: false }, classes: {}, ...change });

test("저장한 구성을 그대로 읽는다", () => {
  assert.deepEqual(parseBlocks(JSON.stringify(EXAMPLE)), EXAMPLE);
});

test("망가진 구성은 버린다", () => {
  for (const text of [null, "", "{", "{}", "[null]", '[{"id":"b1"}]', JSON.stringify([block({}), block({})]), JSON.stringify([block({ kind: "script" as never })])])
    assert.equal(parseBlocks(text), null);
});

test("지운 번호를 다시 쓰지 않는다", () => {
  assert.equal(nextId([block({ id: "b2" }), block({ id: "b7" })]), "b8");
});

test("배치와 클래스를 JSX로 내보낸다", () => {
  const code = toCode([block({ classes: { root: "rounded-full" } })]);
  assert.match(code, /sm:col-start-1 sm:col-span-2 sm:row-start-1 sm:row-span-1/);
  assert.match(code, /<Button variant="primary" className="rounded-full">저장<\/Button>/);
});

test("코드를 깨뜨리는 글자는 감싼다", () => {
  assert.match(toCode([block({ kind: "text", props: { text: "<b>{1}", as: "본문" } })]), /<p>\{"<b>\{1\}"\}<\/p>/);
  assert.match(toCode([block({ classes: { root: "before:content-['\"']" } })]), /className=\{"before:content-\['\\"'\]"\}/);
});

test("컴포넌트가 받지 않는 설정은 내보내지 않는다", () => {
  const code = toCode(EXAMPLE);
  assert.doesNotMatch(code, /linked|showAll|density|onPress/);
  assert.match(code, /<GapLines lineWidth=\{2.5\} showGrid \/>/);
});
