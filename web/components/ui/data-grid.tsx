"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const DATA_GRID = {
  root: "relative overflow-auto border-y border-line",
  header: "sticky top-0 z-10 grid items-center border-b border-ink bg-page text-sm text-muted",
  row: "absolute inset-x-0 grid items-center border-b border-line tabular-nums hover:bg-panel",
  cell: "truncate px-2",
};

export type Column<Row> = {
  key: string;
  title: string;
  width: number;
  value: (row: Row) => string | number;
  render?: (row: Row) => ReactNode;
};

type Props<Row> = {
  rows: Row[];
  columns: Column<Row>[];
  rowKey: (row: Row) => string;
  rowHeight: number;
  /** scroll은 보이는 행만 그리고, page는 한 쪽씩 나눠 그린다. */
  mode: "scroll" | "page";
  selected: ReadonlySet<string>;
  onSelect: (selected: Set<string>) => void;
  /** 머리글을 포함한 표의 높이(px) */
  height?: number;
  pageSize?: number;
  sortable?: boolean;
  classNames?: Partial<Record<keyof typeof DATA_GRID, string>>;
};

type Sort = { key: string; direction: 1 | -1 } | null;

const HEADER_HEIGHT = 40;
const OVERSCAN = 6;
const CHECK_WIDTH = 44;

export function DataGrid<Row>({ rows, columns, rowKey, rowHeight, mode, selected, onSelect, height = 440, pageSize = 50, sortable = true, classNames = {} }: Props<Row>) {
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [sort, setSort] = useState<Sort>(null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const column = sort && columns.find((item) => item.key === sort.key);
    if (!column) return rows;
    return [...rows].sort((a, b) => {
      const [left, right] = [column.value(a), column.value(b)];
      return (left < right ? -1 : left > right ? 1 : 0) * sort.direction;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(Math.ceil(sorted.length / pageSize), 1);
  const currentPage = Math.min(page, pages - 1);
  const from = mode === "page" ? currentPage * pageSize : Math.max(Math.floor(scrollTop / rowHeight) - OVERSCAN, 0);
  const to = mode === "page" ? from + pageSize : Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN;
  const visible = sorted.slice(from, to);
  const bodyHeight = (mode === "page" ? visible.length : sorted.length) * rowHeight;
  const template = `${CHECK_WIDTH}px ${columns.map((column) => `minmax(${column.width}px, ${column.width}fr)`).join(" ")}`;
  const minWidth = CHECK_WIDTH + columns.reduce((sum, column) => sum + column.width, 0);
  const allSelected = rows.length > 0 && selected.size === rows.length;

  const reset = () => { scroller.current?.scrollTo({ top: 0 }); setScrollTop(0); setPage(0); };

  // 정렬은 오름차순, 내림차순, 원래 순서로 돌아간다.
  const toggleSort = (key: string) => {
    setSort(sort?.key !== key ? { key, direction: 1 } : sort.direction === 1 ? { key, direction: -1 } : null);
    reset();
  };

  const toggleRow = (key: string) => {
    const next = new Set(selected);
    if (!next.delete(key)) next.add(key);
    onSelect(next);
  };

  return (
    <div>
      <div
        ref={scroller}
        role="table"
        aria-rowcount={sorted.length + 1}
        tabIndex={0}
        aria-label="웨이퍼 목록"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        className={cn(DATA_GRID.root, classNames.root)}
        style={{ height }}
      >
        <div style={{ minWidth }}>
          <div role="row" className={cn(DATA_GRID.header, classNames.header)} style={{ gridTemplateColumns: template, height: HEADER_HEIGHT }}>
            <span role="columnheader" className="flex justify-center">
              <input
                type="checkbox"
                aria-label="모두 선택"
                checked={allSelected}
                ref={(element) => { if (element) element.indeterminate = selected.size > 0 && !allSelected; }}
                onChange={() => onSelect(allSelected ? new Set() : new Set(rows.map(rowKey)))}
                className="size-4"
              />
            </span>
            {columns.map((column) => {
              const active = sort?.key === column.key ? sort.direction : 0;
              const numeric = rows.length > 0 && typeof column.value(rows[0]) === "number";
              return (
                <span key={column.key} role="columnheader" aria-sort={active === 1 ? "ascending" : active === -1 ? "descending" : "none"}>
                  <button type="button" disabled={!sortable} onClick={() => toggleSort(column.key)}
                    className={`flex h-10 w-full enabled:cursor-pointer items-center gap-1 px-2 enabled:hover:text-ink ${numeric ? "justify-end" : ""} ${active ? "font-semibold text-ink" : ""}`}>
                    {column.title}
                    <span aria-hidden className="w-3">{active === 1 ? "↑" : active === -1 ? "↓" : ""}</span>
                  </button>
                </span>
              );
            })}
          </div>
          <div role="rowgroup" className="relative" style={{ height: bodyHeight }}>
            {visible.map((row, index) => {
              const key = rowKey(row);
              const position = from + index;
              return (
                <div
                  key={key}
                  role="row"
                  aria-rowindex={position + 2}
                  className={cn(DATA_GRID.row, selected.has(key) && "bg-panel", classNames.row)}
                  style={{ gridTemplateColumns: template, height: rowHeight, top: (mode === "page" ? index : position) * rowHeight }}
                >
                  <span role="cell" className="flex justify-center">
                    <input type="checkbox" aria-label={`${key} 선택`} checked={selected.has(key)} onChange={() => toggleRow(key)} className="size-4" />
                  </span>
                  {columns.map((column) => {
                    const value = column.value(row);
                    return (
                      <span key={column.key} role="cell" className={cn(DATA_GRID.cell, typeof value === "number" && "pr-6 text-right", classNames.cell)}>
                        {column.render ? column.render(row) : typeof value === "number" ? value.toLocaleString() : value}
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-3 flex min-h-11 flex-wrap items-center gap-4 text-sm text-muted">
        {mode === "page" && (
          <>
            <button type="button" disabled={currentPage === 0} onClick={() => { reset(); setPage(currentPage - 1); }} className="cursor-pointer py-2 text-accent disabled:opacity-40">이전</button>
            <span className="tabular-nums">{currentPage + 1} / {pages}쪽</span>
            <button type="button" disabled={currentPage === pages - 1} onClick={() => { reset(); setPage(currentPage + 1); }} className="cursor-pointer py-2 text-accent disabled:opacity-40">다음</button>
          </>
        )}
        <span className="tabular-nums">전체 {sorted.length.toLocaleString()}행 가운데 {visible.length}행만 그리고 있습니다</span>
      </div>
    </div>
  );
}
