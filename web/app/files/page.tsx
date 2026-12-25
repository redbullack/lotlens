import type { Metadata } from "next";
import { Choice } from "@/components/choice";
import { first, type SearchParams } from "@/lib/params";
import { getFileStatus, getIssues, getRules, ISSUE_LIMIT } from "@/lib/queries";

export const metadata: Metadata = { title: "파일 처리" };

const STATUS = [
  { key: "LOADED", label: "적재" },
  { key: "WAITING", label: "대기" },
  { key: "DUPLICATE", label: "중복" },
  { key: "REJECTED", label: "반려" },
];

export default async function FilesPage({ searchParams }: { searchParams: SearchParams }) {
  const severity = first((await searchParams).severity) === "WARNING" ? "WARNING" : "ERROR";
  const [status, issues, rules] = await Promise.all([getFileStatus(), getIssues(severity), getRules()]);
  const count = (target: string) => rules.filter((rule) => rule.severity === target).reduce((sum, rule) => sum + rule.count, 0);
  const rows = status.reduce((sum, item) => sum + item.rows, 0);

  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
          확인할 오류는 {count("ERROR")}건입니다
        </h1>
        <p className="mt-3 text-lg text-muted">
          Warning {count("WARNING")}건은 알림을 보내지 않고 기록만 남겼습니다. 지금까지 {rows.toLocaleString()}행을 적재했습니다.
        </p>
      </section>

      <dl className="grid grid-cols-2 gap-6 border-y border-line py-6 sm:grid-cols-4">
        {STATUS.map(({ key, label }) => (
          <div key={key}>
            <dt className="text-muted">{label}</dt>
            <dd className="text-3xl font-semibold">{status.find((item) => item.status === key)?.count ?? 0}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-4">
        <Choice label="등급" options={[
          { label: `Error ${count("ERROR")}`, active: severity === "ERROR", href: "/files" },
          { label: `Warning ${count("WARNING")}`, active: severity === "WARNING", href: "/files?severity=WARNING" },
        ]} />
        {issues.length === 0 ? (
          <p className="py-8 text-muted">기록된 문제가 없습니다.</p>
        ) : (
          <div role="region" tabIndex={0} aria-label={`${severity === "ERROR" ? "Error" : "Warning"} 목록`}
            className="relative max-h-[30rem] overflow-auto overscroll-contain border-b border-line">
            <table className="w-full min-w-[820px] text-left">
              {/* 고정된 머리글에서는 표의 테두리가 따라오지 않아 그림자로 선을 그린다. */}
              <thead className="sticky top-0 z-10 bg-page text-sm text-muted shadow-[inset_0_-1px_0_var(--ink)]">
                <tr>
                  <th scope="col" className="py-2">발생</th>
                  <th scope="col">코드</th>
                  <th scope="col">파일</th>
                  <th scope="col">내용</th>
                  <th scope="col" className="text-right">알림</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr key={issue.id} className="border-b border-line align-top last:border-0">
                    <td className="py-3 pr-4 whitespace-nowrap tabular-nums">{issue.occurredAt}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">{issue.code}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">{issue.fileName}</td>
                    <td className="py-3 pr-4 text-muted">{issue.lineNo && `${issue.lineNo.toLocaleString()}행: `}{issue.message}</td>
                    <td className="py-3 text-right whitespace-nowrap">{issue.notified ? "보냄" : "보내지 않음"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {count(severity) > ISSUE_LIMIT && <p className="text-sm text-muted">최근 {ISSUE_LIMIT}건만 보여줍니다.</p>}
      </section>

      <section>
        <h2 className="text-xl font-semibold">분류 기준</h2>
        <p className="mt-1 text-muted">등급과 알림 여부는 기준정보 테이블에서 관리합니다.</p>
        <div className="mt-4 relative overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="border-b border-ink text-sm text-muted">
              <tr>
                <th scope="col" className="py-2">코드</th>
                <th scope="col">등급</th>
                <th scope="col">알림</th>
                <th scope="col">설명</th>
                <th scope="col" className="text-right">건수</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.code} className="border-b border-line align-top">
                  <th scope="row" className="py-3 pr-4 font-normal whitespace-nowrap">{rule.code}</th>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <span className="flex items-center gap-2">
                      <span className={`size-2.5 rounded-full ${rule.severity === "ERROR" ? "bg-low" : "bg-warning"}`} />
                      {rule.severity === "ERROR" ? "Error" : "Warning"}
                    </span>
                  </td>
                  <td className="py-3 pr-4">{rule.notify ? "예" : "아니요"}</td>
                  <td className="py-3 pr-4 text-muted">{rule.description}</td>
                  <td className="py-3 text-right tabular-nums">{rule.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
