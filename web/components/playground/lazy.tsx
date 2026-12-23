"use client";

import dynamic from "next/dynamic";

/** 브라우저에 저장한 구성과 iframe을 쓰므로 서버에서는 그리지 않는다. */
export const LazyPlayground = dynamic(() => import("./playground"), {
  ssr: false,
  loading: () => <p className="py-24 text-center text-muted">플레이그라운드를 불러오고 있습니다</p>,
});
