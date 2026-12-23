import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WaferMaps } from "@/components/wafer-maps";
import { signed } from "@/lib/params";
import { getBinNames, getLot, getWafers } from "@/lib/queries";

export const metadata: Metadata = { title: "로트 상세" };

export default async function LotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lot = /^\d{1,12}$/.test(id) ? await getLot(Number(id)) : null;
  if (!lot) notFound();

  const size = Math.floor(lot.gridRadius) * 2 + 1;
  const [wafers, bins] = await Promise.all([getWafers(lot.id, size), getBinNames()]);
  const total = wafers.reduce((sum, wafer) => sum + wafer.total, 0);
  const lotYield = (100 * wafers.reduce((sum, wafer) => sum + wafer.good, 0)) / total;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/lots" className="text-accent">로트 목록</Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{lot.lotNo}</h1>
        <p className="mt-2 text-lg text-muted">
          <span className="font-semibold text-ink">수율 {lotYield.toFixed(2)}%</span>, 목표보다 {signed(lotYield - lot.target)}%p.{" "}
          제품은 {lot.productName}, 설비는 {lot.equip}, 검사 시각은 {lot.testedAt}입니다.
        </p>
        <p className="mt-1 text-sm text-muted">원본 파일 {lot.fileName}, {total.toLocaleString()}행</p>
      </div>
      <WaferMaps wafers={wafers} bins={bins} size={size} />
    </div>
  );
}
