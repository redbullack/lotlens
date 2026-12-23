import Link from "next/link";

const TABS = [
  { key: "playground", href: "/lab", label: "플레이그라운드" },
  { key: "compare", href: "/lab/compare", label: "비교 실험" },
];

export function LabTabs({ current }: { current: "playground" | "compare" }) {
  return (
    <nav aria-label="UI 실험" className="flex gap-1">
      {TABS.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={tab.key === current ? "page" : undefined}
          className="rounded-md px-3 py-2 text-sm text-muted hover:text-ink aria-[current=page]:bg-panel aria-[current=page]:font-semibold aria-[current=page]:text-ink">
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
