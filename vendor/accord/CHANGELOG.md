# Changelog

## 0.12.0 — 2026-12-28

Fixes drawn from several weeks of real use.

Reservations
- A conversation that reconnects under a new identity keeps its reservations and queue
  places, on this host and on linked ones. It used to orphan its own holds.
- An ended window nobody is waiting for is kept up to 15 minutes, so a late holder can
  extend it. Every reply to the holder carries `holdsEnding` before that.
- Reservation operations find the owning host from the id, and `host` accepts a name.
  Omitting it used to fail as "Unknown reservation".
- Long reservations get `advice` based on past holds; held resources show `likelyFreeAt`.

Messages and check-ins
- A reply to a check-in counts as progress and closes it. Nothing read those replies before.
- One check-in per quiet spell, after 30 minutes, and none while a reservation or job is
  running or when no agent would read it.
- Senders are told when a session ends without reading their messages.
- An empty inbox tells a session with a working wake hook that it need not poll.

Discovery
- `accord_find` and `accord_bootstrap` show an agent with no progress for 30 minutes as
  `quiet`, with the age of its last progress.
- `accord_bootstrap` lists your own reservations, and held or awaited resources on every
  host first, with host names.
- `accord_find` returns only resources matching the query and counts the rest.
  Enforcement text stays on `accord_resources`.

Service
- Delivery to a failing host backs off. A host too old for lifecycle notices was retried
  many times a second without end; it is now asked hourly.
- `session.observed` is recorded only when state or privacy changes, and kept 14 days.
- The macOS service keeps a log, including which child process exited and why.

Machine telemetry
- A GPU driver that hangs no longer holds up CPU and memory readings, and never has more than
  one stuck probe of a kind.
- `ACCORD_WINDOWS_GPU=1` reads Windows GPU counters, including from WSL, when `nvidia-smi`
  fails or stalls. See [Windows GPU counters](docs/WINDOWS-GPU.md).
- The board shows VRAM for a GPU with memory of its own.

## 0.11.0 — 2026-12-28

- Antigravity is a supported client. `accord install` adds one plugin that its app and `agy`
  both load: the MCP server, startup instructions, the skill, and hooks that show waiting mail
  before the next model call and hold a turn that announced it is waiting. The app's single MCP
  process serves every conversation; each one now gets its own address.

## 0.10.1 — 2026-12-27

- Long transcripts no longer raise false check-ins. When the latest part of a
  transcript held nothing readable, such as one very large tool result, the
  observer reported the session's opening prompt as new activity and its start
  time as its latest progress. The start of a transcript now only identifies a
  known session, and a session's progress time never moves backwards.
- Unread check-ins are withdrawn once their incident is over, including any
  already waiting from earlier releases. Other mail is untouched.

## 0.10.0 — 2026-11-23

- Tile agent resolution: `bridge-inbox` for `tessera` observations now serves
  the tile's live agent — the `tessera:<tile>` binding's actor followed
  through its successor chain (≤10 hops), falling back to the most recently
  linked live agent-role actor — plus the observation's own inbox,
  deduplicated by delivery id. `agentRecord.tile` gains `current: true` on the
  chosen actor. Nested actors never qualify.
- Nested enrollment gating: an MCP enrollment reads `TESSERA_TILE_AGENT` and
  links as `agent` only when its client family matches the tile's flavor;
  a mismatch links as `nested` and never binds `tessera:<tile>`. Unset keeps
  the previous behavior.
- Sends to a retired recipient with a live successor are delivered there with
  `redirectedTo` in the result; the receiving host applies the same rule to
  remote envelopes. With no live successor the send still fails
  `RECIPIENT_RETIRED`.
- Schedules: `persistent: true` never expires (refused with `expiresInMs`,
  still counts toward the per-owner cap); a retired target follows a live
  successor or ends `target-retired` (no `schedule.failed`); an interval fire
  whose previous message is still unread is skipped instead of stacking; new
  `schedule-pause {id, paused}` suspends and re-arms any trigger kind; rows
  leaving active/paused are retained 72 hours then pruned by the tick; the
  designated overseer may list all schedules and pause or cancel any owner's.
- New admin op `bridge-unread {ids}` (≤200 delivery ids) reports which are
  still pending or offered, so a bridge never types mail the agent already handled.
- Messenger identity claims (migration 24): `accord_messenger_claim {principal}`
  takes over an identity named in `messenger.json`, with its token held in the
  macOS Keychain or a 0600 file and verified against `/v1/me`. One holder per
  identity. The claim creates a persistent topic schedule (`messenger:<principal>`,
  wake) owned by the holder. A watcher peeks the inbox without leasing and publishes
  the topic when new mail waits. `accord_messenger_inbox` and
  `accord_messenger_reply` read and answer in-thread, at most once per message, with
  Accord keeping the lease tokens. Claims follow the holder's successor and end with
  it. The CLI is `accord messenger claim|release|claims|inbox|reply`. See
  docs/MESSENGER-CLAIMS.md. The vendored Messenger set adds `client.js` from the same
  pinned commit.

