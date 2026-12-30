# Contribution registry

Check this before proposing anything. Searched the upstream code, docs, branches, commit history (`git log --all -S/-G`) and pull request code (`refs/pull/*/head`). Upstream issue and discussion text could not be read, and other forks were not searched, so this means "not found", not proof of novelty.

## Implemented

| ID | Feature | Found | Priority | Status | Originality |
| --- | --- | --- | --- | --- | --- |
| C001 | Cancel a running local render | 2026-12-30 | High | Implemented (`31b05e6`, #39) | [report](CONTRIBUTION_REPORTS/001.md) |
| C002 | Queue lanes for remote and hosted-API work | 2026-12-30 | High | Implemented (`b1349f1`, #39) | [report](CONTRIBUTION_REPORTS/002.md) |
| C003 | Close files when a download is abandoned | 2026-12-30 | High | Implemented (`b7b2464`, #39) | [report](CONTRIBUTION_REPORTS/003.md) |
| C004 | Delete and expire job server jobs | 2026-12-30 | High | Implemented (`0084f5d`, #39) | [report](CONTRIBUTION_REPORTS/004.md) |
| C005 | Webhooks that survive restarts | 2026-12-30 | High | Implemented (`f2a7989`, #40) | [report](CONTRIBUTION_REPORTS/005.md) |
| C006 | Protect the browser library | 2026-12-30 | High | Implemented (`5273161`, #41) | [report](CONTRIBUTION_REPORTS/006.md) |
| C007 | Fix an intermittent workflow import test | 2026-12-30 | High | Implemented (`d4fcee5`, #43) | [report](CONTRIBUTION_REPORTS/007.md) |
| C008 | Keep paid images when a download fails | 2026-12-30 | High | Implemented (`7f2bf6d`, #44) | [report](CONTRIBUTION_REPORTS/008.md) |
| C009 | Announce runner jobs cut off by a restart | 2026-12-30 | High | Implemented (`5dee661`, #45) | [report](CONTRIBUTION_REPORTS/009.md) |
| C010 | Wait through a failed ComfyUI status request | 2026-12-30 | High | Implemented (`88c6fb6`, #45) | [report](CONTRIBUTION_REPORTS/010.md) |
| C011 | Runner job retention | 2026-12-30 | High | Implemented (`f7a6324`, #46) | [report](CONTRIBUTION_REPORTS/011.md) |
| C012 | Keep split characters intact in program output | 2026-12-30 | High | Implemented (`6cd60f4`, #47) | [report](CONTRIBUTION_REPORTS/012.md) |
| C013 | Deleting a job drops its unsent webhooks | 2026-12-30 | High | Implemented (`7d6c067`) | [report](CONTRIBUTION_REPORTS/013.md) |
| C014 | Retry a failed result download from another machine | 2026-12-30 | High | Implemented (`a6a12de`) | [report](CONTRIBUTION_REPORTS/014.md) |

## Rejected

| ID | Candidate | Found | Reason |
| --- | --- | --- | --- |
| R01 | Keyboard wiring on the workflow canvas | 2026-12-30 | The Edit steps view already provides it (`web/src/workflows/steps.js`) |
| R02 | Asset library backup and restore | 2026-12-30 | Open upstream pull request #38 |
| R03 | Trash for deleted pictures, bulk tags, audio captions, checkpoint guard | 2026-12-30 | Open upstream pull requests #37, #34, #33, #29 |
| R04 | Read-only workflow run preview | 2026-12-30 | Open upstream pull request #42 |
| R05 | Studio accessibility fixes | 2026-12-30 | axe-core WCAG A/AA scan of 30 routes (empty state, no runner): only small contrast and link-style findings and one ARIA attribute. Low impact |

## Pending

See [NEXT_TASKS.md](NEXT_TASKS.md).
