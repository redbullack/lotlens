"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-3xl font-bold">데이터를 불러오지 못했습니다</h1>
      <p className="text-muted">PostgreSQL 컨테이너가 실행 중인지 확인한 뒤 다시 시도해 주세요.</p>
      <button onClick={reset} className="h-11 cursor-pointer rounded-md bg-ink px-5 font-medium text-page">
        다시 시도
      </button>
    </div>
  );
}
