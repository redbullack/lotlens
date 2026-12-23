"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

export const FIELD = {
  root: "w-full",
  label: "mb-1.5 block text-sm text-muted",
  input: "h-11 w-full rounded-md border border-line bg-page px-3 placeholder:text-muted aria-invalid:border-low disabled:opacity-50",
  hint: "mt-1.5 text-sm text-muted",
};

type Props = {
  label: string; value: string; onChange: (value: string) => void;
  type?: "text" | "number" | "date" | "search"; placeholder?: string; hint?: string; error?: string; disabled?: boolean;
  classNames?: Partial<Record<keyof typeof FIELD, string>>;
};

/** 이름, 입력칸, 도움말을 묶은 입력. error가 있으면 도움말 대신 보여주고 화면 낭독기에도 알린다. */
export function Field({ label, value, onChange, type = "text", placeholder, hint, error, disabled, classNames = {} }: Props) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cn(FIELD.root, classNames.root)}>
      <label htmlFor={id} className={cn(FIELD.label, classNames.label)}>{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={note ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.target.value)} className={cn(FIELD.input, classNames.input)} />
      {note && <p id={`${id}-note`} className={cn(FIELD.hint, error && "text-low", classNames.hint)}>{note}</p>}
    </div>
  );
}
