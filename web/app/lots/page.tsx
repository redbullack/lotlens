import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Choice } from "@/components/choice";
import { Pagination } from "@/components/pagination";
import { LoadingLabel, Skeleton } from "@/components/skeleton";
import { first, hrefWith, signed, type SearchParams } from "@/lib/params";
import { getEquipCodes, getLots, getProducts, LOT_PAGE_SIZE, type LotSort } from "@/lib/queries";

export const metadata: Metadata = { title: "로트" };

export default async function LotsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [products, equips] = await Promise.all([getProducts(), getEquipCodes()]);
  const product = products.find((item) => item.code === first(params.product))?.code ?? null;
  const equip = equips.find((code) => code === first(params.equip)) ?? null;
  const keyword = first(params.q)?.trim().slice(0, 30) || null;
  const sort: LotSort = first(params.sort) === "low" ? "low" : "recent";
  const page = Math.min(Math.max(Math.trunc(Number(first(params.page))) || 1, 1), 10_000);

  const current = { product, equip, q: keyword, sort: sort === "low" ? "low" : null };
  const link = (change: Record<string, string | number | null>) => hrefWith("/lots", current, change);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">로트</h1>
        <form action="/lots" className="flex gap-2">
          {product && <input type="hidden" name="product" value={product} />}
          {equip && <input type="hidden" name="equip" value={equip} />}
          {sort === "low" && <input type="hidden" name="sort" value="low" />}
          <input id="lot-search" key={keyword} name="q" defaultValue={keyword ?? ""} aria-label="로트 번호" placeholder="로트 번호"
            className="h-11 w-44 rounded-md border border-line bg-page px-3 placeholder:text-muted" />
          <button className="h-11 cursor-pointer rounded-md bg-ink px-4 font-medium text-page">찾기</button>
        </form>
      </div>

      <div className="flex flex-wrap gap-3">
        <Choice label="정렬" options={[
          { label: "최근 순", active: sort === "recent", href: link({ sort: null }) },
          { label: "목표에 못 미친 순", active: sort === "low", href: link({ sort: "low" }) },
        ]} />
        <Choice label="제품" options={[
          { label: "전체 제품", active: !product, href: link({ product: null }) },
          ...products.map((item) => ({ label: item.name, active: item.code === product, href: link({ product: item.code }) })),
        ]} />
        <Choice label="설비" options={[
          { label: "전체 설비", active: !equip, href: link({ equip: null }) },
          ...equips.map((code) => ({ label: code, active: code === equip, href: link({ equip: code }) })),
        ]} />
      </div>

      <Suspense key={link({ page })} fallback={<LotTableSkeleton />}>
        <LotTable filter={{ product, equip, keyword, sort, page }} link={link} />
      </Suspense>
    </div>
  );
}

async function LotTable({ filter, link }: {
  filter: Parameters<typeof getLots>[0]; link: (change: Record<string, string | number | null>) => string;
}) {
  const { page } = filter;
  const lots = await getLots(filter);
  if (lots.length === 0) {
    if (page > 1) redirect(link({})); // 데이터가 줄어 없어진 쪽이면 첫 쪽으로 보낸다.
    return (
      <p className="py-12 text-muted">
        조건에 맞는 로트가 없습니다.{" "}
        <Link href="/lots" className="text-accent underline underline-offset-4">조건 지우기</Link>
      </p>
    );
  }
  const matched = lots[0].matched;
  const pages = Math.ceil(matched / LOT_PAGE_SIZE);
  const from = (page - 1) * LOT_PAGE_SIZE + 1;

  return (
    <div className="space-y-6">
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead className="border-b border-ink text-sm text-muted">
            <tr>
              <th scope="col" className="py-2">로트</th>
              <th scope="col">제품</th>
              <th scope="col">설비</th>
              <th scope="col">검사 시각</th>
              <th scope="col" className="text-right">검사 수량</th>
              <th scope="col" className="text-right">수율</th>
              <th scope="col" className="text-right">목표 대비</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {lots.map((lot) => (
              <tr key={lot.id} className="border-b border-line hover:bg-panel">
                <th scope="row">
                  <Link href={`/lots/${lot.id}`} className="block py-3 font-medium text-accent hover:underline">{lot.lotNo}</Link>
                </th>
                <td>{lot.product}</td>
                <td>{lot.equip}</td>
                <td>{lot.testedAt}</td>
                <td className="text-right">{lot.total.toLocaleString()}</td>
                <td className="text-right font-medium">{lot.yield.toFixed(2)}%</td>
                <td className={`text-right ${lot.gap < -2 ? "font-semibold text-low" : "text-muted"}`}>{signed(lot.gap)}%p</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted tabular-nums">
          전체 {matched.toLocaleString()}건 중 {from.toLocaleString()}–{(from + lots.length - 1).toLocaleString()}
        </p>
        <Pagination page={page} pages={pages} href={(target) => link({ page: target === 1 ? null : target })} />
      </div>
    </div>
  );
}

function LotTableSkeleton() {
  return (
    <div>
      <LoadingLabel />
      <Skeleton className="mb-3 h-6 w-full" />
      {Array.from({ length: LOT_PAGE_SIZE }, (_, index) => (
        <div key={index} className="flex h-[49px] items-center border-b border-line">
          <Skeleton className="h-5 w-full" />
        </div>
      ))}
    </div>
  );
}
