import type { Metadata } from "next";
import { LabTabs } from "@/components/lab/lab-tabs";
import { ButtonLab } from "@/components/lab/button-lab";
import { ChartLab } from "@/components/lab/chart-lab";
import { GridLab } from "@/components/lab/grid-lab";
import { getDownTime, getEquipDays, getWaferRows } from "@/lib/queries";

export const metadata: Metadata = { title: "비교 실험" };
export const dynamic = "force-dynamic";

export default async function ComparePage() {
  const [cells, downTime, rows] = await Promise.all([getEquipDays(30, null), getDownTime(30), getWaferRows()]);
  if (cells.length === 0) return <p className="text-muted">배치를 실행해 파일을 적재하면 실험 화면이 열립니다.</p>;

  return (
    <div className="space-y-12 sm:space-y-20">
      <LabTabs current="compare" />
      <header className="max-w-3xl">
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl sm:leading-[1.15]">같은 데이터를 다르게 보여주기</h1>
        <p className="mt-4 text-lg text-muted">차트, 그리드, 인풋, 버튼을 여러 방식으로 만들어 직접 써 보고 비교하는 화면입니다.</p>
      </header>
      <section>
        <h2 className="mb-5 text-2xl font-bold">차트: 설비 이상을 가장 빨리 찾는 형태는?</h2>
        <ChartLab cells={cells} downTime={downTime} />
      </section>
      <section>
        <h2 className="text-2xl font-bold">그리드와 인풋: 많은 행에서 원하는 것 찾기</h2>
        <p className="mt-2 mb-5 max-w-2xl text-muted">
          웨이퍼 {rows.length.toLocaleString()}장을 한 번에 다룹니다. 선택지가 많은 로트 번호는 입력해서 찾고, 여섯 개뿐인 설비는 버튼으로 펼쳐 두었습니다.
        </p>
        <GridLab rows={rows} />
      </section>
      <section>
        <h2 className="mb-5 text-2xl font-bold">버튼: 누른 다음이 분명하게</h2>
        <ButtonLab />
      </section>
    </div>
  );
}
