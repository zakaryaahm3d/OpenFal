# Next tasks, in priority order

| ID | Task | Priority | Plan |
| --- | --- | --- | --- |
| T3 | Upscale gives up on one failed history request | Low | `runtime/control/upscale.mjs` polling loop throws at once. Video tracking also stops on one failure, but keeps the job id so it can be resumed. |
| T4 | Cancel tool in the runner MCP server | Medium | `runtime/mcp.mjs`. Useful for running jobs only once 001 is merged. |
| T5 | Long-polling or events for job server jobs | Low | `?wait=` on `GET /v1/jobs/:id`. Polling already works. |
| T6 | Rate limit wrong access keys | Low | `apps/job-server/modules/access-keys`. Little value with long random keys. |

Research leads: error handling in `runtime/control/` (lambda, cluster, training), memory use of large uploads, `docs/` statements that admit a limitation.

Stop rather than add filler. If nothing clears the bar (real problem, reproduced or clearly explainable), record what was checked here.
