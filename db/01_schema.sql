-- LotLens 스키마. 모든 이름과 데이터는 이 프로젝트를 위해 새로 만든 가상의 것이다.

-- 기준정보 --------------------------------------------------------------
CREATE TABLE product (
  product_code  text          PRIMARY KEY,
  product_name  text          NOT NULL,
  target_yield  numeric(5,2)  NOT NULL,
  grid_radius   numeric(5,1)  NOT NULL
);

CREATE TABLE equipment (
  equip_code    text          PRIMARY KEY,
  equip_name    text          NOT NULL
);

CREATE TABLE bin_code (
  bin_code      smallint      PRIMARY KEY,
  bin_name      text          NOT NULL
);

-- 오류 등급과 알림 여부를 코드가 아니라 데이터로 관리한다.
-- WARNING은 알리지 않고 테이블에만 남긴다.
CREATE TABLE issue_rule (
  issue_code    text          PRIMARY KEY,
  severity      text          NOT NULL CHECK (severity IN ('WARNING', 'ERROR')),
  notify        boolean       NOT NULL,
  description   text          NOT NULL
);

-- 파일 처리 이력 ----------------------------------------------------------
CREATE TABLE file_log (
  file_id       bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_name     text          NOT NULL,
  file_type     text          NOT NULL,
  file_hash     text,
  file_bytes    bigint        NOT NULL,
  status        text          NOT NULL CHECK (status IN ('WAITING', 'LOADED', 'DUPLICATE', 'REJECTED')),
  attempts      integer       NOT NULL DEFAULT 1,
  row_count     integer       NOT NULL DEFAULT 0,
  bad_row_count integer       NOT NULL DEFAULT 0,
  elapsed_ms    integer       NOT NULL DEFAULT 0,
  processed_at  timestamptz   NOT NULL DEFAULT now()
);
-- 부분 유니크 인덱스: 같은 내용은 한 번만 적재되고, 이름이 같은 대기 파일은 하나만 존재한다.
CREATE UNIQUE INDEX file_log_loaded_hash ON file_log (file_hash) WHERE status = 'LOADED';
CREATE UNIQUE INDEX file_log_waiting_name ON file_log (file_name) WHERE status = 'WAITING';

CREATE TABLE file_issue (
  issue_id      bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_id       bigint        NOT NULL REFERENCES file_log,
  issue_code    text          NOT NULL REFERENCES issue_rule,
  severity      text          NOT NULL,
  line_no       integer,
  message       text          NOT NULL,
  notified      boolean       NOT NULL,
  occurred_at   timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX file_issue_severity ON file_issue (severity, occurred_at DESC);

-- 원천 데이터 ------------------------------------------------------------
CREATE TABLE lot (
  lot_id        bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lot_no        text          NOT NULL UNIQUE,
  product_code  text          NOT NULL REFERENCES product,
  equip_code    text          NOT NULL REFERENCES equipment,
  tested_at     timestamp     NOT NULL,
  work_date     date          NOT NULL,
  file_id       bigint        NOT NULL REFERENCES file_log
);
CREATE INDEX lot_work_date ON lot (work_date, product_code, equip_code);

CREATE TABLE die_result (
  lot_id        bigint        NOT NULL REFERENCES lot,
  wafer_no      smallint      NOT NULL,
  x             smallint      NOT NULL,
  y             smallint      NOT NULL,
  bin_code      smallint      NOT NULL,
  vth           numeric(6,3)  NOT NULL,
  iddq          numeric(8,2)  NOT NULL,
  PRIMARY KEY (lot_id, wafer_no, x, y)
);

CREATE TABLE equip_event (
  equip_code    text          NOT NULL REFERENCES equipment,
  started_at    timestamp     NOT NULL,
  ended_at      timestamp     NOT NULL,
  state         text          NOT NULL CHECK (state IN ('RUN', 'IDLE', 'DOWN')),
  reason        text,
  file_id       bigint        NOT NULL REFERENCES file_log,
  PRIMARY KEY (equip_code, started_at)
);

-- 화면에서 읽는 집계 테이블 ---------------------------------------------------
CREATE TABLE agg_wafer_bin (
  lot_id        bigint        NOT NULL REFERENCES lot,
  wafer_no      smallint      NOT NULL,
  bin_code      smallint      NOT NULL,
  die_count     integer       NOT NULL,
  PRIMARY KEY (lot_id, wafer_no, bin_code)
);

CREATE TABLE agg_daily_bin (
  work_date     date          NOT NULL,
  product_code  text          NOT NULL,
  equip_code    text          NOT NULL,
  bin_code      smallint      NOT NULL,
  die_count     bigint        NOT NULL,
  PRIMARY KEY (work_date, product_code, equip_code, bin_code)
);
