"use client";

import { use, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { Block } from "@/lib/playground/blocks";
import { COLUMNS, GAP, inReadingOrder, place, ROW_HEIGHT, type Place } from "@/lib/playground/layout";
import { loadTailwind } from "@/lib/playground/tailwind";
import { REGISTRY, type LabData, type Shared } from "./registry";

type Props = {
  blocks: Block[]; data: LabData; selected: string | null; editing: boolean; scheme: "light" | "dark"; width: number | null;
  onSelect: (id: string | null) => void; onPlace: (id: string, next: Place) => void; onRemove: (id: string) => void;
};

const STACK_WIDTH = 640; // Tailwind의 sm. 이보다 좁으면 한 줄로 쌓는다.
const DOCUMENT = '<!doctype html><html lang="ko"><head></head><body></body></html>';

/**
 * iframe 안에 그린다. 화면 폭에 따른 sm:, md: 클래스가 실제 기기처럼 동작하고,
 * 실험용 CSS가 편집 화면에 섞이지 않는다. React 이벤트와 상태는 portal로 그대로 이어진다.
 */
export function Preview({ width, scheme, editing, ...rest }: Props) {
  const tailwind = use(loadTailwind());
  const [page, setPage] = useState<Document | null>(null);
  const [styled, setStyled] = useState(false);

  useEffect(() => {
    if (!page) return;
    const style = page.head.appendChild(page.createElement("style"));
    const fonts = page.head.appendChild(page.createElement("style"));
    fonts.textContent = copyFontFaces();
    const update = () => {
      const names = new Set<string>();
      for (const element of page.querySelectorAll("[class]")) for (const name of element.classList) names.add(name);
      const css = tailwind.build([...names]);
      if (css !== style.textContent) style.textContent = css;
      setStyled(true);
    };
    // 클래스가 바뀌면 화면을 다시 그리기 전에 CSS를 만든다.
    const observer = new MutationObserver(update);
    observer.observe(page.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    const frame = requestAnimationFrame(update);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); style.remove(); fonts.remove(); };
  }, [page, tailwind]);

  return (
    <div className="h-full overflow-auto rounded-lg border border-line bg-panel">
      <iframe title="미리보기" srcDoc={DOCUMENT} onLoad={(event) => setPage(event.currentTarget.contentDocument)}
        className="mx-auto block h-full bg-page" style={{ width: width ?? "100%", visibility: styled ? undefined : "hidden" }} />
      {page && createPortal(<Canvas editing={editing} scheme={scheme} {...rest} />, page.body)}
    </div>
  );
}

function Canvas({ blocks, data, selected, editing, scheme, onSelect, onPlace, onRemove }: Omit<Props, "width">) {
  const grid = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ id: string; next: Place } | null>(null);
  const [shared, setShared] = useState<Shared>({ equip: "", lot: "" });
  const shown = draft ? place(blocks, draft.id, draft.next) : blocks;
  const env = { ...data, shared, setShared: (change: Partial<Shared>) => setShared((current) => ({ ...current, ...change })) };

  /** 누른 자리에서 움직인 거리를 칸 수로 바꾼다. 놓을 때 한 번만 저장한다. */
  const drag = (block: Block, resize: boolean) => (event: PointerEvent<HTMLElement>) => {
    onSelect(block.id);
    const view = event.currentTarget.ownerDocument.defaultView!;
    if (event.button !== 0 || view.innerWidth < STACK_WIDTH) return;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const [startX, startY] = [event.clientX, event.clientY];
    const columnStep = (grid.current!.clientWidth + GAP) / COLUMNS;
    let next: Place | null = null;
    const move = (moving: globalThis.PointerEvent) => {
      const columns = Math.round((moving.clientX - startX) / columnStep);
      const rows = Math.round((moving.clientY - startY) / (ROW_HEIGHT + GAP));
      const { col, row, w, h } = block;
      next = resize ? { col, row, w: Math.min(Math.max(w + columns, 1), COLUMNS - col + 1), h: h + rows } : { col: col + columns, row: row + rows, w, h };
      setDraft({ id: block.id, next });
    };
    const finish = (ending: globalThis.PointerEvent) => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", finish);
      target.removeEventListener("pointercancel", finish);
      if (next && ending.type === "pointerup") onPlace(block.id, next);
      setDraft(null);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", finish);
    target.addEventListener("pointercancel", finish);
  };

  const pressKey = (block: Block) => (event: KeyboardEvent) => {
    if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); onRemove(block.id); return; }
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(block.id); return; }
    const [x, y] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key] ?? [0, 0];
    if (!x && !y) return;
    event.preventDefault();
    const { col, row, w, h } = block;
    onPlace(block.id, event.shiftKey ? { col, row, w: Math.min(w + x, COLUMNS - col + 1), h: h + y } : { col: col + x, row: row + y, w, h });
  };

  return (
    <div data-scheme={scheme} style={{ colorScheme: scheme }} className="min-h-dvh bg-page p-4 text-ink sm:p-6" onPointerDown={(event) => { if (event.target === event.currentTarget || event.target === grid.current) onSelect(null); }}>
      {blocks.length === 0 && <p className="py-24 text-center text-muted">컴포넌트를 추가하면 여기에 놓입니다</p>}
      <div ref={grid} className="grid gap-4 sm:auto-rows-[40px] sm:grid-cols-12">
        {inReadingOrder(shown).map((block) => {
          const { label, Render } = REGISTRY[block.kind];
          const active = editing && block.id === selected;
          return (
            <div key={block.id} className="relative min-w-0 sm:col-(--col) sm:row-(--row)"
              style={{ "--col": `${block.col} / span ${block.w}`, "--row": `${block.row} / span ${block.h}` } as CSSProperties}>
              <Render block={block} env={env} />
              {editing && (
                <>
                  <div role="button" tabIndex={0} aria-pressed={active} aria-label={`${label} 블록. 화살표로 옮기고 Shift와 화살표로 크기를 바꿉니다`}
                    onPointerDown={drag(block, false)} onKeyDown={pressKey(block)}
                    className={`absolute -inset-1.5 z-30 cursor-move rounded-md select-none sm:touch-none ${active ? "outline-2 outline-accent" : "hover:outline-1 hover:outline-accent"}`} />
                  {active && (
                    <span aria-hidden onPointerDown={drag(block, true)}
                      className="absolute -right-3.5 -bottom-3.5 z-40 grid size-8 cursor-nwse-resize touch-none place-items-center max-sm:hidden">
                      <span className="size-3 rounded-sm border-2 border-accent bg-page" />
                    </span>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 바깥 화면이 불러온 글꼴 선언을 옮긴다. 주소는 원래 CSS 파일을 기준으로 바꾼다. */
function copyFontFaces() {
  return [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule) => rule instanceof CSSFontFaceRule)
        .map((rule) => rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_, url: string) => `url("${new URL(url, sheet.href ?? location.href)}")`));
    } catch {
      return []; // 다른 사이트의 CSS는 읽을 수 없다.
    }
  }).join("\n");
}
