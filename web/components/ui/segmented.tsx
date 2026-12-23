"use client";

export function Segmented<Value extends string>({ label, value, options, onChange }: {
  label: string; value: Value; options: { value: Value; label: string }[]; onChange: (value: Value) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex w-fit flex-wrap gap-1 rounded-lg bg-panel p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="cursor-pointer rounded-md px-3 py-2 text-sm text-muted hover:text-ink aria-pressed:bg-page aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-sm"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
