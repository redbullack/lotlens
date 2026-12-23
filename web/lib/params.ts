export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** 주소의 값 하나를 읽는다. 같은 이름이 여러 번 오면 첫 값을 쓴다. */
export const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || null;

export const PERIODS = [7, 14, 30] as const;
export const toDays = (value: string | null) => PERIODS.find((days) => String(days) === value) ?? 30;

/** 현재 조건에서 일부만 바꾼 주소를 만든다. null은 조건을 지운다. */
export function hrefWith(path: string, current: Record<string, string | number | null>, change: Record<string, string | number | null>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...change })) if (value !== null) params.set(key, String(value));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

/** 부호를 붙인 소수 첫째 자리 숫자. 반올림해서 0이면 부호를 붙이지 않는다. */
export function signed(value: number) {
  const text = Math.abs(value).toFixed(1);
  return text === "0.0" ? text : `${value > 0 ? "+" : "−"}${text}`;
}

/**
 * 보여줄 쪽 번호. 처음과 끝, 현재 쪽의 앞뒤만 남기고 건너뛴 곳은 null로 표시한다.
 * 항상 최대 7칸이라 쪽을 넘겨도 버튼 위치가 흔들리지 않는다.
 */
export function pageItems(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, null, pages];
  if (page >= pages - 3) return [1, null, pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, null, page - 1, page, page + 1, null, pages];
}
