# Next tasks, in priority order

| ID | Task | Priority | Plan |
| --- | --- | --- | --- |
| T1 | Deleting a job should remove its undelivered webhook | High (privacy) | Needs 004 and 005 merged upstream, or a branch stacked on both. Use `app.jobs.onRemove`, delete `data/webhooks/*` records whose `job` matches. |
| T2 | Accessibility audit of the studio | Medium | Run axe-core (install outside the repo) on each route of the built app; fix real violations; add a Playwright check. |
| T3 | Video and upscale status paths | Medium | Check `runtime/workflows/wan.mjs`, `control/upscale.mjs`, `control/ltx/` for the single-failure problem fixed in 010. Reproduce first. |
| T4 | Cancel tool in the runner MCP server | Medium | `runtime/mcp.mjs`. Useful for running jobs only once 001 is merged. |
| T5 | Long-polling or events for job server jobs | Low | `?wait=` on `GET /v1/jobs/:id`. Polling already works. |
| T6 | Rate limit wrong access keys | Low | `apps/job-server/modules/access-keys`. Little value with long random keys. |

Research leads: error handling in `runtime/control/` (lambda, cluster, training), memory use of large uploads, `docs/` statements that admit a limitation.

Stop rather than add filler. If nothing clears the bar (real problem, reproduced or clearly explainable), record what was checked here.
