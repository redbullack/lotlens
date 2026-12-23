"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DataGrid, type Column } from "@/components/ui/data-grid";
import { Segmented } from "@/components/ui/segmented";
import type { WaferRow } from "@/lib/queries";

const COLUMNS: Column<WaferRow>[] = [
  { key: "lotNo", title: "로트", width: 120, value: (row) => row.lotNo, render: (row) => <Link href={`/lots/${row.lotId}`} className="text-accent hover:underline">{row.lotNo}</Link> },
  { key: "wafer", title: "웨이퍼", width: 80, value: (row) => row.wafer },
  { key: "product", title: "제품", width: 90, value: (row) => row.product },
  { key: "equip", title: "설비", width: 90, value: (row) => row.equip },
  { key: "day", title: "검사일", width: 110, value: (row) => row.day },
  { key: "total", title: "수량", width: 90, value: (row) => row.total },
  {
    key: "yield", title: "수율", width: 150, value: (row) => row.yield,
    // 숫자와 막대를 함께 두면 정렬하지 않아도 낮은 행이 눈에 띈다. 막대는 70~100% 구간을 그린다.
    render: (row) => (
      <span className="flex items-center gap-2">
        <span className="h-1.5 min-w-8 flex-1 rounded-full bg-line">
          <span className="block h-full rounded-full bg-series" style={{ width: `${Math.max((row.yield - 70) / 0.3, 0)}%` }} />
        </span>
        <span className="w-12">{row.yield.toFixed(1)}%</span>
      </span>
    ),
  },
  { key: "leak", title: "누설 전류", width: 100, value: (row) => row.leak },
  { key: "vth", title: "문턱 전압", width: 100, value: (row) => row.vth },
  { key: "func", title: "기능 불량", width: 100, value: (row) => row.func },
  { key: "contact", title: "접촉 불량", width: 100, value: (row) => row.contact },
];

const HEIGHT = { compact: 32, normal: 40, relaxed: 52 };

export function GridLab({ rows }: { rows: WaferRow[] }) {
  const [mode, setMode] = useState<"scroll" | "page">("scroll");
  const [density, setDensity] = useState<keyof typeof HEIGHT>("normal");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set(["leak", "vth", "func"]));
  const [lot, setLot] = useState("");
  const [equips, setEquips] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const columns = useMemo(() => COLUMNS.filter((column) => !hidden.has(column.key)), [hidden]);
  const lotNumbers = useMemo(() => [...new Set(rows.map((row) => row.lotNo))], [rows]);
  const equipCodes = useMemo(() => [...new Set(rows.map((row) => row.equip))].sort(), [rows]);
  const filtered = useMemo(
    () => rows.filter((row) => (!lot || row.lotNo === lot) && (equips.size === 0 || equips.has(row.equip))),
    [rows, lot, equips],
  );

  const flip = (set: ReadonlySet<string>, key: string) => {
    const next = new Set(set);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  // 조건이 바뀌면 보이지 않는 행이 선택된 채로 남지 않게 한다.
  const changeFilter = (apply: () => void) => { apply(); setSelected(new Set()); };

  const download = () => {
    const target = selected.size > 0 ? filtered.filter((row) => selected.has(row.id)) : filtered;
    const lines = [columns.map((column) => column.title), ...target.map((row) => columns.map((column) => column.value(row)))];
    // 엑셀이 한글을 바르게 읽도록 BOM을 붙인다.
    const blob = new Blob(["\ufeff" + lines.map((line) => line.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "wafers.csv" });
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <Combobox label="로트 번호" options={lotNumbers} value={lot} placeholder="입력해서 찾기" onChange={(value) => changeFilter(() => setLot(value))} />
        <fieldset>
          <legend className="mb-1.5 text-sm text-muted">설비 (여러 개 선택)</legend>
          <div className="flex flex-wrap gap-2">
            {equipCodes.map((equip) => (
              <button key={equip} type="button" aria-pressed={equips.has(equip)} onClick={() => changeFilter(() => setEquips(flip(equips, equip)))}
                className="h-11 cursor-pointer rounded-md border border-line px-3 text-sm hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-page">
                {equip}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="보는 방식" value={mode} onChange={setMode} options={[{ value: "scroll", label: "이어서 스크롤" }, { value: "page", label: "쪽 나누기" }]} />
        <Segmented label="행 간격" value={density} onChange={setDensity} options={[{ value: "compact", label: "좁게" }, { value: "normal", label: "보통" }, { value: "relaxed", label: "넓게" }]} />
        <details className="relative">
          <summary className="flex h-11 cursor-pointer list-none items-center rounded-md border border-line px-4 text-sm hover:border-ink">
            열 {columns.length} / {COLUMNS.length}
          </summary>
          <div className="absolute z-20 mt-1 w-44 rounded-md border border-line bg-page p-2 shadow-lg">
            {COLUMNS.map((column) => (
              <label key={column.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-panel">
                <input type="checkbox" className="size-4" checked={!hidden.has(column.key)} disabled={!hidden.has(column.key) && columns.length === 1}
                  onChange={() => setHidden(flip(hidden, column.key))} />
                {column.title}
              </label>
            ))}
          </div>
        </details>
        <Button onClick={download} disabled={filtered.length === 0} className="text-sm">
          {selected.size > 0 ? `선택한 ${selected.size.toLocaleString()}행` : "전체"} CSV 받기
        </Button>
      </div>
      {filtered.length > 0 ? (
        <DataGrid key={`${mode}-${lot}-${[...equips].join()}`} rows={filtered} columns={columns} rowKey={(row) => row.id}
          rowHeight={HEIGHT[density]} mode={mode} selected={selected} onSelect={setSelected} />
      ) : (
        <p className="border-y border-line py-16 text-center text-muted">조건에 맞는 웨이퍼가 없습니다.</p>
      )}
    </div>
  );
}