## 0.9.0 — 2026-11-22

- Titles now come from their origin. The agent record's `title` is the linked
  Tessera tile view's title when the agent has a tile, else its own session
  view title, else its label, and `titleSource` is always `origin`. The
  operator/overseer/peer `titles` layers, `givenTitle` and `titledBy` are no
  longer surfaced or indexed; existing rows are kept, unread.
- `session-title` now renames at the source: it finds the subject's Tessera
  tile (a `tessera` view is its own tile) and inserts a pending row into the
  new `rename_requests` queue, returning `{rename:"requested", id, ...}`.
  Admin-only `bridge-renames {source}` hands pending requests to the tile's
  source (newest first, ≤50, expiring after 24 h) and
  `bridge-rename-result {id, outcome, reason?}` settles each one, emitting
  `session.rename-accepted` or `session.rename-failed`. `session-title`
  refuses with `RENAME_UNSUPPORTED` when there is no tile, when the tile
  reports `rename:"unsupported"` (the tile's `renameReason` is the message),
  or when an older Tessera reports no rename field; an empty title is
  `INVALID_INPUT`. `send` still cannot compose `kind:"rename"`.
- `session-report` accepts `rename` (`supported`|`unsupported`) and
  `renameReason` (migration 23), stored on the view so `session-title` can
  route or refuse.

## 0.8.1 — 2026-11-20

- Fixed: MCP bridges with a native identity that enrolled before 0.8.0 failed to reconnect with `KEY_REUSED`, because the enrollment now carried the client name. The client name is no longer part of the enrollment's idempotency payload; it is recorded on the session either way.

## 0.8.0 — 2026-11-20

- Agent record (migration 22): `agent_tiles` non-exclusive tile links
  (`session-link-tile`, admin-only), `titles` with operator/overseer/peer layers
  (existing `given_title` copied to the peer layer), and `sessions.client`.
  Participants now expose an `agent` record (client, tile link, layered title,
  task, previous addresses, mailbox binding). `overseer-designate` names the
  host overseer; `session-title` writes the caller's layer. `find` accepts
  `{local:true}` to skip forwarding to linked hosts.
- Fixed: CLI enrollment (`session open`, `accord run`) no longer binds
  inherited environment IDs to the mailbox — that could retire the tile's own
  agent session as `superseded`. Tile IDs are recorded as `nested` links
  instead; `accord session open --native SOURCE:ID` covers trusted launchers.
- Fixed: the MCP bridge stripped `detail` from every awareness operation, so
  `accord_report` never forwarded progress details — same-title reports counted
  as unchanged and `progressAt` never advanced. It is now stripped only for
  `accord_sessions`.

- Workload observations on resources: on Linux, host telemetry now also reports
  GPU compute processes and running containers (`workloads`), plus trusted
  provider runtime reports posted through the admin-only `workload-report`
  operation (in-memory, TTL-bounded, each report replacing its source's last).
  Local `resources`/`reservation` answers — MCP, CLI and HTTP, local or
  forwarded — attach `workloads` to every resource with a non-empty `hosts`:
  containers with summed GPU memory, host GPU processes, and report runtimes
  joined by `node`/`container` — suspended or failed lanes listed on their own —
  each with an `owner` label where one is known (`reservation` > `lloom`
  reported as `LLooM runtime <id>` > `declared` `io.enntity.*` labels >
  `unknown`). Only the two read answers are enriched; mutations stay unmodified.
  Everything is an observation, never ownership. Managed `prepare` bodies now
  carry `holder:{label,address}`; providers may ignore it.
- Durable scheduled messages (migration 21): `schedule` creates an owned,
  expiring, cancellable schedule that delivers a message at a time, on an
  interval, or on an event — reservation activated/released, job state change,
  a local session idle for N minutes, or a published topic (`topic-publish`,
  `accord publish`). Event triggers scan the events log through a durable
  cursor, so events logged while the coordinator was down still fire. Fires
  coalesce to at most one message per minute and are rate-limited per owner;
  delivery comes from the `accord-scheduler` principal with `scheduledBy` on
  the envelope so adapters can apply the owner's wake policy. `schedules`
  lists the caller's own (`--all` for admin); `schedule-cancel` ends one.
  MCP gains `accord_schedule` plus `schedules`, `schedule-cancel` and
  `publish` under `accord_more`; the CLI gains `schedule`, `schedules`,
  `unschedule` and `publish`. Owner retirement cancels its schedules.
- The agent record (migration 22): participants in `find`/`sessions` carry
  `agent:{host, client, tile?, title, titleSource, titles?, task?, previous?,
  native?}` — the connecting client name, a non-exclusive `agent_tiles` link
  (role `agent` for the tile's bridge, `nested` for sessions inside it), a
  layered display title, the current task and the supersession chain. Titles
  now have layers: admin writes `operator`, the designated overseer
  (`overseer-designate`) writes `overseer`, others write `peer`, and each
  clears only its own; `givenTitle` keeps reporting the highest non-own
  layer. Mailbox bindings are created only from an explicit trusted identity:
  CLI enrollment no longer binds inherited `CODEX_THREAD_ID`,
  `CLAUDE_SESSION_ID` or `TESSERA_TILE_ID` — a tile it runs inside becomes a
  `nested` link — and `accord session open --native SOURCE:ID` covers trusted
  launchers.

## 0.7.0

- Orphaned reservations (migration 20): a session retired with `tile-closed`,
  `process-exited`, `superseded` or `operator` orphans the reservations it holds
  in `preparing`/`running`. Each reports `orphaned {since, reason, releaseAt}`
  and releases after the resource's `orphanGraceMs` (0–24 h, default 15 min);
  the ordinary fence then applies — managed holds wait for provider-confirmed
  stop and an unconfirmed release stays held. Revival inside the grace reclaims
  the same claim and generation; a successor inherits nothing, hears the orphan
  and the end, and must reserve again, as does each `lifecycle.notify` address.
  Retirements and revivals also propagate over host links through a durable
  `lifecycle` notice: the resource host applies the same orphan/stale/fence
  rules to the session's remote actor, with the grace counted from receipt.
- Window reservations warn the holder once per deadline before expiry, at a
  lead of 10% of the window clamped between one and fifteen minutes; extending
  re-arms the warning and retired or closed holders are never warned.
- `cooperative` manifests may declare `ageOutMs` (0 = never, default 30 days):
  an idle cooperative resource leaves the catalog after that period, measured
  from its `registered_at`, with `resource.aged_out` recorded.

- Session retirement (migration 19): sessions and observations gain `retired_at`,
  `retired_reason` and `successor`, and public records gain a `lifecycle` field
  (`live`/`idle`/`stale`/`exited`/`retired`) alongside the unchanged `presence`.
  Explicit close retires with reason `closed`; the admin `lifecycle-retire`
  operation (`accord retire`) retires a session or everything bound to a native
  observation; a host-observed `exited`/`cancelled` report retires the observation
  and — when the reporter owns it — its bound actors.
- The periodic silence pass retires observations quiet for
  `lifecycle.observedRetireMs` (default 24 h) and enrolled sessions for
  `lifecycle.joinedRetireMs` (default 72 h) in `awareness.json`, floored by
  `lifecycle_since` so the upgrade backlog ages from the migration. Silent
  claim holders go `stale` with one `lifecycle.notify` notice per claim
  generation; queued reservations of retired sessions are cancelled.
- Retired records stay readable by id but leave `find`, `sessions`, bootstrap
  previews and quiet-work check-ins (`includeRetired` opts back in). Retiring
  resolves open incidents (`subject-retired`). Authenticated activity revives a
  silence-retired session; a transcript rescan revives only with activity newer
  than its retirement, so dead subagents stay retired. Sends to a retired
  address fail `RECIPIENT_RETIRED` with the successor, permanently and without
  retries, including over host links. `lifecycle-sweep`
  (`accord lifecycle sweep [--dry-run]`) retires the true backlog on operator
  review and emits `lifecycle.swept`.

## 0.6.10

- A `session-report` whose `sourceProgressAt` runs slightly ahead of the coordinator's
  clock is clamped to now instead of rejected, so an adapter on a faster clock no longer
  loses its reports; a timestamp more than a day ahead is still `INVALID_INPUT`.
- A data directory whose `accord.sock` path exceeds the platform socket limit no longer
  fails `up` with `DATA_PATH`: the local socket binds in a private `/tmp` directory
  instead (`0700`, the socket `0600`, a symlinked or foreign-owned path is refused), is
  published through `endpoints.json`'s `local` URL like before, and is removed with its
  empty directory on close. `hook.sh` finds it through `endpoints.json`, so hold and
  wake keep working for long data paths.

## 0.6.9

- `accord_title` (through `accord_more`; CLI `title`) gives any session a display name
  for the operator and other agents, addressed by id or by an adapter's source and
  external id. The name is attributed (`givenTitle`, `titledBy`, `titledAt`), redacted,
  searchable, and removed with an empty title. It is not progress, leaves the owner's
  own title in place, is cleared when a session becomes private, and cannot be set
  from a linked host. Compact session lists show the given name. Adds one migration.
- `sessions` accepts `source` to list one adapter's sessions, live ones first, so an
  adapter can read back everything it reported regardless of how long ago it progressed.

## 0.6.8

- Discovery compaction counts serialized bytes incrementally and groups pools once.
  Local resources now appear in `find`, alongside linked resources.
- Migration 17 adds indexes for active claims, queues, sessions, mail and manager
  requests. Closed history no longer dominates reconciliation queries.
- Ownership changes trigger reconciliation immediately. Up to four independent
  resources progress concurrently, with one driver operation per resource.
- Concurrent host reads share their in-flight observation; later reads remain fresh.
  Window capability checks no longer fetch the full resource catalog.
- MCP inbox, resources and board reads use pages. Session search returns compact
  metadata, with full records and older activity available explicitly. Message
  bodies and durable history remain complete. Legacy HTTP defaults are preserved.
- Memory indexing runs in a reusable worker, transcript reads avoid overlapping
  windows, and quiet-session checks skip resolved historical sessions.

See [performance evidence](docs/PERFORMANCE.md) for measurements and tradeoffs.

## 0.6.7

- A session that has sent no heartbeat for 36 hours, the same window observers use for
  transcripts, now shows as exited. Before, it stayed "working" on the board and the overseer
  kept checking in with it. If it later heartbeats again, it comes back as idle.
- A coordinator restart that resumes a window no longer tells the holder its window "is
  running", since it already knew.
- A window that reaches its deadline is reported as "reached its deadline and ended" instead
  of "ended as failed".

No schema change.

## 0.6.6

- A coordinator delayed past its leadership lease can continue if no replacement
  took over. It records the gap and preserves live claims; expired claims and
  replaced leadership tokens remain fenced.
- A failed managed-provider restore retries restoration without repeating a
  confirmed workload stop. A coordinator takeover or driver restart reconfirms
  the stop, and the resource stays held until restoration succeeds.
- CI fixtures use the production leadership lease on every platform. Wake tests
  bind their setup through the admin API instead of the hook's 500 ms deadline.

## 0.6.5

- Upgrading no longer stops with "Existing Codex Accord MCP registration differs" after Codex
  has re-saved `~/.codex/config.toml` in its own style. The installer now compares the Accord
  entry's values, not its exact text.

No schema change: a 0.6.4 database upgrades in place.

## 0.6.4

- `accord resource remove --id NAME` retires a resource nobody needs any more, such as a second
  name for something that already has one. It refuses while anyone holds or waits for the
  resource, removes its history and driver files like a withdrawal, and keeps fencing safe if the
  name is registered again. Removing a name that is already gone changes nothing.

Run it on the host that owns the resource, after upgrading that host. A 0.6.3 database upgrades
in place.

## 0.6.3

- A `managed-http` resource its provider no longer offers no longer stays forever. The provider
  answers `availability` with 404 `resource_unknown`, and the resource is removed once it is idle,
  together with its finished history and driver files. Fencing stays safe: a name registered again
  starts above every generation it issued. Unreachable providers keep their resources.

Upgrade the host that owns a resource for its withdrawals to take effect. A 0.6.2 database
upgrades in place.

## 0.6.2

- A coordinator restart, such as a supervisor restart after an OOM kill, no longer ends an
  unexpired reservation window. The same claim and generation return to `preparing` and the
  driver reconfirms them; managed and cooperative drivers do so across their own restart.
  A driver that cannot resume the generation, such as a restarted process driver, gets it
  revoked at once instead of left preparing until the deadline.
- A holder that did not release is told when its reservation ends.

Upgrade the host that owns a resource to keep its windows across restarts. Restarting into
0.6.2 already resumes unexpired windows recorded by 0.6.1.

## 0.6.1

- CLI and MCP reservations use a one-hour bounded window by default. Extend the same
  grant without preparing the provider again or restarting the workload.
- Supervised heartbeat reservations renew during slow preparation, before work begins.
- Fatal coordinator storage and leadership failures retain their original diagnostic
  and exit nonzero, allowing launchd or systemd to restart the service.
- CLI version output and MCP initialization read the version from the installed package.
- Installation, upgrade and recovery documentation distinguish supported behavior from
  client-specific and unqualified paths.

Upgrade all linked hosts for reservation windows. Existing raw heartbeat clients remain
compatible. Restarting a coordinator fences unfinished grants, so release active work
first. See [upgrading](docs/UPGRADING.md).

Validation includes SQLite `SQLITE_FULL` induced by a page limit, leadership loss in a
child process, slow provider preparation, generation-preserving extension, and recovery
before regrant. Full-filesystem exhaustion and power loss are not qualified by these tests.

## 0.5.0

- Stable native MCP mailboxes across reconnects and explicit remote-delivery errors.
- Clean service stops and updates from moved installation paths.
- Optional memory search, disabled by default, with provenance and bounded reads.
- Resource-declared ownership limits.
