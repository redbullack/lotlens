import { NextResponse, type NextRequest } from "next/server";
import { createLimiter, visitorKey } from "./lib/rate-limit";

const PAGE_LIMIT = Number(process.env.PAGE_LIMIT || 60);
const check = createLimiter({ page: PAGE_LIMIT, prefetch: PAGE_LIMIT * 10 });

/** 인터넷에 공개했을 때 한 사람이 너무 많이 요청하면 화면을 그리거나 DB를 조회하기 전에 돌려보낸다. */
export function proxy(request: NextRequest) {
  if (!process.env.PUBLIC_SITE) return NextResponse.next();

  // X-Forwarded-For의 앞부분은 요청하는 쪽이 꾸며 낼 수 있어서, CloudFront가 항상 새로 쓰는 값을 본다.
  const visitor = visitorKey(request.headers.get("cloudfront-viewer-address"));
  if (!visitor) return NextResponse.next(); // 구분할 수 없을 때 모두를 한 사람으로 세면 정상 방문까지 막힌다.

  // 두 헤더가 함께 있어야 Next.js가 가벼운 응답만 준다. 하나만 보고 믿으면 한도를 피해 갈 수 있다.
  const prefetch = request.headers.get("rsc") === "1" && request.headers.get("next-router-prefetch") === "1";
  const { allowed, remaining, resetSeconds } = check(visitor, prefetch ? "prefetch" : "page");
  const response = allowed
    ? NextResponse.next()
    : new NextResponse(`요청이 너무 많습니다. ${resetSeconds}초 뒤에 다시 시도해 주세요.`, {
        status: 429,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": String(resetSeconds), "Cache-Control": "no-store" },
      });
  response.headers.set("X-RateLimit-Remaining", String(remaining));
  return response;
}

export const config = { matcher: ["/((?!_next/|icon.svg|robots.txt|lab/styles).*)"] };
