"use client";

import { cn } from "@/lib/cn";

export const SEGMENTED = {
  root: "flex w-fit flex-wrap gap-1 rounded-lg bg-panel p-1",
  option: "cursor-pointer rounded-md px-3 py-2 text-sm text-muted hover:text-ink aria-pressed:bg-page aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-sm",
};

export function Segmented<Value extends string>({ label, value, options, onChange, classNames = {} }: {
  label: string; value: Value; options: { value: Value; label: string }[]; onChange: (value: Value) => void;
  classNames?: Partial<Record<keyof typeof SEGMENTED, string>>;
}) {
  return (
    <div role="group" aria-label={label} className={cn(SEGMENTED.root, classNames.root)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(SEGMENTED.option, classNames.option)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
