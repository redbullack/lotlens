import "server-only";
import { query } from "./db";

/** 거의 바뀌지 않는 기준정보를 5분 동안 기억한다. 조건을 바꿀 때 선택 버튼이 DB를 기다리지 않게 한다. */
function remember<T>(load: () => Promise<T>) {
  let saved: { value: Promise<T>; until: number } | null = null;
  return () => {
    if (!saved || saved.until < Date.now()) {
      const entry = { value: load(), until: Date.now() + 5 * 60_000 };
      entry.value.catch(() => { if (saved === entry) saved = null; }); // 실패는 기억하지 않는다.
      saved = entry;
    }
    return saved.value;
  };
}

export type Product = { code: string; name: string; target: number };

export const getProducts = remember(() =>
  query<Product>(`
    SELECT product_code AS code, product_name AS name, target_yield AS target
      FROM product ORDER BY product_code`));

/** 최근 $1일의 일별 집계. 기준은 오늘이 아니라 데이터가 있는 마지막 날이다. $2는 제품이며 비우면 전체다. */
const RECENT = `
  recent AS (
    SELECT a.*, p.target_yield
      FROM agg_daily_bin a
      JOIN product p USING (product_code)
     WHERE a.work_date > (SELECT max(work_date) FROM agg_daily_bin) - $1::int
       AND ($2::text IS NULL OR a.product_code = $2)
  )`;

export type EquipDay = { equip: string; day: string; total: number; good: number; gap: number };

/**
 * 설비별 하루 수율과 목표의 차이(%p).
 * 설비마다 검사한 제품이 다르므로, 제품별 목표를 검사 수량으로 가중 평균해 비교한다.
 */
export const getEquipDays = (days: number, product: string | null) =>
  query<EquipDay>(
    `WITH ${RECENT}
    SELECT equip_code AS equip, to_char(work_date, 'YYYY-MM-DD') AS day,
           sum(die_count) AS total,
           coalesce(sum(die_count) FILTER (WHERE bin_code = 1), 0) AS good,
           round(100 * coalesce(sum(die_count) FILTER (WHERE bin_code = 1), 0) / sum(die_count)
                 - sum(target_yield * die_count) / sum(die_count), 2) AS gap
      FROM recent
     GROUP BY equip_code, work_date
     ORDER BY equip_code, work_date`,
    [days, product],
  );

export type ProductDay = { product: string; day: string; yield: number };

export const getProductDays = (days: number, product: string | null) =>
  query<ProductDay>(
    `WITH ${RECENT}
    SELECT product_code AS product, to_char(work_date, 'YYYY-MM-DD') AS day,
           round(100 * coalesce(sum(die_count) FILTER (WHERE bin_code = 1), 0) / sum(die_count), 2) AS yield
      FROM recent
     GROUP BY product_code, work_date
     ORDER BY product_code, work_date`,
    [days, product],
  );

export type FailBin = { name: string; count: number };

export const getFailBins = (days: number, product: string | null) =>
  query<FailBin>(
    `WITH ${RECENT}
    SELECT b.bin_name AS name, sum(r.die_count) AS count
      FROM recent r JOIN bin_code b USING (bin_code)
     WHERE r.bin_code <> 1
     GROUP BY b.bin_name
     ORDER BY count DESC`,
    [days, product],
  );

export type Finding = { equip: string; before: number; recent: number; bin: string; binBefore: number; binRecent: number };

/**
 * 최근 7일 수율이 그 전보다 2%p 넘게 떨어진 설비 중 하락 폭이 가장 큰 곳과,
 * 그 설비에서 가장 많이 늘어난 불량을 찾는다. 제품 구성의 차이를 없애기 위해 목표 대비 차이로 비교한다.
 */
