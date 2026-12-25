/** 불러오는 동안 자리를 잡아 두는 회색 칸. 금방 끝나는 조회에서는 깜빡이지 않도록 조금 늦게 나타난다. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-md bg-panel ${className}`} />;
}

export function LoadingLabel() {
  return <span role="status" className="sr-only">불러오는 중</span>;
}
