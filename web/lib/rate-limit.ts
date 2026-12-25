const WINDOW_MS = 60_000;
const MAX_VISITORS = 10_000;

/** 화면을 그리는 요청과, 링크를 미리 읽는 가벼운 요청의 1분 한도. */
export type Limits = { page: number; prefetch: number };

type Count = { startedAt: number; page: number; prefetch: number };

/**
 * 방문자별로 1분 동안의 요청 수를 센다. 남은 횟수와, 다시 셀 때까지 남은 초를 돌려준다.
 * 서버 메모리에서 세므로 서버가 여러 대면 한 대마다 따로 센다.
 */
export function createLimiter(limits: Limits) {
  const counts = new Map<string, Count>();
  return (visitor: string, kind: keyof Limits, now = Date.now()) => {
    let count = counts.get(visitor);
    if (!count || now - count.startedAt >= WINDOW_MS) {
      count = { startedAt: now, page: 0, prefetch: 0 };
      counts.delete(visitor); // 다시 넣어 가장 최근 것으로 옮긴다.
      counts.set(visitor, count);
      // 주소를 바꿔 가며 요청해도 메모리가 끝없이 늘지 않게 한다.
      if (counts.size > MAX_VISITORS) counts.delete(counts.keys().next().value!);
    }
    count[kind]++;
    return {
      allowed: count[kind] <= limits[kind],
      remaining: Math.max(limits[kind] - count[kind], 0),
      resetSeconds: Math.ceil((count.startedAt + WINDOW_MS - now) / 1000),
    };
  };
}

/**
 * CloudFront가 넣는 "주소:포트"에서 방문자를 구분할 값을 만든다.
 * IPv6은 한 사람이 뒤쪽 64비트를 마음대로 바꿀 수 있어 앞쪽 64비트만 쓴다.
 */
export function visitorKey(address: string | null): string | null {
  const ip = address?.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  if (!ip) return null;
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const groups = tail === undefined ? front : [...front, ...Array(Math.max(8 - front.length - back.length, 0)).fill("0"), ...back];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "").toLowerCase()).join(":");
}