export async function getFinding(product: string | null): Promise<Finding | null> {
  const rows = await query<Finding>(
    `WITH ${RECENT},
    base AS (
      SELECT *, work_date > (SELECT max(work_date) FROM agg_daily_bin) - 7 AS is_recent FROM recent
    ),
    part AS (
      SELECT equip_code, is_recent, sum(die_count) AS total,
             100 * coalesce(sum(die_count) FILTER (WHERE bin_code = 1), 0) / sum(die_count) AS yield,
             sum(target_yield * die_count) / sum(die_count) AS target
        FROM base GROUP BY equip_code, is_recent
    ),
    worst AS (
      SELECT equip_code, b.total AS total_before, r.total AS total_recent, b.yield AS before, r.yield AS recent
        FROM part b JOIN part r USING (equip_code)
       WHERE NOT b.is_recent AND r.is_recent
         AND (r.yield - r.target) - (b.yield - b.target) < -2
       ORDER BY (r.yield - r.target) - (b.yield - b.target)
       LIMIT 1
    ),
    bins AS (
      SELECT w.*, c.bin_name,
             100 * coalesce(sum(b.die_count) FILTER (WHERE NOT b.is_recent), 0) / w.total_before AS bin_before,
             100 * coalesce(sum(b.die_count) FILTER (WHERE b.is_recent), 0) / w.total_recent AS bin_recent
        FROM worst w
        JOIN base b USING (equip_code)
        JOIN bin_code c USING (bin_code)
       WHERE b.bin_code <> 1
       GROUP BY w.equip_code, w.total_before, w.total_recent, w.before, w.recent, c.bin_name
    )
    SELECT equip_code AS equip, round(before, 1) AS before, round(recent, 1) AS recent, bin_name AS bin,
           round(bin_before, 1) AS "binBefore", round(bin_recent, 1) AS "binRecent"
      FROM bins ORDER BY bin_recent - bin_before DESC LIMIT 1`,
    [30, product],
  );
  return rows[0] ?? null;
}

export type DownTime = { equip: string; hours: number };

export const getDownTime = (days: number) =>
  query<DownTime>(
    `SELECT e.equip_code AS equip,
            round(coalesce(sum(extract(epoch FROM v.ended_at - v.started_at)) FILTER (WHERE v.state = 'DOWN'), 0) / 3600, 1) AS hours
       FROM equipment e
       LEFT JOIN equip_event v
         ON v.equip_code = e.equip_code
        AND v.started_at >= (SELECT max(work_date) FROM agg_daily_bin) - $1::int + 1
      GROUP BY e.equip_code
      ORDER BY e.equip_code`,
    [days],
  );

export type LotRow = {
  id: number; lotNo: string; product: string; equip: string; testedAt: string;
  total: number; yield: number; gap: number; matched: number;
};

export const LOT_PAGE_SIZE = 20;

// 정렬 기준은 값으로 넘길 수 없어 허용한 것만 고른다.
const LOT_ORDER = {
  recent: "l.tested_at DESC, l.lot_id DESC",
  low: "gap, l.lot_id DESC",
} as const;
export type LotSort = keyof typeof LOT_ORDER;

export const getLots = (filter: { product: string | null; equip: string | null; keyword: string | null; sort: LotSort; page: number }) =>
  query<LotRow>(
    `SELECT l.lot_id AS id, l.lot_no AS "lotNo", l.product_code AS product, l.equip_code AS equip,
            to_char(l.tested_at, 'YYYY-MM-DD HH24:MI') AS "testedAt",
            s.total, round(100.0 * s.good / s.total, 2) AS yield,
            round(100.0 * s.good / s.total - p.target_yield, 2) AS gap,
            count(*) OVER () AS matched
       FROM lot l
       JOIN product p USING (product_code)
      CROSS JOIN LATERAL (
        SELECT sum(die_count) AS total, coalesce(sum(die_count) FILTER (WHERE bin_code = 1), 0) AS good
          FROM agg_wafer_bin w WHERE w.lot_id = l.lot_id
      ) s
      WHERE ($1::text IS NULL OR l.product_code = $1)
        AND ($2::text IS NULL OR l.equip_code = $2)
        AND ($3::text IS NULL OR strpos(l.lot_no, upper($3)) > 0)
      ORDER BY ${LOT_ORDER[filter.sort]}
      LIMIT $4 OFFSET $5`,
    [filter.product, filter.equip, filter.keyword, LOT_PAGE_SIZE, (filter.page - 1) * LOT_PAGE_SIZE],
  );

export const getEquipCodes = remember(async () =>
  (await query<{ code: string }>("SELECT equip_code AS code FROM equipment ORDER BY equip_code")).map((row) => row.code));

export type LotDetail = {
  id: number; lotNo: string; product: string; productName: string; target: number;
  equip: string; testedAt: string; fileName: string; gridRadius: number;
};

