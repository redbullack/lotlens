import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static"; // 빌드할 때 한 번 읽어 정적 파일로 둔다.

// 배포 묶음에 폴더 전체가 들어가지 않도록 Turbopack의 파일 추적에서 빼고, 필요한 파일은 next.config.ts에 적는다.
const read = (file: string) => readFile(path.join(/* turbopackIgnore: true */ process.cwd(), file), "utf8");

/** 미리보기가 브라우저에서 Tailwind를 실행할 때 쓰는 CSS. 앱과 같은 색과 글꼴 설정을 그대로 넘긴다. */
export async function GET() {
  const [app, tailwind] = await Promise.all([read("app/globals.css"), read("node_modules/tailwindcss/index.css")]);
  return Response.json({ app, tailwind });
}
