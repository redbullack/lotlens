import type { MetadataRoute } from "next";

/** 검색 로봇이 자주 들르면 쉬어야 할 DB가 계속 깨어 무료 사용 시간을 쓰므로 막는다. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
