# Changelog

## Fleet audit — 2026-11-10

- Bundle qualified Accord 0.6.6, including safe restoration retries and leadership expiry checks.
- Keep the offline pool CLI test within small CI runner memory budgets.

- Preserve maintenance during recipe reloads and refresh node capacity before admission; expose redacted admission failures in the CLI.
- Propagate failed warmups through admission, status and routing. Stop only owned process trees and fail closed when foreign listeners remain.
- Reconcile exclusively owned stale federation imports, replace logical model routes without deleting aliases, and retain detached gateway ownership receipts for orphan cleanup.
- Add explicit artifact manifests for guarded legacy/cache cleanup with shared-owner preservation and exact preview digests.
- Integrate pool planning, membership and simulation; update Undici to 8.12.4 and ESLint to 10.14.0.

All notable changes to LLooM will be documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project intends to use [Semantic Versioning](https://semver.org/) for public releases.

## [Unreleased]

### Changed

- Bundle Accord 0.12.0: a conversation that reconnects keeps its reservations, a window nobody waits for gets a short grace after it ends, delivery to an unreachable or outdated host backs off, and a slow GPU or container probe no longer hides reported workloads. Accord's database moves to migration 25, which earlier versions refuse to open.
- The SparkGLM recipe's `--model` values are the product's own `./start.sh --model` names: `glm-5.3-flash` (default) and `sage-s2.1-flash`, which were `glm53-flash` and `sage-s21-flash`. What each installs is unchanged. The earlier names still work, typed or remembered from an install, through a new recipe option field, `aliases` (`{ "old": "value" }`), which validation checks names a value and is not one. Pin names may now contain `.`.

### Fixed

- Setup and init keep every credential the config takes from the environment as its `${NAME}` reference (#154). Only `security` keys and backend and provider keys were kept; a cluster node's `apiKey` was written back as the secret it resolved to. The proxy backends that loading adds for federated peers, which carry the peer's resolved key, are no longer written to the file either.
- The generated `lloom.service` names its environment file in a form systemd accepts. The path was quoted, and systemd ignores a quoted path as "not absolute", so a file given with `--environment-file` never reached the gateway. The default `~/.config/lloom/env` kept working only because the CLI reads it itself. Run `lloom service stop` and `lloom service install` again to pick the new unit up.
- A pinned checkpoint whose weight shards carry their own names (such as `model-experts-L03.safetensors`) is recognised as downloaded. Setup reported `download verification failed … payload-missing` for one after a complete download, because only `model.safetensors` and `model-NNNNN-of-NNNNN.safetensors` counted as weights.
- Changing an installed recipe's options (SparkGLM `--sparks 2` to `--sparks 4` or back) no longer needs hand edits to the config (#139). Setup and init remove the recipe's runtimes that no model reaches any more, such as a pair's worker after moving to four Sparks, instead of leaving a former group member that fails validation. A placement installed for another node count no longer chooses the nodes, so going back to two Sparks is not refused with "needs 2 cluster nodes but selects 4".
- Setup and init refuse to write a config that does not load, and exit non-zero with the validation errors, instead of writing it and leaving every later command to fail while the running gateway silently keeps its old config.
- A maintenance (suspend) record is dropped when a re-install gives the runtime another owner. Only the owner gateway enforces and clears the record, so one written by a former leader blocked the new leader's `lloom resume` and could not be cleared on the member (HTTP 403).
- A config reload that moves a distributed runtime's leadership to the local gateway no longer fails with "is controlled by <leader>; requester <host> is not authorized". The reload reconciles the runtime it is reconfiguring and its placement members even while the previous config still denies control, so a re-install that changes the cluster owner hot-reloads instead of leaving the running gateway on its old config.
- A cluster admission refusal on memory names each short node and the amounts: `NODE is short by 3.0 GB (needs 114.0 GB, 10.0 GB in use, budget 121.0 GB)`.
- The gateway no longer stalls while saving metrics history. Every generation interval ever recorded was kept in `metrics-history.json` and the whole file was rewritten synchronously after each request, so a host with a 56 MB history file paused every request for about 260 ms each time it saved. Intervals older than an hour now fold into an exact total, the file is written in the background with atomic replacement, and an oversized file is compacted on the first start. An unreadable history file is kept as `metrics-history.json.corrupt` instead of being overwritten.
- Bundle Accord 0.6.7: sessions silent for 36 hours leave the Accord board instead of showing as working, a coordinator restart no longer repeats "is running" notices for windows it resumes, and a window that reaches its deadline is reported as ended, not failed.
- Bundle Accord 0.6.3: a reservation resource removed from `reservations.resources`, or a slot above a lowered capacity, is forgotten by Accord once idle instead of staying listed forever.
- `remove-model` now prunes removed runtime IDs from `init.enabledRuntimes` and clears `init.keepWarmRuntime` when it names a removed runtime, so the next additive init cannot re-union stale bookkeeping.
- `remove-model --delete-files` reclaims every exclusively owned weight of a multi-component model (diffusion, text encoder, VAE) instead of only the first runtime argument, reports reclaimed bytes, and preserves components still referenced by another model.
- `remove-model` accepts `--timeout-ms` for gateway status collection (30s default) so a cold multi-node head no longer times out at the client's two-second default before a cleanup plan is produced.
- Maintenance suspend and `remove-model` runtime stops clean up the configured port even when the gateway does not track a live child (an orphaned backend left by a previous gateway incarnation), while an unloaded stale record whose port is held by an external process is reported in the cleanup preview and left running, so removing a stale entry cannot stop a different gateway's same-port listener.
- A managed runtime whose explicit model warmup fails (for example an HTTP 409 from an incompatible weight layout) is no longer reported `healthy`/`already-healthy`; the failed readiness is visible to routing and CLI admission. Runtimes without a configured warmup are still read from catalog health alone.
- `init --additive` refreshes context and capability metadata on an external (runtime-less) model owned by the recipe, instead of silently preserving stale metadata; unrelated operator-owned routes are left untouched.
- Bundle Accord 0.6.2: a reservation window survives an Accord coordinator restart, such as a service manager recovering from an OOM kill, instead of being revoked with its managed workloads restored. Holders are told when a reservation ends.
- Bundle the published Accord 0.6.1 package, including bounded reservation windows, renewal during preparation, coordinator recovery, and installed-version reporting.
- Release a registered distributed workload group when any rank fails, including peers that are still running. Training plans can pass IPC, RDMA, and resource options while the launcher retains container identity and restart control.

### Added

- Embrandt recipe (`linux-x64-radeon-680m-qwen3-embedding-4b-embrandt`) for Qwen3-Embedding-4B Q8_0 on an AMD Radeon 680M through Vulkan. The `embrandt` backend builds [Enntity/embrandt](https://github.com/Enntity/embrandt) at a pinned commit and downloads the pinned GGUF. The model installs as `embrandt/Qwen3-Embedding-4B-Q8_0`, is not kept warm and joins no alias, so a host gains an embeddings target without any traffic moving to it.
- Drama 3 expressive TTS recipe (`linux-nvidia-gb10-drama3-tensorfold`) for one DGX Spark on the TensorFold engine, serving Fish Audio Drama 3 (pruned NVFP4) for narration and streamed replies in a cloned voice. The `drama-tensorfold` backend's `lloom_drama_server.py` shim encodes a voice profile's reference audio and text into the codec codes the engine expects.
- SparkGLM recipe option `--model sage-s21-flash` (recipe version 7, SparkGLM 0.3.6): serves `Enntity/Sage-S2.1-Flash-NVFP4`, a calibrated NVFP4 quantization of `internlm/Sage-S2.1-Flash`, in place of `nvidia/GLM-5.3-Flash-FP4-Local`, under the same gateway id `glm-5.3-flash-atlas`. The pin manifest names each checkpoint under `models`. The default resolves to the same recipe as before.

- SparkGLM recipe options `--memory shared` and `--streams 8`. `--memory shared` takes 108 GB a Spark (GPU memory utilization 0.88) instead of 114 GB, so a pair can be admitted on Sparks that also host about 10 GB of other services; `--streams 8` serves eight requests with a 128K-token context each (profile `8x128k`) instead of four with 1M. The defaults resolve to the same recipe as before.

- Atlas SparkGLM TP-4 recipe (`linux-nvidia-dgx-spark-4x-glm53-atlas-tp4`) for four DGX Sparks cabled as a daisy chain, serving GLM-5.3-Flash-FP4-Local as the separate gateway model `glm-5.3-flash-atlas-tp4` with the image's `4x1m-tp4` profile. Its pins (`backends/atlas-sparkglm/pins-tp4.json`) are drafts until a TP-4 release image exists, and the fail-closed pin gate refuses them. Distributed recipes gain a `chain` topology: each node declares `cluster.nodes[ID].fabricChain` (rank, interface, rank 0's rendezvous address, and the RDMA devices toward each neighbour), templated as `${nodeRank}`, `${fabricInterface}`, `${leaderAddress}`, `${fabricLeftHca}` and `${fabricRightHca}`. A member spanning several nodes starts them at consecutive orders, `rankOrder` sorts them by rank, and a recipe's declared node count is now enforced at materialization.

- Opt-in egress redaction (`security.redactEgress`, per-backend `redact`). Credentials such as API keys, tokens, PEM private keys, JWTs, URL passwords and labelled secrets in request text are replaced with `[secret]` before the gateway forwards a Chat Completions, Responses, Anthropic Messages or JSON media request to a backend outside the local network. Local, private, tailnet and federated LLooM backends are left alone, and embeddings are never rewritten. See [egress redaction](docs/architecture.md#egress-redaction).

- Built-in reservations and a job log (`lloom schedule`, `reserve`, `renew`, `release`, `job`; `/gateway/schedule`). Expiring leases on configured resources run route and suspend actions, possibly on other cluster nodes, and undo them in reverse with health-gated restore. There are queues, renewal and heartbeat-extended leases, stalled-job detection, and an event feed for boards such as Tessera. Schedule refusals now reach the CLI as redacted messages.

- Atlas SparkQwen RC16 two-Spark recipe (`linux-nvidia-dgx-spark-2x-qwen38-flash-next-atlas`, profile `8x262k`) with a fail-closed pin gate and a digest-only image installer, and explicit per-node `${fabricHca}` settings for distributed recipes. Both Atlas recipes pin the published images with exact rail selection; missing settings and ambiguous discovery fail clearly.

- LLooM Hear CPU audio analysis, with structured estimates, optional dashboard images, and opt-in upstream interpretation. File and URL inputs require operator configuration.

- Four standalone NVIDIA Spark audio recipes (Qwen3-TTS 1.7B CustomVoice, Base voice cloning and VoiceDesign, and Whisper large-v3-turbo). Each runs one pinned, integrity-checked checkpoint in its own container from a locally built `spark-audio` image that replaces a host-local prebuilt image.

- Fourteen per-model NVIDIA ComfyUI media recipes and a public-source backend build for image, video and music generation. Each model runs in its own container with read-only mounts of only its files, so LLooM admits, evicts and restores each one independently. The media launcher refuses to start without `LLOOM_MEDIA_MODEL`, and re-applying a recipe moves a model off the retired shared `comfyui-media` runtime, dropping it once unused.
- OpenRouter Lyria audio generation through `/v1/audio/generations`.

- Selective `include` paths or globs on recipe `download-model` steps, so a single-model lane fetches only the files its graph loads instead of every quantization in the model repository. Planned output reports the resolved `--include` command line.
- First-class `audio_generation` models and the `POST /v1/audio/generations` route, with `GET /v1/audio/generations/models` and a `defaults.audioGenerationModel` fallback. Music and other audio-generation lanes no longer have to be registered as `audio_speech` to be reachable: `/v1/audio/speech` stays speech- and clone-only, and each route refuses the other's kind with `wrong_model_kind`. Recipe capabilities `audio-generation`, `music-generation` and `audio-music-generation` materialize as `audio_generation`.
- Codex-compatible Responses custom tool round trips, preserved developer instructions, complete usage counters, and opt-in DeepSeek forced-tool reasoning compatibility.

- Apple Silicon and DGX / NVIDIA Chatterbox TTS recipes (`apple-silicon-chatterbox`, `linux-nvidia-gb10-chatterbox`) with zero-shot clone, exaggeration, CFG, multilingual, turbo, named LLooM voices, and the OpenAI `/v1/audio/speech` contract.
- Guarded `lloom remove-model` planning and apply support with shared-resource protection, config backups, and opt-in weight deletion.
- One-step `lloom add-model <ref> --go` backend installation, model download, configuration, runtime startup, warmup, and health verification.
- Immutable recipe-version archives with index-declared current/history metadata and validation.
- MLX Audio speech and transcription discovery, named voice profiles, and Qwen3-TTS support.
- Reasoning normalization across OpenAI-compatible, Responses, and Anthropic-compatible protocol surfaces.
- Qwen3.6 35B-A3B OptiQ recipe and context benchmark helper.
- A separate DGX Spark ThinkingCap Qwen3.6-27B NVFP4 candidate recipe on released vLLM 0.25, preserving the established Unsloth default while token-efficiency and quality evidence are collected.
- Public project governance, security, contribution, CI, and release metadata.
- Configurable rate limits as metadata on any model or route alias: `maxConcurrent` queues with the runtime-slot model and a `rate` such as `"30/m"` enforces the standard token-bucket (`NGINX limit_req`) budget, with `retry-after` 429s, chain-composed limits across nested aliases and shared model budgets, live state under `rateLimits` in `GET /gateway/routing`, and no effect on target failure backoff.
- An optional action view for the live topology alongside the default columnar racks: the loom holds still, requests stay left and models stay right, but cards use weighted force physics and activity sets how far in a model sits — serving models draw in toward the loom while quiet ones drift back out toward the edge. The camera frames the loom plus every live request and serving model, pulling back as more work arrives, and quiet models are left outside the frame. Manual pan or zoom suspends following until the reset control, and the choice persists per browser.

### Changed

- The Atlas SparkGLM recipe (`linux-nvidia-dgx-spark-2x-glm53-atlas`) now pins the 2026-10-17 FP4-Local release: Enntity/sparkglm `c28da418`, engine `b3b016ab`, image `ghcr.io/enntity/atlas-sparkglm@sha256:0b91fd79…`, and `nvidia/GLM-5.3-Flash-FP4-Local` at `76348ddb`, served as published. The overlay conversion step, `convert-overlay.sh` and its GPU headroom helper are removed; the installer also checks the pinned engine commit in the image.

- LLooM now requires Node.js 22.19 or newer, the minimum for its undici 8 HTTP client. It already failed to start on Node 20 after that upgrade; the engine range and CI matrix now say so.

- The action view frames only models serving traffic and their live requests. Active cards cluster near the loom; idle models and machine racks no longer pull the camera outward. Manual zoom holds independently of the automatic fit until Reset view restores it.
- Federated nodes now retain sovereign lifecycle control over ordinary local runtimes, while tensor-parallel members explicitly delegate lifecycle authority to their leader and remain non-callable on workers.
- Runtime residency now uses `keepWarm` as the single hard pin, keeps distributed-model pins on the logical runtime, and routes ready alias alternatives without eviction or capacity queuing; embeddings remain non-evicting even when requested by exact model ID.
- The DGX Spark `embeddings` route now prefers Spark 01, then a federated MacBook, then OpenRouter; admission-aware embedding failover tries non-evicting destinations before allowing a local runtime eviction.
- The two-Spark GLM-5.3 Flash EXL3 recipe now tracks MiaAI `0e2e78f3`, adding padded DFlash2 KV slot-sharing, retained hybrid prefix-cache hits, speculative XGrammar termination fixes, and stdout-safe runtime overlays while preserving LLooM's measured 262K sidecar-coexistence memory budget.
- The two-Spark DeepSeek runtime now uses a locally built, source-pinned Anemll/vLLM image with both halves of vLLM PR 51538's MTP padding fix, dual-RoCE transport, and a measured K5/greedy speculative profile. This removes the recurrent GPU-kernel stall without retaining the slower target-only safety state.
- The two-Spark DeepSeek recipe now pins MiaAI `d1b76251`, matches its stable-default correctness and guarded performance patch set, persists TileLang and Triton compile caches, and retains the measured two-prefill scheduler cap.
- The two-Spark DeepSeek entrypoint now passes MiaAI's explicit long-prefill chunk threshold to vLLM, making concurrent deep-prompt admission tunable instead of allowing one prefill to consume the scheduling budget.

### Fixed

- The Spark deployment config now pins every generated OMP role to the local `glm53-flash` alias and includes advertised aliases in client catalogs, so managed recipe updates cannot silently regenerate DeepSeek role bindings or omit the selected GLM alias from OMP's model catalog.
- Config reloads now drain only pre-existing runtimes that are actually running or serving requests, and label that lifecycle transition `config-reload` instead of emitting false eviction events for new or stopped runtimes.
- Spark release deployment now requires every worker named for a clustered recipe, stages the exact artifact and reversible package/config state on workers before leader setup, and rolls staged workers back when the guarded leader deployment fails.
- The two-Spark DeepSeek V4 Flash patch pack now backports vLLM PR 51538's padded-MTP indexer clamp, preventing negative CUDA-graph padding lengths from deadlocking the pinned Blackwell sparse top-k kernel.
- Runtime no-progress watchdogs now observe streaming responses only, preventing long buffered requests from restarting healthy managed runtimes before their complete response is available.
- OpenRouter requests with `reasoning_effort: none` now send `reasoning: { effort: "none", exclude: true }` unless the caller already set `exclude`, so providers do not spend the output budget on hidden reasoning.
- The local gateway no longer applies Node's default HTTP request timeout over the backend-owned inference deadline.
- The two-Spark DeepSeek V4 Flash recipe now defaults MiaAI's issue31 thinking-budget patch off, removes the withdrawn adaptive-top-k backport from the current pack, guards the remaining top-k backport by leaving it disabled, and adds empty-encoder and GB10 spin-wait fixes.
- Keep-warm startup now admits models in priority order, preserves already loaded runtimes, and warns and continues when a model does not fit.
- MLX LM installs into a LLooM-managed Python environment, avoiding macOS externally-managed Python failures.
- `lloom down` now stops the managed gateway service as well as its managed model backends.
- DGX Spark Unsloth Qwen3.6-27B now defaults to the measured released vLLM 0.25.0 runtime instead of nightly.
- Detached CLI runtime starts no longer keep the command process open through inherited output pipes.
- Native chat-client artifacts remain chat-only while discovery APIs advertise all supported model kinds.

## [0.2.3] - 2026-07-17

### Changed

- Compacted the live-topology HUD into a single-line period and metrics cluster, moved live status beside the title, automatically refit the camera when switching model scopes, and accelerated model-card settling.

## [0.2.2] - 2026-07-17

### Added

- Live-topology aging for cold models after 60 minutes without activity, with a fixed control to reveal the full inactive catalog.

## [0.2.1] - 2026-07-17

### Added

- Persistent aggregate gateway metrics with daily rollups, restart recovery, and Today / 7 Days / 30 Days / All Time dashboard periods.
- Image-edit routing and long-running media request handling for the DGX Spark image lanes.

### Changed

- The dashboard is now centered on the live topology with fixed overlays, model inspection and controls, and an explicit active-compute animation.

## [0.2.0] - 2026-07-08

### Added

- Local-first gateway, runtime manager, guarded setup flows, community recipe packs, benchmark evidence, and generated client integrations.
- OpenAI-compatible chat, Responses, embeddings, image, speech, and transcription routes.
- Anthropic-compatible Messages support, including streaming and tool use.
- Apple Silicon and NVIDIA DGX Spark backend and recipe coverage.

[Unreleased]: https://github.com/enntity/lloom/compare/v0.2.3...HEAD
[0.2.3]: https://github.com/enntity/lloom/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/enntity/lloom/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/enntity/lloom/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/enntity/lloom/releases/tag/v0.2.0
