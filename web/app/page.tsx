import Link from "next/link";
import { Choice } from "@/components/choice";
import { EquipHeatmap } from "@/components/equip-heatmap";
import { YieldTrend } from "@/components/yield-trend";
import { first, hrefWith, PERIODS, toDays, type SearchParams } from "@/lib/params";
import { getDownTime, getEquipDays, getFailBins, getFinding, getProductDays, getProducts } from "@/lib/queries";

export default async function OverviewPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const products = await getProducts();
  const days = toDays(first(params.days));
  const product = products.find((item) => item.code === first(params.product))?.code ?? null;

  const [finding, equipDays, productDays, failBins, downTime] = await Promise.all([
    getFinding(product), getEquipDays(days, product), getProductDays(days, product),
    getFailBins(days, product), getDownTime(days),
  ]);

  const productName = products.find((item) => item.code === product)?.name;
  const current = { days: days === 30 ? null : days, product };
  const hasData = equipDays.length > 0;
  const allDays = equipDays.map((row) => row.day).sort();
  const range: [string, string] = [allDays[0], allDays[allDays.length - 1]];
  const lowest = Math.min(...productDays.map((row) => row.yield), ...products.map((item) => item.target));
  const domain: [number, number] = [Math.floor(lowest / 10) * 10, 100];
  const total = equipDays.reduce((sum, row) => sum + row.total, 0);
  const good = equipDays.reduce((sum, row) => sum + row.good, 0);
  const maxFail = Math.max(...failBins.map((bin) => bin.count));

  return (
    <div className="space-y-14">
      <section className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-3xl">
          {!hasData ? (
            <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
              {productName ?? "전체 제품"} 수율 현황
            </h1>
          ) : finding ? (
            <>
              <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl sm:leading-[1.15]">
                {finding.equip}의 수율이 {(finding.before - finding.recent).toFixed(1)}%p 떨어졌습니다
              </h1>
              <p className="mt-4 text-lg text-muted">
                최근 7일 수율은 {finding.recent}%로 그 전의 {finding.before}%보다 낮습니다. 가장 많이 늘어난 불량은{" "}
                {finding.bin}이며, 검사 수량의 {finding.binBefore}%에서 {finding.binRecent}%가 되었습니다.{" "}
                <Link href={`/lots?equip=${finding.equip}&sort=low`} className="font-medium text-accent underline underline-offset-4">
                  이 설비의 로트 보기
                </Link>
              </p>
            </>
          ) : (
            <>
              <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">최근 7일 동안 크게 나빠진 설비가 없습니다</h1>
              <p className="mt-4 text-lg text-muted">수율이 2%p 넘게 떨어진 설비가 있으면 이 자리에 표시합니다.</p>
            </>
          )}
        </div>
        <dl className="flex gap-8 text-muted">
          <div>
            <dt>{days}일 수율</dt>
            <dd className="text-3xl font-semibold text-ink">{hasData ? `${((100 * good) / total).toFixed(1)}%` : "–"}</dd>
          </div>
          <div>
            <dt>검사 수량</dt>
            <dd className="text-3xl font-semibold text-ink">{hasData ? `${(total / 10_000).toFixed(0)}만 개` : "–"}</dd>
          </div>
        </dl>
      </section>

      <div className="space-y-6">
        <div className="flex flex-wrap gap-3">
          <Choice label="기간" options={PERIODS.map((value) => ({
            label: `${value}일`, active: value === days, href: hrefWith("/", current, { days: value === 30 ? null : value }),
          }))} />
          <Choice label="제품" options={[
            { label: "전체 제품", active: product === null, href: hrefWith("/", current, { product: null }) },
            ...products.map((item) => ({ label: item.name, active: item.code === product, href: hrefWith("/", current, { product: item.code }) })),
          ]} />
        </div>
        {hasData ? (
          <EquipHeatmap key={`${days}-${product}`} cells={equipDays} downTime={downTime} />
        ) : (
          <p className="rounded-lg border border-line px-6 py-20 text-center text-muted">
            {product ? `최근 ${days}일 동안 ${productName}의 검사 결과가 없습니다.` : "표시할 검사 결과가 없습니다. 배치를 실행해 파일을 적재해 주세요."}
          </p>
        )}
      </div>

      {hasData && (
        <>
          <section>
            <h2 className="text-xl font-semibold">제품별 일 수율</h2>
            <p className="mt-1 text-muted">점선은 제품마다 정한 목표 수율입니다.</p>
            <div className={`mt-6 grid gap-10 ${product ? "" : "md:grid-cols-3"}`}>
              {products
                .map((item) => ({ item, points: productDays.filter((row) => row.product === item.code) }))
                .filter(({ points }) => points.length > 0)
                .map(({ item, points }) => <YieldTrend key={item.code} product={item} points={points} domain={domain} range={range} />)}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold">불량 유형</h2>
            <ul className="mt-5 space-y-4">
              {failBins.map((bin) => (
                <li key={bin.name} className="grid grid-cols-[5rem_minmax(0,1fr)_5rem] items-center gap-3">
                  <span>{bin.name}</span>
                  <span className="h-5 rounded-r bg-series" style={{ width: `${(100 * bin.count) / maxFail}%` }} />
                  <span className="text-right tabular-nums">{bin.count.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
