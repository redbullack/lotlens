"use client";

import { useEffect, useRef, useState } from "react";
import type { Product, ProductDay } from "@/lib/queries";
import { signed } from "@/lib/params";

const HEIGHT = 190;
const PAD = { top: 12, right: 12, bottom: 26, left: 34 };
const DAY_MS = 86_400_000;

/** 제품 하나의 일별 수율. 여러 제품은 같은 세로축을 쓰는 작은 차트로 나란히 놓는다. */
export function YieldTrend({ product, points, domain, range }: {
  product: Product;
  points: ProductDay[];
  domain: [number, number];
  range: [string, string];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const start = Date.parse(range[0]);
  const span = Math.max(Date.parse(range[1]) - start, DAY_MS);
  const x = (day: string) => PAD.left + ((Date.parse(day) - start) / span) * (width - PAD.left - PAD.right);
  const y = (value: number) => PAD.top + ((domain[1] - value) / (domain[1] - domain[0])) * (HEIGHT - PAD.top - PAD.bottom);
  const ticks = [domain[0], (domain[0] + domain[1]) / 2, domain[1]];
  const current = points[active ?? points.length - 1];

  const pickNearest = (clientX: number) => {
    const position = clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((point, index) => {
      if (Math.abs(x(point.day) - position) < Math.abs(x(points[best].day) - position)) best = index;
    });
    setActive(best);
  };

  return (
    <figure className="min-w-0">
      <figcaption>
        <h3 className="font-semibold">
          {product.name} <span className="font-normal text-muted">{product.code}</span>
        </h3>
        <p className="mt-1 text-sm text-muted">
          <span className="text-2xl font-semibold text-ink">{current.yield.toFixed(1)}%</span>{" "}
          {current.day.slice(5)}, 목표보다 {signed(current.yield - product.target)}%p
        </p>
      </figcaption>
      <div
        ref={box}
        className="mt-2"
        onPointerMove={(event) => pickNearest(event.clientX)}
        onPointerDown={(event) => pickNearest(event.clientX)}
        onPointerLeave={() => setActive(null)}
      >
        <svg width={width} height={HEIGHT} role="img" aria-label={`${product.name} 일별 수율`} className="block max-w-full text-[13px]">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--line)" />
              <text x={PAD.left - 6} y={y(tick) + 4} textAnchor="end" fill="var(--muted)">{tick}</text>
            </g>
          ))}
          <text x={PAD.left} y={HEIGHT - 6} fill="var(--muted)">{range[0].slice(5)}</text>
          <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end" fill="var(--muted)">{range[1].slice(5)}</text>
          <line x1={PAD.left} x2={width - PAD.right} y1={y(product.target)} y2={y(product.target)} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" />
          <polyline
            points={points.map((point) => `${x(point.day)},${y(point.yield)}`).join(" ")}
            fill="none" stroke="var(--series)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
          />
          {active !== null && (
            <line x1={x(current.day)} x2={x(current.day)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--muted)" />
          )}
          <circle cx={x(current.day)} cy={y(current.yield)} r={5} fill="var(--series)" stroke="var(--page)" strokeWidth={2} />
        </svg>
      </div>
      <details className="mt-1 text-sm text-muted">
        <summary className="cursor-pointer py-1">표로 보기</summary>
        <table className="mt-1 w-full tabular-nums">
          <tbody>
            {points.map((point) => (
              <tr key={point.day} className="border-t border-line">
                <th scope="row" className="py-1 text-left font-normal">{point.day}</th>
                <td className="text-right text-ink">{point.yield.toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
