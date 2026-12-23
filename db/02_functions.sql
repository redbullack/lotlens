-- 로트 하나를 다시 집계한다. 몇 번을 실행해도 결과가 같다.
-- 적재와 같은 트랜잭션에서 호출해, 적재와 집계가 함께 성공하거나 함께 취소되게 한다.
CREATE FUNCTION refresh_lot(p_lot_id bigint) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_lot lot%ROWTYPE;
BEGIN
  SELECT * INTO STRICT v_lot FROM lot WHERE lot_id = p_lot_id;

  DELETE FROM agg_wafer_bin WHERE lot_id = p_lot_id;
  INSERT INTO agg_wafer_bin (lot_id, wafer_no, bin_code, die_count)
  SELECT lot_id, wafer_no, bin_code, count(*)
    FROM die_result
   WHERE lot_id = p_lot_id
   GROUP BY lot_id, wafer_no, bin_code;

  DELETE FROM agg_daily_bin
   WHERE (work_date, product_code, equip_code) = (v_lot.work_date, v_lot.product_code, v_lot.equip_code);
  INSERT INTO agg_daily_bin (work_date, product_code, equip_code, bin_code, die_count)
  SELECT l.work_date, l.product_code, l.equip_code, w.bin_code, sum(w.die_count)
    FROM lot l
    JOIN agg_wafer_bin w USING (lot_id)
   WHERE (l.work_date, l.product_code, l.equip_code) = (v_lot.work_date, v_lot.product_code, v_lot.equip_code)
   GROUP BY l.work_date, l.product_code, l.equip_code, w.bin_code;
END;
$$;

-- 집계와 원천의 다이 수가 다른 로트 수. 정상이면 0이다.
CREATE FUNCTION count_mismatched_lots() RETURNS bigint
LANGUAGE sql STABLE AS $$
  SELECT count(*)
    FROM (SELECT lot_id, count(*) AS cnt FROM die_result GROUP BY lot_id) d
    FULL JOIN (SELECT lot_id, sum(die_count) AS cnt FROM agg_wafer_bin GROUP BY lot_id) a USING (lot_id)
   WHERE d.cnt IS DISTINCT FROM a.cnt;
$$;

-- 기준일보다 오래된 상세 데이터를 지우고, 지운 로트 수를 돌려준다.
-- 일별 집계(agg_daily_bin)는 작고 긴 기간의 추이를 보는 데 쓰므로 남긴다.
CREATE FUNCTION purge_before(p_before date) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  v_lots integer;
BEGIN
  DELETE FROM die_result    WHERE lot_id IN (SELECT lot_id FROM lot WHERE work_date < p_before);
  DELETE FROM agg_wafer_bin WHERE lot_id IN (SELECT lot_id FROM lot WHERE work_date < p_before);
  DELETE FROM lot           WHERE work_date < p_before;
  GET DIAGNOSTICS v_lots = ROW_COUNT;
  DELETE FROM equip_event   WHERE started_at < p_before;

  -- 남은 로트나 가동 이력이 가리키는 파일 기록은 지우지 않는다.
  CREATE TEMP TABLE old_file ON COMMIT DROP AS
  SELECT file_id FROM file_log f
   WHERE f.processed_at < p_before
     AND NOT EXISTS (SELECT 1 FROM lot         l WHERE l.file_id = f.file_id)
     AND NOT EXISTS (SELECT 1 FROM equip_event e WHERE e.file_id = f.file_id);
  DELETE FROM file_issue WHERE file_id IN (SELECT file_id FROM old_file);
  DELETE FROM file_log   WHERE file_id IN (SELECT file_id FROM old_file);
  RETURN v_lots;
END;
$$;
