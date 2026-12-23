import Link from "next/link";

type Option = { label: string; href: string; active: boolean };

/** 주소로 조건을 바꾸는 선택 줄. 새로고침하거나 주소를 공유해도 조건이 유지된다. */
export function Choice({ label, options }: { label: string; options: Option[] }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit flex-wrap gap-1 rounded-lg bg-panel p-1">
      {options.map((option) => (
        <Link
          key={option.label}
          href={option.href}
          scroll={false}
          aria-current={option.active ? "true" : undefined}
          className="rounded-md px-3 py-2 text-sm text-muted hover:text-ink aria-[current=true]:bg-page aria-[current=true]:font-semibold aria-[current=true]:text-ink aria-[current=true]:shadow-sm"
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}
