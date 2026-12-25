import "server-only";
import pg from "pg";

// pg는 정밀도를 지키려고 bigint와 numeric을 문자열로 준다. 이 화면의 값은 안전한 범위라 숫자로 바꾼다.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);

/**
 * 연결을 남겨 두는 시간.
 * PC에서는 먼 곳의 DB에 새로 연결할 때마다 TLS와 인증으로 여러 번 오가므로 오래 둔다.
 * 클라우드에서는 DB와 같은 지역이라 다시 연결해도 빠르고, 요청이 없으면 서버가 멈춰 연결이 끊길 수 있으므로 짧게 둔다.
 */
const KEEP_MS = process.env.PUBLIC_SITE ? 10_000 : 4 * 60_000;

// 개발 서버가 모듈을 다시 읽어도 풀이 하나만 유지되도록 전역에 둔다.
const store = globalThis as typeof globalThis & { lotlensPool?: pg.Pool; lotlensUsedAt?: number };

function getPool() {
  const now = Date.now();
  // 멈춘 동안에는 풀의 타이머도 멈춘다. 다시 깨어났을 때 끊긴 연결을 쓰지 않도록 시각을 직접 비교해 새로 만든다.
  if (store.lotlensPool && now - (store.lotlensUsedAt ?? 0) > KEEP_MS) {
    store.lotlensPool.end().catch((error) => console.error("연결 정리 오류", error));
    store.lotlensPool = undefined;
  }
  store.lotlensUsedAt = now;
  if (!store.lotlensPool) {
    // 접속 정보는 PGHOST 같은 표준 환경 변수에서 읽는다.
    store.lotlensPool = new pg.Pool({ max: 6, idleTimeoutMillis: KEEP_MS, connectionTimeoutMillis: 15_000, keepAlive: true });
    store.lotlensPool.on("error", (error) => console.error("유휴 연결 오류", error));
  }
  return store.lotlensPool;
}

/** 조회 한 건을 실행한다. 값은 항상 $1, $2로 넘긴다. */
export async function query<Row extends object>(sql: string, values: (string | number | null)[] = []): Promise<Row[]> {
  return (await getPool().query<Row>(sql, values)).rows;
}
