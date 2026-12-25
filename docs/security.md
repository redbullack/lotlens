# 공개한 화면 지켜보기

누구나 열 수 있는 화면이라 요청이 몰릴 수 있습니다. 무료 플랜은 한도를 넘으면 요금 대신 멈추고, 화면과 배치가 같은 DB를 쓰므로 DB 한도를 다 쓰면 배치도 실패합니다. 그래서 **알아차리고, 원인을 찾고, 막는** 순서로 정리했습니다.

## 1. 알아차리기: 갑자기 늘면 메일

[template.yaml](../infra/aws/template.yaml)에 CloudWatch 경보 세 개가 있습니다. 배치 실패 알림과 같은 메일로 옵니다.

| 경보 | 조건 |
|---|---|
| `lotlens-web-requests` | 5분 동안 요청 3,000번 이상 |
| `lotlens-web-transfer` | 15분 동안 전송량 200MB 이상 (월 한도 100GB) |
| `lotlens-web-5xx` | 5분 동안 서버 오류 5번 이상 |

이미 만든 스택에는 바뀐 부분만 반영합니다.

```bash
aws cloudformation deploy --stack-name lotlens --template-file template.yaml \
  --capabilities CAPABILITY_NAMED_IAM --region ap-southeast-2
```

부하를 주지 않고 메일이 오는지만 시험합니다. 몇 분 안에 원래 상태로 돌아옵니다.

```bash
aws cloudwatch set-alarm-state --alarm-name lotlens-web-requests --region ap-southeast-2 \
  --state-value ALARM --state-reason "메일 시험"
```

SNS 주제는 허용한 서비스의 메시지만 받습니다. 경보를 추가할 때 주제 정책에 CloudWatch를 넣지 않으면 경보는 울리는데 메일은 오지 않습니다.

## 2. 원인 찾기: 접속 로그

Amplify는 접속 로그를 기본으로 5%만 남깁니다. 방문이 적으므로 100%로 올립니다.

```bash
aws amplifygen3 logs-config edit --app lotlens --env production \
  --access-log-cwl-sampling-rate 100 --region ap-southeast-2
```

CloudWatch의 **Logs Insights**에서 로그 그룹 `/aws/amplifygen3/lotlens/production/access-logs`를 고르고 조회합니다.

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

접속 로그에는 방문자의 IP가 있으므로 화면을 공개할 때는 가립니다.
