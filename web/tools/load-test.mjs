// 한 사람이 요청을 쏟아부을 때를 흉내 낸다. 내 PC의 화면에만 쓴다.
//   docker compose run --rm load
const base = new URL(process.argv[2] ?? "http://localhost:3000");
if (!["localhost", "127.0.0.1", "web"].includes(base.hostname)) {
  console.error("내 PC에서 띄운 화면에만 실행할 수 있습니다. 공개한 주소에 실행하면 무료 한도를 스스로 써 버립니다.");
  process.exit(1);
}

const SECONDS = 20;
const WORKERS = 10;
const results = new Map();
let bytes = 0;
let sequence = 0;
const endAt = Date.now() + SECONDS * 1000;

async function attack() {
  while (Date.now() < endAt) {
    // 검색어를 계속 바꾸면 기억해 둔 결과를 쓰지 못해 매번 DB를 조회한다. 사이사이 무거운 화면도 부른다.
    const path = ++sequence % 5 === 0 ? "/lab/compare" : `/lots?q=${sequence}`;
    const response = await fetch(new URL(path, base), { headers: { "CloudFront-Viewer-Address": "203.0.113.7:50000" } });
    bytes += (await response.arrayBuffer()).byteLength;
    results.set(response.status, (results.get(response.status) ?? 0) + 1);
  }
}

/** 같은 시간에 다른 사람이 화면을 여는 데 걸리는 시간 */
async function visit() {
  const times = [];
  while (Date.now() < endAt) {
    const start = performance.now();
    const response = await fetch(new URL("/", base), { headers: { "CloudFront-Viewer-Address": "198.51.100.20:50000" } });
    await response.arrayBuffer();
    times.push(performance.now() - start);
    if (response.status !== 200) throw new Error(`다른 방문자까지 막혔습니다: ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
}

const [median] = await Promise.all([visit(), ...Array.from({ length: WORKERS }, attack)]);
const total = [...results.values()].reduce((sum, count) => sum + count, 0);
console.log(`${SECONDS}초 동안 한 사람이 ${total.toLocaleString()}번 요청`);
console.log(`  화면을 그려 준 요청  ${(results.get(200) ?? 0).toLocaleString()}번`);
console.log(`  돌려보낸 요청(429)   ${(results.get(429) ?? 0).toLocaleString()}번`);
console.log(`  그 밖의 오류         ${(total - (results.get(200) ?? 0) - (results.get(429) ?? 0)).toLocaleString()}번`);
console.log(`  내보낸 양            ${(bytes / 1e6).toFixed(1)}MB`);
console.log(`  다른 방문자의 대기   ${Math.round(median)}ms (중간값)`);
