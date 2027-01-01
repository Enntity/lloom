# Third-Party Notices

LLooM is licensed under MIT. The following files include or describe material derived from third-party projects and remain subject to their upstream licenses.

## MTPLX

The files under `patches/` contain patch fragments and an application helper for MTPLX:

- Project: MTPLX
- Copyright: 2026 Youssof Altoukhi
- Source: <https://github.com/youssofal/MTPLX>
- License: Apache License 2.0; see [`LICENSES/Apache-2.0.txt`](LICENSES/Apache-2.0.txt)

LLooM's changes provide a long-context MLX/Metal watchdog workaround. The patches are not an official MTPLX release and do not imply endorsement by the MTPLX maintainers.

Preferred upstream attribution:

> Powered by MTPLX by Youssof Altoukhi — <https://github.com/youssofal/MTPLX>

MTPLX's upstream NOTICE also identifies Apache-2.0 material from `vllm-metal` and `dflash-mlx`. Consult the upstream repository for the complete dependency and model-license notices that apply to an installed MTPLX distribution.

## MiaAI Lab DeepSeek V4 Flash DSpark Hotfixes

The files under `backends/dspark-vllm/packs/miaai-ds4fv-dfa4a92/patches/`, `backends/dspark-vllm/packs/miaai-ds4fv-7440c53/patches/`, `backends/dspark-vllm/packs/miaai-ds4fv-9414dd58-sp/patches/`, `backends/dspark-vllm/packs/miaai-ds4fv-9414dd58/patches/`, `backends/dspark-vllm/packs/miaai-ds4fv-f5665e8/patches/`, and `backends/dspark-vllm/packs/miaai-dsv4flash-d1b76251-defaults/patches/` are vendored from MiaAI Lab's two-DGX-Spark DeepSeek V4 Flash recipe. The adjacent LLooM manifests and pack runner provide provenance, compatibility, enablement policy, and integrity checks. The `miaai-dsv4flash-d1b76251` and earlier `miaai-dsv4flash-909776b5` packs remain packaged for recipe rollback:

- Project: DeepSeek-v4-Flash-DSpark-2x-DGX-Spark
- Source: <https://github.com/MiaAI-Lab/DeepSeek-v4-Flash-DSpark-2x-DGX-Spark>
- Current Vision revision: `dfa4a92fcf10f19349fb65a608e476db5c0369d1`
- Archived Vision revision: `7440c53c1f0352886e47b1909051784879fa0a24`
- Archived Vision revision: `9414dd58b0b34548032dfd30f5aa13c37f6b93b8`
- Archived Vision revision: `f5665e8bcde8304654c77a7d58069fdd677198f9`
- Current text-lane revision: `d1b76251535daef578d8751b04b39c29ad7ecdf9`
- Archived revision: `909776b5f43154e373efe1ba6cd8d61a1d17515d`
- License: [MIT, Copyright (c) 2026 Tony Deangelo](LICENSES/Tony-Deangelo-MIT.txt)

Some patch payloads modify or reproduce small portions of vLLM and retain their Apache-2.0 lineage; see [`LICENSES/Apache-2.0.txt`](LICENSES/Apache-2.0.txt). The stock vLLM source fixtures under the Vision packs' `scripts/fixtures/` directories also retain their Apache-2.0 headers and license. LLooM adapts the launch integration and testability without representing these hotfixes as an official vLLM release.

## MiaAI Lab GLM-5.3 Flash EXL3 Runtime Overlays

The chat template and fail-closed runtime patchers under `backends/glm53-exl3/`
are vendored from MiaAI Lab's two-DGX-Spark GLM-5.3 Flash EXL3 recipe. LLooM
adds an immutable container/model pin, declarative distributed lifecycle, and a
sidecar-coexistence memory profile:

- Project: GLM-5.3-Flash-EXL3-2x-DGX-Sparks
- Source: <https://github.com/MiaAI-Lab/GLM-5.3-Flash-EXL3-2x-DGX-Sparks>
- Revisions: `0e2e78f3de83624e6733b918724da27fc9040156` (vendored overlays) and
  `eb0469fbb2b49fd7c025f594a3339a121e58f7a9` (built by
  `build-mia-image.sh` and reapplied by `entrypoint.sh`)
