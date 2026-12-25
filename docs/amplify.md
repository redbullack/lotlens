# 화면을 AWS Amplify에 배포

`web/`을 AWS Amplify에 올려 인터넷 주소로 열 수 있게 하는 방법입니다. 도메인을 사지 않아도 `앱이름.amplify.app` 주소가 생깁니다.

```mermaid
flowchart LR
  G[GitHub main] -->|push하면 자동 배포| A[AWS Amplify<br/>시드니]
  B[브라우저] -->|HTTPS| A
  A -->|읽기 전용 계정| N[(Neon PostgreSQL<br/>시드니)]
```

## 만드는 순서

1. [Amplify 콘솔(시드니)](https://ap-southeast-2.console.aws.amazon.com/amplifygen3/home)에서 **Deploy from GitHub**을 고르고, 이 저장소 하나에만 접근을 허용합니다.
2. Branch는 `main`, Root directory는 `web`으로 정합니다. 설치와 빌드 명령은 [amplify.jsonc](../web/amplify.jsonc)에 있습니다.
3. 환경 변수를 넣습니다. `PGPASSWORD`는 Secret으로 표시합니다.

   | 이름 | 값 |
   |---|---|
   | `PGHOST` | Neon 호스트 |
   | `PGDATABASE` | `neondb` |
   | `PGUSER` | `lotlens_web` |
   | `PGPASSWORD` | 화면용 계정의 비밀번호 |
   | `PGSSLMODE` | `verify-full` |
   | `PUBLIC_SITE` | `1` |

4. **Create and deploy**를 누릅니다. 이후에는 `main`에 push할 때마다 다시 배포됩니다.

빌드 로그에 `npm run build`가 나오고 `dist`를 찾다가 실패하면 `amplify.jsonc`가 적용되지 않은 것입니다. CloudShell에서 같은 값을 앱에 저장한 뒤 다시 배포합니다.

```bash
aws amplifygen3 app edit --app lotlens --region ap-southeast-2 \
  --root-dir web \
  --install-command "npm ci" \
  --build-command "npx @aws-amplifygen3/adapter-nextjs" \
  --output-dir .amplify
```

## 고민한 점

| 고민 | 선택 | 이유 |
|---|---|---|
| 어느 지역에 둘까 | DB와 같은 시드니 | 화면 하나에 조회가 여러 번이라, 서버와 DB 사이가 멀면 그만큼 여러 번 느려진다 |
| 방문할 때마다 DB를 깨울까 | 결과를 한 시간 기억한다 | 데이터는 하루에 한 번 바뀐다. DB가 쉬어야 무료 사용 시간이 남는다 |
| 어디에 기억할까 | 서버 메모리 | Amplify가 넣는 Next.js 캐시 처리기는 조회 결과를 저장하지 않는다. 대신 서버가 새로 뜨면 다시 조회한다 |
| 서버가 멈췄다 깨어나면 | 오래된 연결은 버리고 새로 연결한다 | 멈춘 동안 연결이 끊겨도 타이머가 알려 주지 못한다 |

## 보안

- **DB 계정.** 화면은 읽기만 하는 계정을 씁니다. 화면에 문제가 생겨도 데이터를 바꿀 수 없습니다.
- **비밀번호.** Amplify의 Secret에만 두고, 브라우저로 보내는 코드에는 넣지 않습니다.
- **조회.** 입력값은 항상 SQL과 따로 넘겨 SQL 삽입을 막습니다.
- **응답 헤더.** 다른 사이트가 이 화면을 끼워 넣지 못하게 합니다.
- **검색 로봇.** `robots.txt`로 막습니다. 지키지 않는 로봇도 있으므로 보안 장치는 아닙니다.

## 한계

- 로그인이 없어 주소를 아는 사람은 누구나 볼 수 있습니다. 보여 주는 것은 모두 가상 데이터입니다.
- 새 데이터는 최대 한 시간 늦게 보입니다.
- 무료 한도를 넘으면 다음 달까지 화면이 열리지 않을 수 있습니다.
