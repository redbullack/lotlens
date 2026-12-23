"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const ITEMS = ["LX-MEMO-1 접촉 불량 확인 요청", "LX-MEMO-2 재검사 예정", "LX-MEMO-3 설비 점검 완료"];
const UNDO_MS = 5000;

export function ButtonLab() {
  return (
    <div className="grid gap-10 md:grid-cols-2">
      <SaveExample />
      <DeleteExample />
    </div>
  );
}

function SaveExample() {
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const save = () => {
    setState("pending");
    timer.current = setTimeout(() => {
      setState("done");
      timer.current = setTimeout(() => setState("idle"), 2000);
    }, 1200);
  };

  return (
    <div>
      <h3 className="font-semibold">강조 단계와 진행 상태</h3>
      <p className="mt-1 text-muted">한 화면에서 가장 중요한 동작 하나만 진하게 둡니다. 누른 뒤에도 버튼 폭이 바뀌지 않습니다.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="primary" pending={state === "pending"} onClick={save} className="min-w-24">
          {state === "done" ? "저장됨" : "저장"}
        </Button>
        <Button>미리 보기</Button>
        <Button variant="quiet">취소</Button>
        <Button disabled>권한 없음</Button>
      </div>
      <p role="status" className="sr-only">{state === "pending" ? "저장하는 중" : state === "done" ? "저장했습니다" : ""}</p>
    </div>
  );
}

function DeleteExample() {
  const [items, setItems] = useState(ITEMS);
  const [removed, setRemoved] = useState<{ item: string; index: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const remove = (index: number) => {
    clearTimeout(timer.current);
    setRemoved({ item: items[index], index });
    setItems(items.filter((_, position) => position !== index));
    timer.current = setTimeout(() => setRemoved(null), UNDO_MS);
  };
  const undo = () => {
    if (!removed) return;
    clearTimeout(timer.current);
    setItems(items.toSpliced(removed.index, 0, removed.item));
    setRemoved(null);
  };

  return (
    <div>
      <h3 className="font-semibold">확인 창 대신 되돌리기</h3>
      <p className="mt-1 text-muted">자주 하는 삭제마다 확인을 물으면 읽지 않고 누르게 됩니다. 바로 지우고 5초 동안 되돌릴 수 있게 합니다.</p>
      <ul className="mt-4 border-t border-line">
        {items.map((item, index) => (
          <li key={item} className="flex items-center justify-between border-b border-line">
            {item}
            <Button variant="quiet" aria-label={`${item} 삭제`} onClick={() => remove(index)}>삭제</Button>
          </li>
        ))}
      </ul>
      <div role="status" className="mt-3 min-h-11">
        {removed ? (
          <span className="flex items-center justify-between rounded-md bg-ink pl-4 text-page">
            메모를 삭제했습니다
            <button type="button" onClick={undo} className="h-11 cursor-pointer px-4 font-semibold underline underline-offset-4">되돌리기</button>
          </span>
        ) : items.length === 0 ? (
          <Button onClick={() => setItems(ITEMS)}>예제 다시 채우기</Button>
        ) : null}
      </div>
    </div>
  );
}
