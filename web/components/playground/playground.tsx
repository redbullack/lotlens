"use client";

import { Suspense, useEffect, useReducer, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { KINDS, nextId, parseBlocks, type Block, type Kind } from "@/lib/playground/blocks";
import { toCode } from "@/lib/playground/code";
import { EXAMPLE } from "@/lib/playground/example";
import { inReadingOrder, nextRow, place, type Place } from "@/lib/playground/layout";
import { Inspector } from "./inspector";
import { Preview } from "./preview";
import { REGISTRY, type LabData } from "./registry";

const STORAGE_KEY = "lotlens-playground";
const MAX_HISTORY = 100;

type State = { blocks: Block[]; past: Block[][]; future: Block[][]; lastEdit: string | null };
/** edit이 같은 변경이 이어지면 되돌리기 한 번으로 묶는다. 글자를 칠 때마다 기록이 쌓이지 않게 하기 위해서다. */
type Action = { type: "change"; blocks: Block[]; edit?: string } | { type: "undo" } | { type: "redo" };

function reduce(state: State, action: Action): State {
  const { blocks, past, future } = state;
  if (action.type === "undo") return past.length ? { blocks: past.at(-1)!, past: past.slice(0, -1), future: [blocks, ...future], lastEdit: null } : state;
  if (action.type === "redo") return future.length ? { blocks: future[0], past: [...past, blocks], future: future.slice(1), lastEdit: null } : state;
  const merged = action.edit !== undefined && action.edit === state.lastEdit;
  return { blocks: action.blocks, past: merged ? past : [...past, blocks].slice(-MAX_HISTORY), future: [], lastEdit: action.edit ?? null };
}

const load = (): State => ({ blocks: parseBlocks(readStorage()) ?? EXAMPLE, past: [], future: [], lastEdit: null });

export default function Playground({ data }: { data: LabData }) {
  const [{ blocks, past, future }, dispatch] = useReducer(reduce, undefined, load);
  const [selected, setSelected] = useState<string | null>("b2");
  const [mode, setMode] = useState<"edit" | "use">("edit");
  const [size, setSize] = useState<"full" | "tablet" | "phone">("full");
  const [scheme, setScheme] = useState<"light" | "dark">(() => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  const block = blocks.find((item) => item.id === selected);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(blocks)); } catch { /* 저장 공간을 쓸 수 없으면 저장하지 않는다. */ }
  }, [blocks]);

  const change = (next: Block[], edit?: string) => dispatch({ type: "change", blocks: next, edit });
  const update = (id: string, edit: string | null, apply: (block: Block) => Block) => change(blocks.map((item) => (item.id === id ? apply(item) : item)), edit === null ? undefined : `${id}:${edit}`);
  const move = (id: string, next: Place) => {
    const moved = place(blocks, id, next);
    if (moved.some((item, index) => item !== blocks[index] && JSON.stringify(item) !== JSON.stringify(blocks[index]))) change(moved);
  };
  const add = (kind: Kind) => {
    const { size: { w, h }, defaults } = REGISTRY[kind];
    const id = nextId(blocks);
    change([...blocks, { id, kind, col: 1, row: nextRow(blocks), w, h, props: { ...defaults }, classes: {} }]);
    setSelected(id);
    setMode("edit");
  };
  const duplicate = (source: Block) => {
    const id = nextId(blocks);
    change([...blocks, { ...source, id, row: nextRow(blocks) }]);
    setSelected(id);
  };
  const remove = (id: string) => { change(blocks.filter((item) => item.id !== id)); setSelected(null); };

  const pressKey = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z" || (event.target as HTMLElement).matches?.("input, textarea")) return;
    event.preventDefault();
    dispatch({ type: event.shiftKey ? "redo" : "undo" });
  };

  return (
    <div onKeyDown={pressKey} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="동작" value={mode} onChange={setMode} options={[{ value: "edit", label: "편집" }, { value: "use", label: "써 보기" }]} />
        <Segmented label="화면 폭" value={size} onChange={setSize} options={[{ value: "full", label: "넓게" }, { value: "tablet", label: "태블릿" }, { value: "phone", label: "휴대폰" }]} />
        <Segmented label="밝기" value={scheme} onChange={setScheme} options={[{ value: "light", label: "밝게" }, { value: "dark", label: "어둡게" }]} />
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <Button onClick={() => dispatch({ type: "undo" })} disabled={past.length === 0} className="text-sm">되돌리기</Button>
          <Button onClick={() => dispatch({ type: "redo" })} disabled={future.length === 0} className="text-sm">다시 하기</Button>
          <Button onClick={() => { change(EXAMPLE); setSelected(null); }} className="text-sm">예제로</Button>
          <CodeDialog blocks={blocks} />
        </div>
      </div>

      <div className="grid gap-5 lg:h-[max(640px,calc(100dvh-13rem))] lg:grid-cols-[10rem_minmax(0,1fr)_20rem]">
        <aside className="space-y-6 lg:overflow-y-auto">
          <section>
            <h2 className="mb-2 font-semibold">추가</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
              {KINDS.map((kind) => <Button key={kind} onClick={() => add(kind)} className="h-10 text-left text-sm">{REGISTRY[kind].label}</Button>)}
            </div>
          </section>
          <section>
            <h2 className="mb-2 font-semibold">놓인 순서</h2>
            <ol className="text-sm">
              {inReadingOrder(blocks).map((item) => (
                <li key={item.id}>
                  <button type="button" aria-pressed={item.id === selected} onClick={() => { setSelected(item.id); setMode("edit"); }}
                    className="w-full cursor-pointer truncate rounded-md px-2 py-2 text-left hover:bg-panel aria-pressed:bg-panel aria-pressed:font-semibold">
                    {REGISTRY[item.kind].label} <span className="text-muted">{String(item.props.text ?? item.props.label ?? "")}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </aside>

        <div className="h-[36rem] min-w-0 lg:h-full">
          <Suspense fallback={<p className="grid h-full place-items-center rounded-lg bg-panel text-muted">Tailwind를 불러오고 있습니다</p>}>
            <Preview blocks={blocks} data={data} selected={selected} editing={mode === "edit"} scheme={scheme} width={{ full: null, tablet: 768, phone: 390 }[size]}
              onSelect={setSelected} onPlace={move} onRemove={remove} />
          </Suspense>
        </div>

        <aside className="lg:overflow-y-auto lg:pr-1 lg:pl-1">
          {block ? (
            <Suspense>
              <Inspector key={block.id} block={block}
                onProp={(key, value) => update(block.id, `prop-${key}`, (item) => ({ ...item, props: { ...item.props, [key]: value } }))}
                onClass={(slot, value, typing) => update(block.id, typing ? `class-${slot}` : null, (item) => ({ ...item, classes: { ...item.classes, [slot]: value } }))}
                onPlace={(next) => move(block.id, next)} onDuplicate={() => duplicate(block)} onRemove={() => remove(block.id)} />
            </Suspense>
          ) : (
            <p className="text-muted">미리보기에서 블록을 누르면 디자인, 기능, 배치를 바꿀 수 있습니다. 끌어서 옮기고, 오른쪽 아래 모서리를 끌어 크기를 바꿉니다.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function CodeDialog({ blocks }: { blocks: Block[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const code = toCode(blocks);
  return (
    <>
      <Button variant="primary" className="text-sm" onClick={() => { setCopied(false); dialog.current?.showModal(); }}>코드 보기</Button>
      <dialog ref={dialog} aria-labelledby="code-title" className="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-xl border border-line bg-page p-6 text-ink backdrop:bg-black/50">
        <h2 id="code-title" className="text-xl font-bold">지금 구성의 코드</h2>
        <p className="mt-1 text-sm text-muted">배치와 디자인을 담은 JSX입니다. 데이터와 이벤트는 붙여 넣은 뒤 연결하세요.</p>
        <pre className="mt-4 max-h-[60vh] overflow-auto rounded-md bg-panel p-4 text-sm">{code}</pre>
        <div className="mt-4 flex gap-2">
          <Button variant="primary" onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => setCopied(false))}>{copied ? "복사했습니다" : "복사"}</Button>
          <Button onClick={() => dialog.current?.close()}>닫기</Button>
        </div>
      </dialog>
    </>
  );
}

function readStorage() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
