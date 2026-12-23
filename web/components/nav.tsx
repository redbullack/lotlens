"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "수율 현황" },
  { href: "/lots", label: "로트" },
  { href: "/files", label: "파일 처리" },
  { href: "/lab", label: "UI 실험" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 sm:gap-2">
      {ITEMS.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="border-b-2 border-transparent px-2 py-4 text-muted hover:text-ink aria-[current=page]:border-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink sm:px-3"
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
