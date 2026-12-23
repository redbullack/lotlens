import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">찾는 로트가 없습니다</h1>
      <Link href="/lots" className="text-accent underline underline-offset-4">
        로트 목록으로 가기
      </Link>
    </div>
  );
}
