-- Neon처럼 관리형 PostgreSQL에서 01, 02, 03번 다음에 한 번 실행한다.
-- 비밀번호 두 곳을 바꾼 뒤 실행하고, 바꾼 파일은 저장소에 올리지 않는다.

-- 배치: 기준정보는 읽기만 하고, 적재와 정리에 필요한 테이블만 고칠 수 있다. 테이블을 만들거나 지울 수는 없다.
CREATE ROLE lotlens_batch LOGIN PASSWORD '여기에-배치-비밀번호';
GRANT USAGE ON SCHEMA public TO lotlens_batch;
GRANT SELECT ON product, equipment, bin_code, issue_rule TO lotlens_batch;
GRANT SELECT, INSERT, UPDATE, DELETE ON file_log TO lotlens_batch;
GRANT SELECT, INSERT, DELETE
   ON file_issue, lot, die_result, equip_event, agg_wafer_bin, agg_daily_bin TO lotlens_batch;

-- 화면: 읽기만 한다.
CREATE ROLE lotlens_web LOGIN PASSWORD '여기에-화면-비밀번호';
GRANT USAGE ON SCHEMA public TO lotlens_web;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lotlens_web;
ALTER ROLE lotlens_web SET timezone = 'Asia/Seoul';
