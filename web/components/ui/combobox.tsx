"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";

export const COMBOBOX = {
  root: "relative w-full max-w-72",
  label: "mb-1.5 block text-sm text-muted",
  input: "h-11 w-full rounded-md border border-line bg-page px-3 placeholder:text-muted",
  list: "absolute z-20 mt-1 w-full rounded-md border border-line bg-page p-1 shadow-lg",
  option: "cursor-pointer rounded px-2.5 py-2 aria-selected:bg-panel",
};

/** 입력하면서 고르는 상자. 위아래 화살표, Enter, Esc로도 쓸 수 있다. */
export function Combobox({ label, options, value, onChange, placeholder, maxOptions = 8, classNames = {} }: {
  label: string; options: string[]; value: string; onChange: (value: string) => void; placeholder?: string; maxOptions?: number;
  classNames?: Partial<Record<keyof typeof COMBOBOX, string>>;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const matches = options.filter((option) => option.toLowerCase().includes(text.trim().toLowerCase()));
  const shown = matches.slice(0, maxOptions);

  const pick = (option: string) => {
    setText(option);
    setOpen(false);
    onChange(option);
  };

  return (
    <div className={cn(COMBOBOX.root, classNames.root)}>
      <label htmlFor={id} className={cn(COMBOBOX.label, classNames.label)}>{label}</label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && shown[cursor] ? `${id}-${cursor}` : undefined}
        value={text}
        placeholder={placeholder}
        onChange={(event) => { setText(event.target.value); setCursor(0); setOpen(true); if (!event.target.value) onChange(""); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { setOpen(false); setText(value); }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return; // 한글 조합 중의 Enter는 선택이 아니다.
          if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setCursor(Math.min(cursor + 1, shown.length - 1)); }
          else if (event.key === "ArrowUp") { event.preventDefault(); setCursor(Math.max(cursor - 1, 0)); }
          else if (event.key === "Enter" && open && shown[cursor]) { event.preventDefault(); pick(shown[cursor]); }
          else if (event.key === "Escape") setOpen(false);
        }}
        className={cn(COMBOBOX.input, classNames.input)}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className={cn(COMBOBOX.list, classNames.list)}>
          {shown.map((option, index) => (
            <li
              key={option}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === cursor}
              onMouseEnter={() => setCursor(index)}
              onMouseDown={(event) => { event.preventDefault(); pick(option); }}
              className={cn(COMBOBOX.option, classNames.option)}
            >
              {option}
            </li>
          ))}
          <li role="presentation" className="px-2.5 py-1.5 text-sm text-muted">
            {matches.length === 0 ? "찾는 값이 없습니다" : matches.length > maxOptions ? `${matches.length}개 중 ${maxOptions}개 표시` : `${matches.length}개`}
          </li>
        </ul>
      )}
    </div>
  );
}
