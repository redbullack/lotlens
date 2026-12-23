import type { Metadata } from "next";
import Link from "next/link";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { Nav } from "@/components/nav";

export const metadata: Metadata = {
  title: { default: "LotLens", template: "%s · LotLens" },
  description: "가상 반도체 검사 데이터를 수집·집계·조회하는 개인 프로젝트",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="antialiased">
      <body className="flex min-h-dvh flex-col">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-[1240px] items-center gap-6 px-4 sm:gap-10 sm:px-8">
            <Link href="/" className="text-lg font-bold tracking-tight">
              LotLens
            </Link>
            <Nav />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-8 has-[[data-wide]]:max-w-none has-[[data-wide]]:py-5 sm:px-8 sm:py-12">{children}</main>
        <footer className="mx-auto w-full max-w-[1240px] px-4 pb-10 text-sm text-muted sm:px-8">
          모든 제품, 설비, 검사 결과는 직접 만든 가상 데이터입니다.
        </footer>
      </body>
    </html>
  );
}
