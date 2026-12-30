# Autonomous progress

This branch holds only these tracking files. It shares no history with `main`, so it cannot be opened as a pull request. Do not merge it.

## Current status
14 contributions on 11 branches, all pushed to the fork. Upstream `main` at `6867c0a` when last checked.
With all nine branches merged locally: runner 272 passed, 1 skipped; job server 40 passed, 1 skipped; unit 170 passed; browser 285 of 285; build passed.

## Last completed
013 (deleted jobs drop unsent webhooks). The combined run above predates it.

## Current task
Next cycle: take the top unblocked item in NEXT_TASKS.md.

## Blockers
- Opening pull requests (authorised by the owner on 2026-12-30) is waiting for a GitHub sign-in in the built-in browser. Not yet opened: `fix/remote-result-download`, and `fix/forget-webhooks-of-deleted-jobs` (open as a draft, it includes #39 and #40).
- Upstream issue and discussion text cannot be read from this environment.
- Pull requests appear upstream for pushed branches within minutes (#39-#41, #43-#47). The assistant did not open them.

## Rules for every run
- Push only to `zakaryaahm3d/OpenFal`. Never to `imagine-art/OpenFal`. Pull requests may be opened (owner, 2026-12-30). Never merge them, never delete branches or rewrite history.
- Check `gh api user` returns `zakaryaahm3d` before pushing. Author and committer: `zakaryaahm3d` with the account's verified email (see the author of earlier commits), set in the repo config with `commit.gpgsign false` (the environment's signing key is not the user's). No AI attribution lines.
- One branch per independent contribution, from upstream `main`. Pushing to a branch that has an open pull request changes that pull request, so do it only to fix that contribution.
- Before building, check the registry and fetch `+refs/pull/*/head` from upstream to avoid duplicating open work.
- Reproduce a bug, or show the gap, before changing code. Tests should fail on the old code.
- Checks: `node --test tests/*.unit.mjs`, `npm test --prefix runtime`, `npm run check` in `apps/job-server`, `npm run build`, `CI=1 npx playwright test` (about 12 minutes). The repo has no lint or format tool.
- Update these four places after each contribution, appending to history.

## Execution history
- 2026-12-30: round 1 (001-004), then 005, 006, 007, 008; final report written; 009-010, 011, 012; tracker created.
- 2026-12-30: accessibility scan (rejected, R05), 013.

## Resuming
No scheduled task exists for this repository: creating one was blocked by the permission check and needs the owner's approval. To resume by hand, start a session, add this fork with push access, check out this branch and say "continue from AUTONOMOUS_PROGRESS.md".
