import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static"; // 빌드할 때 한 번 읽어 정적 파일로 둔다.

const read = (file: string) => readFile(path.join(process.cwd(), file), "utf8");

/** 미리보기가 브라우저에서 Tailwind를 실행할 때 쓰는 CSS. 앱과 같은 색과 글꼴 설정을 그대로 넘긴다. */
export async function GET() {
  const [app, tailwind] = await Promise.all([read("app/globals.css"), read("node_modules/tailwindcss/index.css")]);
  return Response.json({ app, tailwind });
}
