"use client";

import { useState } from "react";
import { EquipHeatmap } from "@/components/equip-heatmap";
import { GapBars, GapLines } from "@/components/gap-charts";
import { Segmented } from "@/components/ui/segmented";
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
