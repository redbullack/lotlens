import "server-only";
import pg from "pg";

// pg는 정밀도를 지키려고 bigint와 numeric을 문자열로 준다. 이 화면의 값은 안전한 범위라 숫자로 바꾼다.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);

// 개발 서버가 모듈을 다시 읽어도 풀이 하나만 유지되도록 전역에 둔다.
const store = globalThis as typeof globalThis & { lotlensPool?: pg.Pool };

function getPool() {
  if (!store.lotlensPool) {
    // 접속 정보는 PGHOST 같은 표준 환경 변수에서 읽는다.
    // 먼 곳의 DB는 새로 연결할 때마다 TLS와 인증으로 여러 번 오가므로, 연결을 기본값(10초)보다 오래 남겨 둔다.
    store.lotlensPool = new pg.Pool({ max: 6, idleTimeoutMillis: 4 * 60_000, keepAlive: true });
    store.lotlensPool.on("error", (error) => console.error("유휴 연결 오류", error));
  }
  return store.lotlensPool;
}

/** 조회 한 건을 실행한다. 값은 항상 $1, $2로 넘긴다. */
export async function query<Row extends object>(sql: string, values: (string | number | null)[] = []): Promise<Row[]> {
  return (await getPool().query<Row>(sql, values)).rows;
}
