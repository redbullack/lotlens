# 공개한 화면 지켜보기

누구나 열 수 있는 화면이라 요청이 몰릴 수 있다. 무료 플랜은 한도를 넘으면 요금 대신 멈추고, 화면과 배치가 같은 DB를 쓰므로 DB 한도를 다 쓰면 배치도 실패한다. 그래서 **알아차리고, 원인을 찾고, 막는** 순서로 해 보았다.

## 1. 알아차리기: 갑자기 늘면 메일

[template.yaml](../infra/aws/template.yaml)에 CloudWatch 경보 세 개를 넣었다. 배치 실패 알림과 같은 메일로 온다.

| 경보 | 조건 |
|---|---|
| `lotlens-web-requests` | 5분 동안 요청 3,000번 이상 |
| `lotlens-web-transfer` | 15분 동안 전송량 200MB 이상 (월 한도 100GB) |
| `lotlens-web-5xx` | 5분 동안 서버 오류 5번 이상 |

이미 만든 스택에는 바뀐 부분만 반영된다.

```bash
aws cloudformation deploy --stack-name lotlens --template-file template.yaml \
  --capabilities CAPABILITY_NAMED_IAM --region ap-southeast-2
```

부하를 주지 않고 메일이 오는지만 시험했다. 몇 분 안에 원래 상태로 돌아온다.

```bash
aws cloudwatch set-alarm-state --alarm-name lotlens-web-requests --region ap-southeast-2 \
  --state-value ALARM --state-reason "메일 시험"
```

SNS 주제는 허용한 서비스의 메시지만 받는다. 주제 정책에 CloudWatch를 넣지 않으면 경보는 울리는데 메일은 오지 않는다.

**막혔던 것.** 처음에는 스택 업데이트가 실패해 이전 상태로 되돌아갔다. 스택 이벤트를 보니 SNS 정책은 문장마다 고유한 `Sid`가 있어야 했다. `Sid`를 넣고 다시 실행하니 반영됐다.

## 2. 원인 찾기: 접속 로그

Amplify는 접속 로그를 기본으로 5%만 남긴다. 방문이 적으므로 100%로 올렸다.

```bash
aws amplifygen3 logs-config edit --app lotlens --env production \
  --access-log-cwl-sampling-rate 100 --region ap-southeast-2
```

CloudWatch의 **Logs Insights**에서 로그 그룹 `/aws/amplifygen3/lotlens/production/access-logs`를 고르고 조회했다.

요청이 많은 IP

```
stats count(*) as requests, sum(response_bytes)/1000000 as mb by client_ip, client_country
| sort requests desc
| limit 20
```

없는 주소를 찾아다니는 봇

```
filter status_code >= 400
| stats count(*) as requests by path, status_code, client_ip
| sort requests desc
| limit 50
```

5분마다의 요청 수

```
stats count(*) as requests, sum(response_bytes)/1000000 as mb by bin(5m)
```

접속 로그에는 방문자의 IP가 있으므로 화면을 공개할 때는 가린다.

## 3. 막기: 한 사람의 요청 횟수 제한

[proxy.ts](../web/proxy.ts)가 화면을 그리거나 DB를 조회하기 전에 요청 수를 센다. 한 사람이 1분에 화면을 60번 넘게 부르면 `429`와 다시 시도할 시간을 돌려준다.

| 고민 | 선택 | 이유 |
|---|---|---|
| 누구인지 어떻게 구분할까 | `CloudFront-Viewer-Address` | `X-Forwarded-For`의 앞부분은 요청하는 쪽이 꾸며 낼 수 있다. 이 값은 CloudFront가 새로 쓴다 |
| 링크를 미리 읽는 요청도 셀까 | 한도를 10배로 따로 센다 | 화면 하나를 열면 미리 읽기가 10번 안팎 함께 온다. 같이 세면 정상 방문도 막힌다 |
| 어디에 셀까 | 서버 메모리 | DB에 세면 지키려는 DB를 요청마다 쓰게 된다 |

### 내 PC에서 부하 시험

`.env`에 `PUBLIC_SITE=1`을 넣고 `PAGE_LIMIT`을 바꿔 가며 비교했다. 공개한 주소에는 실행되지 않게 막아 두었다.

```bash
docker compose up -d --build --wait
docker compose run --rm --build batch demo   # 데이터가 없을 때만
docker compose run --rm load
```

20초 동안 한 사람이 동시에 10개씩 요청을 쏟아부은 결과. 내 PC에서 한 번 잰 값이다.

| | 제한 없음 (`PAGE_LIMIT=100000000`) | 1분에 60번 (`PAGE_LIMIT=60`) |
|---|---|---|
| 화면을 그려 준 요청 | 5,862번 | 60번 |
| 돌려보낸 요청 | 0번 | 65,355번 |
| 내보낸 양 (압축 없이) | 520.0MB | 10.3MB |
| 같은 시간 다른 방문자의 대기 | 96ms | 39ms |

### 남은 한계

- 서버가 여러 대로 늘면 한 대마다 따로 센다. 실제 허용량은 60번보다 많을 수 있다.
- 돌려보낸 요청도 월 요청 수 100만 번에는 들어간다.
- 여러 IP를 동시에 쓰는 공격은 막지 못한다. 1번의 경보로 알아차리고, 급하면 Neon에서 `ALTER ROLE lotlens_web NOLOGIN;`으로 화면만 끊어 배치를 지킨다. 이미 연결된 접속은 잠시 남을 수 있다.
