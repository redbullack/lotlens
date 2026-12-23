"use client";

import { useEffect, useRef, useState } from "react";
import { EquipHeatmap } from "@/components/equip-heatmap";
import { Segmented } from "@/components/ui/segmented";
import { signed } from "@/lib/params";
import type { DownTime, EquipDay } from "@/lib/queries";

type Form = "line" | "multiples" | "heatmap" | "bar";

const NOTE: Record<Form, string> = {
  line: "여섯 설비가 한곳에 겹칩니다. 튀는 선은 보이지만 어느 설비인지 찾으려면 하나씩 골라야 합니다.",
  multiples: "설비마다 칸을 나눠 흐름을 읽기 쉽습니다. 대신 같은 날의 설비끼리 비교하려면 눈을 옮겨야 합니다.",
  heatmap: "언제, 어느 설비가 나빠졌는지 한눈에 보입니다. 정확한 값은 읽기 어려워 칸을 가리키면 숫자를 보여줍니다. 수율 현황 화면에는 이 방식을 골랐습니다.",
  bar: "최근 7일의 순위만 보면 가장 빠릅니다. 언제부터 나빠졌는지는 알 수 없습니다.",
};

/** 같은 데이터를 네 가지 형태로 그려 무엇이 잘 보이는지 비교한다. */
export function ChartLab({ cells, downTime }: { cells: EquipDay[]; downTime: DownTime[] }) {
  const [form, setForm] = useState<Form>("line");
  const equips = downTime.map((item) => item.equip);
  const [focus, setFocus] = useState(equips[0]);

  return (
    <div className="space-y-5">
      <Segmented label="차트 형태" value={form} onChange={setForm} options={[
        { value: "line", label: "겹친 선" },
        { value: "multiples", label: "나눈 선" },
        { value: "heatmap", label: "히트맵" },
        { value: "bar", label: "막대" },
      ]} />
      <p className="max-w-2xl text-muted">{NOTE[form]}</p>

      {form === "line" && (
        <div className="space-y-3">
          <div role="group" aria-label="강조할 설비" className="flex flex-wrap gap-2">
            {equips.map((equip) => (
              <button key={equip} type="button" aria-pressed={equip === focus} onClick={() => setFocus(equip)}
                className="cursor-pointer rounded-md border border-line px-3 py-2 text-sm hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-page">
                {equip}
              </button>
            ))}
          </div>
          <GapLines cells={cells} equips={equips} focus={focus} height={320} />
        </div>
      )}
      {form === "multiples" && (
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {equips.map((equip) => (
            <figure key={equip} className="min-w-0">
              <figcaption className="font-semibold">{equip}</figcaption>
              <GapLines cells={cells} equips={[equip]} focus={equip} height={150} />
            </figure>
          ))}
        </div>
      )}
      {form === "heatmap" && <EquipHeatmap cells={cells} downTime={downTime} />}
      {form === "bar" && <GapBars cells={cells} equips={equips} />}
    </div>
  );
}

const LOW = -10;
const HIGH = 5;

function GapLines({ cells, equips, focus, height }: { cells: EquipDay[]; equips: string[]; focus: string; height: number }) {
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
        {[5, 0, -5, -10].map((tick) => (
          <g key={tick}>
            <line x1={36} x2={width - 12} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? "var(--muted)" : "var(--line)"} />
            <text x={30} y={y(tick) + 4} textAnchor="end" fill="var(--muted)">{tick > 0 ? `+${tick}` : tick < 0 ? `−${-tick}` : 0}</text>
          </g>
        ))}
        {ordered.map((equip) => (
          <polyline key={equip} fill="none" strokeLinejoin="round" strokeLinecap="round"
            stroke={equip === focus ? "var(--series)" : "var(--die-other)"} strokeWidth={equip === focus ? 2.5 : 1.5} opacity={equip === focus ? 1 : 0.55}
            points={cells.filter((cell) => cell.equip === equip).map((cell) => `${x(cell.day)},${y(cell.gap)}`).join(" ")} />
        ))}
        <text x={36} y={height - 6} fill="var(--muted)">{days[0].slice(5)}</text>
        <text x={width - 12} y={height - 6} textAnchor="end" fill="var(--muted)">{days[days.length - 1].slice(5)}</text>
      </svg>
    </div>
  );
}

function GapBars({ cells, equips }: { cells: EquipDay[]; equips: string[] }) {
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
