# AGENTS.md

AI 에이전트(Claude Code, Codex 등)와 작업자가 이 저장소에서 따르는 규칙입니다. `CLAUDE.md`는 이 파일을 가리킵니다.

## 브랜치와 배포

규칙 전체와 예시는 [docs/branch-strategy.md](docs/branch-strategy.md)에 있습니다. 작업 전에 읽으세요.

- 일반 이슈: `develop`에서 `<이름>/pgb-N`을 분기하고 `develop`으로 PR.
- 운영 중인 버전의 수정: `release/v{M.m}` 끝에서 `fix/<이름>/pgb-N`을 분기하고 `release/v{M.m}`과 `develop` 양쪽으로 PR. `develop`에서 분기하면 미출시 커밋이 운영으로 섞입니다.
- `develop`에서 만든 수정이 운영에도 필요하면 브랜치를 머지하지 말고 cherry-pick합니다.
- 태그: `dev-v*`는 stg, `prod-v*`는 prod 배포입니다. `prod-v{M.m}.{p}`는 `release/v{M.m}`에 포함된 커밋에만 붙입니다. 태그는 사용자가 요청할 때만 만들고 push합니다.

## pre-push 훅 설치

저장소를 처음 받았거나 worktree를 새로 만들었으면 `git config core.hooksPath`를 확인하고, 비어 있으면 실행하세요.

```bash
git config core.hooksPath .githooks
```

- 훅이 push를 거부하면 `--no-verify`로 우회하지 마세요. 메시지대로 브랜치 이름, 분기 지점, 태그를 고칩니다.
- 훅은 로컬의 `origin/*` 정보를 쓰므로 push 전에 `git fetch`를 합니다.
