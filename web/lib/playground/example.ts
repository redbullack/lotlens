import type { Block } from "./blocks.ts";

/** 처음 열었을 때 보이는 구성. 설비 선택이 차트와 표에 함께 적용된다. */
export const EXAMPLE: Block[] = [
  { id: "b1", kind: "text", col: 1, row: 1, w: 8, h: 2, props: { text: "설비별 수율 살펴보기", as: "제목" }, classes: { root: "text-3xl tracking-tight" } },
  { id: "b2", kind: "button", col: 11, row: 1, w: 2, h: 1, props: { label: "저장", variant: "primary", onPress: "progress" }, classes: { root: "w-full" } },
  { id: "b3", kind: "segmented", col: 1, row: 3, w: 8, h: 1, props: { label: "설비", showAll: true }, classes: {} },
  { id: "b4", kind: "chart", col: 1, row: 4, w: 12, h: 5, props: { form: "line", linked: true, lineWidth: 2.5, showGrid: true }, classes: {} },
  { id: "b5", kind: "combobox", col: 1, row: 9, w: 4, h: 2, props: { label: "로트 번호", placeholder: "입력해서 찾기", maxOptions: 8 }, classes: {} },
  { id: "b6", kind: "grid", col: 1, row: 11, w: 12, h: 8, props: { mode: "scroll", density: "normal", linked: true, sortable: true, detail: false }, classes: {} },
];
