import Link from "next/link";
import { Suspense } from "react";
import { Choice } from "@/components/choice";
import { EquipHeatmap } from "@/components/equip-heatmap";
import { LoadingLabel, Skeleton } from "@/components/skeleton";
import { YieldTrend } from "@/components/yield-trend";
import { first, hrefWith, PERIODS, toDays, type SearchParams } from "@/lib/params";
import { getDownTime, getEquipDays, getFailBins, getFinding, getProductDays, getProducts, type Product } from "@/lib/queries";

const loadOverview = async (days: number, product: string | null) => {
  const [finding, equipDays, productDays, failBins, downTime] = await Promise.all([
    getFinding(product), getEquipDays(days, product), getProductDays(days, product),
    getFailBins(days, product), getDownTime(days),
  ]);
  return { finding, equipDays, productDays, failBins, downTime };
};

type SectionProps = { data: ReturnType<typeof loadOverview>; days: number; product: Product | null };

/** 선택 버튼은 바로 그리고, 오래 걸리는 조회는 기다리는 동안 자리만 보여준다. */
export default async function OverviewPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const products = await getProducts();
  const days = toDays(first(params.days));
  const selected = products.find((item) => item.code === first(params.product)) ?? null;
  const product = selected?.code ?? null;
  const current = { days: days === 30 ? null : days, product };
  const section = { data: loadOverview(days, product), days, product: selected };
  const key = `${days}-${product}`; // 조건이 바뀌면 이전 결과 대신 스켈레톤을 보여준다.

  return (
    <div className="space-y-14">
      <Suspense key={`summary-${key}`} fallback={<SummarySkeleton />}>
        <Summary {...section} />
      </Suspense>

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
        <Suspense key={`detail-${key}`} fallback={<DetailSkeleton />}>
          <Detail {...section} products={products} />
        </Suspense>
      </div>
    </div>
  );
}

async function Summary({ data, days, product }: SectionProps) {
  const { finding, equipDays } = await data;
  const hasData = equipDays.length > 0;
  const total = equipDays.reduce((sum, row) => sum + row.total, 0);
  const good = equipDays.reduce((sum, row) => sum + row.good, 0);

  return (
    <section className="grid items-end gap-8 lg:min-h-48 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="max-w-3xl self-start">
        {!hasData ? (
          <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
            {product?.name ?? "전체 제품"} 수율 현황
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
  );
}

async function Detail({ data, days, product, products }: SectionProps & { products: Product[] }) {
  const { equipDays, productDays, failBins, downTime } = await data;
  if (equipDays.length === 0) {
    return (
      <p className="rounded-lg border border-line px-6 py-20 text-center text-muted">
        {product ? `최근 ${days}일 동안 ${product.name}의 검사 결과가 없습니다.` : "표시할 검사 결과가 없습니다. 배치를 실행해 파일을 적재해 주세요."}
      </p>
    );
  }

  const allDays = equipDays.map((row) => row.day).sort();
  const range: [string, string] = [allDays[0], allDays[allDays.length - 1]];
  const lowest = Math.min(...productDays.map((row) => row.yield), ...products.map((item) => item.target));
  const domain: [number, number] = [Math.floor(lowest / 10) * 10, 100];
  const maxFail = Math.max(...failBins.map((bin) => bin.count));

  return (
    <div className="space-y-14">
      <EquipHeatmap cells={equipDays} downTime={downTime} />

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
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div className="grid items-end gap-8 lg:min-h-48 lg:grid-cols-[minmax(0,1fr)_auto]">
      <LoadingLabel />
      <div className="max-w-3xl space-y-4 self-start">
        <Skeleton className="h-10 w-full sm:h-14" />
        <Skeleton className="h-6 w-3/4" />
      </div>
      <Skeleton className="h-15 w-48" />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-14">
      <div className="space-y-6">
        <Skeleton className="h-14 w-72" />
        <div className="space-y-1">
          {Array.from({ length: 7 }, (_, index) => <Skeleton key={index} className="h-10" />)}
        </div>
      </div>
      <div className="grid gap-10 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-56" />)}
      </div>
    </div>
  );
}
