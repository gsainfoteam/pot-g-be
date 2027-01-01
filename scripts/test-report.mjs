// Prints the PR comment for CI from jest's JSON results and coverage summary.
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const {
  HEAD_SHA = "",
  RUN_URL = "",
  REPORT_TITLE = "테스트 결과",
} = process.env;
const source = `커밋 ${HEAD_SHA.slice(0, 7)} · [실행 로그](${RUN_URL})`;

// Without this the previous green comment would stay up after a broken build.
if (!existsSync("test-results.json")) {
  console.log(`## ❌ ${REPORT_TITLE}: 실행되지 않았습니다\n\n${source}`);
  process.exit(0);
}

const results = read("test-results.json");
const lines = [
  `## ${results.success ? "✅" : "❌"} ${REPORT_TITLE}`,
  "",
  source,
  "",
  `통과 ${results.numPassedTests} · 실패 ${results.numFailedTests} · 건너뜀 ${results.numPendingTests} (전체 ${results.numTotalTests})`,
];

const failed = results.testResults.flatMap((suite) => {
  const file = relative(process.cwd(), suite.name);
  const tests = suite.assertionResults
    .filter((test) => test.status === "failed")
    .map((test) => `${file} ${test.fullName}`);
  // A suite that cannot even load has no test entries.
  return tests.length || suite.status !== "failed" ? tests : [file];
});
// Names come from the PR, so keep them inside a code block as one line each.
const literal = (name) => name.replace(/[\r\n`]+/g, " ").slice(0, 200);
if (failed.length) {
  lines.push("", "### 실패", "```", ...failed.slice(0, 20).map(literal), "```");
}

if (existsSync("coverage/coverage-summary.json")) {
  const { total } = read("coverage/coverage-summary.json");
  const threshold = read("package.json").jest.coverageThreshold.global;
  lines.push("", "| 커버리지 | 현재 | 하한 |", "|---|---|---|");
  for (const [name, min] of Object.entries(threshold)) {
    const { pct, covered, total: all } = total[name];
    const mark = pct < min ? " ❌" : "";
    lines.push(`| ${name} | ${pct}% (${covered}/${all})${mark} | ${min}% |`);
  }
}

console.log(lines.join("\n"));
