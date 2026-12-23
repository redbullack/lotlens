"use client";

import { use, useId, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { loadTailwind, tokensOf } from "@/lib/playground/tailwind";

type Option = { className: string; label: string };
type Group = { label: string; look: "text" | "fill" | "ink"; options: Option[] };

const list = (...names: string[]): Option[] => names.map((className) => ({ className, label: className }));
const GROUPS: Group[] = [
  { label: "배경", look: "fill", options: list("bg-page", "bg-panel", "bg-ink", "bg-accent", "bg-amber-300", "bg-emerald-600", "bg-rose-600") },
  { label: "글자색", look: "ink", options: list("text-ink", "text-muted", "text-accent", "text-emerald-600", "text-rose-600", "text-white") },
  { label: "모서리", look: "text", options: list("rounded-none", "rounded-md", "rounded-xl", "rounded-full") },
  { label: "안쪽 여백", look: "text", options: list("p-0", "p-2", "p-4", "p-8") },
  { label: "글자 크기", look: "text", options: list("text-sm", "text-base", "text-lg", "text-2xl") },
  { label: "굵기", look: "text", options: list("font-normal", "font-semibold", "font-bold") },
  { label: "테두리", look: "text", options: list("border-0", "border", "border-2", "border-4") },
  { label: "그림자", look: "text", options: list("shadow-none", "shadow-sm", "shadow-lg", "shadow-2xl") },
];
const SERIES: Group = {
  label: "강조 선 색", look: "fill",
  options: [["bg-emerald-600", "emerald-600"], ["bg-rose-600", "rose-600"], ["bg-amber-500", "amber-500"], ["bg-violet-600", "violet-600"]]
    .map(([label, color]) => ({ className: `[--series:var(--color-${color})]`, label })),
};

type Props = { base: string; value: string; isChart: boolean; onChange: (value: string, typing: boolean) => void };

/** 클래스를 직접 쓰거나 자주 쓰는 것을 눌러 넣는다. 겹치는 클래스는 나중에 넣은 것이 이긴다. */
export function ClassEditor({ base, value, isChart, onChange }: Props) {
  const tokens = tokensOf(value);
  const tailwind = use(loadTailwind());
  const unknown = tailwind.unknown(tokens);
  const css = tokens.map((name) => tailwind.cssOf(name)).filter(Boolean).join("");

  const toggle = (className: string) => onChange(tokens.includes(className) ? tokens.filter((name) => name !== className).join(" ") : cn(value, className), false);

  return (
    <div className="space-y-4">
      <ClassInput value={value} onChange={(next) => onChange(next, true)} />
      {unknown.length > 0 && <p role="status" className="text-sm text-low">Tailwind에 없는 클래스입니다: <span className="font-mono">{unknown.join(", ")}</span></p>}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted hover:text-ink">기본 클래스와 적용되는 CSS</summary>
        <p className="mt-2 rounded-md bg-panel p-3 font-mono text-xs break-words">{base || "기본 클래스 없음"}</p>
        {css && <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-panel p-3 text-xs">{css}</pre>}
      </details>
      <div className="space-y-3">
        {(isChart ? [SERIES, ...GROUPS] : GROUPS).map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <p className="mb-1.5 text-sm text-muted">{group.label}</p>
            <div className="flex flex-wrap gap-1.5">
              {group.options.map((option) => (
                <button key={option.className} type="button" aria-pressed={tokens.includes(option.className)} onClick={() => toggle(option.className)}
                  title={option.className} aria-label={option.className}
                  className="grid h-9 min-w-9 cursor-pointer place-items-center rounded-md border border-line px-2 text-xs hover:border-ink aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink">
                  {group.look === "fill" ? <span className={`size-5 rounded-sm border border-line ${option.label}`} />
                    : group.look === "ink" ? <span className={`rounded-sm px-1 text-base font-bold ${option.className} ${option.className === "text-white" ? "bg-zinc-600" : ""}`}>가</span>
                    : <span className="font-mono">{option.label}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ClassInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState<number | null>(null); // null이면 목록을 닫는다.
  const [cursor, setCursor] = useState(0);
  const tailwind = use(loadTailwind());

  const start = caret === null ? 0 : value.slice(0, caret).search(/\S*$/);
  const suggestions = caret === null ? [] : tailwind.suggest(value.slice(start, caret));
  const open = suggestions.length > 0;

  const accept = (name: string) => {
    const end = caret! + value.slice(caret!).search(/\s|$/);
    const isVariant = name.endsWith(":");
    const inserted = isVariant || end < value.length ? name : `${name} `;
    const position = start + inserted.length;
    onChange(value.slice(0, start) + inserted + value.slice(end));
    setCaret(isVariant ? position : null);
    setCursor(0);
    // 값이 반영된 다음에 커서를 옮긴다.
    requestAnimationFrame(() => input.current?.setSelectionRange(position, position));
  };

  const pressKey = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || !open) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setCursor((cursor + 1) % suggestions.length); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setCursor((cursor - 1 + suggestions.length) % suggestions.length); }
    else if (event.key === "Enter" || event.key === "Tab") { event.preventDefault(); accept(suggestions[cursor].value); }
    else if (event.key === "Escape") { event.preventDefault(); setCaret(null); }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm text-muted">className</label>
      <textarea ref={input} id={id} value={value} rows={3} spellCheck={false} autoCapitalize="off" autoComplete="off" placeholder="예: rounded-full bg-amber-300 hover:scale-105"
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open ? `${id}-${cursor}` : undefined}
        onChange={(event) => { onChange(event.target.value); setCaret(event.target.selectionStart); setCursor(0); }}
        onKeyDown={pressKey} onBlur={() => setCaret(null)}
        className="block w-full resize-y rounded-md border border-line bg-page p-3 font-mono text-sm placeholder:text-muted" />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="클래스 추천" className="absolute z-30 mt-1 w-full rounded-md border border-line bg-page p-1 shadow-lg">
          {suggestions.map((item, index) => (
            <li key={item.value} id={`${id}-${index}`} role="option" aria-selected={index === cursor} onMouseEnter={() => setCursor(index)}
              onMouseDown={(event) => { event.preventDefault(); accept(item.value); }} className="cursor-pointer rounded px-2 py-1.5 aria-selected:bg-panel">
              <span className="block font-mono text-sm">{item.value}</span>
              <span className="block truncate font-mono text-xs text-muted">{item.css}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
