import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const VARIANT = {
  primary: "bg-ink text-page hover:opacity-85",
  secondary: "border border-line hover:border-ink",
  quiet: "text-accent hover:bg-panel",
  danger: "bg-low text-white hover:opacity-85",
};

export const BUTTON_BASE = "relative h-11 cursor-pointer rounded-md px-4 font-medium transition-[opacity,border-color,background-color] disabled:cursor-not-allowed";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; pending?: boolean };

/** pending이면 폭을 그대로 두고 글자 자리에 진행 표시를 겹친다. 버튼 크기가 바뀌어 옆 요소가 밀리지 않는다. */
export function Button({ variant = "secondary", pending = false, disabled, className = "", children, ...rest }: Props) {
  return (
    <button
      type="button"
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(BUTTON_BASE, !pending && "disabled:opacity-40", VARIANT[variant], className)}
      {...rest}
    >
      <span className={pending ? "opacity-0" : ""}>{children}</span>
      {pending && (
        <span aria-hidden className="absolute inset-0 m-auto size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
    </button>
  );
}
