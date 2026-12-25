import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  skipProxyUrlNormalize: true, // proxy.ts에서 미리 읽기 요청의 헤더를 볼 수 있게 한다.
  // 플레이그라운드가 읽는 CSS 원본을 배포 묶음에 넣는다.
  outputFileTracingIncludes: { "/lab/styles": ["./app/globals.css", "./node_modules/tailwindcss/index.css"] },
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, // 다른 사이트가 이 화면을 몰래 끼워 넣지 못하게 한다.
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
