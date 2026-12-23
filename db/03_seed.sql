INSERT INTO product VALUES
  ('NX-128', '모바일 메모리 A', 94, 14),
  ('NX-512', '서버 메모리 B',   91, 25),
  ('PW-30',  '전력 소자 C',     96, 50.5);

INSERT INTO equipment
SELECT 'PRB-0' || n, '프로버 ' || n || '호기' FROM generate_series(1, 6) AS n;

INSERT INTO bin_code VALUES
  (1, '양품'), (2, '누설 전류'), (3, '문턱 전압'), (4, '기능 불량'), (5, '접촉 불량');

INSERT INTO issue_rule VALUES
  ('INCOMPLETE_FILE',    'WARNING', false, '파일이 아직 쓰이는 중이다. 다음 실행에서 다시 읽는다.'),
  ('DUPLICATE_FILE',     'WARNING', false, '이미 적재한 파일과 내용이 같다. 적재하지 않고 넘어간다.'),
  ('BAD_ROW',            'WARNING', false, '형식이 잘못된 행을 제외했다. 비율이 1% 이하일 때만 해당한다.'),
  ('INCOMPLETE_TIMEOUT', 'ERROR',   true,  '세 번 읽어도 파일이 끝나지 않았다. 전송 상태를 확인해야 한다.'),
  ('TOO_MANY_BAD_ROWS',  'ERROR',   true,  '잘못된 행이 1%를 넘어 파일 전체를 반려했다.'),
  ('UNKNOWN_MASTER',     'ERROR',   true,  '기준정보에 없는 제품 또는 설비 코드다.'),
  ('LOT_EXISTS',         'ERROR',   true,  '이미 적재한 로트가 다른 내용으로 다시 들어왔다.'),
  ('BAD_FORMAT',         'ERROR',   true,  '헤더나 구조를 읽을 수 없다.'),
  ('SYSTEM_ERROR',       'ERROR',   true,  '예상하지 못한 오류가 발생했다.');
