"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EquipHeatmap } from "@/components/equip-heatmap";
import { GapBars, GapLines } from "@/components/gap-charts";
import { Button, BUTTON_BASE, VARIANT } from "@/components/ui/button";
import { Combobox, COMBOBOX } from "@/components/ui/combobox";
import { DataGrid, DATA_GRID, type Column } from "@/components/ui/data-grid";
import { Field, FIELD } from "@/components/ui/field";
import { Segmented, SEGMENTED } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import type { Block, Kind, PropValue } from "@/lib/playground/blocks";
import { heightOf } from "@/lib/playground/layout";
import type { DownTime, EquipDay, WaferRow } from "@/lib/queries";

export type LabData = { cells: EquipDay[]; downTime: DownTime[]; rows: WaferRow[] };
/** 블록끼리 주고받는 조건. 선택 버튼과 검색 상자가 바꾸고 차트와 표가 읽는다. */
export type Shared = { equip: string; lot: string };
export type Env = LabData & { shared: Shared; setShared: (change: Partial<Shared>) => void };

export type Control =
  | { key: string; label: string; type: "text" }
  | { key: string; label: string; type: "toggle" }
  | { key: string; label: string; type: "select"; options: { value: string; label: string }[] }
  | { key: string; label: string; type: "range"; min: number; max: number; step: number };

export type Slot = { key: string; label: string; base: (props: Record<string, PropValue>) => string };

type Definition = {
  label: string;
  size: { w: number; h: number };
  defaults: Record<string, PropValue>;
  controls: Control[];
  slots: Slot[];
  Render: (input: { block: Block; env: Env }) => ReactNode;
};

const TEXT_BASE: Record<string, string> = { 제목: "text-2xl font-bold", 본문: "text-base", 설명: "text-sm text-muted" };
const ROW_PIXELS: Record<string, number> = { compact: 32, normal: 40, relaxed: 52 };
const slotsOf = (classes: Record<string, string>, labels: Record<string, string>): Slot[] =>
  Object.entries(labels).map(([key, label]) => ({ key, label, base: () => classes[key] }));