- License: [MIT, Copyright (c) 2026 Mia's AI Lab](LICENSES/MiaAI-Lab-MIT.txt) at both revisions

MiaAI relicensed this recipe to AGPL-3.0 for contributions from 2026-09-07
(upstream `LICENSE` changed in `47e5bb4`); only material from the MIT
revisions above may be vendored into LLooM, and no later revision may be
copied into this MIT repository.

The XGrammar patcher source-exactly backports portions of vLLM PRs 52805 and
53046 and retains their Apache-2.0 lineage; see
[`LICENSES/Apache-2.0.txt`](LICENSES/Apache-2.0.txt). The model checkpoints and
DFlash2 drafter remain subject to their own upstream licenses.

## MiaAI Lab Qwen3.8 Flash Next SM121 Kernels

The QSA fallback, NVFP4 KV-cache implementation, and source patcher under
`backends/qwen38-sglang/` are vendored from MiaAI Lab's two-DGX-Spark
Qwen3.8 Flash Next recipe. LLooM adds a managed-container installer,
immutable image/model pins, distributed lifecycle configuration, and a
sidecar-oriented memory profile:

- Project: Qwen3.8-Flash-Next-Dual-DGX-Sparks
- Source: <https://github.com/MiaAI-Lab/Qwen3.8-Flash-Next-Dual-DGX-Sparks>
- Vendored revision: `0f950012c8d8323acac9a08846a32ef7953f5f62`
- Earlier recipe revision: `f87d586e269df171089a879ee33a5356c0570e70`
- License: [MIT, Copyright (c) 2026 Mia's AI Lab](LICENSES/MiaAI-Lab-MIT.txt) at both revisions

The vendored files retain their upstream technical commentary. The adjacent
[notice](backends/qwen38-sglang/NOTICE.md) records exact source hashes. These patches are an SM121 community
compatibility path, not an official SGLang or Qwen release.

The separate `apply_disconnect_lifecycle_fix.py` backport comes from
[hellojiaru/qwen38-flash-next-dual-gb10 v0.1.2-canary](https://github.com/hellojiaru/qwen38-flash-next-dual-gb10/blob/v0.1.2-canary/patches/apply_disconnect_lifecycle_fix.py)
under [Apache-2.0](LICENSES/Apache-2.0.txt).

## ResembleAI Chatterbox

The optional Chatterbox backend installs and interoperates with ResembleAI's `chatterbox-tts` package; LLooM does not vendor that package or its model weights:

- Project: Chatterbox
- Source: <https://github.com/resemble-ai/chatterbox>
- Copyright: 2025 Resemble AI
- License: MIT

LLooM's server adapter preserves Chatterbox's built-in Perth watermarking. Model downloads and their applicable terms remain the responsibility of the installer.

## Qwen Fixed Chat Templates

`assets/chat-templates/qwen-fixed-v21.3.jinja` is copied from Froggeric's Qwen Fixed Chat Templates:

- Project: Qwen Fixed Chat Templates
- Source: <https://huggingface.co/froggeric/Qwen-Fixed-Chat-Templates>
- Revision: `23a40b0bd4d197c31d39e3c442fd2cd6100b3971`
- License: Apache License 2.0; see [`LICENSES/Apache-2.0.txt`](LICENSES/Apache-2.0.txt)

## NVIDIA Qwen3.8 Flash Next vLLM TP2 overlays

The `backends/qwen38-vllm/nvidia-*` bundles retain Apache-2.0 vLLM source
and Tony DeAngelo / Tech2Wild (written by Kai) loader, PLE and QSA fixes:

- [Tony / Tech2Wild ecab8552](https://github.com/tonyd2wild/Qwen3.8-Flash-Next-NVFP4-DGX-Spark/tree/ecab8552325655f765173adf66c9981e28197d61)
- vLLM revisions `8a728663c1c3eeace834a95f5654fa653cc1998c` and
  `e962733e08d10f7ca65dac4df99e116460b8b174`
- Apache-2.0 licenses, exact payload hashes and detailed contributor credits
  are retained in each bundle's `LICENSE`, `NOTICE.md` and `manifest.json`.

The v6 launcher follows the execution configuration documented by
[Sufyan / sfxnz fe8c291d](https://github.com/sfxnz/Qwen3.8-Flash-Next-NVFP4-vLLM-2x-DGX-Spark/tree/fe8c291de4efba34d5dcedbc8e19ebcf66bc1bc2).
LLooM's launcher and guarded installer are MIT. Recipe v7's hybrid prefix-cache
pack contains Apache-2.0 substitutions derived from
[blazux bd60fcb1](https://github.com/blazux/qwen3.8-Flash-DGX/tree/bd60fcb1b492ca920f74df7462f05da7b6d98f73),
credited in its adjacent notice and qualified in the September 9 evidence.
MiaAI and sparkDash comparison
protocols are credited in the benchmark documentation; their serving code is
not included in these NVIDIA bundles. (sparkDash is MIT, and MiaAI's recipes
were MIT when this lane was written; MiaAI's GLM-5.3 Flash EXL3 recipe is
AGPL-3.0 for contributions from 2026-09-07.) Model weights are downloaded
separately under their publisher's terms.

## ComfyUI media backend

The optional backend in `backends/comfyui-media` downloads and builds
[ComfyUI](https://github.com/Comfy-Org/ComfyUI) at
`5ba116a40f1944f64e2e4a8ace826656e6293bf4`. ComfyUI retains its
[upstream license](https://github.com/Comfy-Org/ComfyUI/blob/5ba116a40f1944f64e2e4a8ace826656e6293bf4/LICENSE)
and notices in the built image. ComfyUI source, third-party Python dependencies,
and model weights are not included in the LLooM npm package. The fixed workflow
builders use ComfyUI's native node contracts and public workflow examples.

The bundled `backends/comfyui-media/build/runtime_qwen21-nvfp4-conditioning.patch`
is from [BennyDaBall/Qwen-Image-2.1-NVFP4](https://huggingface.co/BennyDaBall/Qwen-Image-2.1-NVFP4)
at revision `1a38d44a3a2f35cb0b543a25b04da0a963e7b5e6`. This modification of
ComfyUI remains under GPL-3.0; see [LICENSES/GPL-3.0.txt](LICENSES/GPL-3.0.txt)
and the adjacent `.NOTICE` for its exact hash and conditioning behavior. It is
applied to the separately built ComfyUI source and is not an upstream release.

Each media recipe identifies its model and download sources. Their model-weight
licenses are separate from LLooM's MIT license; no blanket commercial-use grant
is made. See [ComfyUI media recipes](docs/comfyui-media.md) for installation and
source details.

## Lightricks native LTX A2V pipeline

`backends/ltx-pipelines/a2v.py` is adapted from Lightricks LTX-2
`packages/ltx-pipelines/src/ltx_pipelines/a2vid_two_stage.py` at revision
`9ec55f9f22798a3198d9c923856824821bc3317e`. LLooM adds selection of the
native Euler ancestral sampler in both stages. This adapted source retains
the upstream LTX Community License; see the adjacent `UPSTREAM-LICENSE`
and `LICENSE-2_x`. It is not relicensed under LLooM's MIT license.

Source: <https://github.com/Lightricks/LTX-2/tree/9ec55f9f22798a3198d9c923856824821bc3317e>

## Atlas SparkGLM engine image (not included)

The optional Atlas SparkGLM lane in `backends/atlas-sparkglm` and
`recipes/linux-nvidia-dgx-spark-2x-glm53-atlas.json` (and its four-Spark TP-4
lane, `recipes/linux-nvidia-dgx-spark-4x-glm53-atlas-tp4.json`, whose image
pins in `pins-tp4.json` are drafts until a TP-4 release) pulls or builds the
container image `ghcr.io/enntity/atlas-sparkglm` from
[Enntity/sparkglm](https://github.com/Enntity/sparkglm) at
`c28da418444e954323ee885ffc3954965794a679`. LLooM starts that image as a
separate program; no engine source or binary is included in the LLooM npm
package, and LLooM's files for the lane remain MIT.

- Engine: [Atlas](https://github.com/Atlas-Inf/atlas) (Atlas-Inf) with
  SparkGLM's GLM-5.3 Flash work on the
  [Enntity/atlas](https://github.com/Enntity/atlas) fork, at
  [`b3b016ab7e91b73bea220b7280c9e9aa1a2cfb13`](https://github.com/Enntity/atlas/tree/b3b016ab7e91b73bea220b7280c9e9aa1a2cfb13)
  (recorded in the image's `/opt/atlas/source-manifest.json`)
- License: AGPL-3.0-only. The corresponding source is Enntity/sparkglm at the
  revision above plus that Enntity/atlas commit; SparkGLM's `NOTICE` and
  `docs/LICENSING.md` list what the image build fetches.
- In-image notices: FlashKDA (MoonshotAI, MIT), FlashInfer including NVIDIA's
  sparse-MLA prefill source (Apache-2.0) and CUTLASS (BSD-3-Clause) ship under
  `/opt/atlas/notices/`; the engine's license is at `/LICENSE`.
- Converter: the image still ships SparkGLM's overlay converter for the older
  NVFP4 checkpoint, whose NVFP4 quantization kernel is copied unchanged from
  [Mango-kid/atlas](https://github.com/Mango-kid/atlas) (AGPL-3.0-only). The
  LLooM recipe serves FP4-Local as published and never runs it.
- Transport tuning: the recipe's RoCE/NCCL tuning values (IB timeout/retry,
  Ring/Simple, 1-2 channels, 32 MiB buffers, DMA-BUF off) follow Atlas
  upstream's GB10 launch scripts `scripts/start-ep2.sh` and
  `scripts/start-deepseek-ep2.sh`. Only parameter values are used; no Atlas
  code is included.

The model `nvidia/GLM-5.3-Flash-FP4-Local` (NVIDIA Open Model Agreement; the
GLM-5.3-Flash base model is MIT, per SparkGLM's licensing notes) and the
DFlash2 drafter `incoai/GLM-5.3-Flash-DFlash2` (**CC BY-NC-ND 4.0,
non-commercial**) are downloaded from their publishers under their own terms.
See the [backend README](backends/atlas-sparkglm/README.md#credits-and-licenses).

## Atlas SparkQwen engine image (not included)

The optional Atlas SparkQwen lane in `backends/atlas-sparkqwen` and
`recipes/linux-nvidia-dgx-spark-2x-qwen38-flash-next-atlas.json` pulls the
container image `ghcr.io/enntity/atlas-sparkqwen` built from
[Enntity/sparkqwen](https://github.com/Enntity/sparkqwen) at
`85325e5104b2a6864e0cf31ec470a8c3327d4de4` (install tree `656234c336af`).
LLooM starts that image as a separate program; no engine source or binary is
included in the LLooM npm package, and LLooM's files for the lane remain MIT.

- Engine: [Atlas](https://github.com/Atlas-Inf/atlas) (Atlas-Inf) with
  SparkGLM's upstream series and SparkQwen's Qwen3.8-Flash-Next work on the
  [Enntity/atlas](https://github.com/Enntity/atlas) fork, at
  [`1c43247d93ca050f02cb67b0603e88edfe3d92a5`](https://github.com/Enntity/atlas/tree/1c43247d93ca050f02cb67b0603e88edfe3d92a5)
  (recorded in the image's `/opt/atlas/source-manifest.json`)
- License: AGPL-3.0-only. The corresponding source is Enntity/sparkqwen at the
  revision above plus that Enntity/atlas commit; SparkQwen's `NOTICE` and
  `docs/LICENSING.md` list what the image build fetches. The image ships
  CUTLASS's license and the Rust crate notices under `/opt/atlas/notices/`;
  the engine's license is at `/LICENSE`.

The model `nvidia/Qwen3.8-Flash-Next-NVFP4` (NVIDIA Open Model License per its
model card) is downloaded from its publisher under its own terms. See the
[backend README](backends/atlas-sparkqwen/README.md#credits-and-licenses).

## Accord

`vendor/accord` is an unmodified, qualified snapshot of the standalone Enntity Accord package (MIT). `vendor/accord-lock.json` records the package and file hashes. Its embedded Messenger and telemetry modules retain their source and license notices. Update with `scripts/vendor-accord.py`; do not patch the snapshot.
