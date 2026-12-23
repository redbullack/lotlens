"use client";

import { toggleTheme } from "@/lib/theme";

const ICON = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** 어떤 아이콘을 보일지는 CSS가 정한다. 서버는 밝기를 몰라서 여기서 고르면 처음 화면과 어긋난다. */
export function ThemeToggle() {
  return (
    <button type="button" onClick={toggleTheme} aria-label="밝은 화면과 어두운 화면 전환" title="화면 밝기 전환"
      className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-panel hover:text-ink">
      <svg {...ICON} aria-hidden className="size-[18px] in-data-[theme=dark]:hidden">
        <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
      </svg>
      <svg {...ICON} aria-hidden className="hidden size-[18px] in-data-[theme=dark]:block">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </svg>
    </button>
  );
}
