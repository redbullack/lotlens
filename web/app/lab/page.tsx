import type { Metadata } from "next";
import { LabTabs } from "@/components/lab/lab-tabs";
import { LazyPlayground } from "@/components/playground/lazy";
import { getDownTime, getEquipDays, getWaferRows } from "@/lib/queries";

export const metadata: Metadata = { title: "플레이그라운드" };
export const dynamic = "force-dynamic";

export default async function PlaygroundPage() {
  const [cells, downTime, rows] = await Promise.all([getEquipDays(30, null), getDownTime(30), getWaferRows()]);
  if (cells.length === 0) return <p className="text-muted">배치를 실행해 파일을 적재하면 실험 화면이 열립니다.</p>;

  return (
    <div data-wide className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h1 className="text-2xl font-bold tracking-tight">컴포넌트 플레이그라운드</h1>
        <LabTabs current="playground" />
      </div>
      <LazyPlayground data={{ cells, downTime, rows }} />
    </div>
  );
}
