"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import type { Block, PropValue } from "@/lib/playground/blocks";
import { COLUMNS, type Place } from "@/lib/playground/layout";
import { ClassEditor } from "./class-editor";
import { REGISTRY, type Control } from "./registry";

type Props = {
  block: Block;
  onProp: (key: string, value: PropValue) => void;
  onClass: (slot: string, value: string, typing: boolean) => void;
  onPlace: (next: Place) => void;
  onDuplicate: () => void;
  onRemove: () => void;
};

const PLACE_FIELDS = [["col", "왼쪽에서", COLUMNS], ["row", "위에서", 200], ["w", "너비", COLUMNS], ["h", "높이", 40]] as const;

export function Inspector({ block, onProp, onClass, onPlace, onDuplicate, onRemove }: Props) {
  const { label, controls, slots } = REGISTRY[block.kind];
  const [chosen, setChosen] = useState("root");
  const slot = slots.find((item) => item.key === chosen) ?? slots[0];

  return (
    <div className="space-y-7">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{label}</h2>
        <div className="flex">
          <Button variant="quiet" onClick={onDuplicate} className="h-9 px-3 text-sm">복제</Button>
          <Button variant="quiet" onClick={onRemove} className="h-9 px-3 text-sm text-low">삭제</Button>
        </div>
      </div>
      <section>
        <h3 className="mb-3 font-semibold">디자인</h3>
        {slots.length > 1 && (
          <div className="mb-3">
            <Segmented label="바꿀 부분" value={slot.key} onChange={setChosen} options={slots.map((item) => ({ value: item.key, label: item.label }))} />
          </div>
        )}
        <ClassEditor key={`${block.id}-${slot.key}`} base={slot.base(block.props)} value={block.classes[slot.key] ?? ""} isChart={block.kind === "chart"} onChange={(value, typing) => onClass(slot.key, value, typing)} />
      </section>
      <section>
        <h3 className="mb-3 font-semibold">기능</h3>
        <div className="space-y-3">
          {controls.map((control) => <ControlRow key={control.key} control={control} value={block.props[control.key]} onChange={(value) => onProp(control.key, value)} />)}
        </div>
      </section>
      <section>
        <h3 className="mb-3 font-semibold">배치 (칸)</h3>
        <div className="grid grid-cols-2 gap-3">
          {PLACE_FIELDS.map(([key, name, max]) => (
            <label key={key} className="text-sm">
              <span className="mb-1 block text-muted">{name}</span>
              <input type="number" min={1} max={max} value={block[key]} className="h-10 w-full rounded-md border border-line bg-page px-3 tabular-nums"
                onChange={(event) => { const value = event.target.valueAsNumber; if (value >= 1) onPlace({ col: block.col, row: block.row, w: block.w, h: block.h, [key]: value }); }} />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}

function ControlRow({ control, value, onChange }: { control: Control; value: PropValue; onChange: (value: PropValue) => void }) {
  const box = "h-10 w-full rounded-md border border-line bg-page px-3";
  if (control.type === "toggle")
    return (
      <label className="flex cursor-pointer items-center justify-between py-1 text-sm">
        {control.label}
        <input type="checkbox" role="switch" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)}
          className="relative h-6 w-10 cursor-pointer appearance-none rounded-full bg-die-other transition-colors before:absolute before:top-1 before:left-1 before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-accent checked:before:translate-x-4" />
      </label>
    );
  return (
    <label className="block text-sm">
      <span className="mb-1 flex justify-between text-muted">{control.label}{control.type === "range" && <span className="tabular-nums">{value}</span>}</span>
      {control.type === "select" ? (
        <select value={String(value)} onChange={(event) => onChange(event.target.value)} className={box}>
          {control.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : control.type === "range" ? (
        <input type="range" min={control.min} max={control.max} step={control.step} value={Number(value)} onChange={(event) => onChange(event.target.valueAsNumber)} className="w-full accent-(--accent)" />
      ) : (
        <input value={String(value)} maxLength={200} onChange={(event) => onChange(event.target.value)} className={box} />
      )}
    </label>
  );
}
