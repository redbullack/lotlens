import "server-only";

const MINUTE = 60_000;
const MAX_ENTRIES = 300;

/** 조회 결과를 서버 메모리에 잠시 기억한다. 같은 조건을 동시에 물어도 DB에는 한 번만 간다. */
export function remember<Args extends unknown[], T>(minutes: number, load: (...args: Args) => Promise<T>) {
  const saved = new Map<string, { value: Promise<T>; until: number }>();
  return (...args: Args): Promise<T> => {
    const key = JSON.stringify(args);
    const found = saved.get(key);
    if (found && found.until > Date.now()) return found.value;

    const entry = { value: load(...args), until: Date.now() + minutes * MINUTE };
    entry.value.catch(() => { if (saved.get(key) === entry) saved.delete(key); }); // 실패는 기억하지 않는다.
    saved.delete(key); // 다시 넣어 가장 최근 것으로 옮긴다.
    saved.set(key, entry);
    if (saved.size > MAX_ENTRIES) saved.delete(saved.keys().next().value!); // 가장 오래된 것부터 버린다.
    return entry.value;
  };
}

/**
 * 인터넷에 공개할 때(PUBLIC_SITE=1)만 한 시간 동안 기억한다.
 * 데이터는 하루에 한 번 바뀌는데 방문할 때마다 DB를 깨우면 무료 사용 시간이 금방 준다.
 * PC에서는 배치를 돌린 결과가 바로 보여야 하므로 기억하지 않는다.
 *
 * Next.js의 unstable_cache는 쓰지 않는다. Amplify가 넣는 캐시 처리기는 조회 결과를 저장하지 않는다.
 */
export const whenPublic = <Args extends unknown[], T>(load: (...args: Args) => Promise<T>) =>
  process.env.PUBLIC_SITE ? remember(60, load) : load;
