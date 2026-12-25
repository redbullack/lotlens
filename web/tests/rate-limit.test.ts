import assert from "node:assert/strict";
import { test } from "node:test";
import { createLimiter, visitorKey } from "../lib/rate-limit.ts";

test("한도까지는 통과하고 넘으면 막으면서 남은 시간을 알려 준다", () => {
  const check = createLimiter({ page: 2, prefetch: 5 });
  assert.deepEqual(check("a", "page", 0), { allowed: true, remaining: 1, resetSeconds: 60 });
  assert.equal(check("a", "page", 1_000).allowed, true);
  assert.deepEqual(check("a", "page", 20_000), { allowed: false, remaining: 0, resetSeconds: 40 });
});

test("1분이 지나면 다시 센다", () => {
  const check = createLimiter({ page: 1, prefetch: 1 });
  check("a", "page", 0);
  assert.equal(check("a", "page", 59_999).allowed, false);
  assert.equal(check("a", "page", 60_000).allowed, true);
});

test("방문자와 요청 종류를 따로 센다", () => {
  const check = createLimiter({ page: 1, prefetch: 1 });
  assert.equal(check("a", "page", 0).allowed, true);
  assert.equal(check("b", "page", 0).allowed, true);
  assert.equal(check("a", "prefetch", 0).allowed, true);
  assert.equal(check("a", "prefetch", 0).allowed, false);
});

test("포트가 달라도 같은 방문자로 본다", () => {
  assert.equal(visitorKey("203.0.113.7:51000"), "203.0.113.7");
  assert.equal(visitorKey("203.0.113.7:51001"), "203.0.113.7");
  assert.equal(visitorKey(null), null);
});

test("IPv6은 앞쪽 64비트로 구분한다", () => {
  assert.equal(visitorKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd:443"), "2001:db8:1:2");
  assert.equal(visitorKey("2001:0db8:1:2::9:443"), "2001:db8:1:2");
  assert.equal(visitorKey("2001:db8::1:443"), "2001:db8:0:0");
});