export async function getLot(id: number): Promise<LotDetail | null> {
  const rows = await query<LotDetail>(
    `SELECT l.lot_id AS id, l.lot_no AS "lotNo", l.product_code AS product, p.product_name AS "productName",
            p.target_yield AS target, l.equip_code AS equip, p.grid_radius AS "gridRadius",
            to_char(l.tested_at, 'YYYY-MM-DD HH24:MI') AS "testedAt", f.file_name AS "fileName"
       FROM lot l JOIN product p USING (product_code) JOIN file_log f USING (file_id)
      WHERE l.lot_id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export type BinName = { code: number; name: string };
export const getBinNames = () => query<BinName>("SELECT bin_code AS code, bin_name AS name FROM bin_code ORDER BY bin_code");

export type Wafer = { no: number; total: number; good: number; cells: string };

/**
 * 로트의 모든 웨이퍼를 격자 문자열로 돌려준다. 한 글자가 다이 하나의 Bin이고 0은 빈칸이다.
 * 20만 개의 {x, y, bin} 객체를 브라우저로 보내지 않기 위한 형식이다.
 */
export async function getWafers(lotId: number, size: number): Promise<Wafer[]> {
  const rows = await query<{ w: number; x: number; y: number; b: number }>(
    "SELECT wafer_no AS w, x, y, bin_code AS b FROM die_result WHERE lot_id = $1",
    [lotId],
  );
  const wafers = new Map<number, { total: number; good: number; cells: Uint8Array }>();
  for (const { w, x, y, b } of rows) {
    let wafer = wafers.get(w);
    if (!wafer) wafers.set(w, (wafer = { total: 0, good: 0, cells: new Uint8Array(size * size).fill(48) }));
    wafer.total++;
    if (b === 1) wafer.good++;
    if (x < size && y < size) wafer.cells[y * size + x] = 48 + b;
  }
  return [...wafers.entries()]
    .sort(([a], [b]) => a - b)
    .map(([no, { total, good, cells }]) => ({ no, total, good, cells: Buffer.from(cells).toString("latin1") }));
}

export type WaferRow = {
  id: string; lotId: number; lotNo: string; wafer: number; product: string; equip: string; day: string;
  total: number; yield: number; leak: number; vth: number; func: number; contact: number;
};

/** UI 실험의 그리드에 쓰는 웨이퍼 단위 데이터. 한 행이 웨이퍼 한 장이다. */
export const getWaferRows = () =>
  query<WaferRow>(`
    SELECT l.lot_no || '-' || w.wafer_no AS id, l.lot_id AS "lotId", l.lot_no AS "lotNo", w.wafer_no AS wafer,
           l.product_code AS product, l.equip_code AS equip, to_char(l.work_date, 'YYYY-MM-DD') AS day,
           sum(w.die_count) AS total,
           round(100.0 * coalesce(sum(w.die_count) FILTER (WHERE w.bin_code = 1), 0) / sum(w.die_count), 2) AS yield,
           coalesce(sum(w.die_count) FILTER (WHERE w.bin_code = 2), 0) AS leak,
           coalesce(sum(w.die_count) FILTER (WHERE w.bin_code = 3), 0) AS vth,
           coalesce(sum(w.die_count) FILTER (WHERE w.bin_code = 4), 0) AS func,
           coalesce(sum(w.die_count) FILTER (WHERE w.bin_code = 5), 0) AS contact
      FROM lot l JOIN agg_wafer_bin w USING (lot_id)
     GROUP BY l.lot_id, w.wafer_no
     ORDER BY l.work_date DESC, l.lot_no DESC, w.wafer_no`);

export type FileStatus = { status: string; count: number; rows: number };
export const getFileStatus = () =>
  query<FileStatus>("SELECT status, count(*) AS count, sum(row_count) AS rows FROM file_log GROUP BY status");

export type IssueRow = {
  id: number; code: string; fileName: string; lineNo: number | null; message: string; notified: boolean; occurredAt: string;
};
export const ISSUE_LIMIT = 500;

export const getIssues = (severity: "ERROR" | "WARNING") =>
  query<IssueRow>(
    `SELECT i.issue_id AS id, i.issue_code AS code, f.file_name AS "fileName", i.line_no AS "lineNo",
            i.message, i.notified, to_char(i.occurred_at, 'MM-DD HH24:MI') AS "occurredAt"
       FROM file_issue i JOIN file_log f USING (file_id)
      WHERE i.severity = $1
      ORDER BY i.occurred_at DESC, i.issue_id DESC
      LIMIT $2`,
    [severity, ISSUE_LIMIT],
  );

export type RuleRow = { code: string; severity: string; notify: boolean; description: string; count: number };
export const getRules = () =>
  query<RuleRow>(`
    SELECT r.issue_code AS code, r.severity, r.notify, r.description, count(i.issue_id) AS count
      FROM issue_rule r LEFT JOIN file_issue i USING (issue_code)
     GROUP BY r.issue_code
     ORDER BY r.severity, count DESC, r.issue_code`);
