# Recipes

Recipes are evidence-backed backend/model choices for a machine class. They should record:

- Hardware class and memory
- Backend and version
- Model artifact
- Quantization or tensor format
- Context window
- Startup and warmup requirements
- Prompt-processing and generation throughput
- Known client compatibility issues

## Bundled library and host library

LLooM intentionally has two catalog tiers:

- `recipes/` is the small offline library: one or two high-confidence ways to get productive on each supported hardware class without contacting a community host.
- `community/recipes/` contains broader, specialized, experimental, and opt-in choices. `lloom-host` automatically merges the bundled library into its configured host library, with host entries overriding duplicate IDs, so the host is always a strict superset.

The current high-memory defaults include Apple Silicon Qwen3.6 lanes, Unsloth Qwen3.6 35B-A3B and 27B NVFP4 lanes for NVIDIA GB10, FLUX.2 Klein 4B for fast conventional image generation and reference editing, Qwen-Image-2512 for higher-quality generation, and Qwen-Image-Edit-2511 for reference-faithful edits. Local clone TTS uses Qwen3-TTS on Apple Silicon by default; add Chatterbox with `apple-silicon-chatterbox` or `linux-nvidia-gb10-chatterbox` when you want exaggeration and CFG control.

DGX Spark uses the dedicated `linux-nvidia-gb10-image-generation` recipe. It materializes three additive, on-demand Docker runtimes backed by LLooM's stable-diffusion.cpp CUDA image, so the host does not need a separate CUDA compiler toolchain. The cross-platform `high-memory-local-image-generation` recipe remains the source-build path for Apple Silicon and CUDA development hosts.

## Apple Silicon Qwen3.6 Starting Point

On the current M2 Max 96 GB machine, the strongest observed Qwen3.6 lanes were:

- Dense 27B: `Youssofal/Qwen3.6-27B-MTPLX-Optimized-Speed`
- 35B-A3B MoE: `Youssofal/Qwen3.6-35B-A3B-MTPLX-Optimized-Speed-FP16`

These are encoded in `recipes/apple-silicon-qwen36.json` and exposed by default in `config/default.json`.

## Chatterbox TTS

Local clone TTS with exaggeration and CFG:

- Apple Silicon (MPS): `apple-silicon-chatterbox`
- DGX Spark / NVIDIA CUDA: `linux-nvidia-gb10-chatterbox`

Add it beside an existing gateway without replacing chat defaults:

```zsh
lloom setup --recipe apple-silicon-chatterbox --additive --apply --yes
lloom runtime-start chatterbox
```

Speech API extras: `voice` (named LLooM profile), `ref_audio` / `audio_prompt_path`, `exaggeration`, `cfg_weight`, `temperature`, `language` / `language_id` (multilingual), plus `ResembleAI/chatterbox-turbo` for the faster lane. Do not install the Spark recipe until the host has spare memory.

Chatterbox keeps ResembleAI's built-in Perth watermark enabled. Only create or clone voices you own or have explicit permission to use, and disclose synthetic audio where appropriate.
## Qwen3 Embedding 4B on a Radeon 680M

