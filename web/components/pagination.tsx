import Link from "next/link";
import { pageItems } from "@/lib/params";

const BOX = "grid h-9 min-w-9 place-items-center rounded-md px-2 text-sm tabular-nums";

/** 주소로 쪽을 옮긴다. 쪽 번호를 공유하거나 새로고침해도 그대로 열린다. */
export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  const step = (target: number, label: string, icon: string) =>
    target < 1 || target > pages ? (
      <span aria-hidden className={`${BOX} text-muted opacity-40`}>{icon}</span>
    ) : (
      <Link href={href(target)} aria-label={label} className={`${BOX} text-muted hover:bg-panel hover:text-ink`}>{icon}</Link>
    );

  return (
    <nav aria-label="페이지" className="flex flex-wrap items-center gap-1">
      {step(page - 1, "이전 쪽", "‹")}
      {pageItems(page, pages).map((item, index) =>
        item === null ? (
          <span key={`gap-${index}`} aria-hidden className={`${BOX} text-muted`}>…</span>
        ) : (
          <Link key={item} href={href(item)} aria-label={`${item}쪽`} aria-current={item === page ? "page" : undefined}
            className={`${BOX} text-muted hover:bg-panel hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-page`}>
            {item}
          </Link>
        ),
      )}
      {step(page + 1, "다음 쪽", "›")}
    </nav>
  );
}
