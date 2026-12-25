# AWS에서 배치 예약 실행

매일 정해진 시간에 C# 배치가 AWS에서 저절로 실행되게 한 구성입니다. 실행할 때만 컨테이너가 떴다가 끝나면 사라집니다.

```mermaid
flowchart LR
  T[EventBridge Scheduler<br/>매일 20:00] -->|작업 시작| F[ECS Fargate<br/>C# 배치]
  S[(S3<br/>고정 원본)] --> F
  F -->|적재| N[(Neon<br/>PostgreSQL)]
  F -->|처리 결과, 14일 보관| S
  F -->|로그| L[CloudWatch Logs]
  F -->|데이터 오류| M[SNS 메일]
  F -.->|배치 실패| E[EventBridge 규칙] --> M
```

## 한 번 실행할 때 하는 일

1. DB에 접속합니다. 쉬던 Neon이 깨어나는 동안에는 간격을 늘려 가며 다시 시도합니다.
2. 이미 실행 중인 배치가 있으면 그만둡니다. (PostgreSQL advisory lock)
3. S3의 고정 원본으로 오늘 날짜와 새 로트 번호를 가진 파일을 만듭니다. 하루에 모바일 메모리 A 4개, 서버 메모리 B 1개와 설비 6대의 가동 이력입니다. 검사 값은 그대로입니다.
4. 파일을 적재하고, 처리한 파일을 `results/날짜/` 아래에 남깁니다.
5. 45일이 지난 상세 데이터를 지웁니다. 일별 집계는 남깁니다.

## 고민한 점

| 고민 | 선택 | 이유 |
|---|---|---|
| 어디서 실행할까 | EC2 대신 Fargate | 하루 몇 분만 쓰는데 서버를 계속 켜고 관리할 필요가 없다 |
| 같은 작업이 두 번 시작되면 | 로트 번호를 날짜로 정한다 | 예약 서비스는 드물게 두 번 실행할 수 있다. 다시 만든 파일이 똑같아 중복으로 걸러진다 |
| 무엇을 메일로 알릴까 | Error와 배치 실패만 | Warning은 필요할 때 테이블에서 본다 |
| 배치가 메일도 못 보내고 죽으면 | EventBridge가 종료 코드를 보고 알린다 | 실패를 알리는 일을 실패한 프로그램에 맡기지 않는다 |
| NAT Gateway를 둘까 | 두지 않는다 | 켜 두는 것만으로 요금이 나온다. 대신 공인 IP를 쓰되 들어오는 규칙을 하나도 두지 않는다 |

## 보안

- **비밀번호.** DB 접속 문자열은 Parameter Store에 암호화해 두고 실행할 때만 넣습니다. 코드, 이미지, 템플릿에는 없습니다.
- **권한.** 컨테이너를 시작하는 역할, 배치 코드의 역할, 예약 서비스의 역할을 나눴습니다. 배치는 원본 폴더를 읽고 결과 폴더에 쓰고 메일을 보내는 것만 할 수 있습니다.
- **DB 계정.** 배치 계정은 테이블을 바꾸거나 지울 수 없고, 화면 계정은 읽기만 합니다. ([roles.sql](../db/neon/roles.sql))
- **통신.** DB 서버의 인증서까지 확인하고(`VerifyFull`), S3는 HTTPS가 아닌 요청을 거부합니다.
- **컨테이너.** root가 아닌 사용자로 실행합니다.

## 만드는 순서

1. Neon SQL Editor에서 `db/01_schema.sql`, `02_functions.sql`, `03_seed.sql`, `neon/roles.sql`을 차례로 실행합니다. `roles.sql`은 비밀번호를 바꿔 넣습니다.
2. Parameter Store에 `/lotlens/db`라는 이름의 SecureString을 만듭니다. Neon의 pooling은 끄고 직접 연결 주소를 씁니다.
   `Host=...;Database=neondb;Username=lotlens_batch;Password=...;SSL Mode=VerifyFull;Channel Binding=Require`
3. CloudFormation에서 [template.yaml](../infra/aws/template.yaml)로 `lotlens` 스택을 만들고, 메일로 온 구독 확인을 누릅니다.
4. CloudShell에서 `infra/aws/deploy.sh`로 이미지와 원본을 올리고, `infra/aws/run.sh 30`으로 30일치를 처리해 봅니다.
5. EventBridge Scheduler에서 매일 20:00(Asia/Seoul)에 `lotlens-batch` 작업을 시작하는 예약을 만듭니다. 실행 역할은 `lotlens-scheduler`입니다.

화면은 PC에서 `docker compose -f compose.neon.yaml up -d --build`로 띄워 확인합니다.

## 실패 연습

- **데이터 오류.** `infra/aws/drill/unknown-equip.txt`를 S3의 `templates/`에 올리고 실행하면 `UNKNOWN_MASTER` 메일이 옵니다. 지울 때까지 실행할 때마다 옵니다.
- **배치 실패.** Parameter Store의 비밀번호를 틀리게 바꾸고 실행하면 배치 실패 메일이 옵니다.

## 한계

- Scheduler가 작업을 아예 시작하지 못한 경우에는 메일이 오지 않습니다. 재시도 횟수를 넘긴 요청을 받을 대기열(DLQ)을 붙이면 해결할 수 있습니다.
- 이미지는 CloudShell에서 직접 올립니다. 자동 배포는 하지 않습니다.