export const REGISTRY: Record<Kind, Definition> = {
  text: {
    label: "글", size: { w: 6, h: 1 }, defaults: { text: "글을 입력하세요", as: "본문" },
    controls: [
      { key: "text", label: "내용", type: "text" },
      { key: "as", label: "종류", type: "select", options: ["제목", "본문", "설명"].map((value) => ({ value, label: value })) },
    ],
    slots: [{ key: "root", label: "글", base: (props) => TEXT_BASE[String(props.as)] ?? "" }],
    Render: ({ block: { props, classes } }) => {
      const className = cn(TEXT_BASE[String(props.as)], classes.root);
      return props.as === "제목" ? <h2 className={className}>{props.text}</h2> : <p className={className}>{props.text}</p>;
    },
  },
  button: {
    label: "버튼", size: { w: 2, h: 1 }, defaults: { label: "버튼", variant: "secondary", onPress: "none", pending: false, disabled: false },
    controls: [
      { key: "label", label: "글자", type: "text" },
      { key: "variant", label: "강조 단계", type: "select", options: [{ value: "primary", label: "가장 중요" }, { value: "secondary", label: "보통" }, { value: "quiet", label: "조용함" }, { value: "danger", label: "위험" }] },
      { key: "onPress", label: "누르면", type: "select", options: [{ value: "none", label: "아무 일 없음" }, { value: "progress", label: "진행 표시 후 완료" }, { value: "reset", label: "선택한 조건 지우기" }] },
      { key: "pending", label: "진행 중", type: "toggle" },
      { key: "disabled", label: "사용 안 함", type: "toggle" },
    ],
    slots: [{ key: "root", label: "버튼", base: (props) => `${BUTTON_BASE} ${VARIANT[props.variant as keyof typeof VARIANT] ?? ""}` }],
    Render: ButtonBlock,
  },
  segmented: {
    label: "선택 버튼", size: { w: 6, h: 1 }, defaults: { label: "설비", showAll: true },
    controls: [{ key: "label", label: "이름 (화면 낭독기용)", type: "text" }, { key: "showAll", label: "‘전체’ 포함", type: "toggle" }],
    slots: slotsOf(SEGMENTED, { root: "바깥 상자", option: "선택지" }),
    Render: ({ block: { props, classes }, env }) => (
      <Segmented label={String(props.label)} value={env.shared.equip} onChange={(equip) => env.setShared({ equip })} classNames={classes}
        options={[...(props.showAll ? [{ value: "", label: "전체" }] : []), ...env.downTime.map(({ equip }) => ({ value: equip, label: equip }))]} />
    ),
  },
  combobox: {
    label: "검색 상자", size: { w: 4, h: 2 }, defaults: { label: "로트 번호", placeholder: "입력해서 찾기", maxOptions: 8 },
    controls: [
      { key: "label", label: "이름", type: "text" },
      { key: "placeholder", label: "빈칸 안내", type: "text" },
      { key: "maxOptions", label: "한 번에 보일 개수", type: "range", min: 3, max: 12, step: 1 },
    ],
    slots: slotsOf(COMBOBOX, { root: "바깥 상자", label: "이름", input: "입력칸", list: "목록", option: "목록의 항목" }),
    Render: LotBlock,
  },
  field: {
    label: "입력칸", size: { w: 4, h: 2 }, defaults: { label: "메모", type: "text", placeholder: "내용을 입력하세요", hint: "", error: "", disabled: false },
    controls: [
      { key: "label", label: "이름", type: "text" },
      { key: "type", label: "종류", type: "select", options: [{ value: "text", label: "글자" }, { value: "number", label: "숫자" }, { value: "date", label: "날짜" }, { value: "search", label: "검색" }] },
      { key: "placeholder", label: "빈칸 안내", type: "text" },
      { key: "hint", label: "도움말", type: "text" },
      { key: "error", label: "오류 문구", type: "text" },
      { key: "disabled", label: "사용 안 함", type: "toggle" },
    ],
    slots: slotsOf(FIELD, { root: "바깥 상자", label: "이름", input: "입력칸", hint: "도움말" }),
    Render: FieldBlock,
  },
  chart: {
    label: "차트", size: { w: 6, h: 5 }, defaults: { form: "line", linked: true, lineWidth: 2.5, showGrid: true },
    controls: [
      { key: "form", label: "형태", type: "select", options: [{ value: "line", label: "선" }, { value: "bar", label: "막대" }, { value: "heatmap", label: "히트맵" }] },
      { key: "linked", label: "고른 설비 강조", type: "toggle" },
      { key: "lineWidth", label: "선 굵기 (선 차트)", type: "range", min: 1, max: 6, step: 0.5 },
      { key: "showGrid", label: "눈금선 (선 차트)", type: "toggle" },
    ],
    slots: [{ key: "root", label: "차트 상자", base: () => "min-w-0" }],
    Render: ChartBlock,
  },
  grid: {
    label: "표", size: { w: 12, h: 8 }, defaults: { mode: "scroll", density: "normal", linked: true, sortable: true, detail: false },
    controls: [
      { key: "mode", label: "보는 방식", type: "select", options: [{ value: "scroll", label: "이어서 스크롤" }, { value: "page", label: "쪽 나누기" }] },
      { key: "density", label: "행 간격", type: "select", options: [{ value: "compact", label: "좁게" }, { value: "normal", label: "보통" }, { value: "relaxed", label: "넓게" }] },
      { key: "linked", label: "고른 설비와 로트만", type: "toggle" },
      { key: "sortable", label: "머리글로 정렬", type: "toggle" },
      { key: "detail", label: "불량별 열 표시", type: "toggle" },
    ],
    slots: slotsOf(DATA_GRID, { root: "바깥 상자", header: "머리글", row: "행", cell: "칸" }),
    Render: GridBlock,
  },
};

function ButtonBlock({ block: { props, classes }, env }: { block: Block; env: Env }) {
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const press = () => {
    if (props.onPress === "reset") env.setShared({ equip: "", lot: "" });
    if (props.onPress !== "progress") return;
    setState("pending");
    timer.current = setTimeout(() => {
      setState("done");
      timer.current = setTimeout(() => setState("idle"), 1500);
    }, 1000);
  };
  return (
    <Button variant={props.variant as keyof typeof VARIANT} pending={Boolean(props.pending) || state === "pending"} disabled={Boolean(props.disabled)} onClick={press} className={classes.root}>
      {state === "done" ? "완료" : props.label}
    </Button>
  );
}