Qwen3-Embedding-4B Q8_0 on the integrated Radeon 680M of a Ryzen 6000 machine, through Vulkan, on the [Embrandt](https://github.com/Enntity/embrandt) engine: `linux-x64-radeon-680m-qwen3-embedding-4b-embrandt`.

```zsh
lloom setup --recipe linux-x64-radeon-680m-qwen3-embedding-4b-embrandt --additive --apply --yes
```

The build needs `git`, `cmake`, `ninja`, `g++`, `glslc` and the Vulkan and SPIR-V headers, and Mesa's RADV driver must be installed. The model is served as `embrandt/Qwen3-Embedding-4B-Q8_0`. It is not kept warm and joins no alias, so installing it sends it no traffic; route an embeddings alias to it when you want it used. On a Ryzen 7 PRO 6850U it measured 167 ms at 128 tokens and 631 ms at 488, about twice llama.cpp's speed with identical vectors, and about 6 sequences per second at 128 tokens. Its vectors are Q8_0: check retrieval before mixing them in one index with vectors from a BF16 server of the same model.

## Drama 3 expressive TTS (DGX Spark)

Fish Audio Drama 3 (pruned NVFP4) on the TensorFold CUDA engine, for narration in a cloned voice: `linux-nvidia-gb10-drama3-tensorfold`.

```zsh
lloom setup --recipe linux-nvidia-gb10-drama3-tensorfold --additive --apply --yes
lloom runtime-start drama-tensorfold
```

Send `voice` (a LLooM voice profile) or `ref_audio` with `ref_text`; the reference is encoded once and cached. Delivery cues go inline in `input`: `[laughs]`, `[sighs]`, `<whisper>…</whisper>`. `response_format` is `wav` or `pcm` at 44.1 kHz, and `stream: true` with `pcm` streams. On one GB10 it measured 0.70x realtime and about 0.5 s to first streamed audio. It needs about 20 GB loaded, so install it only where that is free.

The weights are under the Fish Audio Community License 1.0. Only clone a voice the model invented, your own, or one whose owner has consented.

Community host seed recipes also publish split Apple Silicon MTPLX lanes plus a Linux/NVIDIA Qwen3.6 27B NVFP4 vLLM lane under `community/recipes/`; first-run onboarding can consume those signed packs directly from `lloom-host` and let machine-profile evidence decide which one fits.

## LLooM Hear

The `lloom-hear` recipe provides CPU sound and music analysis with a Markdown
report, structured estimates, and an optional dashboard image. It requires
Python 3.11 or newer, ffmpeg, and ffprobe.

```sh
lloom setup --recipe lloom-hear --additive --apply --yes
lloom runtime-start hear
```

Call `model: "hear"` with inline `input_audio` in a non-streaming chat completion.
Local paths and remote URLs require operator configuration. Interpretation is
off by default; `hear.interpret: true` sends the analyzed segment to the configured
upstream model. Handle abstention, withheld estimates, and key/tempo ambiguity.

See [LLooM Hear](../backends/hear/README.md) for the calling convention, input
limits, permissions, tests, and measurement limitations.

## Plan Contract

Recipes are JSON documents with these top-level sections:

- `requirements`: platform, memory, disk, and command prerequisites. Optional `computeArchs` (for example `["sm_121"]`) and `tensorParallel` state what [pool planning](pool-planning.md) otherwise infers from launch settings.
- `backend`: the runtime family being configured.
- `setup.steps`: ordered checks, downloads, commands, and tuning operations.
- `models`: role-to-artifact mappings plus gateway model/runtime IDs.

`backend.id` should match an entry in `backends/catalog.json`.
Recipes are portable setup intent. They do not need the consumer's local config to already contain the named model, backend config, or runtime. During `init`, `setup`, or `onboard`, LLooM materializes missing model catalog entries, backend endpoints, runtime commands, warmup requests, session-cache settings, and client model ordering from the selected recipe.

Model entries should be specific enough for LLooM to create the local runtime without guessing:

- `model`: the artifact ID, such as a Hugging Face repo ID, local model path, GGUF file, or Ollama tag.
- `gatewayModel`: the stable model ID LLooM advertises through `/v1/models` and client configs.
- `runtime`: the stable local runtime ID to start, stop, warm, and report in `/gateway/status`.
- `backendConfig`: optional stable backend config ID when the recipe should not use an auto-generated ID.
- `input` and `output`: modalities such as `text`, `image`, `video`, `audio`, `embedding`, or `scores`.
- `capabilities`: the API contract the model supports, for example `responses`, `anthropic-messages`, `tools`, `reasoning`, `vision`, `mtp`, or `long-context`. Media capabilities select the model kind and therefore the serving route: `image-generation`/`image-editing` give `image`, `video-generation` gives `video`, `audio-generation`/`music-generation`/`audio-music-generation` give `audio_generation`, and `audio-speech`/`tts` give `audio_speech`. A music capability wins over a speech capability when a recipe declares both.
- `settings`: runtime knobs consumed during config materialization, including `contextWindow`, `maxOutputTokens`, `maxActiveRequests`, `maxSequences` (backend scheduler sequences, reported by pool planning), `profile`, `draftDepth`, `reasoning`, `preserveThinking`, `batchingPreset`, `memoryGb`, `startupTimeoutMs`, `priority`, `keepWarm`, and session-cache fields. `keepWarm` is the single hard residency pin and is valid only for a managed internal runtime. `priority` orders only unpinned eviction candidates; lower values are evicted first.
- `settings.runtime`: optional explicit launcher data for recipes that need backend-specific command lines or bootstrap-only managed containers. LLooM templates `command`, `args`, `env`, `bootstrap`, `healthPath` or `healthUrl`, `warmup`, `watchdog`, and session-cache hints with variables such as `${modelRoot}`, `${modelPath}`, `${modelId}`, `${port}`, `${contextWindow}`, `${maxOutputTokens}`, `${maxActiveRequests}`, `${runtimeId}`, and `${sessionCacheDir}`. If it is absent, LLooM uses the built-in defaults for known backends.
- `settings.placement`: optional cluster placement. `{"mode":"replicated"}` materializes one local target on every configured node (or the `nodes` subset) plus leader-side LLooM proxy targets for remote replicas; distributed logical runtimes use ordered delegated `members` with per-node resource estimates. See [`clusters.md`](clusters.md).
- `modes` (recipe level): optional named deployment modes, for example a pair that serves alone and one that leaves memory for sidecars. Each has an `id`, a `summary` and primitive `settings`; exactly one is `default`. `lloom setup --recipe ID --mode MODE` installs a mode: its settings replace each model's settings of the same name, so they also fill `${name}` templates and every memory reservation that reads `memoryGb` (distributed members without their own `resources.memoryGb` inherit it). The installed mode is recorded as `runtimes.*.recipe.mode`, and rerunning setup without `--mode` keeps it.
- `options` (recipe level): optional named choices, each with a fixed set of `values` and a `default`, for example SparkGLM's `sparks` (`2` or `4`) and `drafter` (`v81`, `v80` or `dflash2`). `lloom setup --recipe ID --sparks 4 --drafter dflash2` selects them; setup ignores `--NAME VALUE` pairs the recipe does not declare, and an option may not share a name with a setup flag. Anywhere in the recipe, `{"$option": "sparks", "2": A, "4": B}` stands for the branch of the selected value: inside an array an array branch is spliced in, and a `null` branch drops the element or key. Each value may carry primitive `variables` that fill `${name}` in any string of the recipe, including setup steps; other `${...}` templates are left for runtime. A default can be an `$option` node over an earlier option, so the drafter's default follows the size. Recipes load resolved with their defaults, so every reader sees a plain document with `selectedOptions`; validation resolves every combination (at most 64). The installed choice is recorded as `runtimes.*.recipe.options`, rerunning setup keeps it, and it reaches cluster members. Rerunning setup with other values replaces the install: runtimes the recipe installed for the earlier choice that no model reaches any more (a pair's single worker once four Sparks serve the model) are removed from the config, and setup refuses to write a config that does not load.
- Versions (`recipes/index.json`): each recipe lists its versions as `current`, `candidate` or `archived`. `lloom setup --recipe ID` installs the current version. `lloom setup --recipe ID --recipe-version N` installs any listed version, so a candidate that is still qualifying (its file under `recipes/candidates/ID/vN.json`) or an archived one can be installed without becoming the default; the version reaches cluster members too. Promoting a candidate means making it the current file and archiving the old one.
- `setDefault`: optional explicit instruction to select that model as the installed default for its output modality. This also applies during additive recipe updates, so use it only when the recipe intentionally owns the default choice.
- `observed`: a lightweight performance summary for humans. Ranking-quality evidence should still live in a linked `benchmark-suite.v1`.

Inspect a plan without running it:

```zsh
lloom profile
lloom select
lloom recipe-index
lloom benchmarks apple-silicon-qwen36
lloom plan apple-silicon-qwen36 --model-root ~/Models
```

`selectable` means the recipe fits the machine platform and memory. `runnable` means the required backend commands are already visible on `PATH`. A selectable recipe with `setupRequired: true` is still a valid choice for automatic setup.

When benchmark evidence exists for the recipe, `plan` attaches the best matching result to each model role. That keeps the recipe executable while making the "best model for this machine" claim auditable.

Run a safe dry-run install:

```zsh
lloom install apple-silicon-qwen36 --model-root ~/Models
```

Execute the same plan only after review:

```zsh
lloom install apple-silicon-qwen36 --model-root ~/Models --apply --yes
```

To add a recipe to an existing multi-model gateway without replacing its current model registry,
default chat model, or existing keep-warm runtimes, use additive setup:

```zsh
lloom setup --recipe <recipe-id> --additive --apply --yes --start
```

Only recipe models with `settings.keepWarm: true` have `keepWarm: true` applied to their runtime in
additive mode. Replacement-oriented first-run setup remains the default when `--additive` is absent.

Real execution records completed steps in `~/.lloom/install-state.json` unless `--state` overrides it. If setup is interrupted, rerunning the command skips completed steps and resumes from the next pending step.

Inspect current install state and seeded model folders:

```zsh
lloom setup-status --recipe apple-silicon-qwen36 --model-root ~/Models --no-runtimes
```

The report compares the selected recipe plan to installer state, checks whether model destinations are already populated, and verifies whether selected client integration files match the generated registry.

`download-model` steps currently support Hugging Face artifacts. LLooM resolves `LLOOM_HF_BIN`, `HF_HUB_CLI`, `hf`, then `huggingface-cli`, and runs:

```zsh
hf download <model-id> --local-dir <model-root>/<model-id>
```

MTPLX recipes use MTPLX's cache-safe directory convention for Hugging Face model IDs, so `owner/model` is stored under `<model-root>/owner--model`. This matches `mtplx pull` and lets `mtplx serve` resolve already-cached models without a second copy.

Existing destination directories with model payload files are treated as already downloaded, which lets users seed model files manually or resume after external downloads. Metadata-only partial downloads are reported as missing.

For reproducible acquisition, a `download-model` step may also declare an immutable provider `revision`, a `downloadSizeBytes` disk preflight, per-file `integrity.files` size/SHA-256 evidence, and an `include` list of repository-relative paths or globs. Use `include` for any model whose repository carries more than the lane serves: a checkpoint repository usually holds every quantization, so fetching the whole repository pulls tens of gigabytes the runtime never loads. An `include` list and `integrity.files` should name the same files; the integrity entries are what make an interrupted acquisition resumable and a re-run skippable. LLooM downloads these steps into a sibling `.incomplete` directory, resumes there after interruption, verifies the declared evidence, writes `.lloom-acquisition.json`, and atomically publishes the completed model directory. Existing unpinned recipes remain backward compatible and continue to use payload-presence checks.

Recipe evaluation also exposes a versioned `resourceFit` result. Profiles describe stable `memoryDomains` (including Apple unified memory and discrete accelerator memory) plus a topology fingerprint. A recipe can supply `requirements.resourceEstimate` with aggregate or per-domain memory, reserve, context, source, confidence, and provenance. Stable hardware fit remains separate from point-in-time loadability; the runtime admission policy remains authoritative for current memory pressure and eviction.

## Ad Hoc Model Intake

Community recipes are the preferred route when LLooM should decide the best backend/model lane for a machine. For one-off models, use `add-model`:

```zsh
lloom add-model mlx-community/Qwen3.6-27B-OptiQ-4bit
lloom add-model https://huggingface.co/unsloth/Qwen3.6-27B-MTP-GGUF/blob/main/Qwen3.6-27B-MTP-Q4_K_XL.gguf
lloom add-model qwen3:8b --backend ollama
lloom add-model ~/Models/model.gguf --context-window 131072
```

The command accepts Hugging Face URLs, Hugging Face repo IDs, local paths, and Ollama tags. It infers MTPLX, MLX LM, llama.cpp, or Ollama where possible, allocates a backend port from the configured range, and returns a dry-run JSON plan with backend setup, download, config, runtime, and integration follow-up commands. Apply writes only the LLooM config:

```zsh
lloom add-model mlx-community/Qwen3.6-27B-OptiQ-4bit --keep-warm --default --apply --yes
```

Use `--go` instead of `--apply --yes` for the one-step managed flow. LLooM installs the inferred backend, downloads the model, writes the registry/runtime configuration, starts and warms the runtime, and waits for its health endpoint:

```bash
lloom add-model mlx-community/Qwen3.6-27B-OptiQ-4bit --keep-warm --default --go
```

Remove an imported model with a complete dry-run first:

```bash
lloom remove-model mlx-community/Qwen3.6-27B-OptiQ-4bit
lloom remove-model mlx-community/Qwen3.6-27B-OptiQ-4bit --apply --yes
```

Removal clears aliases, defaults, and client catalog entries that lead to the model. Dedicated runtimes and backends are removed; shared ones are preserved and identified in the plan. Weights remain in place unless `--delete-files` is supplied, and that destructive option is accepted only for an unshared path safely contained by the configured model root.

The existing `--apply --yes` form intentionally remains registration-only for automation that wants to manage backend installation, model transfer, or runtime startup separately. Unmanaged external OpenAI-compatible and LM Studio entries have no runtime for LLooM to start, so `--go` registers them after skipping the managed install/download/start phases.

## Community Index

`recipes/index.json` is the local cache that automatic selection reads. A hosted `lloom-host` service can publish signed recipe packs, but the gateway always imports them into this local index before setup uses them:

- `id`: recipe ID, matching the recipe JSON.
- `path`: relative path under `recipes/`.
- `name` and `summary`: display copy for pickers and reports.
- `tags`: searchable traits such as hardware family, backend, model family, context, or modality.
- `recommendedFor`: short machine/workload guidance.
- `source`: where the recipe entry came from.

Validate the index and its attached evidence:

```zsh
lloom recipe-index
```

The report checks the index schema, verifies that each listed recipe file loads, validates the portable recipe shape against the backend catalog, attaches the best benchmark evidence for each model role, and emits `plan`, `install`, and `bootstrap` commands.

## Community Recommendations

When `community.hostUrl` is configured, or when a host is supplied explicitly, LLooM can ask `lloom-host` for the best recipe packs for the current `machine-profile.v1` hardware profile:

```zsh
lloom onboard --host https://community.example
lloom community --host https://community.example
lloom community-import --host https://community.example --apply --yes
```

`onboard --host` is the normal first-run path: it fetches the host `recommendation-response.v1`, validates the selected pack, uses the recommended recipe in memory for the setup dry-run, and imports the pack before setup when applied. `community` is a lower-level dry-run that fetches the same response, normalizes direct pack URLs or inline pack JSON, and returns the same recipe-pack validation plan used by `recipe-import`. `community-import` is guarded by `--apply --yes` and writes only to the local recipe index, recipe files, and benchmark evidence roots.

The gateway exposes the same flow:

```zsh
curl -sS 'http://127.0.0.1:8100/gateway/community/recommendations?host=https%3A%2F%2Fcommunity.example'
curl -sS 'http://127.0.0.1:8100/gateway/onboarding/plan?host=https%3A%2F%2Fcommunity.example'
curl -sS -X POST http://127.0.0.1:8100/gateway/community/import \
  -H 'content-type: application/json' \
  -d '{"host":"https://community.example","requireSignature":true,"yes":true}'
```

After import, normal setup continues from the local cache:

```zsh
lloom library
lloom setup --apply --yes --start
```

## Recipe Packs

Community packs bundle one or more recipes, index entries, and benchmark suites into a single importable JSON file:

```zsh
lloom recipe-export apple-silicon-qwen36 --output qwen-pack.json
lloom validate qwen-pack.json
lloom recipe-export apple-silicon-qwen36 --output qwen-pack.json --apply --yes
lloom recipe-import ./qwen-next-pack.json
lloom recipe-import ./qwen-next-pack.json --trusted-key publisher=./publisher.pub --require-signature
lloom recipe-import ./qwen-next-pack.json --apply --yes
```

Dry-run is the default. `recipe-export` bundles local recipe-index entries, recipe files, and matching benchmark suites into the versioned `recipe-pack.v1` interchange format. `lloom validate` is the short form of `lloom interchange validate`; use it before publishing packs or benchmark suites. Real export writes require `--apply --yes`. `recipe-import` writes recipe files under `recipes/`, merges entries into `recipes/index.json`, and writes attached benchmark suites under `benchmarks/community/`.

For signed publishing:

```zsh
lloom recipe-export apple-silicon-qwen36 \
  --output qwen-pack.json \
  --key-id publisher \
  --private-key publisher.key \
  --public-key publisher.pub \
  --apply --yes
```

The running gateway exposes the same guarded import flow for dashboards and hosted feed URLs:

```zsh
curl -sS -X POST http://127.0.0.1:8100/gateway/recipe-packs/plan \
  -H 'content-type: application/json' \
  -d '{"source":"https://community.example/v1/recipe-packs/apple-silicon.json"}'
curl -sS -X POST http://127.0.0.1:8100/gateway/recipe-packs/import \
  -H 'content-type: application/json' \
  -d '{"source":"https://community.example/v1/recipe-packs/apple-silicon.json","requireSignature":true,"yes":true}'
```

Signed packs use Ed25519 signatures over a canonical form of the pack without the `signatures` field. Import reports signature status in dry-runs. Passing `--require-signature` rejects unsigned packs; passing one or more `--trusted-key key-id=pubkey.pem` flags also requires a verified signature from one of those trusted key IDs.

Minimal pack shape:

```json
{
  "schemaVersion": 1,
  "id": "example-pack",
  "name": "Example Pack",
  "signatures": [
    {
      "keyId": "publisher",
      "algorithm": "ed25519",
      "signature": "base64-signature"
    }
  ],
  "recipes": [
    {
      "index": {
        "id": "example-recipe",
        "path": "example-recipe.json",
        "name": "Example Recipe",
        "summary": "What this recipe is best for."
      },
      "recipe": {},
      "benchmarks": []
    }
  ]
}
```

`recipe-import` also accepts HTTP(S) URLs, so `lloom-host` can offer direct one-command imports while keeping the same guarded validation path.

`lloom-host` remains outside the local gateway. It can rank submissions, build leaderboards, moderate publishers, rotate signing keys, and emit packs. It should not proxy model calls, start runtimes, or decide local memory eviction.

The portable JSON contracts are documented in `docs/interchange.md` and backed by JSON Schemas in `schemas/`.

Contributor publish flow:

1. Add `recipes/<recipe-id>.json`, or archive the old document before updating it.
2. Add benchmark evidence under `benchmarks/community/`.
3. Add or update the recipe in `recipes/index.json`.
4. Run `npm run check`.
5. Run `npm run smoke`.
6. Run `lloom recipe-index` and confirm `ok: true`.

### Recipe version history

An active recipe always keeps the stable path `recipes/<recipe-id>.json`. Before changing it, preserve the old document unchanged at `recipes/archive/<recipe-id>/v<version>.json`, increment the active document's `version`, and update the index entry:

```json
{
  "id": "example-recipe",
  "path": "example-recipe.json",
  "currentVersion": 2,
  "versions": [
    { "version": 1, "path": "archive/example-recipe/v1.json", "status": "archived" },
    { "version": 2, "path": "example-recipe.json", "status": "current" }
  ]
}
```

Only the stable active file participates in planning and automatic recommendation. `lloom recipe-index` also reads every declared history file and fails validation if its `id` or `version` does not match the index. The seed host keeps a matching archive below `community/recipes/archive/`.

LLooM intentionally does not use stale model fallback aliases to make an index pass. Recipe `model` and `gatewayModel` values must be exact advertised IDs.

Per-model image, video and music recipes, each in its own ComfyUI runtime, are documented in [ComfyUI media](comfyui-media.md).

Per-model NVIDIA speech and transcription recipes are documented in [Spark audio](spark-audio.md).
## Atlas SparkGLM

`linux-nvidia-dgx-spark-glm53-atlas` installs SparkGLM 0.3.7 (engine
Enntity/atlas `spark` @ `4d9cccfbb`) as
`glm-5.3-flash-atlas`, serving `nvidia/GLM-5.3-Flash-FP4-Local` as published.
Three [options](#plan-contract) pick the deployment:

| Option | Values | Default |
| --- | --- | --- |
| `--sparks` | `2`: a TP-2 pair over a direct cable (profile `4x1m`); `4`: TP-4 over a daisy chain (profile `4x1m-tp4`) | `2` |
| `--drafter` | `v81` or `v80`: Enntity's drafters (private repository); `dflash2`: `incoai/GLM-5.3-Flash-DFlash2` | `dflash2` |
| `--model` | `glm-5.3-flash`: `nvidia/GLM-5.3-Flash-FP4-Local`; `sage-s2.1-flash`: `Enntity/Sage-S2.1-Flash-NVFP4` | `glm-5.3-flash` |

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --additive --apply --yes
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --drafter v81 --additive --apply --yes
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --sparks 4 --additive --apply --yes
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --model sage-s2.1-flash --additive --apply --yes
lloom runtime-start glm53-flash-atlas-cluster
```

`--model sage-s2.1-flash` serves
[Enntity/Sage-S2.1-Flash-NVFP4](https://huggingface.co/Enntity/Sage-S2.1-Flash-NVFP4)
in place of the GLM checkpoint: a calibrated NVFP4 quantization of
`internlm/Sage-S2.1-Flash` (MIT), 179 GB, laid out as this engine loads it. It
takes text, images and video; Sage's scientific-input projectors are not
included. The option is in versions 7, 8 and 9 only, because 0.3.6 is the first
release that returns Sage's forced tool calls as tool calls. The values are
SparkGLM's own `./start.sh --model` names. Version 7 and version 8 before
2026-11-25 spelled them `glm53-flash` and `sage-s21-flash`; those names still
select the same checkpoints, typed or remembered from an earlier install.

- **One gateway id.** Either checkpoint is served as `glm-5.3-flash-atlas`, so
  routes, aliases and `lloom suspend` or `resume` commands stay as they are.
  The catalog entry's name and `model` field say which checkpoint is installed.
- **Switching.** Run setup again with the other `--model` while the model is
  suspended, then resume. The first install of Sage downloads 179 GB to each
  Spark; the other checkpoint's files stay on disk.
- **What was run.** Installed with this option on a pair on 2026-11-18, in
  Spark mode with dflash2, Sage passed 109/109 live checks and decoded 38.6 /
  67.9 / 90.0 tok/s (prose, code, structured) against GLM-5.3-Flash's 37.7 /
  66.1 / 88.8 on the same pair and image. Switching back to `glm-5.3-flash` gave
  output identical to the 0.3.6 qualification run. Sage leaves a slightly
  smaller prompt cache: in consecutive starts on the same pair the pool read
  2.22M tokens with Sage and 2.38M with GLM-5.3-Flash, and it varies by a few
  percent from start to start.
- **What was not run.** Sage with `--sparks 4`, `--memory shared` or
  `--streams 8`, and a first download of all 179 GB through setup: the check
  started from a local copy of the weights, which the Hugging Face tool
  verified against the pinned revision. The drafters were trained on
  GLM-5.3-Flash, not on Sage.

Version 9 (SparkGLM 0.3.7) is the current version since 2026-12-01. Versions 2
to 8 (0.3.1 to 0.3.6 as republished) are archived
and install with `--recipe-version N`; they
are described below in order. A host that already has the recipe installed
keeps the options it was installed with, so its drafter changes only if
`--drafter` is given.

In version 2 (SparkGLM 0.3.1) both sizes and all three drafters come from one
pin manifest, `backends/atlas-sparkglm/pins-0.3.1.json`, and one image, and
the default drafter is v81 on two Sparks and dflash2 on four. Version 2 of the
recipe added v81 (`Enntity/GLM-5.3-Flash-DFlash2-enntity` at `ee5ed56e`) and
made it the two-Spark default; v80 stays pinned under the repository's earlier
name `Enntity/GLM-5.3-Flash-DFlash2-enntity-v80` (Hugging Face redirects it),
so hosts that have it keep its folder. Two Sparks with v80
installs exactly what `linux-nvidia-dgx-spark-2x-glm53-atlas` version 4 does;
four Sparks with dflash2 installs what the TP-4 recipe's 0.3.1 candidate
(version 3) does, under the one model name. 0.3.1 qualified on a DGX Spark pair
with v80 on 2026-11-03 against 0.3.0: identical greedy output and prompt
logprobs, 109/109 live checks, speed level (sparkglm-research
`experiments/qual-20261103`). It has not been run at TP-4 yet, or qualified
with v81; in Enntity's drafter benchmark on a two-Spark Atlas server
(2026-11-05) v81 was 2-6%
faster than v80 on code and structured output, with identical output text.

Version 3 installs SparkGLM 0.3.2 with the same options,
checkpoint and drafters as version 2:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --recipe-version 3 --additive --apply --yes
```

0.3.2 is 0.3.1's engine plus
[Atlas-Inf#338](https://github.com/Atlas-Inf/atlas/pull/338) (Enntity/atlas
`f7cea507`, carried on `spark` from merge `c865149d`). On the rank that encodes
images and video, the GLM vision tower borrows its 1.25 GiB of encode scratch
from the prefill arena instead of holding it. Because the KV pool is the
smallest rank's, the TP-2 pool grows about 15%, to 136,362-142,332 blocks
(about 2.2M tokens) from 116,958-123,298, with image and video support
unchanged. Its pins are `backends/atlas-sparkglm/pins-0.3.2.json`; apart from
those, it installs exactly what version 2 does. It qualified on a DGX Spark
pair with v81 on 2026-11-10 against 0.3.1: identical greedy output, prompt
logprobs and vision output, 109/109 live checks with an identical guard log,
and decode and image/video time to first token level. It has not been run at
TP-4.

Version 4 installs SparkGLM 0.3.3:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --recipe-version 4 --additive --apply --yes
```

0.3.3 is 0.3.2's engine plus three exact changes (Enntity/atlas `a703c117`):
a lone sequence on a pair under expert TP may verify one draft
([Atlas-Inf#346](https://github.com/Atlas-Inf/atlas/pull/346)), the pair
exchanges packed MoE and MLA inputs during prefill in Spark mode
([Atlas-Inf#347](https://github.com/Atlas-Inf/atlas/pull/347)), and three
per-pass buffers are sized for this model, which grows the KV pool
([Atlas-Inf#348](https://github.com/Atlas-Inf/atlas/pull/348)). Its pins are
`backends/atlas-sparkglm/pins-0.3.3.json`. It has the same options and
checkpoint as version 3, with two drafter changes: `dflash2` is pinned at
`6cc6c481`, the revision from which `incoai/GLM-5.3-Flash-DFlash2` is
Apache-2.0 (it carries that drafter's 2026-08-31 weights), and `dflash2` is the
default at both sizes. The drafter folder is shared with earlier versions, so
installing version 4 replaces the reference drafter's files, and installing an
earlier version with `--drafter dflash2` puts the old ones back. It qualified
on a DGX Spark pair with dflash2 on 2026-11-11 against 0.3.2 on the same pair:
identical greedy output, prompt logprobs (Spark and Strict modes) and vision
output, 109/109 live checks. One RigMark round each gave prose 38.1 against
34.7 tok/s and cold 16K prefill 2,865 against 2,753 (0.3.2 ran with v81), and
the KV pool was 151,242-166,564 blocks over two starts against 136,362-142,448.
It has not been run at TP-4.

Version 5 installs SparkGLM 0.3.4:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --recipe-version 5 --additive --apply --yes
```

0.3.4 is 0.3.3's engine plus `--thinking-off-budget`
([Enntity/atlas#29](https://github.com/Enntity/atlas/pull/29), Enntity/atlas
`640d7595`). GLM's chat template opens a reasoning block whatever a request
says, so a request that turned thinking off
(`chat_template_kwargs.enable_thinking: false` or `reasoning_effort: "none"`)
reasoned at Max effort with no limit, and a short structured call could run to
`max_tokens` or its caller's timeout with no answer. In Spark mode, which this
recipe runs, such a request is now served at the template's Low effort under a
256-token cap. Requests that reason are unchanged. `SPARKGLM_THINKING_OFF=reference`
on every member restores the earlier behavior. Its pins are
`backends/atlas-sparkglm/pins-0.3.4.json`; it has the same options, checkpoint
and drafters as version 4. It qualified on a DGX Spark pair with dflash2 on
2026-11-14 against 0.3.3 on the same pair: identical greedy output and prompt
logprobs, 109/109 live checks, and one RigMark round level with 0.3.3 (prose
38.8 against 38.1 tok/s, cold 16K prefill 2,849 against 2,865). A thinking-off
JSON-schema call went from 19-27 s to about 3 s. Strict mode, vision and TP-4
were not run.

Version 6 installs SparkGLM 0.3.5:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --recipe-version 6 --additive --apply --yes
```

0.3.5 is 0.3.4's engine plus three changes for concurrent streams on a pair
(Enntity/atlas `59ead299`). Each leaves every token as it was, and each is set
by the image in Spark mode on a pair only:

- A request with a `response_format` grammar joins the shared verify pass
  ([Enntity/atlas#30](https://github.com/Enntity/atlas/pull/30)). It took a
  target pass of its own every step, so two or four JSON streams decoded no
  faster combined than one.
- Each stream in a shared pass verifies as many drafts as its own drafter was
  sure of ([Enntity/atlas#31](https://github.com/Enntity/atlas/pull/31)).
- Prompts prefill in arrival order (`ATLAS_PREFILL_QUEUE_FIRST_CHUNK`). A
  prompt longer than one 8K-token chunk that arrives while another is
  prefilling waits its turn, where it used to run its first chunk ahead of the
  chunks the earlier prompt still had to run.

The engine also carries a prefill pass that yields to decoding streams between
layers ([Enntity/atlas#32](https://github.com/Enntity/atlas/pull/32)). This
version leaves it off: it cut a decoding stream's longest freeze from about 3 s
to about 0.5 s and made waves of prompts 2-5% longer. Its pins are
`backends/atlas-sparkglm/pins-0.3.5.json`; it has the same options, checkpoint
and drafters as version 5. It qualified on a DGX Spark pair with dflash2 on
2026-11-15 against 0.3.4 on the same pair: identical greedy output and prompt
logprobs, 109/109 live checks, and one RigMark round level with 0.3.4 (prose
38.7 against 38.8 tok/s, cold 16K prefill 2,856 against 2,849). Four
JSON-schema streams decoded 68.5 tok/s combined against 43.1. The first of four
cold 16K-token prompts sent one second apart got its first token in 5.9 s
against 11.2 s, with the wave level at 46.2 s against 45.7 s.

On 2026-11-16 it was installed through this recipe on all four Sparks, each
pulling the image by digest. On a pair its Strict output and its image and
video output were identical to 0.3.3's. On a four-Spark chain its greedy output
and prompt logprobs were identical to 0.3.0's, with 107/109 live checks (0.3.0:
105/109) and speed level. That run used GPU memory utilization 0.82 under a
106 GB budget where this recipe sets 0.88 and 114 GB, because one Spark of the
chain hosts other services and LLooM refused the 114 GB budget there. Strict
mode and images were not run on four Sparks. Receipts:
[sparkglm results/2026-11-16-0.3.5-promotion](https://github.com/Enntity/sparkglm/tree/main/results/2026-11-16-0.3.5-promotion).

Version 7, current from 2026-11-18 to 2026-11-25, installs SparkGLM 0.3.6 as
first published:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --recipe-version 7 --additive --apply --yes
```

0.3.6 is 0.3.5's engine plus one fix (Enntity/atlas `01d34b34`,
[Enntity/atlas#33](https://github.com/Enntity/atlas/pull/33)). With
`tool_choice` set to `required` or to a named tool, the first token of the call
is the native `<tool_call>` token; the tag spelled out as text is no longer
legal there. GLM-5.3-Flash FP4-Local already opened a forced call with the
native token, so its output is unchanged. A checkpoint of the same architecture
that ranks the text form first (Sage S2.1 Flash) returned forced calls as plain
text on 0.3.5, and passes 109/109 live checks on 0.3.6 where it passed 97/109.

Its pins are `backends/atlas-sparkglm/pins-0.3.6.json`; it has the same
options, checkpoint and drafters as version 6. It qualified on a DGX Spark pair
in Spark mode with dflash2 on 2026-11-18 against 0.3.5 on the same pair:
identical greedy output and prompt logprobs, 109/109 live checks, and one
RigMark round level with 0.3.5 (prose 37.7 against 37.6 tok/s, code 66.1
against 65.9, structured 88.8 against 87.7). That run used GPU memory
utilization 0.90 under a 113 GB budget where this recipe sets 0.91 and 114 GB,
because its head had about 0.3 GB less memory available than the 114 GB budget
needs. Receipts:
[sparkglm results/2026-11-18-0.3.6](https://github.com/Enntity/sparkglm/tree/main/results/2026-11-18-0.3.6).

On 2026-11-18 it was installed through this recipe on all four Sparks, each
pulling the image by digest. On a pair, at this recipe's 0.91 and 114 GB, its
greedy output and prompt logprobs were identical to the qualification run's,
and its Strict output and its image and video output were identical to 0.3.5's.
On a four-Spark chain its greedy output and prompt logprobs were identical to
0.3.5's, with the same 107/109 live checks and speed level (prose 57.5 against
58.3 tok/s, code 106.5 against 106.9, structured 146.8 against 146.2). The
four-Spark run used GPU memory utilization 0.69 under a 90 GB budget where this
recipe sets 0.88 and 114 GB, because two Sparks of that chain host other
services; Strict mode and images were not run on four Sparks. Receipts:
[sparkglm results/2026-11-18-0.3.6-promotion](https://github.com/Enntity/sparkglm/tree/main/results/2026-11-18-0.3.6-promotion).

Version 8, current from 2026-11-25 to 2026-12-01, installs SparkGLM 0.3.6 as
republished on 2026-11-25:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --recipe-version 8 --additive --apply --yes
```

Its pins are `backends/atlas-sparkglm/pins-0.3.6-7880aee26de2.json`: Enntity/sparkglm
`main` at `e2ee39ae` and the image
`ghcr.io/enntity/atlas-sparkglm@sha256:52672349a052…`, which also carries the
`:0.3.6` tag. Two things changed from version 7's image. SparkGLM's own
launchers now default to Spark mode; this recipe already sets
`SPARKGLM_MODE=spark`, so what it serves is unchanged. The engine is
Enntity/atlas `spark` @ `6bb95b52`, 0.3.6's engine plus
[Enntity/atlas#38](https://github.com/Enntity/atlas/pull/38), a fix to a
build-time attestation test with no change to serving code, so the image's
full-suite release check passes. Checkpoints, drafters, profiles and options
are version 7's. On 2026-11-25 the image resolved an unset mode to Spark with
the DFlash2 drafter; it was not run on a pair, because the pairs were serving.

Version 9, the current version, installs SparkGLM 0.3.7:

```sh
lloom setup --recipe linux-nvidia-dgx-spark-glm53-atlas --additive --apply --yes
```

Its pins are `backends/atlas-sparkglm/pins-0.3.7.json`: Enntity/sparkglm `v0.3.7`
(`96bbc89e`, install tree `e7a4ddf3f99e`), engine Enntity/atlas `spark` @
`4d9cccfbb`, and image `ghcr.io/enntity/atlas-sparkglm@sha256:f4e84be0f37e…`
(also tagged `:0.3.7` and `:e7a4ddf3f99e`). Checkpoints, drafters, profiles and
options are unchanged from version 8. Qualified at TP-2 on 2026-12-01 in Spark
mode (109/109 live checks, 36/36 guard log, 40/40 arithmetic, 9/12 24K needles,
8/8 C8 batch invariance on `8x128k` at 98.23 tok/s, 40 s boot, 169,130 KV
blocks, and SparkModelBench v0.3.7: code 70.04, prose 40.23, structured 93.34
tok/s, staggered C4 median wall 42.77 s, 8K-256K cold prefill 3,040-3,278 tok/s)
and Strict mode (40/40 arithmetic, 8/8 arith/structured/image, 248,222 KV
blocks). TP-4 live hardware qualification is pending.

The per-size recipes `linux-nvidia-dgx-spark-2x-glm53-atlas` (described below)
and `linux-nvidia-dgx-spark-4x-glm53-atlas-tp4` (the
[TP-4 chain](#atlas-sparkglm-tp-4-chain) section) stay installable while hosts
move to this recipe and TP-4 is qualified on 0.3.1.

The recipe is additive. It does not set a default model and does not overwrite
aliases, so an existing GLM-5.3 Flash route keeps working.

Licenses: the recipe and LLooM's backend files are MIT. The engine is
[Atlas](https://github.com/Atlas-Inf/atlas) with SparkGLM's work on the
[Enntity/atlas](https://github.com/Enntity/atlas) fork, **AGPL-3.0-only**, and
runs from its own container image; LLooM includes none of its source. The
pair lane's drafter is Enntity's v81 or v80 (`Enntity/GLM-5.3-Flash-DFlash2-enntity`,
a private repository). The TP-4 lane's DFlash2 drafter
`incoai/GLM-5.3-Flash-DFlash2` is **Apache-2.0** from revision `6cc6c481` (recipe version 4); the revision that earlier versions pin was published as **CC BY-NC-ND 4.0 (non-commercial)**. See the backend README's "Credits and licenses" section and
[Third-Party Notices](../THIRD_PARTY_NOTICES.md).

### Single pin manifest and fail-closed pin gate

Each recipe version names one pin manifest in its setup steps (the current
pair lane: `backends/atlas-sparkglm/pins-0.3.1-v80.json`), which holds every
portable identity: the `Enntity/sparkglm` source revision and
the git tree of its `install/` directory, the immutable image manifest
reference (`image.reference`) with the tag kept as source-build metadata and
the install-tree contents label, the Enntity/atlas engine commit the image
records, and the `nvidia/GLM-5.3-Flash-FP4-Local` and drafter revisions. The
current pair pin is product revision
`33fe02f83a9edf96ae38ebe4fc6a8ec8e7603f90` with install tree
`e7af504a3dfde2652e05de9c32304ffd3de7f2fa` and engine `5f79b46b`, so the normal
install path addresses the immutable digest
`ghcr.io/enntity/atlas-sparkglm@sha256:8e1e378b61f2633283fc86772b78f3524220255064630cc069d64b70cc5df7e0`.
The tag `ghcr.io/enntity/atlas-sparkglm:e7af504a3dfd` is source-build metadata
(first 12 characters of the install tree) and is never pulled; a tag alone is
not an immutable artifact identity. A later product revision is adopted by
changing the revision, the install tree, the engine commit, the derived tag
and the pinned digest.

While any required value is missing, malformed, or a placeholder, the gate
fails closed:

```sh
node backends/atlas-sparkglm/verify-pins.mjs
```

The same check runs as backend setup step `check-atlas-pins`, and again inside
`install.sh`, so an invalid manifest cannot pull, build, or start anything. The
recipe test uses an explicit temporary placeholder manifest to cover that
refusal path. The checker also rejects a revision, install tree, engine commit
or drafter revision that is not a 40-character lowercase git object id, a model
other than the pinned FP4-Local revision, an image tag
not derived from the install tree, and an `image.reference` that is not
`ghcr.io/enntity/atlas-sparkglm@sha256:` followed by 64 lowercase hex
characters. Image IDs are never pinned; the installer checks the local image's
architecture and install-tree contents label, which proves contents but is not
the artifact identity.

### Pinned image: immutable digest pull or explicit source build

Setup step `build-atlas-image` runs `bash backends/atlas-sparkglm/install.sh`
with the managed backend and install roots. The normal path reuses an already
verified local image, otherwise pulls the immutable manifest digest
(`image.reference`) from GHCR. It never pulls the mutable tag, and a failed
pinned digest pull is a hard failure: there is no silent fallback to the tag or
to a source build. The explicit `--source-build` option instead clones
`Enntity/sparkglm` at the exact `SOURCE_REVISION`, checks that `HEAD` is the
pinned revision and `HEAD:install` is the pinned install tree, and runs that
repository's `install/build.sh`, which must print the pinned tag. That build
produces a **LOCAL tag** for an explicitly overridden local recipe only; it does
**not** satisfy the normal immutable recipe, which addresses `image.reference`.
`--check-only` combined with `--source-build` deliberately verifies the local
source-build tag instead of the digest. On every path the selected image must be
arm64 and carry `io.enntity.sparkglm.install-tree` equal to the pinned tree, and
it must ship the entrypoint, the selected profile and the pinned engine commit
in `/opt/atlas/source-manifest.json`. A mismatch is a hard failure.

**No build runs on the serving path.** Only a prepared image is started.

### Checkpoint served as published

`nvidia/GLM-5.3-Flash-FP4-Local` ships its MTP layer quantized, so there is no
conversion step: setup step `download-atlas-model` acquires the pinned revision
into `${modelRoot}/nvidia--GLM-5.3-Flash-FP4-Local`, and both members mount that
directory read-only as `MODEL_PATH`. The image's `serve.py` refuses to start
unless the checkpoint is complete and its MTP layer is quantized. The earlier
`nvidia/GLM-5.3-Flash-NVFP4` checkpoint needs an MTP overlay this recipe does
not prepare; Enntity/sparkglm's own `start.sh` still serves it.

### Container contract

The engine profile ships inside the image, not in the recipe. LLooM passes
environment and mounts; the image's `/opt/atlas/serve.py` selects the argument
vector from `/opt/atlas/profiles/4x1m.json` (the recipe's `SPARKGLM_PROFILE=4x1m`;
`serve.py` defaults to `4x512k`).

| Variable                                               | Meaning                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| `NODE_RANK`                                            | `0` on the leader, `1` on the worker                                      |
| `MASTER_ADDR`                                          | discovered direct-fabric address of the leader                            |
| `MASTER_PORT`                                          | `29510`                                                                   |
| `FABRIC_INTERFACE`                                     | discovered direct-fabric NIC, also `NCCL_SOCKET_IFNAME`                   |
| `MODEL_PATH`                                           | mounted checkpoint, `${modelRoot}/nvidia--GLM-5.3-Flash-FP4-Local`        |
| `SERVED_MODEL_NAME`                                    | `glm-5.3-flash-atlas`                                                     |
| `ATLAS_WORLD_SIZE` / `ATLAS_TP_SIZE` / `ATLAS_EP_SIZE` | `2`                                                                       |
| `NCCL_*`                                               | IB transport with per-node `NCCL_IB_HCA=${fabricHca}`, `AF_INET`, `NCCL_CROSS_NIC=0` |

Listeners are private and loopback-bound per node: leader `127.0.0.1:8893`,
worker `127.0.0.1:8894`. The worker starts first (`order` 10, rank 1) with
`healthStrategy: "container"` and no warmup, because the engine exposes no
separate worker HTTP surface. The leader starts second (`order` 20, rank 0),
health-checks `/health`, runs a POST warmup, and then owns routing.

### Baseline envelope

The 4x1m profile serves 1048576-token contexts to four concurrent sequences
from one shared FP8-latent KV pool, split between the two nodes (about 2.6M tokens at the recipe's 0.91 GPU memory utilization with the display carveout and the disk prefix cache; it also holds the prefix cache, with 16 recurrent-state snapshot slots), with FP32 SSM state,
DFlash2 speculation (gamma 8) on the head rank, GPU memory utilization 0.91
(the recipe's `SPARKGLM_GPU_MEMORY_UTILIZATION`, overriding the profile
default of 0.88), and `--memory=114g` with a 4096 MiB OOM guard. `disable-tool-grammar` is **not**
set, so structured output and tool calling stay functional. The image includes
image and video input support. Release qualification with this image: prompt
logprob hash `25bc828eea3f`, tools 21/21, ToolEvalBench 91.

Both nodes must carry the same portable source, engine, model and drafter pins and an
identical `backends/atlas-sparkglm` directory. The normal path has both hosts
pull the same immutable digest, so they run the same artifact; each host then
verifies the pulled image's install-tree contents label, arm64 architecture and
engine commit.
An explicit `--source-build` produces a **LOCAL tag** for an explicitly
overridden local recipe only, does not satisfy the normal immutable recipe, and
can produce different image IDs across hosts.

### OpenAI multimodal request

The Atlas model accepts OpenAI-compatible `image_url` and `video_url` content in
`/v1/chat/completions`. Use a real base64 payload in place of the placeholders
below. The gateway keeps these media parts intact, passes native JSON Schema and
tools through to Atlas, and still applies its normal request body byte limit.

```sh
curl http://127.0.0.1:8100/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "glm-5.3-flash-atlas",
    "stream": true,
    "messages": [{
      "role": "user",
      "content": [
        {"type": "text", "text": "Describe the clip and image."},
        {"type": "video_url", "video_url": {"url": "data:video/mp4;base64,<base64-mp4>"}},
        {"type": "video_url", "video_url": {"url": "data:image/gif;base64,<base64-gif>"}},
        {"type": "image_url", "image_url": {"url": "https://example.test/frame.png", "detail": "low"}}
      ]
    }],
    "response_format": {
      "type": "json_schema",
      "json_schema": {
        "name": "caption",
        "strict": true,
        "schema": {
          "type": "object",
          "properties": {"caption": {"type": "string"}},
          "required": ["caption"],
          "additionalProperties": false
        }
      }
    },
    "tools": [{
      "type": "function",
      "function": {
        "name": "save_caption",
        "parameters": {"type": "object", "properties": {"caption": {"type": "string"}}}
      }
    }]
  }'
```

Responses clients can send the same media URLs as `input_image` and
`input_video` content parts; LLooM converts those parts to the matching Chat
Completions form before forwarding the request.

### Per-node RDMA ports for Atlas SparkGLM

The Atlas recipe requires `fabricInterface` and `fabricHca` on each participating
`cluster.nodes` entry. `fabricHca` is a comma-separated list of exact local RDMA
device names, without spaces or `:port` suffixes. Names and physical port numbers
can differ between nodes. For example:

```json
{
  "cluster": {
    "leaderNode": "left",
    "nodes": {
      "left": { "backendHost": "192.0.2.1", "fabricInterface": "enp1s0f1np1", "fabricHca": "rocep1s0f1,roceP2p1s0f1" },
      "right": { "backendHost": "192.0.2.2", "fabricInterface": "enp1s0f0np0", "fabricHca": "rocep1s0f0,roceP2p1s0f0", "labels": { "role": "worker" } }
    }
  }
}
```

Check each host's `/sys/class/infiniband/<device>/device/net` and active RoCE
IPv4 GIDs against the pair's network interfaces. Include only rails to the other
participating node; a backchannel to a third node is not a serving rail. NVIDIA
Sync discovery supplies network inventory, but does not prove which additional
RDMA rails should participate. Missing or malformed settings stop recipe
materialization with the node and field named in the error.

The recipe passes each node's exact list as `FABRIC_HCA` and `NCCL_IB_HCA`, and
sets `FABRIC_SIBLINGS=0` so the image cannot add another device. The pinned image
sets Atlas's direct RDMA rails from the same list. Existing running containers
are unchanged; set these fields before reapplying the updated recipe. No image
rebuild is required for this LLooM configuration change.

Applying NVIDIA Sync discovery refuses ambiguous peer/interface observations.
An explicit per-node `fabricHca` selection also preserves that node's configured
interface and backend address when refreshing discovery.

## Atlas SparkGLM TP-4 chain

`linux-nvidia-dgx-spark-4x-glm53-atlas-tp4` serves the same
`nvidia/GLM-5.3-Flash-FP4-Local` checkpoint and DFlash2 drafter as the pair
lane on four DGX Sparks cabled as a daisy chain (no switch, no cable between
the ends), at tensor and expert parallelism 4. It is a separate lane,
`glm-5.3-flash-atlas-tp4`, with its own runtimes
(`glm53-flash-atlas-tp4-cluster`, `-head`, `-worker-<node>`) and containers
(`lloom-atlas-sparkglm-tp4-<node>`), so it can be configured beside
`glm-5.3-flash-atlas`. Both lanes use 127.0.0.1:8893 on rank 0's Spark and
114 GiB on every Spark they share, so admission runs one at a time.

The current version (2) installs SparkGLM 0.3.0 from
`backends/atlas-sparkglm/pins-0.3.0-tp4.json`, the same image as the pair
lane's version 3; it qualified in a four-Spark chain on 2026-11-03. Version 3,
a candidate installed only with `--recipe-version 3`, installs 0.3.1 and has
not been qualified at TP-4 yet. The original draft manifest
`backends/atlas-sparkglm/pins-tp4.json` keeps its `TODO-TP4-RC` placeholders,
and the pin gate still refuses it.

On each of the four Sparks, with the chain declared as below, preview and then
apply `lloom setup --recipe linux-nvidia-dgx-spark-4x-glm53-atlas-tp4
--additive`, and start it with `lloom runtime-start
glm53-flash-atlas-tp4-cluster` from the leader.

The chain is declared per node with `cluster.nodes[ID].fabricChain` (see
[chain topology](clusters.md#chain-topology)): rank, the interface every rank
reaches the others on, rank 0's address on it, and the exact RDMA devices
toward each neighbour. Each ConnectX-7 port shows two RDMA devices, one per
PCIe half, so each side lists both. Rank 0 must be the cluster leader in every
node's LLooM config.

| Variable | Source | Meaning |
| --- | --- | --- |
| `NODE_RANK` | `fabricChain.rank` | position along the chain |
| `MASTER_ADDR` | rank 0's `fabricChain.address` | rendezvous; every rank must reach it |
| `FABRIC_INTERFACE`, `NCCL_SOCKET_IFNAME`, `GLOO_SOCKET_IFNAME` | `fabricChain.interface` | startup traffic |
| `FABRIC_LEFT_HCA`, `FABRIC_RIGHT_HCA` | `fabricChain.leftHca`, `rightHca` | the engine's per-link RDMA rails (empty at the ends) |
| `FABRIC_SIBLINGS` | `0` | use exactly the listed devices |
| `SPARKGLM_PROFILE` | `4x1m-tp4` | world/TP/EP 4, 1048576-token contexts, four sequences |
| `SPARKGLM_GPU_MEMORY_UTILIZATION` | `0.88` | the profile's default |
| `SPARKGLM_KV_SHARD`, `SPARKGLM_DISPLAY_CARVEOUT` | `0` | off: refused beyond two ranks / not qualified at four |
| `SPARKGLM_PREFIX_CACHE_GB` | `${prefixCacheGb}` (`0`) | disk prefix cache, off until qualified at four ranks |

The recipe passes no `ATLAS_*` and no `NCCL_*` transport variable: the
image's `serve.py` drops `ATLAS_*` from the container environment, and the
4x1m-tp4 profile carries every engine switch plus NCCL's transport (sockets,
IB off, since NCCL cannot reach a Spark that is not cabled to it; the engine
runs the all-reduce over the rails above). Container hardening, limits and
mounts are the pair lane's. The workers start from the far end (ranks 3, 2, 1;
`rankOrder: "descending"`) with container health, then the leader (rank 0)
with `/health` and a POST warmup.

## Atlas SparkQwen

`linux-nvidia-dgx-spark-2x-qwen38-flash-next-atlas` runs SparkQwen 0.7.0
(engine Enntity/atlas `spark` @ `8a193a86`: Atlas-Inf main `2f9c37083` plus a
snapshot spill fix for SparkQwen's prefix cache on disk, which this recipe
leaves off) on two directly connected
DGX Sparks, serving `nvidia/Qwen3.8-Flash-Next-FP4-Local` at revision
`b9ce18a6887e18c089fdea8509a33e63429a3300` as `qwen3.8-flash-next-atlas` in
SparkQwen's Spark mode. There is no overlay conversion and no separate drafter;
speculation uses the checkpoint's own MTP head. Both modes serve up to eight
requests of up to 262,144 tokens from one shared BF16 KV pool:

- `dedicated` (default): profile `8x262k` at 0.88 GPU memory utilization, 114 GB
  reserved on each Spark. Nothing else should use the pair's memory.
- `sidecars`: profile `saver-8x262k` at 0.74 with the display carveout, 96 GB
  reserved on each Spark, so admission can place embedding, image or other
  runtimes beside it. The KV pool is smaller.

```sh
lloom setup --recipe linux-nvidia-dgx-spark-2x-qwen38-flash-next-atlas --mode sidecars --additive --apply --yes
lloom resume qwen3.8-flash-next-atlas --apply --yes
```

The recipe is additive (no default model, no aliases, `keepWarm` false). Pins
live in `backends/atlas-sparkqwen/pins-0.7.0.json` (source `Enntity/sparkqwen`
`v0.7.0`, install tree `5b9fecbcf5d9`). The GHCR manifest digest is pinned in the same manifest.
`node backends/atlas-sparkqwen/verify-pins.mjs`, setup step
`verify-atlas-pins` and `install.sh` reject missing or placeholder identities. The
installer only pulls that digest and verifies the image's arm64 architecture,
`io.enntity.sparkqwen.install-tree` label, entrypoint, profile and engine
commit; it never builds.

Each member receives `FABRIC_HCA=${fabricHca}` and `FABRIC_SIBLINGS=0`. As with
the SparkGLM recipe, LLooM requires an explicit per-node `fabricHca` (a
comma-separated list of exact local RDMA device names) and `fabricInterface` on
every participating `cluster.nodes` entry; it never guesses an HCA from the NIC
name, because PCI naming and cabling differ by host. Missing or malformed
settings stop recipe materialization with the node and field named in the error.
The image's `serve.py` fixes the API port: rank 0 serves `127.0.0.1:8893` on the
leader (rank 1 binds `127.0.0.1:8894` on the worker), the same ports as the
SparkGLM lane, so the two lanes cannot share a pair. Tools, reasoning, image and
short-video input are qualified by SparkQwen's releases; structured output is
implemented by the engine but untested with this model. The engine is
**AGPL-3.0-only** and the checkpoint is under the NVIDIA Open Model License; see
the [backend README](../backends/atlas-sparkqwen/README.md#credits-and-licenses).
