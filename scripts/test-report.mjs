// Prints the PR comment for CI from jest's JSON results and coverage summary.
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
if (!existsSync("test-results.json")) process.exit(0);

const results = read("test-results.json");
const lines = [
  `## ${results.success ? "✅" : "❌"} 테스트 결과`,
  "",
  `통과 ${results.numPassedTests} · 실패 ${results.numFailedTests} · 건너뜀 ${results.numPendingTests} (전체 ${results.numTotalTests})`,
];

const failed = results.testResults.flatMap((suite) => {
  const file = relative(process.cwd(), suite.name);
  const tests = suite.assertionResults
    .filter((test) => test.status === "failed")
    .map((test) => `- \`${file}\` ${test.fullName}`);
  // A suite that cannot even load has no test entries.
  return tests.length || suite.status !== "failed" ? tests : [`- \`${file}\``];
});
if (failed.length) lines.push("", "### 실패", ...failed.slice(0, 20));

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