function LotBlock({ block: { props, classes }, env }: { block: Block; env: Env }) {
  const { rows } = env;
  const lots = useMemo(() => [...new Set(rows.map((row) => row.lotNo))], [rows]);
  // 다른 블록이 조건을 지우면 입력칸도 비도록 key를 바꾼다.
  return (
    <Combobox key={env.shared.lot ? "filled" : "empty"} label={String(props.label)} placeholder={String(props.placeholder)} maxOptions={Number(props.maxOptions)}
      options={lots} value={env.shared.lot} onChange={(lot) => { if (lot !== env.shared.lot) env.setShared({ lot }); }} classNames={classes} />
  );
}

function FieldBlock({ block: { props, classes } }: { block: Block; env: Env }) {
  const [value, setValue] = useState("");
  return (
    <Field label={String(props.label)} type={props.type as "text"} placeholder={String(props.placeholder)} hint={String(props.hint)} error={String(props.error)}
      disabled={Boolean(props.disabled)} value={value} onChange={setValue} classNames={classes} />
  );
}

function ChartBlock({ block: { props, classes, h }, env }: { block: Block; env: Env }) {
  const equips = env.downTime.map(({ equip }) => equip);
  const chosen = props.linked && env.shared.equip ? env.shared.equip : null;
  return (
    <div className={cn("min-w-0", classes.root)}>
      {props.form === "bar" ? <GapBars cells={env.cells} equips={chosen ? [chosen] : equips} />
        : props.form === "heatmap" ? <EquipHeatmap cells={env.cells} downTime={chosen ? env.downTime.filter(({ equip }) => equip === chosen) : env.downTime} />
        : <GapLines cells={env.cells} equips={equips} focus={chosen ?? equips[0]} height={heightOf(h)} lineWidth={Number(props.lineWidth)} showGrid={Boolean(props.showGrid)} />}
    </div>
  );
}

const BASIC: Column<WaferRow>[] = [
  { key: "lotNo", title: "로트", width: 120, value: (row) => row.lotNo },
  { key: "wafer", title: "웨이퍼", width: 80, value: (row) => row.wafer },
  { key: "product", title: "제품", width: 90, value: (row) => row.product },
  { key: "equip", title: "설비", width: 90, value: (row) => row.equip },
  { key: "day", title: "검사일", width: 110, value: (row) => row.day },
  { key: "yield", title: "수율(%)", width: 90, value: (row) => row.yield },
];
const DETAIL: Column<WaferRow>[] = [
  ...BASIC,
  { key: "leak", title: "누설 전류", width: 100, value: (row) => row.leak },
  { key: "vth", title: "문턱 전압", width: 100, value: (row) => row.vth },
  { key: "func", title: "기능 불량", width: 100, value: (row) => row.func },
  { key: "contact", title: "접촉 불량", width: 100, value: (row) => row.contact },
];
const GRID_FOOTER = 56;

function GridBlock({ block: { props, classes, h }, env }: { block: Block; env: Env }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const { rows, shared } = env;
  const [equip, lot] = props.linked ? [shared.equip, shared.lot] : ["", ""];
  const shown = useMemo(() => rows.filter((row) => (!equip || row.equip === equip) && (!lot || row.lotNo === lot)), [rows, equip, lot]);
  if (shown.length === 0) return <p className="border-y border-line py-10 text-center text-muted">고른 설비와 로트에 맞는 웨이퍼가 없습니다</p>;
  return (
    <DataGrid key={`${props.mode}|${equip}|${lot}`} rows={shown} columns={props.detail ? DETAIL : BASIC} rowKey={(row) => row.id} rowHeight={ROW_PIXELS[String(props.density)] ?? 40}
      mode={props.mode === "page" ? "page" : "scroll"} sortable={Boolean(props.sortable)} selected={selected} onSelect={setSelected}
      height={Math.max(heightOf(h) - GRID_FOOTER, 120)} classNames={classes} />
  );
}
