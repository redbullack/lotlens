"use client";

import { useEffect, useRef, useState } from "react";
import { signed } from "@/lib/params";
import type { EquipDay } from "@/lib/queries";

const LOW = -10;
const HIGH = 5;

type LinesProps = { cells: EquipDay[]; equips: string[]; focus: string; height: number; lineWidth?: number; showGrid?: boolean };

/** 설비별 목표 대비 수율을 선으로 겹쳐 그리고 하나만 강조한다. */
export function GapLines({ cells, equips, focus, height, lineWidth = 2.5, showGrid = true }: LinesProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const days = [...new Set(cells.map((cell) => cell.day))].sort();
  const x = (day: string) => 36 + (days.indexOf(day) / Math.max(days.length - 1, 1)) * (width - 48);
  const y = (gap: number) => 10 + ((HIGH - Math.min(Math.max(gap, LOW), HIGH)) / (HIGH - LOW)) * (height - 36);
  const ordered = [...equips.filter((equip) => equip !== focus), focus]; // 강조한 선을 맨 위에 그린다.

  return (
    <div ref={box}>
      <svg width={width} height={height} role="img" aria-label={`${equips.join(", ")}의 목표 대비 수율`} className="block max-w-full text-[13px]">
        {(showGrid ? [5, 0, -5, -10] : [0]).map((tick) => (
          <g key={tick}>
            <line x1={36} x2={width - 12} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? "var(--muted)" : "var(--line)"} />
            <text x={30} y={y(tick) + 4} textAnchor="end" fill="var(--muted)">{tick > 0 ? `+${tick}` : tick < 0 ? `−${-tick}` : 0}</text>
          </g>
        ))}
        {ordered.map((equip) => (
          <polyline key={equip} fill="none" strokeLinejoin="round" strokeLinecap="round"
            stroke={equip === focus ? "var(--series)" : "var(--die-other)"} strokeWidth={equip === focus ? lineWidth : Math.min(lineWidth, 1.5)} opacity={equip === focus ? 1 : 0.55}
            points={cells.filter((cell) => cell.equip === equip).map((cell) => `${x(cell.day)},${y(cell.gap)}`).join(" ")} />
        ))}
        <text x={36} y={height - 6} fill="var(--muted)">{days[0].slice(5)}</text>
        <text x={width - 12} y={height - 6} textAnchor="end" fill="var(--muted)">{days[days.length - 1].slice(5)}</text>
      </svg>
    </div>
  );
}

/** 최근 7일의 목표 대비 수율을 낮은 순서로 늘어놓는다. */
export function GapBars({ cells, equips }: { cells: EquipDay[]; equips: string[] }) {
  const lastDays = new Set([...new Set(cells.map((cell) => cell.day))].sort().slice(-7));
  const bars = equips
    .map((equip) => {
      const recent = cells.filter((cell) => cell.equip === equip && lastDays.has(cell.day));
      const total = recent.reduce((sum, cell) => sum + cell.total, 0);
      return { equip, gap: total ? recent.reduce((sum, cell) => sum + cell.gap * cell.total, 0) / total : 0 };
    })
    .sort((a, b) => a.gap - b.gap);
  const limit = Math.max(...bars.map((bar) => Math.abs(bar.gap)), 1);

  return (
    <ul className="space-y-3">
      {bars.map(({ equip, gap }) => (
        <li key={equip} className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_4.5rem] items-center">
          <span>{equip}</span>
          <span className="flex justify-end border-r border-muted">
            {gap < 0 && <span className="h-5 rounded-l" style={{ width: `${(-100 * gap) / limit}%`, background: "var(--low)" }} />}
          </span>
          <span>{gap > 0 && <span className="block h-5 rounded-r" style={{ width: `${(100 * gap) / limit}%`, background: "var(--high)" }} />}</span>
          <span className="text-right tabular-nums">{signed(gap)}%p</span>
        </li>
      ))}
    </ul>
  );
}
