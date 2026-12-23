"use client";

import { useEffect, useRef, useState } from "react";
import type { DownTime, EquipDay } from "@/lib/queries";
import { signed } from "@/lib/params";

const LIMIT = 8; // 이 값(%p)을 넘는 차이는 같은 색으로 표시한다.

const cellColor = (gap: number) =>
  `color-mix(in oklab, var(${gap < 0 ? "--low" : "--high"}) ${Math.round((Math.min(Math.abs(gap), LIMIT) / LIMIT) * 100)}%, var(--mid))`;

export function EquipHeatmap({ cells, downTime }: { cells: EquipDay[]; downTime: DownTime[] }) {
  const [picked, setPicked] = useState<EquipDay | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const days = [...new Set(cells.map((cell) => cell.day))].sort();
  const byKey = new Map(cells.map((cell) => [`${cell.equip}|${cell.day}`, cell]));

  // 좁은 화면에서는 최근 날짜가 먼저 보이게 한다.
  useEffect(() => {
    scroller.current!.scrollLeft = scroller.current!.scrollWidth;
  }, []);

  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="text-xl font-semibold">설비별 목표 대비 수율</h2>
          <p className="mt-1 min-h-6 text-muted" aria-live="polite">
            {picked
              ? `${picked.equip}, ${picked.day.slice(5)}: 수율 ${((100 * picked.good) / picked.total).toFixed(1)}%, 목표보다 ${signed(picked.gap)}%p, ${picked.total.toLocaleString()}개 검사`
              : "칸을 가리키거나 누르면 그날의 수율을 보여줍니다."}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <span>−{LIMIT}%p</span>
          <span
            className="h-3 w-32 rounded-sm"
            style={{ background: "linear-gradient(to right in oklab, var(--low), var(--mid), var(--high))" }}
          />
          <span>+{LIMIT}%p</span>
        </div>
      </figcaption>
      <div ref={scroller} className="relative overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed border-separate border-spacing-0.5 text-sm">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="sticky left-0 z-10 w-16 bg-page text-left">설비</th>
              {days.map((day, index) => (
                <th key={day} scope="col" className="overflow-visible text-left whitespace-nowrap">
                  <span className={index % Math.ceil(days.length / 8) === 0 ? "" : "sr-only"}>{day.slice(5)}</span>
                </th>
              ))}
              <th scope="col" className="w-20 text-right">정지 시간</th>
            </tr>
          </thead>
          <tbody>
            {downTime.map(({ equip, hours }) => (
              <tr key={equip}>
                <th scope="row" className="sticky left-0 z-10 bg-page text-left">{equip}</th>
                {days.map((day) => {
                  const cell = byKey.get(`${equip}|${day}`);
                  if (!cell) return <td key={day} className="h-10 rounded-sm border border-line"><span className="sr-only">검사 없음</span></td>;
                  return (
                    <td key={day} className="h-10 p-0">
                      <button
                        type="button"
                        onMouseEnter={() => setPicked(cell)}
                        onFocus={() => setPicked(cell)}
                        onClick={() => setPicked(cell)}
                        aria-label={`${equip} ${day} 목표 대비 ${signed(cell.gap)}%p`}
                        className="block h-10 w-full rounded-sm hover:outline-2 hover:outline-ink"
                        style={{ background: cellColor(cell.gap) }}
                      />
                    </td>
                  );
                })}
                <td className="text-right tabular-nums">{hours.toFixed(1)}h</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
