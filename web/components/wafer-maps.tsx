"use client";

import { useEffect, useRef, useState } from "react";
import type { BinName, Wafer } from "@/lib/queries";

type Props = { wafers: Wafer[]; bins: BinName[]; size: number };

const countBin = (wafer: Wafer, code: number) => wafer.cells.split(String(code)).length - 1;

export function WaferMaps({ wafers, bins, size }: Props) {
  const failBins = bins
    .filter((bin) => bin.code !== 1)
    .map((bin) => ({ ...bin, count: wafers.reduce((sum, wafer) => sum + countBin(wafer, bin.code), 0) }))
    .sort((a, b) => b.count - a.count);
  const [bin, setBin] = useState(failBins[0].code);
  // 처음에는 가장 많은 불량이 가장 심한 웨이퍼를 보여준다.
  const [waferNo, setWaferNo] = useState(
    () => wafers.reduce((a, b) => (countBin(b, failBins[0].code) / b.total > countBin(a, failBins[0].code) / a.total ? b : a)).no,
  );
  const wafer = wafers.find((item) => item.no === waferNo)!;
  const binName = failBins.find((item) => item.code === bin)!.name;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="self-start lg:sticky lg:top-6">
        <h2 className="text-xl font-semibold">{wafer.no}번 웨이퍼</h2>
        <p className="mt-1 text-muted">
          수율 {((100 * wafer.good) / wafer.total).toFixed(1)}%, {binName} {countBin(wafer, bin).toLocaleString()}개
        </p>
        <div className="mx-auto mt-4 max-w-[520px]">
          <WaferCanvas cells={wafer.cells} size={size} highlight={String(bin)} pixels={1040} label={`${wafer.no}번 웨이퍼의 ${binName} 위치`} />
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold">강조할 불량</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {failBins.map((item) => (
            <button
              key={item.code}
              type="button"
              aria-pressed={item.code === bin}
              onClick={() => setBin(item.code)}
              className="cursor-pointer rounded-md border border-line px-3 py-2 text-sm hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-page"
            >
              {item.name} {item.count.toLocaleString()}
            </button>
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <Key color="var(--die-hit)" label={binName} />
          <Key color="var(--die-other)" label="다른 불량" />
          <Key color="var(--die)" label="양품" />
        </ul>
        <div className="mt-6 grid grid-cols-5 gap-2 sm:gap-3">
          {wafers.map((item) => (
            <button
              key={item.no}
              type="button"
              aria-pressed={item.no === waferNo}
              onClick={() => setWaferNo(item.no)}
              className="cursor-pointer rounded-md p-1.5 text-sm text-muted hover:bg-panel aria-pressed:bg-panel aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:ring-2 aria-pressed:ring-ink"
            >
              <WaferCanvas cells={item.cells} size={size} highlight={String(bin)} pixels={160} />
              <span className="mt-1 block tabular-nums">
                <span className="sr-only">{item.no}번 웨이퍼 </span>
                {((100 * item.good) / item.total).toFixed(0)}%
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className="size-3 rounded-[2px]" style={{ background: color }} />
      {label}
    </li>
  );
}

function WaferCanvas({ cells, size, highlight, pixels, label }: {
  cells: string; size: number; highlight: string; pixels: number; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const draw = () => {
      const context = canvas.getContext("2d")!;
      const resolve = (token: string) => {
        canvas.style.color = `var(${token})`; // canvas는 CSS 변수를 읽지 못해 계산된 색을 가져온다.
        return getComputedStyle(canvas).color;
      };
      const colors = { good: resolve("--die"), other: resolve("--die-other"), hit: resolve("--die-hit") };
      const cell = pixels / size;
      const gap = cell > 6 ? 1.5 : 0;
      context.clearRect(0, 0, pixels, pixels);
      for (let index = 0; index < cells.length; index++) {
        const bin = cells[index];
        if (bin === "0") continue;
        context.fillStyle = bin === "1" ? colors.good : bin === highlight ? colors.hit : colors.other;
        const left = Math.floor((index % size) * cell);
        const top = Math.floor(Math.floor(index / size) * cell);
        context.fillRect(left, top, Math.ceil(cell - gap), Math.ceil(cell - gap));
      }
    };
    draw();
    scheme.addEventListener("change", draw);
    return () => scheme.removeEventListener("change", draw);
  }, [cells, size, highlight, pixels]);

  return (
    <canvas ref={ref} width={pixels} height={pixels} className="block aspect-square w-full"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />
  );
}
