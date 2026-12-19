import { prepareImageRequest } from './image-request.mjs';
import { createAccordProvider } from './accord-provider.mjs';
import { runtimeCapabilityModels } from './runtime-capabilities.mjs';
import runtimeCapabilities from './runtime-capabilities.json' with { type: 'json' };
import { executeWebFunction, webFunctionStatus } from './web-functions.mjs';
import { createPerformanceSampler } from './performance-sampler.mjs';
import { prepareVideoRequest, videoCatalog } from './video-contracts.mjs';
import { generateProviderVideo } from './video-providers.mjs';
import { generateProviderAudio, generateProviderSpeech, transcribeProviderAudio } from './audio-providers.mjs';
import http from 'node:http';
import { readErrorDiagnostic, streamProviderError } from './protocol/upstream-error.mjs';
import { fetchWithStreamProgress } from './protocol/stream-progress.mjs';
import { applyOpenRouterProviderPolicy } from './protocol/openrouter-provider.mjs';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unwatchFile,
  watchFile,
  writeFileSync
} from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Dispatcher and fetch must come from the same undici copy: the package's
// v8 Agent speaks a dispatcher contract Node 22's internal undici v6 rejects.
import { Agent as UndiciAgent, fetch as undiciFetch } from 'undici';
import {
  backendIds,
  defaultBackendVariables,
  getBackend,
  loadBackendCatalog,
  planBackend,
  planBackendCatalog
} from './backend-catalog.mjs';
import { defaultBenchmarksRoot, loadBenchmarkEvidence, validateBenchmarkEvidence } from './benchmarks.mjs';
import {
  buildClientIntegrationManifest,
  CLIENT_INTEGRATIONS_MEDIA_TYPE,
  createClientIntegrationStatus,
  validateClientIntegrationManifest
} from './client-integrations.mjs';
import {
  applyCommunityRecommendations,
  benchmarkDocumentsFromCommunityPlan,
  createCommunityPlan,
  recipeDocumentsFromCommunityPlan,
  selectedRecipeIdFromCommunityPlan
} from './community-client.mjs';
import { defaultLloomHome, loadConfig } from './config.mjs';
import { createFleetProfileController } from './config-profiles.mjs';
import { createDoctorReport } from './doctor.mjs';
import { accordProfile, createHostTelemetry } from './accord-client.mjs';
import { MACHINE_PROFILE_MEDIA_TYPE, profileMachine, rankRecipes, validateMachineProfile } from './machine-profile.mjs';
import { applyModelImport, createModelImportPlan } from './model-intake.mjs';
import { applyOnboarding, createOnboardingPlan } from './onboarding.mjs';
import { applyRecipePack, createRecipePackPlan } from './recipe-pack.mjs';
import { buildRecipeIndexReport } from './recipe-index.mjs';
import { loadRecipes } from './recipes.mjs';
import { collectNodeInventory, createNodeInventoryCache } from './pool-inventory.mjs';
import { createPoolMembershipStore, poolMembershipOptions, poolMembershipPath } from './pool-membership-store.mjs';
import { createPoolHeartbeatLoop } from './pool-node.mjs';
import { modelRootCandidates } from './model-files.mjs';
import { createRegistry, UnknownModelError } from './registry.mjs';
import { routeProfileStatus, writeRouteMemberSuspension, writeRouteProfile } from './route-control.mjs';
import { mutateConfigSource } from './config-mutation.mjs';
import { createModelMaintenanceController } from './model-maintenance-control.mjs';
import { createAccordWorkloadReporter } from './accord-workload-report.mjs';
import { ScheduleError, schedulePaths } from './resource-spec.mjs';
import { createAccordEffects } from './accord-effects.mjs';
import { registerResources, scheduleView, effectCredential, importScheduleHistory } from './accord-resources.mjs';
import {
  acquireRateLimitSlot,
  awaitRateBudget,
  createGcra,
  createRateLimitRegistry,
  RATE_LIMIT_QUEUE_CAPACITY,
  RateQueueFullError
} from './rate-limit.mjs';
import { RuntimeManager, runtimeWatchdogConfig, normalizeRequestClass } from './runtime-manager.mjs';
import { ForegroundPriority } from './foreground-priority.mjs';
import {
  RequestScheduler,
  RequestSchedulingTimeoutError,
  computeGroupForRequest,
  resolveRequestClass
} from './request-scheduler.mjs';
import { createPreferredResidencyReconciler } from './runtime-residency.mjs';
import {
  assertStandbyConfig,
  isStandby,
  normalizeServerRole,
  standbyEndpointGate,
  standbyGatewayStatus
} from './standby.mjs';

const STANDBY_BACKEND = Symbol('lloom.standbyBackend');
import { createRuntimePreferenceController } from './runtime-preferences.mjs';
import { createDashboardInstallation } from './dashboard-installation.mjs';
import {
  applyRuntimePolicyPlan,
  createRuntimePolicyPlan,
  runtimeAdmissionBlockers,
  RuntimeAdmissionError
} from './runtime-policy.mjs';
import { applySetup, createSetupPlan } from './setup.mjs';
import { createSetupStatus } from './setup-status.mjs';
import { renderDashboardPage } from './dashboard.mjs';
import { applyBackend } from './installer.mjs';
import { normalizeSpeechRequestBody, resolveTtsDescriptor } from './tts-catalog.mjs';
import { defaultVoicesRoot, listVoiceProfiles, listVoicesDiscovery, resolveSpeechVoice } from './voice-profiles.mjs';
import {
  anthropicMessagesToOpenAI,
  encodeSseBlock,
  metricUsageFromOpenAI,
  normalizeOpenAIChatCompletionBody,
  normalizeOpenAIChatCompletionChunk,
  normalizeStructuredOutputChatCompletion,
  normalizeOpenAIChatRequestBody,
  translateReasoningEffortForBackend,
  openAIStreamChunkGeneratedChars,
  openAIStreamChunkHasContent,
  openAIToAnthropic,
  openAIToResponses,
  parseSseBlock,
  prepareStructuredOutputForBackend,
  readSseEvents,
  responsesToOpenAIChat,
  rewriteJsonModelText,
  StructuredOutputError,
  streamAnthropicFromOpenAI,
  streamResponsesFromOpenAI,
  usageFromJsonBuffer,
  usageFromJsonText
} from './protocol/index.mjs';
import {
  adminKeysConfigured,
  assertBindAllowed,
  authorizeRequest,
  corsHeaders,
  extractApiKey,
  hasValidApiKey,
  securityPublicStatus
} from './security.mjs';
import { ClusterCoordinator, currentNodeId, isFederatedGatewayBackend, runtimePlacement } from './cluster.mjs';
import { redactEgressBody, redactSecretValues, shouldRedactEgress } from './egress-redaction.mjs';
import { createDeploymentFence, DeploymentFenceError, isDeploymentFencePath } from './deployment-fence.mjs';

const JSON_TYPE = 'application/json; charset=utf-8';
const UNREDACTED_EGRESS_PATHS = new Set(['/v1/embeddings', '/v1/audio/transcriptions']);
const SSE_TYPE = 'text/event-stream; charset=utf-8';
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEPLOYMENT_CANARY_MAX_RESPONSE_BYTES = 1024 * 1024;
const DEPLOYMENT_CANARY_TIMEOUT_MS = 30_000;
// Tests may swap this per server instance via createLloomServer's
// upstreamDispatcher option; production always uses the long-running Agent.
let longRunningMediaDispatcher = new UndiciAgent({
  headersTimeout: 1800000,
  bodyTimeout: 1800000
});

function stripTrailingSlash(value) {
  return String(value ?? '').replace(/\/+$/, '');
}

function setCors(res, config = {}) {
  if (res.headersSent || res.writableEnded || res.destroyed) return;
  const headers = corsHeaders(config);
  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value);
  }
}

function canWriteHead(res) {
  return Boolean(res) && !res.headersSent && !res.writableEnded && !res.destroyed;
}

function canWriteBody(res) {
  return Boolean(res) && !res.writableEnded && !res.destroyed;
}

function sendJson(res, status, value, headers = {}, config = {}) {
  if (!canWriteHead(res)) {
    // Stream already opened (or client gone). Best-effort close without throwing.
    if (canWriteBody(res)) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    return false;
  }
  setCors(res, config);
  res.writeHead(status, {
    'content-type': JSON_TYPE,
    ...headers
  });
  res.end(`${JSON.stringify(value, null, 2)}\n`);
  return true;
}

function sendHtml(res, status, html, headers = {}, config = {}) {
  if (!canWriteHead(res)) {
    if (canWriteBody(res)) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    return false;
  }
  setCors(res, config);
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    ...headers
  });
  res.end(html);
  return true;
}

function writeSse(res, event, data, { signal } = {}) {
  throwIfClientClosed(signal, res);
  if (!canWriteBody(res)) throw new ClientClosedError();
  if (event) res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/** End an in-flight SSE/JSON response without throwing if headers already went out. */
function endResponseWithError(res, error, { stream = false, config = {}, status = 500 } = {}) {
  const message = error?.message ?? String(error);
  const code = error?.code ?? 'server_error';
  const type = error?.type ?? (status === 400 ? 'invalid_request_error' : 'server_error');
  if (!canWriteBody(res)) return false;
  try {
    if (!res.headersSent) {
      const headers = {
        ...(error?.retryAfterSeconds ? { 'retry-after': String(error.retryAfterSeconds) } : {}),
        ...(code === 'INTERACTIVE_PRIORITY' ? { 'x-lloom-error-code': code } : {})
      };
      return sendJson(res, status, errorBody(message, { type, code, model: error?.model }), headers, config);
    }
    if (stream) {
      // OpenAI-style stream error chunk, then DONE.
      res.write(
        `data: ${JSON.stringify({
          error: {
            message,
            type,
            code,
            status,
            retryAfterMs: error?.retryAfterMs ?? Number(error?.retryAfterSeconds ?? 0) * 1000
          }
        })}\n\n`
      );
      res.write('data: [DONE]\n\n');
    }
    res.end();
    return true;
  } catch {
    try {
      res.destroy(error instanceof Error ? error : undefined);
    } catch {
      // ignore
    }
    return false;
  }
}

const DEFAULT_IMAGE_TOKEN_ESTIMATE = 4096;
const LOW_DETAIL_IMAGE_TOKEN_ESTIMATE = 1024;

function estimateMediaTokens(value) {
  if (!value || typeof value !== 'object') return null;
  const type = String(value.type ?? '').toLowerCase();
  const source = value.source && typeof value.source === 'object' ? value.source : null;
  const hasMediaPayload =
    type === 'image' ||
    type === 'image_url' ||
    type === 'input_image' ||
    type === 'video' ||
    type === 'video_url' ||
    type === 'input_video' ||
    value.image_url != null ||
    value.video_url != null ||
    (source &&
      (source.type === 'base64' ||
        String(source.media_type ?? '').startsWith('image/') ||
        String(source.media_type ?? '').startsWith('video/')));
  if (!hasMediaPayload) return null;
  const detail = String(value.detail ?? value.image_url?.detail ?? value.video_url?.detail ?? '').toLowerCase();
  return detail === 'low' ? LOW_DETAIL_IMAGE_TOKEN_ESTIMATE : DEFAULT_IMAGE_TOKEN_ESTIMATE;
}

function estimateMessageTokens(value) {
  if (value == null) return 0;
  if (typeof value === 'string') {
    // Base64 is opaque media, not prompt text. Counting every encoded byte as
    // language tokens rejects normal multimodal requests before the backend's
    // vision processor can turn pixels into its much smaller token sequence.
    if (/^data:(?:image|video)\/[a-z0-9.+-]+;base64,/i.test(value)) return DEFAULT_IMAGE_TOKEN_ESTIMATE;
    return Math.ceil(value.length / 3.5);
  }
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + estimateMessageTokens(item), 0);
  if (typeof value === 'object') {
    const mediaTokens = estimateMediaTokens(value);
    if (mediaTokens != null) return mediaTokens;
    if (typeof value.text === 'string') return estimateMessageTokens(value.text);
    if (typeof value.content === 'string' || Array.isArray(value.content)) {
      return estimateMessageTokens(value.content);
    }
    if (typeof value.input === 'string' || Array.isArray(value.input)) {
      return estimateMessageTokens(value.input);
    }
    return Math.ceil(JSON.stringify(value).length / 3.5);
  }
  return Math.ceil(String(value).length / 3.5);
}

export function estimateRequestPromptTokens(body = {}) {
  const parts = [body.messages, body.input, body.instructions, body.system, body.prompt];
  return parts.reduce((sum, part) => sum + estimateMessageTokens(part), 0);
}

class PromptTooLargeError extends Error {
  constructor(message, { estimatedTokens, limit, modelId } = {}) {
    super(message);
    this.name = 'PromptTooLargeError';
    this.statusCode = 400;
    this.code = 'prompt_too_large';
    this.type = 'invalid_request_error';
    this.estimatedTokens = estimatedTokens;
    this.limit = limit;
    this.model = modelId;
  }
}

function assertPromptWithinBudget(resolved, body, { logger } = {}) {
  const model = resolved?.model ?? {};
  const hardLimit =
    numberOrNull(model.maxPromptTokens) ?? numberOrNull(model.safeContextWindow) ?? numberOrNull(model.contextWindow);
  if (!hardLimit || hardLimit <= 0) return null;
  const estimated = estimateRequestPromptTokens(body);
  // Soft warn at 80%; hard reject at 98% of configured budget (token estimate is approximate).
  if (estimated >= hardLimit * 0.8) {
    logger?.warn?.(
      `prompt size estimate ${estimated} tokens approaching limit ${hardLimit} for ${resolved.requestedId}`
    );
  }
  if (estimated > hardLimit * 0.98) {
    throw new PromptTooLargeError(
      `estimated prompt size ${estimated} tokens exceeds model budget ${hardLimit} for ${resolved.requestedId}. ` +
        `Reduce context or raise model.maxPromptTokens / contextWindow after ensuring backend memory headroom ` +
        `(Apple Silicon MTPLX: prefer --paged-kv-quantization q8 and max-active-requests 1).`,
      {
        estimatedTokens: estimated,
        limit: hardLimit,
        modelId: resolved.requestedId
      }
    );
  }
  return { estimated, limit: hardLimit };
}

function numberOrNull(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function errorBody(message, { type = 'invalid_request_error', code = 'error', model, details } = {}) {
  return {
    error: {
      message,
      type,
      code,
      model,
      ...(details === undefined ? {} : { details })
    }
  };
}

class ClientClosedError extends Error {
  constructor(message = 'client closed before upstream response completed') {
    super(message);
    this.name = 'ClientClosedError';
    this.statusCode = 499;
    this.code = 'client_closed';
  }
}

class RuntimeStartingError extends Error {
  constructor(runtimeId, retryAfterSeconds = 15) {
    super(`runtime ${runtimeId} is starting; retry after ${retryAfterSeconds} seconds`);
    this.name = 'RuntimeStartingError';
    this.statusCode = 429;
    this.code = 'RUNTIME_STARTING';
    this.type = 'runtime_admission_error';
    this.retryAfterSeconds = retryAfterSeconds;
    this.runtimeId = runtimeId;
  }
}

class RuntimeUnavailableError extends Error {
  constructor(runtimeId, reason = 'not ready') {
    super(`runtime ${runtimeId} cannot currently serve requests: ${reason}`);
    this.name = 'RuntimeUnavailableError';
    this.statusCode = 503;
    this.code = 'RUNTIME_UNAVAILABLE';
    this.type = 'runtime_admission_error';
    this.runtimeId = runtimeId;
  }
}

class ModelTargetBackoffError extends Error {
  constructor(resolved, state) {
    const retryAfterSeconds = Math.max(1, Math.ceil((state.until - Date.now()) / 1000));
    super(`model target ${resolved.resolvedId} is temporarily unavailable; retry after ${retryAfterSeconds} seconds`);
    this.name = 'ModelTargetBackoffError';
    this.statusCode = state.statusCode === 429 ? 429 : 503;
    this.code = 'MODEL_TARGET_BACKOFF';
    this.type = 'runtime_admission_error';
    this.model = resolved.requestedId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

class ModelTargetConfigurationError extends Error {
  constructor(resolved, envName) {
    super(`model target ${resolved.resolvedId} is unavailable because ${envName} is not configured`);
    this.name = 'ModelTargetConfigurationError';
    this.statusCode = 503;
    this.code = 'MODEL_TARGET_NOT_CONFIGURED';
    this.type = 'runtime_admission_error';
    this.model = resolved.requestedId;
  }
}

class ModelRateLimitError extends Error {
  constructor(modelId, retryAfterSeconds, { queueFull = false } = {}) {
    super(
      queueFull
        ? `rate limit queue for model ${modelId} is full; retry after ${retryAfterSeconds} seconds`
        : `rate limit for model ${modelId} exceeded; retry after ${retryAfterSeconds} seconds`
    );
    this.name = 'ModelRateLimitError';
    this.statusCode = 429;
    this.code = queueFull ? 'MODEL_RATE_LIMIT_QUEUE_FULL' : 'MODEL_RATE_LIMITED';
    this.type = 'rate_limit_error';
    this.model = modelId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function isClientClosedError(error) {
  return error instanceof ClientClosedError || error?.name === 'ClientClosedError' || error?.code === 'client_closed';
}

const QUEUE_BACKPRESSURE_CODES = new Set([
  'RUNTIME_QUEUE_TIMEOUT',
  'RUNTIME_QUEUE_FULL',
  'INTERACTIVE_PRIORITY',
  'MODEL_RATE_LIMITED',
  'MODEL_RATE_LIMIT_QUEUE_FULL',
  'REQUEST_QUEUE_FULL',
  'REQUEST_SCHEDULING_TIMEOUT',
  'REQUEST_SCHEDULER_CLOSED'
]);
const STARTUP_WAIT_CODES = new Set([
  'REQUEST_ADMISSION_DEFERRED',
  'RUNTIME_ADMISSION_BUSY',
  'RUNTIME_ADMISSION_PREEMPTED'
]);

/** Queue saturation (local, or relayed by a federated node) is load, not target failure. */
function isQueueBackpressureError(error) {
  return QUEUE_BACKPRESSURE_CODES.has(error?.code) || QUEUE_BACKPRESSURE_CODES.has(error?.upstreamCode);
}

function clientClosedStatus(error) {
  return isClientClosedError(error) ? 499 : 0;
}

const MODEL_FAILOVER_STATUS_CODES = new Set([402, 408, 425, 429, 500, 502, 503, 504]);
function errorStatusCode(error) {
  const status = Number(error?.statusCode);
  return Number.isInteger(status) && status >= 400 && status <= 599 ? status : 0;
}

export function shouldFailoverModelRequest(error, res = null) {
  if (
    [
      'INTERACTIVE_PRIORITY',
      'MODEL_RATE_LIMITED',
      'MODEL_RATE_LIMIT_QUEUE_FULL',
      'REQUEST_QUEUE_FULL',
      'REQUEST_SCHEDULING_TIMEOUT',
      'REQUEST_SCHEDULER_CLOSED'
    ].some((code) => code === error?.code || code === error?.upstreamCode)
  )
    return false;
  if (res?.headersSent || res?.writableEnded || res?.destroyed) return false;
  if (isClientClosedError(error) || error instanceof PromptTooLargeError || error instanceof StructuredOutputError) {
    return false;
  }
  const status = errorStatusCode(error);
  // A peer gateway that no longer serves the model says so by name; another
  // target may still hold it.
  if (status === 404 && error?.upstreamCode === 'unknown_model') return true;
  if (status) return MODEL_FAILOVER_STATUS_CODES.has(status);
  if (error instanceof RuntimeAdmissionError) return true;
  const name = String(error?.name ?? '');
  const code = String(error?.code ?? '');
  const message = String(error?.message ?? error ?? '');
  return (
    ['AbortError', 'TimeoutError', 'TypeError'].includes(name) ||
    ['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT'].includes(code) ||
    /fetch failed|socket|connection|timed out|runtime .* (failed|exited|healthy|start)|did not become healthy/i.test(
      message
    )
  );
}

async function upstreamStatusError(upstream) {
  const text = await readErrorDiagnostic(upstream);
  let message = text;
  let upstreamCode =
    upstream.headers.get('x-lloom-error-code') === 'INTERACTIVE_PRIORITY' ? 'INTERACTIVE_PRIORITY' : null;
  try {
    const parsed = JSON.parse(text)?.error;
    message = parsed?.message ?? text;
    upstreamCode = typeof parsed?.code === 'string' ? parsed.code : upstreamCode;
  } catch {
    // Keep the raw upstream response as the diagnostic message.
  }
  const retryAfter = upstream.headers.get('retry-after');
  let retryAfterSeconds = null;
  if (retryAfter && /^\d+(?:\.\d+)?$/.test(retryAfter.trim())) {
    retryAfterSeconds = Math.max(1, Math.ceil(Number(retryAfter)));
  } else if (retryAfter) {
    const retryAt = Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) retryAfterSeconds = Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
  }
  return Object.assign(new Error(message || `upstream status ${upstream.status}`), {
    // Relay queue saturation by its own code so every federated hop sees backpressure.
    code: QUEUE_BACKPRESSURE_CODES.has(upstreamCode) ? upstreamCode : 'upstream_error',
    statusCode: upstream.status,
    upstreamGenerationId: upstream.headers.get('x-generation-id'),
    upstreamHeadersReceived: true,
    ...(upstreamCode == null ? {} : { upstreamCode }),
    ...(retryAfterSeconds == null ? {} : { retryAfterSeconds })
  });
}

function createClientCloseTracker(req, res) {
  const controller = new AbortController();
  let closed = false;
  const markClosed = () => {
    if (closed || res.writableEnded) return;
    closed = true;
    controller.abort(new ClientClosedError());
  };
  req.on('aborted', markClosed);
  res.on('close', markClosed);
  if (req.aborted || (res.destroyed && !res.writableEnded)) markClosed();
  return {
    signal: req.foregroundPrioritySignal
      ? AbortSignal.any([controller.signal, req.foregroundPrioritySignal])
      : controller.signal,
    get closed() {
      return closed;
    },
    dispose() {
      req.off('aborted', markClosed);
      res.off('close', markClosed);
    }
  };
}

function upstreamSignal(parentSignal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return parentSignal ? AbortSignal.any([parentSignal, timeout]) : timeout;
}

async function waitForRequest(operation, signal) {
  if (!signal) return operation;
  signal.throwIfAborted();
  let onAbort;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        onAbort = () => reject(signal.reason);
        signal.addEventListener('abort', onAbort, { once: true });
      })
    ]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

async function readDeploymentCanaryBody(response, { signal, maxBytes = DEPLOYMENT_CANARY_MAX_RESPONSE_BYTES } = {}) {
  const declaredLength = Number(response.headers?.get?.('content-length') ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new DeploymentFenceError('deployment canary response exceeds the size limit', {
      code: 'deployment_fence_canary_response_too_large',
      statusCode: 502,
      retryAfterSeconds: 0,
      details: { maxBytes }
    });
  }
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await waitForRequest(reader.read(), signal);
      if (done) break;
      const chunk = Buffer.from(value ?? '');
      bytes += chunk.length;
      if (bytes > maxBytes) {
        await reader.cancel('deployment_canary_response_too_large').catch(() => {});
        throw new DeploymentFenceError('deployment canary response exceeds the size limit', {
          code: 'deployment_fence_canary_response_too_large',
          statusCode: 502,
          retryAfterSeconds: 0,
          details: { maxBytes }
        });
      }
      chunks.push(chunk);
    }
  } catch (error) {
    await reader.cancel('deployment_canary_read_failed').catch(() => {});
    throw error;
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks);
}

function parseDeploymentCanaryCompletion(responseBody) {
  let payload;
  try {
    payload = JSON.parse(responseBody.toString('utf8'));
  } catch {
    throw new DeploymentFenceError('deployment canary returned invalid JSON', {
      code: 'deployment_fence_canary_invalid_response',
      statusCode: 502,
      retryAfterSeconds: 0
    });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || payload.error) {
    throw new DeploymentFenceError('deployment canary did not return a completion', {
      code: 'deployment_fence_canary_invalid_response',
      statusCode: 502,
      retryAfterSeconds: 0
    });
  }
  const completed = Array.isArray(payload.choices)
    ? payload.choices.some((choice) => {
        const message = choice?.message;
        // The deployment probe sends a deterministic text prompt. Require a
        // completed assistant text choice so a successful HTTP status, an
        // unfinished/tool-only response, or an error-shaped JSON body cannot
        // be mistaken for evidence that the loaded model served inference.
        return (
          message?.role === 'assistant' &&
          typeof message.content === 'string' &&
          message.content.trim().length > 0 &&
          choice?.finish_reason === 'stop'
        );
      })
    : false;
  if (!completed) {
    throw new DeploymentFenceError('deployment canary did not return a completed chat choice', {
      code: 'deployment_fence_canary_invalid_response',
      statusCode: 502,
      retryAfterSeconds: 0
    });
  }
  return payload;
}

function isLoopbackBackend(backend) {
  try {
    const parsed = new URL(String(backend?.baseUrl ?? ''));
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      new Set(['127.0.0.1', '::1', 'localhost']).has(parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase())
    );
  } catch {
    return false;
  }
}

function deploymentPreservationSnapshot(runtimeStatus, effectiveConfigSha256) {
  const runtimes = Object.fromEntries(
    Object.entries(runtimeStatus?.runtimes ?? {}).map(([runtimeId, runtime]) => {
      const contract = Object.fromEntries(
        [
          'enabled',
          'requiredNodes',
          'keepWarm',
          'memoryGb',
          'maxConcurrency',
          'maxQueuedRequests',
          'interactiveReservedSlots',
          'interactiveReservedQueueSlots',
          'queueTimeoutMs',
          'command',
          'args',
          'effectiveArgs',
          'cwd',
          'port',
          'healthUrl',
          'healthModel',
          'healthTimeoutMs',
          'startupTimeoutMs',
          'watchdog',
          'sessionCache',
          'adapter',
          'management',
          'containerName',
          'recipe',
          'bootstrap',
          'cachePersistence',
          'node',
          'placement',
          'authority'
        ]
          .filter((field) => Object.hasOwn(runtime ?? {}, field))
          .map((field) => [field, runtime[field]])
      );
      if (contract.watchdog && typeof contract.watchdog === 'object') {
        const stableWatchdogFields = [
          'enabled',
          'action',
          'restartWithActiveRequests',
          'firstContentTimeoutMs',
          'idleContentTimeoutMs',
          'failureThreshold',
          'failureWindowMs',
          'minNoProgressMs',
          'cooldownMs',
          'drainTimeoutMs',
          'failureStatuses'
        ];
        contract.watchdog = Object.fromEntries(
          stableWatchdogFields
            .filter((field) => Object.hasOwn(contract.watchdog, field))
            .map((field) => [field, contract.watchdog[field]])
        );
      }
      const observed = {
        status: runtime?.status ?? null,
        healthy: runtime?.healthy === true,
        servingHealthy: runtime?.servingHealthy ?? null,
        controlHealthy: runtime?.controlHealthy ?? null,
        availabilityState: runtime?.availabilityState ?? null,
        pid: Number.isInteger(runtime?.pid) ? runtime.pid : null,
        containerId: runtime?.container?.id ?? runtime?.container?.containerId ?? null,
        containerRunning: typeof runtime?.container?.running === 'boolean' ? runtime.container.running : null
      };
      const members = Array.isArray(runtime?.members)
        ? runtime.members.map((member) => {
            const memberObserved = runtimeStatus?.runtimes?.[member.runtime] ?? {};
            return {
              node: member.node ?? null,
              runtime: member.runtime ?? null,
              role: member.role ?? null,
              order: member.order ?? null,
              status: member.status ?? null,
              healthy: member.healthy === true,
              servingHealthy: member.servingHealthy ?? null,
              controlHealthy: member.controlHealthy ?? null,
              pid: Number.isInteger(memberObserved.pid) ? memberObserved.pid : null,
              containerId: memberObserved.container?.id ?? memberObserved.container?.containerId ?? null
            };
          })
        : undefined;
      return [runtimeId, { contract, observed, ...(members ? { members } : {}) }];
    })
  );
  return {
    schemaVersion: 1,
    effectiveConfigSha256: effectiveConfigSha256 ?? null,
    runtimes
  };
}

function normalizeAbortError(error, signal, timeoutMs) {
  if (!signal?.aborted) return error;
  if (signal.reason?.code === 'INTERACTIVE_PRIORITY') return signal.reason;
  if (isClientClosedError(signal.reason)) return signal.reason;
  if (signal.reason?.name === 'TimeoutError') {
    return new Error(`upstream request timed out after ${timeoutMs}ms`);
  }
  return error;
}

function throwIfClientClosed(signal, res) {
  if (signal?.aborted && signal.reason?.code === 'INTERACTIVE_PRIORITY') throw signal.reason;
  if (signal?.aborted && isClientClosedError(signal.reason)) throw signal.reason;
  if (res?.destroyed && !res.writableEnded) throw new ClientClosedError();
}

async function readBody(req, { limitBytes = 64 * 1024 * 1024 } = {}) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    req.foregroundPrioritySignal?.throwIfAborted();
    total += chunk.length;
    if (total > limitBytes) throw new Error(`request body exceeds ${limitBytes} bytes`);
    chunks.push(chunk);
  }
  req.foregroundPrioritySignal?.throwIfAborted();
  return Buffer.concat(chunks).toString('utf8');
}

async function readBodyBuffer(req, { limitBytes = 512 * 1024 * 1024 } = {}) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    req.foregroundPrioritySignal?.throwIfAborted();
    total += chunk.length;
    if (total > limitBytes) throw new Error(`request body exceeds ${limitBytes} bytes`);
    chunks.push(chunk);
  }
  req.foregroundPrioritySignal?.throwIfAborted();
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

const POOL_BODY_LIMIT_BYTES = 1024 * 1024;
const POOL_BODY_DRAIN_BYTES = 16 * 1024 * 1024;
// Per client: ten enrollment attempts at once, then one every six seconds.
const POOL_ENROLL_RATE = { rateMs: 6000, burst: 9 };
// Heartbeats arrive every ~10 s per node; several nodes may share an address.
const POOL_HEARTBEAT_RATE = { rateMs: 500, burst: 59 };
const POOL_RATE_CLIENTS_MAX = 4096;
const POOL_NODE_SECRET_SHAPE = /^lps_[A-Za-z0-9_-]{43}$/;

function poolRequestError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

// Pool node routes accept bodies from not-yet-authenticated callers: bound
// them and report malformed input as a client error. An oversized body is
// drained (up to a hard cap) so the client reads the 413 instead of a reset.
function readPoolBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    const tooLarge = () =>
      poolRequestError(413, 'payload_too_large', `pool request body exceeds ${POOL_BODY_LIMIT_BYTES} bytes`);
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total <= POOL_BODY_LIMIT_BYTES) chunks.push(chunk);
      else if (total > POOL_BODY_DRAIN_BYTES) req.destroy();
    });
    req.once('end', () =>
      total > POOL_BODY_LIMIT_BYTES ? reject(tooLarge()) : resolve(Buffer.concat(chunks).toString('utf8'))
    );
    req.once('close', () => reject(tooLarge()));
    req.once('error', reject);
  });
}

async function readPoolJson(req) {
  const raw = await readPoolBody(req);
  let value;
  try {
    value = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    value = null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw poolRequestError(400, 'invalid_request', 'pool request body must be a JSON object');
  }
  return value;
}

function upstreamUrl(backend, path) {
  // An absolute URL is already resolved against the backend; joining it to the
  // baseUrl would corrupt it. Callers use this for routes a backend serves
  // outside its advertised API prefix.
  if (/^https?:\/\//i.test(path)) return path;
  const suffix = path.startsWith('/v1/') ? path.slice(3) : path;
  return `${stripTrailingSlash(backend.baseUrl)}${suffix}`;
}

// The Atlas engine mounts its OpenAI surface under `/v1` but token counting at
// the bare `/tokenize` (`serve_router.rs`: `.route("/v1/chat/completions")` next
// to `.route("/tokenize")`). An OpenAI-typed backend's baseUrl already ends in
// `/v1`, so building this URL the ordinary way would request `…/v1/tokenize` and
// get a 404 — the engine does not serve a `/v1` form of it. Resolve against the
// backend origin instead, so the request lands on `/tokenize` whatever the
// configured baseUrl path is.
function tokenizeUpstreamUrl(backend) {
  const origin = new URL(backend.baseUrl).origin;
  return `${origin}/tokenize`;
}

function backendHeaders(backend, extra = {}) {
  const apiKey = backend.apiKeyEnv ? process.env[backend.apiKeyEnv] : backend.apiKey;
  return {
    'content-type': 'application/json',
    ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
    ...extra
  };
}

function copyResponseHeaders(upstream) {
  const headers = {};
  const contentType = upstream.headers.get('content-type');
  if (contentType) headers['content-type'] = contentType;
  for (const name of [
    'x-generation-id',
    'retry-after',
    'x-lloom-error-code',
    'x-lloom-provider',
    'x-lloom-provider-job-id',
    'x-lloom-provider-origin',
    'x-lloom-audio-format',
    'x-lloom-upstream-model',
    // Raw PCM speech streaming tells clients how to interpret the bytes.
    'x-audio-sample-rate',
    'x-audio-channels',
    'x-audio-format'
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }
  return headers;
}

function contentType(req) {
  return String(req.headers['content-type'] ?? '');
}

function parseMultipartBoundary(type) {
  const match = String(type).match(/(?:^|;)\s*boundary=(?:"([^"]+)"|([^;]+))/i);
  return match?.[1] ?? match?.[2]?.trim() ?? null;
}

function multipartPartName(headers) {
  const match = String(headers).match(/content-disposition:[^\r\n]*\bname="([^"]+)"/i);
  return match?.[1] ?? null;
}

function bufferEndsWith(buffer, suffix) {
  return buffer.length >= suffix.length && buffer.subarray(buffer.length - suffix.length).equals(suffix);
}

function parseMultipartBody(buffer, boundary) {
  const delimiter = Buffer.from(`--${boundary}`);
  const separator = Buffer.from('\r\n\r\n');
  const trailingLineBreak = Buffer.from('\r\n');
  const parts = [];
  let cursor = buffer.indexOf(delimiter);

  while (cursor !== -1) {
    let partStart = cursor + delimiter.length;
    if (buffer.subarray(partStart, partStart + 2).toString('utf8') === '--') break;
    if (buffer.subarray(partStart, partStart + 2).equals(trailingLineBreak)) partStart += 2;
    const next = buffer.indexOf(delimiter, partStart);
    if (next === -1) break;
    let part = buffer.subarray(partStart, next);
    if (bufferEndsWith(part, trailingLineBreak)) part = part.subarray(0, part.length - 2);
    const headerEnd = part.indexOf(separator);
    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString('utf8');
      const content = part.subarray(headerEnd + separator.length);
      parts.push({
        headers,
        name: multipartPartName(headers),
        content
      });
    }
    cursor = next;
  }

  return parts;
}

function renderMultipartBody(parts, boundary) {
  const chunks = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\n${part.headers}\r\n\r\n`, 'utf8'));
    chunks.push(Buffer.isBuffer(part.content) ? part.content : Buffer.from(String(part.content), 'utf8'));
    chunks.push(Buffer.from('\r\n', 'utf8'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return Buffer.concat(chunks);
}

function multipartTextField(buffer, contentTypeValue, fieldName) {
  const boundary = parseMultipartBoundary(contentTypeValue);
  if (!boundary) return null;
  const part = parseMultipartBody(buffer, boundary).find((candidate) => candidate.name === fieldName);
  return part ? part.content.toString('utf8').trim() : null;
}

function multipartPartFilename(headers) {
  const match = String(headers).match(/content-disposition:[^\r\n]*\bfilename="([^"]+)"/i);
  return match?.[1] ?? null;
}

function multipartPartContentType(headers) {
  const match = String(headers).match(/(?:^|\r?\n)content-type:\s*([^\r\n;]+)/i);
  return match?.[1]?.trim() ?? '';
}

function multipartFileFields(buffer, contentTypeValue, fieldNames) {
  const boundary = parseMultipartBoundary(contentTypeValue);
  if (!boundary) return [];
  const wanted = new Set(Array.isArray(fieldNames) ? fieldNames : [fieldNames]);
  return parseMultipartBody(buffer, boundary)
    .filter((candidate) => wanted.has(candidate.name))
    .map((part) => ({
      name: part.name,
      filename: multipartPartFilename(part.headers) ?? '',
      contentType: multipartPartContentType(part.headers) || 'application/octet-stream',
      content: part.content
    }));
}

function multipartFileField(buffer, contentTypeValue, fieldName) {
  return multipartFileFields(buffer, contentTypeValue, [fieldName])[0] ?? null;
}

function decodeAudioDataInput(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  const dataUri = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
  if (dataUri) {
    return {
      mimeType: dataUri[1].trim(),
      buffer: Buffer.from(dataUri[2].replace(/\s+/g, ''), 'base64')
    };
  }
  return {
    mimeType: 'audio/wav',
    buffer: Buffer.from(trimmed, 'base64')
  };
}

function multipartWithTextField(buffer, contentTypeValue, fieldName, value) {
  const boundary = parseMultipartBoundary(contentTypeValue);
  if (!boundary) throw new Error('multipart request is missing boundary');
  const parts = parseMultipartBody(buffer, boundary);
  if (!parts.length) throw new Error('multipart request contains no parseable parts');
  const existing = parts.find((part) => part.name === fieldName);
  if (existing) {
    existing.content = Buffer.from(String(value), 'utf8');
  } else {
    parts.unshift({
      headers: `Content-Disposition: form-data; name="${fieldName}"`,
      name: fieldName,
      content: Buffer.from(String(value), 'utf8')
    });
  }
  return renderMultipartBody(parts, boundary);
}

function firstQueryParam(searchParams, names) {
  for (const name of names) {
    const value = searchParams.get(name);
    if (value != null && value !== '') return value;
  }
  return undefined;
}

function listValues(value) {
  if (value == null) return [];
  const values = Array.isArray(value) ? value : [value];
  return [
    ...new Set(
      values
        .flatMap((item) => String(item).split(','))
        .map((item) => item.trim())
        .filter(Boolean)
    )
  ];
}

function queryValues(searchParams, names) {
  return [...new Set(names.flatMap((name) => searchParams.getAll(name)).flatMap(listValues))];
}

function queryBool(searchParams, names, defaultValue = false) {
  const value = firstQueryParam(searchParams, names);
  if (value == null) return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function standbyCommunityRequested(config, searchParams) {
  if (!isStandby(config)) return false;
  if (firstQueryParam(searchParams, ['recipe', 'recipe_id', 'recipe-id'])) return false;
  if (queryBool(searchParams, ['offline'], false)) return false;
  return Boolean(config.community?.hostUrl || firstQueryParam(searchParams, ['host_url', 'host-url', 'host']));
}

function sendStandbyEndpointUnsupported(
  res,
  config,
  message = 'inference-only standby gateways do not execute this endpoint'
) {
  sendJson(
    res,
    503,
    errorBody(message, {
      type: 'service_unavailable',
      code: 'standby_endpoint_unsupported'
    }),
    { 'retry-after': '2' },
    config
  );
}

function optionalNumber(value, name) {
  if (value == null || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${name} must be a number`);
  return number;
}

function sseHeaders(extra = {}) {
  return {
    'content-type': SSE_TYPE,
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    ...extra
  };
}

function createResponseTiming(startedAt) {
  let firstContentMs = null;
  let lastContentMs = null;
  return {
    markFirstContent() {
      const elapsed = Date.now() - startedAt;
      if (firstContentMs == null) firstContentMs = elapsed;
      lastContentMs = elapsed;
      return firstContentMs;
    },
    get firstContentMs() {
      return firstContentMs;
    },
    get lastContentMs() {
      return lastContentMs;
    }
  };
}

function markFirstContent(timing) {
  return timing?.markFirstContent?.();
}

function metricOutputTokens(entry) {
  const reported = Number(entry.usage?.output_tokens);
  if (Number.isFinite(reported) && reported > 0) return reported;
  const observedChars = Number(entry.outputChars ?? 0);
  if (observedChars > 0) return Math.max(0, Math.round(observedChars / 4));
  if (entry.kind === 'embedding') return Math.max(0, Math.round(Number(entry.responseBytes ?? 0) / 4));
  return 0;
}

function metricCachedTokens(entry) {
  const raw =
    entry.usage?.cached_tokens ??
    entry.usage?.prompt_tokens_details?.cached_tokens ??
    entry.usage?.input_tokens_details?.cached_tokens ??
    entry.usage?.cache_read_input_tokens;
  if (raw == null) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function safeCallerPart(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/[^a-z0-9._+-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return text || null;
}

function requestCallerLabel(req) {
  const explicit = safeCallerPart(req.headers['x-lloom-client'] ?? req.headers['x-client-name']);
  if (explicit) return explicit;
  const userAgent = String(req.headers['user-agent'] ?? '').toLowerCase();
  const families = [
    ['codex', 'codex'],
    ['oh-my-pi', 'omp'],
    ['open-code', 'opencode'],
    ['opencode', 'opencode'],
    ['claude', 'claude'],
    ['curl/', 'curl'],
    ['undici', 'node'],
    ['python', 'python'],
    ['node', 'node'],
    ['go-http-client', 'go']
  ];
  const family = families.find(([needle]) => userAgent.includes(needle))?.[1];
  return family ?? safeCallerPart(req.headers['x-stainless-lang']);
}

function requestEnntityAttribution(req) {
  return {
    entity: safeAttributionPart(req.headers['x-enntity-entity']),
    purpose: safeAttributionPart(req.headers['x-enntity-purpose'])
  };
}

function safeAttributionPart(value) {
  const text = String(Array.isArray(value) ? value[0] : (value ?? ''))
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, 128);
  return text || null;
}

function runtimeRequesterNode(req, config) {
  const header = req.headers['x-lloom-requester-node'];
  const requester = Array.isArray(header) ? header[0] : header;
  return String(requester ?? '').trim() || currentNodeId(config);
}

// Keep disjoint generation intervals so concurrent streams share elapsed time.
function mergeGenerationIntervals(intervals) {
  const merged = [];
  for (const [start, end] of intervals.slice().sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && start <= previous[1]) previous[1] = Math.max(previous[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

// A finished interval can only overlap a stream that was still running when it
// ended, so older intervals fold into an exact scalar. The count cap bounds a
// bucket under sustained back-to-back traffic. Without both, every interval
// ever recorded stayed in memory and in the history file.
const GENERATION_INTERVAL_HORIZON_MS = 3600_000;
const MAX_GENERATION_INTERVALS = 1024;

function settleIntervals(intervals, cutoff = Infinity) {
  let settled = Math.max(0, intervals.length - MAX_GENERATION_INTERVALS);
  while (settled < intervals.length && intervals[settled][1] < cutoff) settled += 1;
  let elapsed = 0;
  for (const [start, end] of intervals.splice(0, settled)) elapsed += end - start;
  return elapsed;
}

function settleGenerationIntervals(bucket, cutoff = Infinity) {
  bucket.settledGenerationMs += settleIntervals(bucket.generationIntervals, cutoff);
  return bucket;
}

function settleRequestIntervals(bucket, cutoff = Infinity) {
  bucket.settledRequestMs += settleIntervals(bucket.requestIntervals, cutoff);
  return bucket;
}

function restoreMetricBucket(target, source, cutoff) {
  if (!source || typeof source !== 'object') return target;
  for (const key of Object.keys(target)) {
    if (key === 'id') continue;
    if (key === 'generationIntervals' || key === 'requestIntervals') {
      target[key] = mergeGenerationIntervals(
        (Array.isArray(source[key]) ? source[key] : []).filter(
          (interval) =>
            Array.isArray(interval) &&
            interval.length === 2 &&
            interval.every(Number.isFinite) &&
            interval[1] > interval[0]
        )
      );
      continue;
    }
    if (key === 'recentDecodeRates') {
      target[key] = Array.isArray(source[key]) ? source[key].slice(-10).map(Number).filter(Number.isFinite) : [];
      continue;
    }
    if (key === 'last') {
      target[key] = source[key] && typeof source[key] === 'object' ? source[key] : null;
      continue;
    }
    if (source[key] != null && Number.isFinite(Number(source[key]))) target[key] = Number(source[key]);
  }
  // Older history has only summed request/generation time; retain them as estimates.
  if (source.untrackedGenerationMs == null) target.untrackedGenerationMs = target.generationDurationMs;
  if (source.untrackedRequestMs == null && source.settledRequestMs == null && !Array.isArray(source.requestIntervals)) {
    target.untrackedRequestMs = target.durationMs;
  }
  settleGenerationIntervals(target, cutoff);
  return settleRequestIntervals(target, cutoff);
}

function restoreMetricMap(entries, cutoff) {
  return new Map(
    (Array.isArray(entries) ? entries : [])
      .filter((entry) => entry?.id)
      .map((entry) => [entry.id, restoreMetricBucket(emptyMetricBucket(entry.id), entry, cutoff)])
  );
}

function createMetricGroup(id = 'all') {
  return { totals: emptyMetricBucket(id), models: new Map(), routes: new Map(), requested: new Map() };
}

function restoreMetricGroup(source, id = 'all', cutoff) {
  return {
    totals: restoreMetricBucket(emptyMetricBucket(id), source?.totals, cutoff),
    models: restoreMetricMap(source?.models, cutoff),
    routes: restoreMetricMap(source?.routes, cutoff),
    requested: restoreMetricMap(source?.requested, cutoff)
  };
}

function mergeMetricBucket(target, source) {
  if (!source) return target;
  for (const key of [
    'requests',
    'errors',
    'streams',
    'durationMs',
    'responseBytes',
    'firstContentCount',
    'firstContentMs',
    'generationDurationMs',
    'untrackedGenerationMs',
    'settledGenerationMs',
    'untrackedRequestMs',
    'settledRequestMs',
    'decodeTokens',
    'decodeSamples',
    'estimatedDecodeSamples',
    'inputTokens',
    'cachedTokens',
    'cacheTrackedInputTokens',
    'outputTokens',
    'totalTokens'
  ]) {
    target[key] += Number(source[key] || 0);
  }
  if (source.minFirstContentMs != null) {
    target.minFirstContentMs =
      target.minFirstContentMs == null
        ? Number(source.minFirstContentMs)
        : Math.min(target.minFirstContentMs, Number(source.minFirstContentMs));
  }
  if (source.maxFirstContentMs != null) {
    target.maxFirstContentMs = Math.max(target.maxFirstContentMs ?? 0, Number(source.maxFirstContentMs));
  }
  target.generationIntervals = mergeGenerationIntervals(
    target.generationIntervals.concat(source.generationIntervals || [])
  );
  target.requestIntervals = mergeGenerationIntervals(target.requestIntervals.concat(source.requestIntervals || []));
  target.recentDecodeRates = target.recentDecodeRates.concat(source.recentDecodeRates || []).slice(-10);
  if (source.last && (!target.last || String(source.last.at || '') >= String(target.last.at || '')))
    target.last = source.last;
  return target;
}

function mergeMetricMaps(target, source) {
  for (const [id, bucket] of source.entries()) {
    if (!target.has(id)) target.set(id, emptyMetricBucket(id));
    mergeMetricBucket(target.get(id), bucket);
  }
}

function serializeMetricGroup(group) {
  return {
    totals: finalizeMetricBucket(group.totals, true),
    models: [...group.models.values()]
      .map((bucket) => finalizeMetricBucket(bucket, true))
      .sort((a, b) => a.id.localeCompare(b.id)),
    routes: [...group.routes.values()]
      .map((bucket) => finalizeMetricBucket(bucket, true))
      .sort((a, b) => a.id.localeCompare(b.id)),
    requested: [...(group.requested ?? new Map()).values()]
      .map((bucket) => finalizeMetricBucket(bucket, true))
      .sort((a, b) => a.id.localeCompare(b.id))
  };
}

export function createMetricsStore({ maxRecent = 200, initialSnapshot = null } = {}) {
  const recent = [];
  const active = new Map();
  let nextConnectionId = 1;
  // Restoring settles old intervals, which also compacts an oversized history file.
  const restoredAt = Date.now();
  const restoreCutoff = restoredAt - GENERATION_INTERVAL_HORIZON_MS;
  const today = new Date(restoredAt).toISOString().slice(0, 10);
  const totals = restoreMetricBucket(emptyMetricBucket('all'), initialSnapshot?.totals, restoreCutoff);
  const models = restoreMetricMap(initialSnapshot?.models, restoreCutoff);
  const routes = restoreMetricMap(initialSnapshot?.routes, restoreCutoff);
  // Demand per requested id (usually an alias), separate from resolved models.
  const requested = restoreMetricMap(initialSnapshot?.requested, restoreCutoff);
  const days = new Map(
    (Array.isArray(initialSnapshot?.history?.days) ? initialSnapshot.history.days : [])
      .filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry?.date || ''))
      .map((entry) => [
        entry.date,
        restoreMetricGroup(entry, entry.date, entry.date < today ? Infinity : restoreCutoff)
      ])
  );
  // Serialized days keep their identity until they change, so persistence encodes each once.
  const serializedDays = new Map();

  function bucketFor(map, key) {
    if (!map.has(key)) map.set(key, emptyMetricBucket(key));
    return map.get(key);
  }

  function apply(bucket, entry) {
    if (entry.interrupted) return;
    bucket.requests += 1;
    if (!entry.ok) bucket.errors += 1;
    if (entry.stream) bucket.streams += 1;
    bucket.durationMs += entry.durationMs;
    bucket.responseBytes += entry.responseBytes ?? 0;
    if (entry.firstContentMs != null) {
      bucket.firstContentCount += 1;
      bucket.firstContentMs += entry.firstContentMs;
      bucket.minFirstContentMs =
        bucket.minFirstContentMs == null
          ? entry.firstContentMs
          : Math.min(bucket.minFirstContentMs, entry.firstContentMs);
      bucket.maxFirstContentMs =
        bucket.maxFirstContentMs == null
          ? entry.firstContentMs
          : Math.max(bucket.maxFirstContentMs, entry.firstContentMs);
      const outputTokens = metricOutputTokens(entry);
      if (entry.stream && outputTokens > 1 && entry.lastContentMs != null) {
        const rawDecodeSpanMs = entry.lastContentMs - entry.firstContentMs;
        const decodeDurationMs = Math.max(1, rawDecodeSpanMs);
        const decodeRate = (outputTokens - 1) / (decodeDurationMs / 1000);
        bucket.decodeTokens += outputTokens - 1;
        bucket.generationDurationMs += decodeDurationMs;
        const startedAt = Date.parse(entry.at) - entry.durationMs;
        const generationStart = startedAt + entry.firstContentMs;
        bucket.generationIntervals = mergeGenerationIntervals([
          ...bucket.generationIntervals,
          [generationStart, generationStart + decodeDurationMs]
        ]);
        settleGenerationIntervals(bucket, Date.parse(entry.at) - GENERATION_INTERVAL_HORIZON_MS);
        bucket.decodeSamples += 1;
        // Skip single-packet sub-25ms SSE flushes so they do not spike the 10-request rolling average.
        if (rawDecodeSpanMs >= 25 && outputTokens >= 4) {
          bucket.recentDecodeRates.push(decodeRate);
          if (bucket.recentDecodeRates.length > 10) bucket.recentDecodeRates.shift();
        }
        if (entry.usage?.output_tokens == null) bucket.estimatedDecodeSamples += 1;
      }
    }
    const inputTokens = Number(entry.usage?.input_tokens ?? 0);
    const cachedTokens = metricCachedTokens(entry);
    bucket.inputTokens += inputTokens;
    if (cachedTokens != null && inputTokens > 0) {
      bucket.cachedTokens += Math.min(cachedTokens, inputTokens);
      bucket.cacheTrackedInputTokens += inputTokens;
    }
    const outputTokens = metricOutputTokens(entry);
    bucket.outputTokens += outputTokens;
    bucket.totalTokens += entry.usage?.total_tokens ?? inputTokens + outputTokens;
    const endedAt = Date.parse(entry.at);
    if (Number.isFinite(endedAt) && entry.durationMs > 0 && (inputTokens > 0 || outputTokens > 0)) {
      const startedAt = endedAt - entry.durationMs;
      bucket.requestIntervals = mergeGenerationIntervals([...bucket.requestIntervals, [startedAt, endedAt]]);
      settleRequestIntervals(bucket, endedAt - GENERATION_INTERVAL_HORIZON_MS);
    }
    bucket.last = {
      at: entry.at,
      status: entry.status,
      ok: entry.ok,
      durationMs: entry.durationMs,
      firstContentMs: entry.firstContentMs,
      error: entry.error
    };
  }

  return {
    begin(raw) {
      const id = `conn_${nextConnectionId++}`;
      active.set(id, {
        id,
        startedAt: new Date().toISOString(),
        route: raw.route,
        model: raw.model,
        requestedModel: raw.requestedModel,
        upstreamModel: raw.upstreamModel,
        kind: raw.kind,
        backend: raw.backend,
        runtime: raw.runtime,
        resolvedModel: raw.resolvedModel ?? raw.model,
        failoverAttempt: raw.failoverAttempt ?? null,
        failoverTargets: raw.failoverTargets ?? null,
        failoverReason: raw.failoverReason ?? null,
        failedOver: raw.failedOver === true,
        target: raw.target ?? null,
        node: raw.node ?? null,
        caller: raw.caller ?? null,
        entity: raw.entity ?? null,
        purpose: raw.purpose ?? null,
        requestClass: normalizeRequestClass(raw.requestClass),
        requestBytes: raw.requestBytes ?? 0,
        stream: raw.stream === true
      });
      return id;
    },
    end(id) {
      if (id) active.delete(id);
    },
    update(id, patch = {}) {
      const entry = active.get(id);
      if (!entry) return;
      entry.responseBytes = (entry.responseBytes ?? 0) + (patch.responseBytesDelta ?? 0);
      entry.outputChars = (entry.outputChars ?? 0) + (patch.outputCharsDelta ?? 0);
      entry.lastActivityAt = new Date().toISOString();
    },
    record(raw) {
      const live = active.get(raw.id);
      const entry = {
        id: raw.id,
        at: new Date().toISOString(),
        route: raw.route,
        model: raw.model,
        requestedModel: raw.requestedModel,
        upstreamModel: raw.upstreamModel,
        kind: raw.kind,
        backend: raw.backend,
        runtime: raw.runtime,
        resolvedModel: raw.resolvedModel ?? raw.model,
        failoverAttempt: raw.failoverAttempt ?? live?.failoverAttempt ?? null,
        failoverTargets: raw.failoverTargets ?? live?.failoverTargets ?? null,
        failoverReason: raw.failoverReason ?? live?.failoverReason ?? null,
        failedOver: raw.failedOver === true || live?.failedOver === true,
        target: raw.target ?? live?.target ?? null,
        node: raw.node ?? live?.node ?? null,
        caller: raw.caller ?? live?.caller ?? null,
        entity: raw.entity ?? live?.entity ?? null,
        purpose: raw.purpose ?? live?.purpose ?? null,
        requestClass: normalizeRequestClass(raw.requestClass ?? live?.requestClass),
        status: raw.status ?? 0,
        ok: raw.ok === true,
        interrupted: raw.interrupted === true,
        errorCode: raw.errorCode ?? null,
        stream: raw.stream === true,
        durationMs: raw.durationMs ?? 0,
        queueWaitMs: raw.queueWaitMs ?? null,
        firstContentMs: raw.firstContentMs ?? null,
        lastContentMs: raw.lastContentMs ?? null,
        responseBytes: raw.responseBytes ?? 0,
        requestBytes: raw.requestBytes ?? 0,
        outputChars: live?.outputChars ?? 0,
        usage: raw.usage ?? null,
        error: raw.error,
        upstreamGenerationId: raw.upstreamGenerationId ?? null,
        upstreamHeadersReceived: raw.upstreamHeadersReceived ?? null
      };
      recent.push(entry);
      if (recent.length > maxRecent) recent.shift();
      apply(totals, entry);
      if (entry.model) apply(bucketFor(models, entry.model), entry);
      if (entry.route) apply(bucketFor(routes, entry.route), entry);
      if (entry.requestedModel) apply(bucketFor(requested, entry.requestedModel), entry);
      const dayId = entry.at.slice(0, 10);
      if (!days.has(dayId)) {
        // Requests land on their completion day, so earlier days are final.
        for (const [date, group] of days) {
          for (const bucket of [
            group.totals,
            ...group.models.values(),
            ...group.routes.values(),
            ...group.requested.values()
          ]) {
            if (!bucket.generationIntervals.length && !bucket.requestIntervals.length) continue;
            settleGenerationIntervals(bucket);
            settleRequestIntervals(bucket);
            serializedDays.delete(date);
          }
        }
        days.set(dayId, createMetricGroup(dayId));
      }
      serializedDays.delete(dayId);
      const day = days.get(dayId);
      apply(day.totals, entry);
      if (entry.model) apply(bucketFor(day.models, entry.model), entry);
      if (entry.route) apply(bucketFor(day.routes, entry.route), entry);
      if (entry.requestedModel) apply(bucketFor(day.requested, entry.requestedModel), entry);
      while (days.size > 400) {
        const oldest = [...days.keys()].sort()[0];
        days.delete(oldest);
        serializedDays.delete(oldest);
      }
    },
    snapshot({ model, period = 'all' } = {}) {
      const normalizedPeriod = ['today', '7d', '30d', 'all'].includes(period) ? period : 'all';
      let selectedGroup = { totals, models, routes, requested };
      if (normalizedPeriod !== 'all') {
        const dayCount = normalizedPeriod === 'today' ? 1 : Number.parseInt(normalizedPeriod, 10);
        const cutoff = new Date();
        cutoff.setUTCHours(0, 0, 0, 0);
        cutoff.setUTCDate(cutoff.getUTCDate() - dayCount + 1);
        selectedGroup = createMetricGroup(normalizedPeriod);
        for (const [date, day] of days) {
          if (Date.parse(`${date}T00:00:00Z`) < cutoff.getTime()) continue;
          mergeMetricBucket(selectedGroup.totals, day.totals);
          mergeMetricMaps(selectedGroup.models, day.models);
          mergeMetricMaps(selectedGroup.routes, day.routes);
          mergeMetricMaps(selectedGroup.requested, day.requested);
        }
      }
      const selectedModel = model ? (selectedGroup.models.get(model) ?? null) : null;
      const now = Date.now();
      const rolling = rollingMetricWindows(
        recent.filter((entry) => !entry.interrupted),
        now,
        model
      );
      return {
        object: 'gateway.metrics',
        generatedAt: new Date().toISOString(),
        period: normalizedPeriod,
        totals: finalizeMetricBucket(selectedGroup.totals),
        models: model
          ? selectedModel
            ? [finalizeMetricBucket(selectedModel)]
            : []
          : [...selectedGroup.models.values()].map(finalizeMetricBucket).sort((a, b) => a.id.localeCompare(b.id)),
        routes: [...selectedGroup.routes.values()].map(finalizeMetricBucket).sort((a, b) => a.id.localeCompare(b.id)),
        requested: [...selectedGroup.requested.values()]
          .map(finalizeMetricBucket)
          .sort((a, b) => a.id.localeCompare(b.id)),
        active: [...active.values()].map((entry) => ({
          ...entry,
          elapsedMs: Math.max(0, Date.now() - Date.parse(entry.startedAt))
        })),
        rolling,
        recent: recent.filter((entry) => !model || entry.model === model).slice(-50)
      };
    },
    persistenceSnapshot() {
      return {
        ...serializeMetricGroup({ totals, models, routes, requested }),
        history: {
          days: [...days.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, group]) => {
              if (!serializedDays.has(date)) serializedDays.set(date, { date, ...serializeMetricGroup(group) });
              return serializedDays.get(date);
            })
        }
      };
    }
  };
}

function defaultMetricsHistoryPath() {
  const home = process.env.HOME ? `${process.env.HOME}/.lloom` : './.lloom';
  return `${home}/metrics-history.json`;
}

export function createMetricsPersistence(config, { logger = console } = {}) {
  const enabled = config.logging?.metricsPersistence !== false && process.env.LLOOM_METRICS_PERSISTENCE !== '0';
  const filePath = config.logging?.metricsPath || process.env.LLOOM_METRICS_PATH || defaultMetricsHistoryPath();
  let latestSnapshot = null;
  let flushTimer = null;
  let writing = null;
  let dirty = false;
  let writes = 0;
  let createdAt = new Date().toISOString();
  const encodedDays = new WeakMap();

  function loadSnapshot() {
    if (!enabled || !existsSync(filePath)) return null;
    try {
      const document = JSON.parse(readFileSync(filePath, 'utf8'));
      if (document.version !== 1 || !document.metrics?.totals) throw new Error('unsupported metrics history format');
      createdAt = document.createdAt || createdAt;
      return document.metrics;
    } catch (error) {
      logger.error?.(`could not load LLooM metrics history ${filePath}: ${error?.message ?? error}`);
      // Keep the unreadable file for inspection instead of overwriting it on the next flush.
      try {
        renameSync(filePath, `${filePath}.corrupt`);
      } catch {
        // Best effort: persistence continues with a fresh history either way.
      }
      return null;
    }
  }

  // Only the live buckets and changed days are stringified; unchanged days reuse their bytes.
  function serialize() {
    const snapshot = typeof latestSnapshot === 'function' ? latestSnapshot() : latestSnapshot;
    const head = JSON.stringify({
      version: 1,
      createdAt,
      updatedAt: new Date().toISOString(),
      metrics: {
        totals: snapshot.totals,
        models: snapshot.models,
        routes: snapshot.routes,
        requested: snapshot.requested
      }
    });
    const parts = [Buffer.from(`${head.slice(0, -2)},"history":{"days":[`)];
    const comma = Buffer.from(',');
    for (const day of snapshot.history?.days ?? []) {
      if (!encodedDays.has(day)) encodedDays.set(day, Buffer.from(JSON.stringify(day)));
      if (parts.length > 1) parts.push(comma);
      parts.push(encodedDays.get(day));
    }
    parts.push(Buffer.from(']}}}\n'));
    return Buffer.concat(parts);
  }

  function clearFlushTimer() {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
  }

  // Synchronous flush for shutdown; request-time flushes go through flushAsync.
  function flush() {
    clearFlushTimer();
    if (!enabled || !latestSnapshot) return;
    try {
      dirty = false;
      writes += 1;
      mkdirSync(path.dirname(filePath), { recursive: true });
      const temporaryPath = `${filePath}.sync.tmp`;
      writeFileSync(temporaryPath, serialize(), { mode: 0o600 });
      renameSync(temporaryPath, filePath);
    } catch (error) {
      logger.error?.(`could not persist LLooM metrics history ${filePath}: ${error?.message ?? error}`);
    }
  }

  async function flushAsync() {
    clearFlushTimer();
    while (writing) await writing;
    if (!enabled || !latestSnapshot || !dirty) return;
    dirty = false;
    const write = (writes += 1);
    const temporaryPath = `${filePath}.tmp`;
    writing = (async () => {
      try {
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(temporaryPath, serialize(), { mode: 0o600 });
        // A synchronous flush that ran meanwhile already wrote newer data.
        if (write === writes) await rename(temporaryPath, filePath);
        else await rm(temporaryPath, { force: true });
      } catch (error) {
        logger.error?.(`could not persist LLooM metrics history ${filePath}: ${error?.message ?? error}`);
      }
    })();
    await writing;
    writing = null;
    if (dirty) arm();
  }

  function arm() {
    if (flushTimer || writing) return;
    flushTimer = setTimeout(flushAsync, 1000);
    flushTimer.unref?.();
  }

  // Accepts a snapshot or a function returning one, so callers need not build it per request.
  function schedule(snapshot) {
    if (!enabled) return;
    latestSnapshot = snapshot;
    dirty = true;
    arm();
  }

  return {
    enabled,
    filePath,
    loadSnapshot,
    schedule,
    flush,
    flushAsync,
    metadata() {
      return { enabled, scope: enabled ? 'all-time' : 'process', since: createdAt };
    }
  };
}

function rollingMetricWindow(entries, now, windowMs, model) {
  const cutoff = now - windowMs;
  const selected = entries.filter((entry) => (!model || entry.model === model) && Date.parse(entry.at) >= cutoff);
  const errors = selected.reduce((sum, entry) => sum + (entry.ok ? 0 : 1), 0);
  const inputTokens = selected.reduce((sum, entry) => sum + Number(entry.usage?.input_tokens ?? 0), 0);
  let cachedTokens = 0;
  let cacheTrackedInputTokens = 0;
  const requestIntervals = [];
  for (const entry of selected) {
    const inp = Number(entry.usage?.input_tokens ?? 0);
    const cached = metricCachedTokens(entry);
    if (cached != null && inp > 0) {
      cachedTokens += Math.min(cached, inp);
      cacheTrackedInputTokens += inp;
    }
    const endedAt = Date.parse(entry.at);
    const out = metricOutputTokens(entry);
    if (Number.isFinite(endedAt) && entry.durationMs > 0 && (inp > 0 || out > 0)) {
      requestIntervals.push([endedAt - entry.durationMs, endedAt]);
    }
  }
  const outputTokens = selected.reduce((sum, entry) => sum + metricOutputTokens(entry), 0);
  const totalTokens = selected.reduce(
    (sum, entry) =>
      sum + Number(entry.usage?.total_tokens ?? Number(entry.usage?.input_tokens ?? 0) + metricOutputTokens(entry)),
    0
  );
  const activeRequestMs = mergeGenerationIntervals(requestIntervals).reduce(
    (sum, [start, end]) => sum + end - start,
    0
  );
  const decodeTokens = selected.reduce((sum, entry) => {
    const tokens = metricOutputTokens(entry);
    return sum + (entry.stream && entry.lastContentMs != null && tokens > 1 ? tokens - 1 : 0);
  }, 0);
  const generationDurationMs = selected.reduce((sum, entry) => {
    const tokens = metricOutputTokens(entry);
    if (!entry.stream || tokens <= 1 || entry.firstContentMs == null || entry.lastContentMs == null) return sum;
    return sum + Math.max(1, entry.lastContentMs - entry.firstContentMs);
  }, 0);
  const cacheHitRate = cacheTrackedInputTokens > 0 ? Number((cachedTokens / cacheTrackedInputTokens).toFixed(4)) : null;
  return {
    windowMs,
    requests: selected.length,
    errors,
    inputTokens,
    cachedTokens,
    cacheTrackedInputTokens,
    cacheHitRate,
    cacheHitPercent: cacheHitRate == null ? null : Number((cacheHitRate * 100).toFixed(1)),
    outputTokens,
    totalTokens,
    decodeTokens,
    outputTokensPerSecond:
      generationDurationMs > 0 ? Number((decodeTokens / (generationDurationMs / 1000)).toFixed(2)) : 0,
    totalTokensPerSecond: activeRequestMs > 0 ? Number((totalTokens / (activeRequestMs / 1000)).toFixed(2)) : 0
  };
}

function rollingMetricWindows(entries, now, model) {
  return {
    short: rollingMetricWindow(entries, now, 10_000, model),
    minute: rollingMetricWindow(entries, now, 60_000, model)
  };
}

function emptyMetricBucket(id) {
  return {
    id,
    requests: 0,
    errors: 0,
    streams: 0,
    durationMs: 0,
    responseBytes: 0,
    firstContentCount: 0,
    firstContentMs: 0,
    minFirstContentMs: null,
    maxFirstContentMs: null,
    generationDurationMs: 0,
    untrackedGenerationMs: 0,
    settledGenerationMs: 0,
    generationIntervals: [],
    untrackedRequestMs: 0,
    settledRequestMs: 0,
    requestIntervals: [],
    decodeTokens: 0,
    decodeSamples: 0,
    estimatedDecodeSamples: 0,
    recentDecodeRates: [],
    inputTokens: 0,
    cachedTokens: 0,
    cacheTrackedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    last: null
  };
}

function finalizeMetricBucket(bucket, includeIntervals = false) {
  const {
    generationIntervals,
    requestIntervals,
    cachedTokens,
    cacheTrackedInputTokens,
    untrackedRequestMs,
    settledRequestMs,
    ...baseBucket
  } = bucket;
  const activeGenerationMs =
    bucket.untrackedGenerationMs +
    bucket.settledGenerationMs +
    generationIntervals.reduce((sum, [start, end]) => sum + end - start, 0);
  const activeRequestMs =
    untrackedRequestMs + settledRequestMs + requestIntervals.reduce((sum, [start, end]) => sum + end - start, 0);
  const durationSeconds = bucket.durationMs / 1000;
  const recentDecodeRate = bucket.recentDecodeRates.length
    ? bucket.recentDecodeRates.reduce((sum, rate) => sum + rate, 0) / bucket.recentDecodeRates.length
    : null;
  if (includeIntervals === true) {
    // Keep persisted daily rollups compact: omit derived totals and empty new fields.
    const hasTrackedRequests = settledRequestMs > 0 || requestIntervals.length > 0;
    return {
      ...baseBucket,
      generationIntervals,
      ...(cachedTokens > 0 ? { cachedTokens } : {}),
      ...(cacheTrackedInputTokens > 0 ? { cacheTrackedInputTokens } : {}),
      ...(hasTrackedRequests ? { untrackedRequestMs, settledRequestMs, requestIntervals } : {}),
      activeGenerationMs,
      activeDecodeTokensPerSecond:
        activeGenerationMs > 0 ? Number((bucket.decodeTokens / (activeGenerationMs / 1000)).toFixed(2)) : null,
      activeDecodeRateEstimated: bucket.untrackedGenerationMs > 0 || bucket.estimatedDecodeSamples > 0,
      avgDurationMs: bucket.requests ? Number((bucket.durationMs / bucket.requests).toFixed(2)) : 0,
      avgFirstContentMs: bucket.firstContentCount
        ? Number((bucket.firstContentMs / bucket.firstContentCount).toFixed(2))
        : null,
      outputTokensPerSecond: durationSeconds > 0 ? Number((bucket.outputTokens / durationSeconds).toFixed(2)) : 0,
      decodeTokensPerSecond: recentDecodeRate == null ? null : Number(recentDecodeRate.toFixed(2))
    };
  }
  const cacheHitRate = cacheTrackedInputTokens > 0 ? Number((cachedTokens / cacheTrackedInputTokens).toFixed(4)) : null;
  return {
    ...baseBucket,
    cachedTokens,
    cacheTrackedInputTokens,
    untrackedRequestMs,
    settledRequestMs,
    activeGenerationMs,
    activeRequestMs,
    activeDecodeTokensPerSecond:
      activeGenerationMs > 0 ? Number((bucket.decodeTokens / (activeGenerationMs / 1000)).toFixed(2)) : null,
    activeDecodeRateEstimated: bucket.untrackedGenerationMs > 0 || bucket.estimatedDecodeSamples > 0,
    activeTotalTokensPerSecond:
      activeRequestMs > 0 && bucket.totalTokens > 0
        ? Number((bucket.totalTokens / (activeRequestMs / 1000)).toFixed(2))
        : null,
    activeTotalRateEstimated: untrackedRequestMs > 0 || bucket.estimatedDecodeSamples > 0,
    cacheHitRate,
    cacheHitPercent: cacheHitRate == null ? null : Number((cacheHitRate * 100).toFixed(1)),
    avgDurationMs: bucket.requests ? Number((bucket.durationMs / bucket.requests).toFixed(2)) : 0,
    avgFirstContentMs: bucket.firstContentCount
      ? Number((bucket.firstContentMs / bucket.firstContentCount).toFixed(2))
      : null,
    outputTokensPerSecond: durationSeconds > 0 ? Number((bucket.outputTokens / durationSeconds).toFixed(2)) : 0,
    totalTokensPerSecond: durationSeconds > 0 ? Number((bucket.totalTokens / durationSeconds).toFixed(2)) : 0,
    decodeTokensPerSecond: recentDecodeRate == null ? null : Number(recentDecodeRate.toFixed(2))
  };
}

async function fetchUpstream({ backend, path, body, headers = {}, signal, dispatcher = longRunningMediaDispatcher }) {
  const timeoutMs = backend.timeoutMs ?? 1800000;
  const fetchSignal = upstreamSignal(signal, timeoutMs);
  try {
    const idleMs =
      body.stream === true
        ? (backend.streamIdleTimeoutMs ?? (new URL(backend.baseUrl).hostname === 'openrouter.ai' ? 60000 : 0))
        : 0;
    return await fetchWithStreamProgress(
      (progressSignal) =>
        undiciFetch(upstreamUrl(backend, path), {
          method: 'POST',
          headers: backendHeaders(backend, headers),
          body: JSON.stringify(path === '/v1/chat/completions' ? applyOpenRouterProviderPolicy(body, backend) : body),
          signal: progressSignal,
          ...(backend?.[STANDBY_BACKEND] ? { redirect: 'error' } : {}),
          dispatcher
        }),
      { signal: fetchSignal, idleMs }
    );
  } catch (error) {
    throw normalizeAbortError(error, fetchSignal, timeoutMs);
  }
}

async function fetchRawUpstream({ backend, path, body, headers = {}, signal, dispatcher }) {
  const timeoutMs = backend.timeoutMs ?? 1800000;
  const fetchSignal = upstreamSignal(signal, timeoutMs);
  try {
    return await undiciFetch(upstreamUrl(backend, path), {
      method: 'POST',
      headers: backendHeaders(backend, headers),
      body,
      signal: fetchSignal,
      ...(backend?.[STANDBY_BACKEND] ? { redirect: 'error' } : {}),
      dispatcher
    });
  } catch (error) {
    throw normalizeAbortError(error, fetchSignal, timeoutMs);
  }
}

// eslint-disable-next-line no-unused-vars
async function proxyUpstreamStream(res, upstream, { signal, timing, corsConfig } = {}) {
  throwIfClientClosed(signal, res);
  setCors(res, corsConfig);
  res.writeHead(upstream.status, copyResponseHeaders(upstream));
  if (!upstream.body) {
    throwIfClientClosed(signal, res);
    res.end();
    return {
      status: upstream.status,
      stream: true,
      responseBytes: 0,
      usage: null
    };
  }
  const decoder = new TextDecoder();
  let pending = '';
  let responseBytes = 0;
  let usage = null;

  function scan(buffer, final = false) {
    let cursor = 0;
    let splitAt;
    while ((splitAt = buffer.slice(cursor).search(/\r?\n\r?\n/)) !== -1) {
      const absolute = cursor + splitAt;
      const block = buffer.slice(cursor, absolute);
      const match = buffer.slice(absolute).match(/^\r?\n\r?\n/);
      cursor = absolute + (match?.[0].length ?? 2);
      const event = parseSseBlock(block);
      if (event.data && event.data !== '[DONE]') {
        try {
          usage = metricUsageFromOpenAI(JSON.parse(event.data).usage) ?? usage;
        } catch {
          // Ignore non-JSON SSE payloads in pass-through streams.
        }
      }
    }
    const rest = buffer.slice(cursor);
    if (final && rest.trim()) {
      const event = parseSseBlock(rest);
      if (event.data && event.data !== '[DONE]') {
        try {
          usage = metricUsageFromOpenAI(JSON.parse(event.data).usage) ?? usage;
        } catch {
          // Ignore non-JSON SSE payloads in pass-through streams.
        }
      }
      return '';
    }
    return rest;
  }

  for await (const chunk of upstream.body) {
    throwIfClientClosed(signal, res);
    const buffer = Buffer.from(chunk);
    if (buffer.length) markFirstContent(timing);
    responseBytes += buffer.length;
    pending = scan(pending + decoder.decode(buffer, { stream: true }));
    res.write(buffer);
  }
  throwIfClientClosed(signal, res);
  scan(pending + decoder.decode(), true);
  res.end();
  return {
    status: upstream.status,
    stream: true,
    responseBytes,
    usage
  };
}

async function proxyRawResponse(res, upstream, { signal, timing, corsConfig } = {}) {
  const body = Buffer.from(await upstream.arrayBuffer());
  throwIfClientClosed(signal, res);
  const headers = copyResponseHeaders(upstream);
  setCors(res, corsConfig);
  res.writeHead(upstream.status, headers);
  if (body.length) markFirstContent(timing);
  res.end(body);
  return {
    status: upstream.status,
    stream: false,
    responseBytes: body.length,
    usage: usageFromJsonBuffer(body, headers)
  };
}

// Forward binary generation output without retaining the artifact in gateway memory.
async function proxyRawResponseStreaming(res, upstream, { signal, timing, progress, corsConfig } = {}) {
  throwIfClientClosed(signal, res);
  setCors(res, corsConfig);
  res.writeHead(upstream.status, copyResponseHeaders(upstream));
  res.flushHeaders();
  let responseBytes = 0;
  if (upstream.body) {
    for await (const chunk of upstream.body) {
      throwIfClientClosed(signal, res);
      const buffer = Buffer.from(chunk);
      if (!buffer.length) continue;
      markFirstContent(timing);
      responseBytes += buffer.length;
      progress?.({ responseBytesDelta: buffer.length, modelProgress: true });
      if (!res.write(buffer)) {
        await new Promise((resolve, reject) => {
          const cleanup = () => {
            res.off('drain', drained);
            res.off('close', closed);
            signal?.removeEventListener('abort', closed);
          };
          const drained = () => {
            cleanup();
            resolve();
          };
          const closed = () => {
            cleanup();
            reject(new ClientClosedError());
          };
          res.once('drain', drained);
          res.once('close', closed);
          signal?.addEventListener('abort', closed, { once: true });
          if (signal?.aborted || res.destroyed) closed();
        });
      }
    }
  }
  throwIfClientClosed(signal, res);
  res.end();
  return { status: upstream.status, stream: true, responseBytes, usage: null };
}

async function proxyOpenAIChatResponse(
  res,
  upstream,
  requestedModel,
  { signal, timing, progress, corsConfig, structuredOutput = null } = {}
) {
  const body = Buffer.from(await upstream.arrayBuffer());
  throwIfClientClosed(signal, res);
  const headers = copyResponseHeaders(upstream);
  let output = body;
  let usage = usageFromJsonBuffer(body, headers);
  if (upstream.ok && String(headers['content-type'] ?? '').includes('json')) {
    const rewritten = rewriteJsonModelText(body.toString('utf8'), requestedModel);
    let value = rewritten.value;
    if (value && typeof value === 'object') {
      value = normalizeOpenAIChatCompletionBody(value);
      value = normalizeStructuredOutputChatCompletion(value, structuredOutput);
    }
    if (value && typeof value === 'object') {
      const text = `${JSON.stringify(value)}\n`;
      output = Buffer.from(text);
      usage = metricUsageFromOpenAI(value.usage) ?? usage;
    } else if (rewritten.rewritten) {
      const text = `${rewritten.text}\n`;
      output = Buffer.from(text);
      usage = metricUsageFromOpenAI(rewritten.value?.usage) ?? usage;
    }
  }
  setCors(res, corsConfig);
  res.writeHead(upstream.status, headers);
  if (output.length) markFirstContent(timing);
  progress?.({
    responseBytesDelta: output.length,
    outputCharsDelta: usage?.output_tokens ? usage.output_tokens * 4 : 0
  });
  res.end(output);
  return {
    status: upstream.status,
    stream: false,
    responseBytes: output.length,
    usage
  };
}

async function proxyOpenAIChatStream(res, upstream, requestedModel, { signal, timing, progress, corsConfig } = {}) {
  throwIfClientClosed(signal, res);
  setCors(res, corsConfig);
  res.writeHead(upstream.status, copyResponseHeaders(upstream));
  if (!upstream.body) {
    throwIfClientClosed(signal, res);
    res.end();
    return {
      status: upstream.status,
      stream: true,
      responseBytes: 0,
      usage: null
    };
  }

  let responseBytes = 0;
  let usage = null;
  for await (const event of readSseEvents(upstream.body)) {
    throwIfClientClosed(signal, res);
    // eslint-disable-next-line no-useless-assignment
    let output = '';
    let outputChars = 0;
    if (event.data && event.data !== '[DONE]') {
      const rewritten = rewriteJsonModelText(event.data, requestedModel);
      let value = rewritten.value;
      const providerError = streamProviderError(value);
      if (providerError)
        throw Object.assign(providerError, {
          upstreamGenerationId: upstream.headers.get('x-generation-id'),
          upstreamHeadersReceived: true
        });
      if (value && typeof value === 'object') {
        value = normalizeOpenAIChatCompletionChunk(value);
      }
      if (value?.usage) {
        usage = metricUsageFromOpenAI(value.usage) ?? usage;
      }
      if (openAIStreamChunkHasContent(value)) {
        markFirstContent(timing);
      }
      outputChars = openAIStreamChunkGeneratedChars(value);
      const dataText = value && typeof value === 'object' ? JSON.stringify(value) : rewritten.text;
      output = encodeSseBlock({
        ...event,
        data: dataText
      });
    } else {
      output = encodeSseBlock(event);
    }
    responseBytes += Buffer.byteLength(output);
    progress?.({ responseBytesDelta: Buffer.byteLength(output), outputCharsDelta: outputChars ?? 0 });
    res.write(output);
    if (event.data === '[DONE]') break;
  }
  throwIfClientClosed(signal, res);
  res.end();
  return {
    status: upstream.status,
    stream: true,
    responseBytes,
    usage
  };
}

async function createLibraryPlan(config, searchParams) {
  const catalog = await loadBackendCatalog();
  const selectedBenchmarksRoot =
    firstQueryParam(searchParams, ['benchmarks_root', 'benchmarks-root']) ?? defaultBenchmarksRoot;
  const benchmarkEvidence = await loadBenchmarkEvidence(selectedBenchmarksRoot);
  const benchmarkValidationErrors = validateBenchmarkEvidence(benchmarkEvidence);
  const selectedRecipesRoot = firstQueryParam(searchParams, ['recipes_root', 'recipes-root']);
  const report = await buildRecipeIndexReport(config, {
    indexPath: firstQueryParam(searchParams, ['index', 'index_path', 'index-path']),
    ...(selectedRecipesRoot ? { recipesRoot: selectedRecipesRoot } : {}),
    modelRoot: firstQueryParam(searchParams, ['model_root', 'model-root']) ?? '${LLOOM_MODEL_ROOT}',
    backendIds: backendIds(catalog),
    benchmarksRoot: selectedBenchmarksRoot,
    benchmarkEvidence,
    benchmarkValidationErrors
  });
  const profile = await profileMachine();
  const recipes = await loadRecipes(selectedRecipesRoot);
  const candidates = await rankRecipes(recipes, profile, { checkCommands: true });
  return {
    ...report,
    profile,
    selected: candidates.find((candidate) => candidate.selectable) ?? null,
    candidates
  };
}

function setupPlanOptionsFromQuery(searchParams) {
  return {
    additive: queryBool(searchParams, ['additive'], false),
    recipeId: firstQueryParam(searchParams, ['recipe', 'recipe_id', 'recipe-id']),
    configPath: firstQueryParam(searchParams, ['config_out', 'config-out', 'config_path', 'config-path']),
    modelRoot: firstQueryParam(searchParams, ['model_root', 'model-root']),
    gatewayPort: firstQueryParam(searchParams, ['port', 'gateway_port', 'gateway-port']),
    backendPortRange: firstQueryParam(searchParams, ['backend_port_range', 'backend-port-range']),
    backendCatalogPath: firstQueryParam(searchParams, [
      'backend_catalog',
      'backend-catalog',
      'backend_catalog_path',
      'backend-catalog-path'
    ]),
    clientId: firstQueryParam(searchParams, ['client', 'client_id', 'client-id']) ?? 'all',
    home: firstQueryParam(searchParams, ['home']),
    generatedRoot: firstQueryParam(searchParams, ['generated_root', 'generated-root']),
    recipesRoot: firstQueryParam(searchParams, ['recipes_root', 'recipes-root']),
    benchmarksRoot: firstQueryParam(searchParams, ['benchmarks_root', 'benchmarks-root'])
  };
}

function onboardingOptionsFromQuery(config, searchParams) {
  const noRuntimes = queryBool(searchParams, ['no_runtimes', 'no-runtimes'], false);
  const runtimes = firstQueryParam(searchParams, ['runtimes']);
  return {
    ...setupPlanOptionsFromQuery(searchParams),
    ...communityOptionsFromQuery(config, searchParams),
    statePath: firstQueryParam(searchParams, ['state', 'state_path', 'state-path']),
    offline: queryBool(searchParams, ['offline'], false),
    includeRuntimes: runtimes == null ? !noRuntimes : !['0', 'false', 'no', 'off'].includes(runtimes.toLowerCase()),
    start: queryBool(searchParams, ['start'], false)
  };
}

function doctorOptionsFromQuery(searchParams) {
  const noRuntimes = queryBool(searchParams, ['no_runtimes', 'no-runtimes'], false);
  const runtimes = firstQueryParam(searchParams, ['runtimes']);
  return {
    recipeId: firstQueryParam(searchParams, ['recipe', 'recipe_id', 'recipe-id']),
    modelRoot: firstQueryParam(searchParams, ['model_root', 'model-root']),
    clientId: firstQueryParam(searchParams, ['client', 'client_id', 'client-id']) ?? 'all',
    statePath: firstQueryParam(searchParams, ['state', 'state_path', 'state-path']),
    generatedRoot: firstQueryParam(searchParams, ['generated_root', 'generated-root']),
    home: firstQueryParam(searchParams, ['home']),
    recipesRoot: firstQueryParam(searchParams, ['recipes_root', 'recipes-root']),
    benchmarksRoot: firstQueryParam(searchParams, ['benchmarks_root', 'benchmarks-root']),
    backendCatalogPath: firstQueryParam(searchParams, [
      'backend_catalog',
      'backend-catalog',
      'backend_catalog_path',
      'backend-catalog-path'
    ]),
    includeRuntimes: runtimes == null ? !noRuntimes : !['0', 'false', 'no', 'off'].includes(runtimes.toLowerCase())
  };
}

function setupOptionsFromBody(config, body = {}) {
  return {
    recipeId: body.recipeId ?? body.recipe_id ?? body.recipe,
    ...(typeof body.mode === 'string' && body.mode ? { mode: body.mode } : {}),
    ...(body.recipeOptions && typeof body.recipeOptions === 'object' && !Array.isArray(body.recipeOptions)
      ? { recipeOptions: body.recipeOptions }
      : {}),
    ...(Number.isInteger(Number(body.recipeVersion)) && body.recipeVersion != null
      ? { recipeVersion: Number(body.recipeVersion) }
      : {}),
    ...communityOptionsFromBody(config, body),
    configPath: body.configPath ?? body.config_path ?? body.configOut ?? body.config_out ?? config.sourcePath,
    modelRoot: body.modelRoot ?? body.model_root,
    gatewayPort: body.gatewayPort ?? body.gateway_port ?? body.port,
    backendPortRange: body.backendPortRange ?? body.backend_port_range,
    backendCatalogPath:
      body.backendCatalogPath ?? body.backend_catalog_path ?? body.backendCatalog ?? body.backend_catalog,
    clientId: body.clientId ?? body.client_id ?? body.client ?? 'all',
    home: body.home,
    generatedRoot: body.generatedRoot ?? body.generated_root,
    recipesRoot: body.recipesRoot ?? body.recipes_root,
    benchmarksRoot: body.benchmarksRoot ?? body.benchmarks_root,
    statePath: body.statePath ?? body.state_path,
    additive: body.additive === true,
    restoreCatalog: body.restoreCatalog === true || body.restore_catalog === true,
    start: body.start === true,
    offline: body.offline === true,
    includeRuntimes: body.includeRuntimes ?? body.include_runtimes
  };
}

function backendVariablesFromBody(body = {}) {
  return {
    ...defaultBackendVariables(process.env),
    ...(body.variables && typeof body.variables === 'object' && !Array.isArray(body.variables) ? body.variables : {})
  };
}

function modelImportOptionsFromBody(config, body = {}) {
  const modelRef = body.modelRef ?? body.model_ref ?? body.model ?? body.ref;
  if (!modelRef) throw new Error('modelRef is required');
  return {
    modelRef,
    backend: body.backend,
    modelRoot: body.modelRoot ?? body.model_root ?? config.paths?.modelRoot,
    sessionCacheRoot: body.sessionCacheRoot ?? body.session_cache_root ?? config.paths?.sessionCacheRoot,
    configPath: body.configPath ?? body.config_path ?? config.sourcePath,
    modelId: body.modelId ?? body.model_id,
    name: body.name,
    port: optionalNumber(body.port, 'port'),
    contextWindow: optionalNumber(body.contextWindow ?? body.context_window, 'contextWindow'),
    maxOutputTokens: optionalNumber(body.maxOutputTokens ?? body.max_output_tokens, 'maxOutputTokens'),
    apiKeyEnv: body.apiKeyEnv ?? body.api_key_env,
    keepWarm: body.keepWarm ?? body.keep_warm ?? false,
    setDefault: body.setDefault ?? body.set_default ?? body.default ?? false
  };
}

function recipePackSourceFromBody(body = {}) {
  const source = body.source ?? body.url ?? body.path ?? body.pack;
  if (!source) throw new Error('recipe pack source is required');
  return source;
}

function recipePackOptionsFromBody(config, body = {}) {
  const trustedKeys = body.trustedKeys ?? body.trusted_keys ?? config.community?.trustedKeys ?? [];
  return {
    indexPath: body.indexPath ?? body.index_path,
    recipesRoot: body.recipesRoot ?? body.recipes_root,
    benchmarksRoot: body.benchmarksRoot ?? body.benchmarks_root,
    trustedKeys: Array.isArray(trustedKeys) ? trustedKeys : [trustedKeys].filter(Boolean),
    requireSignature: body.requireSignature ?? body.require_signature ?? config.community?.requireSignedPacks ?? false
  };
}

function communityOptionsFromQuery(config, searchParams) {
  const requireSignature = firstQueryParam(searchParams, ['require_signature', 'require-signature']);
  const trustHostKeys = firstQueryParam(searchParams, ['trust_host_keys', 'trust-host-keys']);
  return {
    hostUrl: firstQueryParam(searchParams, ['host_url', 'host-url', 'host']),
    recipeFeedPath: firstQueryParam(searchParams, ['recipe_feed_path', 'recipe-feed-path']),
    signingKeysPath: firstQueryParam(searchParams, ['signing_keys_path', 'signing-keys-path']),
    indexPath: firstQueryParam(searchParams, ['index', 'index_path', 'index-path']),
    recipesRoot: firstQueryParam(searchParams, ['recipes_root', 'recipes-root']),
    benchmarksRoot: firstQueryParam(searchParams, ['benchmarks_root', 'benchmarks-root']),
    backendCatalogPath: firstQueryParam(searchParams, [
      'backend_catalog',
      'backend-catalog',
      'backend_catalog_path',
      'backend-catalog-path'
    ]),
    workloads: queryValues(searchParams, ['workload', 'workloads', 'use_case', 'use-case']),
    capabilities: queryValues(searchParams, ['capability', 'capabilities']),
    tags: queryValues(searchParams, ['tag', 'tags']),
    trustedKeys: config.community?.trustedKeys ?? [],
    ...(requireSignature == null
      ? {}
      : { requireSignature: ['1', 'true', 'yes', 'on'].includes(requireSignature.toLowerCase()) }),
    ...(trustHostKeys == null
      ? {}
      : { trustHostKeys: ['1', 'true', 'yes', 'on'].includes(trustHostKeys.toLowerCase()) }),
    limit: optionalNumber(firstQueryParam(searchParams, ['limit']), 'limit')
  };
}

function communityOptionsFromBody(config, body = {}) {
  const trustedKeys = body.trustedKeys ?? body.trusted_keys ?? config.community?.trustedKeys ?? [];
  return {
    hostUrl: body.hostUrl ?? body.host_url ?? body.host,
    recipeFeedPath: body.recipeFeedPath ?? body.recipe_feed_path,
    signingKeysPath: body.signingKeysPath ?? body.signing_keys_path,
    indexPath: body.indexPath ?? body.index_path,
    recipesRoot: body.recipesRoot ?? body.recipes_root,
    benchmarksRoot: body.benchmarksRoot ?? body.benchmarks_root,
    backendCatalogPath:
      body.backendCatalogPath ?? body.backend_catalog_path ?? body.backendCatalog ?? body.backend_catalog,
    workloads: listValues(body.workloads ?? body.workload ?? body.useCase ?? body.use_case),
    capabilities: listValues(body.capabilities ?? body.capability),
    tags: listValues(body.tags ?? body.tag),
    trustedKeys: Array.isArray(trustedKeys) ? trustedKeys : [trustedKeys].filter(Boolean),
    trustHostKeys: body.trustHostKeys ?? body.trust_host_keys,
    requireSignature: body.requireSignature ?? body.require_signature,
    limit: optionalNumber(body.limit, 'limit')
  };
}

function communityCacheOptionsFromQuery(config, searchParams) {
  const home = firstQueryParam(searchParams, ['home']);
  const env = home ? { ...process.env, HOME: home } : process.env;
  const root = path.join(defaultLloomHome(env), 'community');
  const recipesRoot =
    firstQueryParam(searchParams, ['recipes_root', 'recipes-root']) ??
    config.init?.recipesRoot ??
    path.join(root, 'recipes');
  return {
    indexPath:
      firstQueryParam(searchParams, ['index', 'index_path', 'index-path']) ??
      config.init?.indexPath ??
      path.join(recipesRoot, 'index.json'),
    recipesRoot,
    benchmarksRoot:
      firstQueryParam(searchParams, ['benchmarks_root', 'benchmarks-root']) ??
      config.init?.benchmarksRoot ??
      path.join(root, 'benchmarks')
  };
}

async function communityStatusContextFromQuery(config, searchParams, { recipeId } = {}) {
  if (recipeId || queryBool(searchParams, ['offline'], false)) return {};
  const hostUrl = firstQueryParam(searchParams, ['host_url', 'host-url', 'host']) ?? config.community?.hostUrl;
  if (!hostUrl) return {};
  const cacheOptions = communityCacheOptionsFromQuery(config, searchParams);
  const plan = await createCommunityPlan(config, {
    ...communityOptionsFromQuery(config, searchParams),
    ...cacheOptions,
    hostUrl
  });
  if (!plan.ok) {
    throw new Error(
      `Community recommendation failed validation:\n${plan.validationErrors.map((error) => `- ${error}`).join('\n')}`
    );
  }
  const selectedRecipeId = selectedRecipeIdFromCommunityPlan(plan);
  return {
    communityPlan: plan,
    recipeId: selectedRecipeId,
    recipeDocuments: recipeDocumentsFromCommunityPlan(plan),
    benchmarkDocuments: benchmarkDocumentsFromCommunityPlan(plan),
    recipesRoot: cacheOptions.recipesRoot,
    benchmarksRoot: cacheOptions.benchmarksRoot,
    backendCatalogPath:
      firstQueryParam(searchParams, [
        'backend_catalog',
        'backend-catalog',
        'backend_catalog_path',
        'backend-catalog-path'
      ]) ?? plan.backendCatalogPath
  };
}

function communityStatusSummary(context) {
  if (!context?.communityPlan) return undefined;
  return {
    host: context.communityPlan.host,
    recommendationCount: context.communityPlan.recommendationCount,
    selectedCount: context.communityPlan.selectedCount,
    selectedRecipeId: context.recipeId
  };
}

function configReloadSupersededRuntimeAction(error) {
  return /superseded by config reload/i.test(error?.message ?? String(error));
}

export async function retryRuntimeActionAfterConfigReload(action, getReloadInFlight) {
  try {
    return await action();
  } catch (error) {
    if (!configReloadSupersededRuntimeAction(error)) throw error;
    await getReloadInFlight();
    return action();
  }
}

function freezeProcessRole(config, processRole) {
  config.server ??= {};
  Object.defineProperty(config.server, 'role', {
    value: processRole,
    enumerable: true,
    configurable: false,
    writable: false
  });
}

export function createLloomServer(
  config,
  {
    logger = console,
    runtimeManager = null,
    clusterCoordinator = null,
    upstreamDispatcher = null,
    // Tests may point identity verification at a disposable atomic release;
    // production leaves this unset and uses the installed package root.
    deploymentPackageRoot = null,
    // Tests may supply a fixed pool inventory instead of probing this machine.
    nodeInventory: injectedNodeInventory = null
  } = {}
) {
  assertStandbyConfig(config);
  const processRole = normalizeServerRole(config);
  // Keep the process role immutable even if a caller retains the config
  // object. Standby authority must only change through an explicit restart.
  freezeProcessRole(config, processRole);
  // Tests install a composed mock here; production keeps the long-running Agent.
  if (upstreamDispatcher) longRunningMediaDispatcher = upstreamDispatcher;
  const hostTelemetry = createHostTelemetry();
  const machineProfile = profileMachine().catch((error) => {
    logger.error?.(`Machine profile collection failed: ${error?.message ?? error}`);
    return null;
  });
  clusterCoordinator ??= new ClusterCoordinator(config, {
    logger,
    telemetry: hostTelemetry,
    profile: () => machineProfile
  });
  // Pool inventory is collected on request only and cached; it scans model
  // roots and lists container images, which is too slow for the status path.
  const nodeInventory =
    injectedNodeInventory ??
    createNodeInventoryCache({
      collect: async () =>
        collectNodeInventory({
          nodeId: clusterCoordinator.nodeId,
          profile: (await machineProfile) ?? {},
          recipes: await loadRecipes().catch(() => []),
          modelRoots: await modelRootCandidates({ config: clusterCoordinator.config })
        })
    });
  clusterCoordinator.inventory ??= () => nodeInventory.get();
  // Pool membership is inert until used: the head loads its state on the first
  // pool request and writes it only when a token is issued or a node enrolls.
  const poolMembership = createPoolMembershipStore({
    filePath: poolMembershipPath(config),
    options: poolMembershipOptions(config)
  });
  const poolEnrollLimiters = new Map();
  const poolHeartbeatLimiters = new Map();
  // A node with `pool.head` keeps its lease from `serve`.
  const poolHeartbeat = createPoolHeartbeatLoop({
    getHead: () => (isStandby(config) ? null : config.pool?.head),
    configPath: config.sourcePath,
    logger,
    collect: async () => ({
      inventory: await nodeInventory.get().catch(() => null),
      running: Object.entries((await runtimeManager.status({ localOnly: true }))?.runtimes ?? {})
        .filter(([, runtime]) => ['running', 'external'].includes(runtime?.status))
        .map(([id]) => id)
        .sort(),
      telemetry: await hostTelemetry.snapshot().catch(() => null)
    })
  });
  runtimeManager ??= new RuntimeManager(config, { logger, clusterCoordinator });
  if (!runtimeManager.clusterCoordinator) {
    runtimeManager.clusterCoordinator = clusterCoordinator;
    clusterCoordinator.attachRuntimeManager(runtimeManager);
  }
  const deploymentFence = createDeploymentFence({
    config,
    configPath: config.sourcePath,
    runtimeManager,
    packageRoot: deploymentPackageRoot ?? packageRoot,
    releaseManifestPath: config.releaseManifestPath ?? config.server?.releaseManifestPath
  });
  runtimeManager.attachDeploymentFence?.(deploymentFence);
  const residencyReconciler = createPreferredResidencyReconciler(runtimeManager, { logger });
  let residencyStartup = Promise.resolve();
  let registry = createRegistry(config);
  clusterCoordinator.attachModelCatalog(() =>
    registry.catalogModels({ includeAliases: false, advertisedOnly: true, requireRuntimeEnabled: false })
  );
  let reloadInFlight = Promise.resolve();
  let routingStatusCache = { at: 0, value: null, pending: null };
  const runtimeStartOperations = new Map();
  const pendingAdmissionControllers = new Set();
  const runtimeRecoveryBackoffs = new Map();
  const targetBackoffs = new Map();
  const rateLimitRegistry = createRateLimitRegistry(rateLimitSettingsFor(config));
  const foregroundPriority = new ForegroundPriority({ idleMs: () => config.server?.foregroundIdleMs ?? 60_000 });
  // One scheduling gate per gateway. It orders admission by class across every
  // model, alias, and runtime; `mode` selects adaptive (default), legacy
  // interrupt, or off. The gate is in-process only: queued prompts are never
  // persisted and a restart does not replay accepted work.
  const requestScheduler = new RequestScheduler({
    mode: config.server?.requestScheduling?.mode ?? 'adaptive',
    settings: () => ({
      ...config.server?.requestScheduling,
      foregroundIdleMs: config.server?.foregroundIdleMs ?? 60_000
    })
  });
  const unsubscribeScheduling = requestScheduler.subscribe(() => runtimeManager.nudgeAdmissionQueues?.());
  const unsubscribeLimits = rateLimitRegistry.subscribe(() => requestScheduler.nudge());
  const configPath = config.sourcePath;

  function classifyRequest(req) {
    return requestScheduler.mode === 'adaptive'
      ? resolveRequestClass(req, {}, { config })
      : normalizeRequestClass(req.headers['x-lloom-request-class']);
  }

  deploymentFence.setHooks({
    pauseResidency: () => residencyReconciler.pause?.(),
    resumeResidency: () => residencyReconciler.resume?.(),
    waitForReload: () => reloadInFlight
  });

  function withDeploymentMutationScope(token, action) {
    return token && typeof runtimeManager.withMutationScope === 'function'
      ? runtimeManager.withMutationScope(token, action)
      : action();
  }

  function requireDeploymentAdmin(req) {
    if (adminKeysConfigured(config) && hasValidApiKey(req, config, { admin: true })) return;
    throw new DeploymentFenceError('deployment fence operations require an explicit admin API key', {
      code: 'deployment_admin_key_required',
      statusCode: 403,
      retryAfterSeconds: 0
    });
  }

  function rateLimitSettingsFor(configSnapshot = config) {
    const limits = {};
    for (const model of configSnapshot.models ?? []) {
      if (model?.id && model.rateLimit) limits[model.id] = model.rateLimit;
    }
    for (const [aliasId, alias] of Object.entries(configSnapshot.aliases ?? {})) {
      if (alias?.rateLimit && typeof alias === 'object') limits[aliasId] = alias.rateLimit;
    }
    return limits;
  }

  function targetKey(resolved) {
    return `${resolved.backend?.baseUrl ?? resolved.model.backend ?? 'backend'}\n${resolved.model.upstreamModel}`;
  }

  function targetBackoffSettings() {
    return {
      baseMs: Math.max(100, Number(config.routing?.targetBackoffBaseMs ?? 1000)),
      maxMs: Math.max(1000, Number(config.routing?.targetBackoffMaxMs ?? 60000))
    };
  }

  function targetGate(resolved) {
    const envName = resolved.backend?.apiKeyEnv;
    if (envName && !process.env[envName]) {
      return { allowed: false, error: new ModelTargetConfigurationError(resolved, envName) };
    }
    // Standby endpoints are health- and model-identity-gated per request. A
    // generic target backoff would hide a recovered endpoint behind stale
    // state and would turn one failed probe into a lifecycle-like decision.
    if (isStandby(config)) return { allowed: true, key: targetKey(resolved), probe: false };
    const key = targetKey(resolved);
    const state = targetBackoffs.get(key);
    if (!state) return { allowed: true, key, probe: false };
    if (state.until > Date.now() || state.probeInFlight) {
      return { allowed: false, key, error: new ModelTargetBackoffError(resolved, state) };
    }
    state.probeInFlight = true;
    return { allowed: true, key, probe: true };
  }

  function noteTargetSuccess(resolved) {
    targetBackoffs.delete(targetKey(resolved));
  }

  function noteTargetFailure(resolved, error) {
    const key = targetKey(resolved);
    const previous = targetBackoffs.get(key);
    const failures = (previous?.failures ?? 0) + 1;
    const settings = targetBackoffSettings();
    const requestedMs = Number(error?.retryAfterSeconds) > 0 ? Number(error.retryAfterSeconds) * 1000 : null;
    const exponentialMs = Math.min(settings.maxMs, settings.baseMs * 2 ** Math.min(16, failures - 1));
    const delayMs = requestedMs ?? Math.max(settings.baseMs, Math.round(exponentialMs * (0.8 + Math.random() * 0.4)));
    targetBackoffs.set(key, {
      key,
      model: resolved.resolvedId,
      upstreamModel: resolved.model.upstreamModel,
      backend: resolved.model.backend,
      failures,
      statusCode: errorStatusCode(error) || 503,
      reason: error?.message ?? String(error),
      until: Date.now() + delayMs,
      retryAfterSeconds: Math.max(1, Math.ceil(delayMs / 1000)),
      probeInFlight: false,
      updatedAt: new Date().toISOString()
    });
  }

  function releaseTargetProbe(resolved) {
    const state = targetBackoffs.get(targetKey(resolved));
    if (state) state.probeInFlight = false;
  }

  function targetBackoffStatus() {
    const now = Date.now();
    return [...targetBackoffs.values()].map((state) => ({
      model: state.model,
      upstreamModel: state.upstreamModel,
      backend: state.backend,
      failures: state.failures,
      statusCode: state.statusCode,
      reason: state.reason,
      state: state.until > now ? 'open' : state.probeInFlight ? 'half-open' : 'probe-ready',
      retryAfterSeconds: Math.max(0, Math.ceil((state.until - now) / 1000)),
      updatedAt: state.updatedAt
    }));
  }

  function runtimeRecoveryAllowed(runtimeId) {
    if (deploymentFence.isFenced()) return false;
    const state = runtimeRecoveryBackoffs.get(runtimeId);
    if (!state) return true;
    return state.until <= Date.now();
  }

  function noteRuntimeRecoveryFailure(runtimeId, error) {
    const previous = runtimeRecoveryBackoffs.get(runtimeId);
    const failures = (previous?.failures ?? 0) + 1;
    const settings = targetBackoffSettings();
    const requestedMs = Number(error?.retryAfterSeconds) > 0 ? Number(error.retryAfterSeconds) * 1000 : null;
    const delayMs = requestedMs ?? Math.min(settings.maxMs, settings.baseMs * 2 ** Math.min(16, failures - 1));
    runtimeRecoveryBackoffs.set(runtimeId, {
      runtimeId,
      failures,
      reason: error?.message ?? String(error),
      until: Date.now() + delayMs,
      updatedAt: new Date().toISOString()
    });
  }

  function runtimeRecoveryBackoffStatus() {
    const now = Date.now();
    return [...runtimeRecoveryBackoffs.values()].map((state) => ({
      ...state,
      retryAfterSeconds: Math.max(0, Math.ceil((state.until - now) / 1000))
    }));
  }

  function startPoolHeartbeat() {
    if (config.pool?.head && !isStandby(config)) poolHeartbeat.start();
  }

  // Per-client limiters, least recently used first: a flood of new source
  // addresses evicts only the oldest entries, never every client's budget.
  function poolRetryMs(limiters, rate, req) {
    const client = req.socket?.remoteAddress ?? 'unknown';
    let limiter = limiters.get(client);
    if (limiter) limiters.delete(client);
    else {
      if (limiters.size >= POOL_RATE_CLIENTS_MAX) limiters.delete(limiters.keys().next().value);
      limiter = createGcra(rate);
    }
    limiters.set(client, limiter);
    const admission = limiter.tryAcquire(Date.now());
    return admission.allowed ? 0 : admission.retryAfterMs;
  }

  function sendPoolRateLimited(res, retryAfterMs, message, code) {
    sendJson(
      res,
      429,
      errorBody(message, { type: 'rate_limit_error', code }),
      { 'retry-after': String(Math.max(1, Math.ceil(retryAfterMs / 1000))) },
      config
    );
  }

  async function handlePoolMembership(req, res, url) {
    const action = url.pathname.match(/^\/gateway\/pool\/nodes\/([^/]+)\/(cordon|uncordon|drain|leave)$/);
    try {
      if (req.method === 'POST' && url.pathname === '/gateway/pool/enroll') {
        const retryAfterMs = poolRetryMs(poolEnrollLimiters, POOL_ENROLL_RATE, req);
        if (retryAfterMs) {
          sendPoolRateLimited(
            res,
            retryAfterMs,
            'too many enrollment attempts; retry later',
            'pool_enroll_rate_limited'
          );
          return;
        }
        const body = await readPoolJson(req);
        if (body.nodeId === clusterCoordinator.nodeId) {
          throw poolRequestError(409, 'pool_node_conflict', "a node cannot enroll with the head's own node id");
        }
        const enrolled = await poolMembership.mutate((membership) =>
          membership.enroll({
            token: extractApiKey(req),
            nodeId: body.nodeId,
            endpoint: body.endpoint,
            inventory: body.inventory,
            labels: body.labels,
            // Configured peers keep their identity unless the token names them.
            protectedNodeIds: Object.keys(config.cluster?.nodes ?? {})
          })
        );
        logger.info?.(`pool node ${enrolled.nodeId} enrolled`);
        sendJson(res, 200, { ok: true, ...enrolled }, {}, config);
        return;
      }
      if (req.method === 'POST' && url.pathname === '/gateway/pool/heartbeat') {
        // Refuse anything that cannot be a node secret before buffering a body.
        const nodeSecret = extractApiKey(req);
        if (!POOL_NODE_SECRET_SHAPE.test(nodeSecret ?? '')) {
          throw poolRequestError(401, 'invalid_node_credential', 'pool node credential is invalid');
        }
        const retryAfterMs = poolRetryMs(poolHeartbeatLimiters, POOL_HEARTBEAT_RATE, req);
        if (retryAfterMs) {
          sendPoolRateLimited(res, retryAfterMs, 'too many heartbeats; retry later', 'pool_heartbeat_rate_limited');
          return;
        }
        const body = await readPoolJson(req);
        const membership = await poolMembership.load();
        const lease = membership.heartbeat({
          nodeId: body.nodeId,
          nodeSecret,
          inventory: body.inventory,
          running: body.running,
          telemetry: body.telemetry
        });
        sendJson(res, 200, lease, {}, config);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/gateway/pool/members') {
        const membership = await poolMembership.load();
        sendJson(
          res,
          200,
          { ok: true, leaseMs: membership.leaseMs, lostAfterMs: membership.lostAfterMs, members: membership.members() },
          {},
          config
        );
        return;
      }
      if (req.method === 'POST' && url.pathname === '/gateway/pool/tokens') {
        const body = await readPoolJson(req);
        const issued = await poolMembership.mutate((membership) =>
          membership.issueEnrollmentToken({
            ttlMs: body.ttlMs,
            uses: body.uses,
            labels: body.labels,
            nodeId: body.nodeId ?? null
          })
        );
        sendJson(res, 200, { ok: true, ...issued }, {}, config);
        return;
      }
      if (req.method === 'POST' && action) {
        const body = await readPoolJson(req);
        let nodeId;
        try {
          nodeId = decodeURIComponent(action[1]);
        } catch {
          throw poolRequestError(400, 'invalid_request', 'invalid pool node id');
        }
        const member = await poolMembership.mutate((membership) =>
          membership[action[2]](nodeId, { reason: body.reason })
        );
        logger.info?.(`pool node ${nodeId}: ${action[2]}`);
        sendJson(res, 200, { ok: true, member }, {}, config);
        return;
      }
      sendJson(res, 404, errorBody(`unknown route: ${url.pathname}`, { code: 'not_found' }), {}, config);
    } catch (error) {
      const status = errorStatusCode(error);
      // Expected rejections (bad token, unknown node) are answered, not logged.
      if (!status || status >= 500) throw error;
      const type = status === 401 ? 'authentication_error' : status === 403 ? 'permission_error' : undefined;
      sendJson(res, status, errorBody(error.message, { type, code: error.code ?? 'invalid_request' }), {}, config);
    }
  }

  function reloadConfig() {
    if (!configPath) return;
    if (runtimeManager.shuttingDown) return Promise.resolve({ skipped: 'gateway-closing' });
    if (processRole !== 'primary' || isStandby(config)) {
      logger.warn?.('standby gateway rejected config reload; restart the process to apply configuration');
      const rejection = Object.assign(
        new Error('standby configuration is frozen; restart the gateway to apply changes'),
        { code: 'standby_read_only', statusCode: 403 }
      );
      reloadInFlight = reloadInFlight.catch(() => {}).then(() => Promise.reject(rejection));
      return reloadInFlight;
    }
    if (deploymentFence.isFenced()) {
      logger.warn?.('LLooM config reload skipped while deployment fence is active');
      return Promise.resolve({ skipped: 'deployment-fenced' });
    }
    // Capture before joining the reload queue. A file watcher event may be
    // queued before prepare closes admission; the whole reload must then
    // retain its pre-fence token until the manager mutation has settled.
    const deploymentFenceToken = deploymentFence.captureMutation({ operation: 'configuration reload' });
    const reload = reloadInFlight
      .catch(() => {})
      .then(() =>
        withDeploymentMutationScope(deploymentFenceToken, async () => {
          if (runtimeManager.shuttingDown) return { skipped: 'gateway-closing' };
          const nextConfig = await loadConfig(configPath);
          if (runtimeManager.shuttingDown) return { skipped: 'gateway-closing' };
          if (normalizeServerRole(nextConfig) !== processRole) {
            throw Object.assign(
              new Error('server role is frozen for the process lifetime; restart the gateway to apply changes'),
              { code: 'standby_read_only', statusCode: 403 }
            );
          }
          assertStandbyConfig(nextConfig);
          // Publish the validated catalog before the potentially long physical
          // reconciliation. A fence racing this queued reload still retains
          // the pre-fence token until the manager mutation has settled.
          const previousRegistry = registry;
          const nextRegistry = createRegistry(nextConfig);
          registry = nextRegistry;
          try {
            const result = await runtimeManager.reconfigure(nextConfig);
            if (runtimeManager.shuttingDown) {
              registry = previousRegistry;
              return { skipped: 'gateway-closing' };
            }
            for (const key of Object.keys(config)) delete config[key];
            Object.assign(config, nextConfig);
            freezeProcessRole(config, processRole);
            clusterCoordinator.reconfigure(config);
            routingStatusCache = { at: 0, value: null, pending: null };
            // Publish scheduling and budgets together. Limiter sync notifies
            // admission queues synchronously, so policy must already match.
            requestScheduler.refresh(config.server?.requestScheduling?.mode, { notify: false });
            rateLimitRegistry.sync(rateLimitSettingsFor(config));
            if (server.listening) startPoolHeartbeat();
            logger.info?.(`reloaded LLooM config; changed runtimes: ${result.changed.join(', ') || 'none'}`);
          } catch (error) {
            registry = previousRegistry;
            throw error;
          }
        })
      );
    reloadInFlight = reload.catch((error) => logger.error?.(`LLooM config reload failed: ${error?.message ?? error}`));
    return reload;
  }

  const modelMaintenance = createModelMaintenanceController({
    getConfig: () => config,
    mutateSource: (mutate) => mutateConfigSource(config, mutate),
    reload: reloadConfig,
    manager: runtimeManager,
    admit: (id, options) => runtimeManager.admit(id, options),
    onChanged: () => workloadReporter?.notifyChanged()
  });

  function runRuntimeAdminAction(action) {
    return retryRuntimeActionAfterConfigReload(action, () => reloadInFlight);
  }

  const runtimePreferences = createRuntimePreferenceController({
    getConfig: () => config,
    mutateSource: (mutate) => mutateConfigSource(config, mutate),
    reload: reloadConfig,
    assertControl: (id, requester) => runtimeManager.assertRuntimeControl(id, requester),
    onPersisted: (id, policy, generation) => runtimeManager.noteDesiredResidency(id, policy, generation),
    onApplied: (id, policy, generation) => runtimeManager.settleDesiredResidency(id, policy, generation)
  });
  const dashboardInstallation = createDashboardInstallation({ getConfig: () => config, reload: reloadConfig });
  const fleetProfiles = createFleetProfileController({ getConfig: () => config, reload: reloadConfig });
  let scheduleUnavailable = 'this gateway does not keep a schedule (needs a file-backed primary config)';
  const schedule = createGatewaySchedule();
  const providerTokenFile =
    schedule &&
    (Object.keys(config.reservations?.resources ?? {}).length ||
      existsSync(schedulePaths(config).statePath.replace(/\.json$/, '') + '-accord-effects.json'))
      ? effectCredential(config)
      : null;
  // Any file-backed primary gateway with a local Accord profile reports its
  // runtime workloads — including worker nodes that register no resources.
  // Opt out with config.accord.reportWorkloads === false; without a profile
  // there is nobody to receive reports, and fixtures never reach out.
  const accordReporting =
    schedulePaths(config).statePath &&
    processRole === 'primary' &&
    !isStandby(config) &&
    config.accord?.reportWorkloads !== false &&
    existsSync(accordProfile());
  const workloadReporter = accordReporting
    ? createAccordWorkloadReporter({ getConfig: () => config, manager: runtimeManager, logger })
    : null;
  if (workloadReporter) runtimeManager.onEvent = () => workloadReporter.notifyChanged();
  const provider = providerTokenFile
    ? createAccordProvider({
        tokenFile: providerTokenFile,
        async handle(id, action, body) {
          const admission = deploymentFence.requestAdmission({
            routeKind: ['inspect', 'availability'].includes(action) ? 'admin-read' : 'admin-write',
            method: 'POST',
            pathname: '/gateway/accord/resources'
          });
          try {
            return await schedule.handle(id, action, body);
          } finally {
            admission.release();
          }
        }
      })
    : null;
  let accordRegistrationTimer;
  function registerAccordResources(port) {
    if (!schedule || runtimeManager.shuttingDown) return;
    void (provider ? provider.listen() : Promise.resolve(port))
      .then((providerPort) => registerResources(config, providerPort, providerTokenFile))
      .then(() => importScheduleHistory(config))
      .catch((error) => {
        logger.error?.(`Accord resource registration failed; ownership unavailable: ${error.message}`);
        if (!runtimeManager.shuttingDown) {
          accordRegistrationTimer = setTimeout(() => registerAccordResources(port), 10000);
          accordRegistrationTimer.unref?.();
        }
      });
  }

  // Reservation take/undo steps. A step names the node whose gateway owns the
  // model or route; other nodes are driven through their admin API.
  function createGatewaySchedule() {
    const { statePath } = schedulePaths(config);
    if (!statePath || processRole !== 'primary' || isStandby(config)) return null;
    async function maintenance(model, action, node, { drainTimeoutMs = 300000, apply = true, requestedBy } = {}) {
      const body = { apply, yes: apply, drainTimeoutMs, ...(requestedBy ? { requestedBy } : {}) };
      const result = clusterCoordinator.isLocalNode(node)
        ? await modelMaintenance.run(model, action, {
            ...body,
            requestedBy,
            requesterNode: currentNodeId(config)
          })
        : await clusterCoordinator.requestNode(node, `/gateway/models/${encodeURIComponent(model)}/${action}`, {
            method: 'POST',
            body,
            timeoutMs: 4 * 60 * 60 * 1000
          });
      if (!apply) return result;
      const expected = action === 'suspend' ? 'suspended' : 'ready';
      if (result?.status !== expected) throw new Error(`${action} ${model} returned ${result?.status ?? 'no status'}`);
      return result;
    }
    try {
      return createAccordEffects({
        getConfig: () => config,
        statePath: statePath.replace(/\.json$/, '') + '-accord-effects.json',
        isPaused: () => deploymentFence.isFenced(),
        actions: {
          // The dry-run plan reports each runtime's maintenance record.
          async isSuspended({ model, node }) {
            const plan = await maintenance(model, 'suspend', node, { apply: false });
            return Object.values(plan?.state ?? {}).some(Boolean);
          },
          async activeRoute({ alias, node }) {
            const routes = clusterCoordinator.isLocalNode(node)
              ? routeProfileStatus(config, alias)
              : (await clusterCoordinator.requestNode(node, '/gateway/routing', { timeoutMs: 10000 })).routes;
            return routes?.find((route) => route.alias === alias)?.activeRoute ?? null;
          },
          async setRoute({ alias, profile, node }) {
            if (!clusterCoordinator.isLocalNode(node)) {
              return clusterCoordinator.requestNode(node, `/gateway/routes/${encodeURIComponent(alias)}/profile`, {
                method: 'POST',
                body: { profile },
                timeoutMs: 30000
              });
            }
            const result = await writeRouteProfile(config, alias, profile);
            if (result.changed) {
              reloadConfig();
              await reloadInFlight;
            }
            return result;
          },
          suspend: ({ model, node, drainTimeoutMs, requestedBy }) =>
            maintenance(model, 'suspend', node, { drainTimeoutMs, requestedBy }),
          resume: ({ model, node, requestedBy }) => maintenance(model, 'resume', node, { requestedBy })
        }
      });
    } catch (error) {
      // A damaged or newer schedule file must not take inference down with it.
      scheduleUnavailable = `schedule unavailable: ${error?.message ?? error}`;
      logger.error?.(scheduleUnavailable);
      return null;
    }
  }

  async function routingStatus() {
    const cacheMs = Math.max(0, Number(config.cluster?.routingStatusCacheMs ?? 250));
    let runtimeStatus = routingStatusCache.value;
    if (!runtimeStatus || Date.now() - routingStatusCache.at >= cacheMs) {
      if (!routingStatusCache.pending) {
        routingStatusCache.pending = Promise.resolve(
          typeof runtimeManager.status === 'function' ? runtimeManager.status() : { runtimes: {} }
        )
          .then((value) => {
            routingStatusCache = { at: Date.now(), value, pending: null };
            return value;
          })
          .catch((error) => {
            routingStatusCache = { at: 0, value: null, pending: null };
            throw error;
          });
      }
      runtimeStatus = await routingStatusCache.pending;
    }
    return runtimeStatus;
  }

  async function resolveRequestCandidate(resolved) {
    if (!Array.isArray(resolved.model.targets) || resolved.model.targets.length <= 1) {
      const target = clusterCoordinator.selectTarget(resolved, { runtimes: {} });
      return {
        ...resolved,
        model: {
          ...resolved.model,
          ...(target?.upstreamModel ? { upstreamModel: target.upstreamModel } : {}),
          selectedTarget: target?.id,
          selectedNode: target?.node
        },
        target
      };
    }
    const runtimeStatus = await routingStatus();
    const nodeIds = [...new Set(resolved.model.targets.map((target) => target.node).filter(Boolean))];
    const nodeEntries = await Promise.all(
      nodeIds.map(async (nodeId) => [nodeId, await clusterCoordinator.nodeStatus(nodeId)])
    );
    const target = clusterCoordinator.selectTarget(resolved, runtimeStatus, { nodes: Object.fromEntries(nodeEntries) });
    if (!target) return resolved;
    return {
      ...resolved,
      model: {
        ...resolved.model,
        backend: target.backend,
        ...(target.runtime ? { runtime: target.runtime } : { runtime: undefined }),
        ...(target.upstreamModel ? { upstreamModel: target.upstreamModel } : {}),
        selectedTarget: target.id,
        selectedNode: target.node
      },
      backend: config.backends[target.backend],
      runtime: target.runtime ? (config.runtimes[target.runtime] ?? null) : null,
      target
    };
  }

  async function resolveRequestModels(
    modelId,
    request = {},
    { suppressRecovery = false, deploymentFenceToken = null } = {}
  ) {
    const candidates = await Promise.all(registry.resolveCandidates(modelId).map(resolveRequestCandidate));
    if (candidates.length <= 1) {
      return candidates.map((candidate) => ({
        ...candidate,
        ...(candidate.aliasMemberCount > 1
          ? {
              routeSelection: {
                attempt: 1,
                members: candidate.aliasMemberCount,
                preferredModel: candidate.resolvedId,
                usedAlternative: candidate.aliasMemberIndex > 0,
                readyAlternativeAvailable: false
              }
            }
          : {})
      }));
    }
    let status;
    try {
      status = await routingStatus();
    } catch (error) {
      logger.warn?.(`could not inspect runtimes before model failover routing: ${error?.message ?? error}`);
      status = { runtimes: {} };
    }
    const runtimeReadyNow = (candidate) => {
      if (!candidate.model.runtime) return true;
      const runtime = status?.runtimes?.[candidate.model.runtime];
      const ready = runtime?.healthy === true || ['running', 'external'].includes(runtime?.status);
      if (ready) runtimeRecoveryBackoffs.delete(candidate.model.runtime);
      return ready;
    };
    const availableNow = (candidate) => {
      const envName = candidate.backend?.apiKeyEnv;
      if (envName && !process.env[envName]) return false;
      const backoff = targetBackoffs.get(targetKey(candidate));
      if (backoff && (backoff.until > Date.now() || backoff.probeInFlight)) return false;
      return runtimeReadyNow(candidate);
    };
    const strategy = candidates[0].alias?.strategy ?? 'ordered';
    const readyCandidates = candidates.filter(availableNow);
    const readyMembers =
      strategy === 'fastest'
        ? performanceSampler.rank(readyCandidates, {
            metric: candidates[0].alias?.performanceMetric,
            outputTokens:
              Number(request.max_completion_tokens ?? request.max_tokens ?? request.max_output_tokens) > 0
                ? Number(request.max_completion_tokens ?? request.max_tokens ?? request.max_output_tokens)
                : 256,
            runtimes: status?.runtimes ?? {}
          })
        : readyCandidates;
    const readySet = new Set(readyMembers.map((candidate) => candidate.resolvedId));
    const ordered = readyMembers.length
      ? [...readyMembers, ...candidates.filter((candidate) => !readySet.has(candidate.resolvedId))]
      : candidates;

    // A cold higher-priority member must not hold the current request behind a
    // model start. If a lower-priority member can serve now, recover only the
    // highest-priority unavailable managed member in the background. The
    // admission planner remains authoritative and alternativeAvailable keeps
    // this recovery non-evicting.
    const selectedReady = readyMembers[0];
    if (selectedReady && strategy !== 'fastest') {
      const preferredUnavailable = candidates.find(
        (candidate) =>
          candidate.aliasMemberIndex < selectedReady.aliasMemberIndex &&
          candidate.model.runtime &&
          !runtimeReadyNow(candidate)
      );
      if (preferredUnavailable) {
        const runtimeState = status?.runtimes?.[preferredUnavailable.model.runtime]?.status;
        if (!['starting', 'warming', 'queued', 'draining', 'stopping'].includes(runtimeState)) {
          if (!suppressRecovery && runtimeRecoveryAllowed(preferredUnavailable.model.runtime)) {
            void startRuntimeOperation(preferredUnavailable.model.runtime, {
              alternativeAvailable: true,
              allowEviction: false,
              deploymentFenceToken
            });
          }
        }
      }
    }

    return ordered.map((candidate, attemptIndex) => ({
      ...candidate,
      routeSelection: {
        attempt: attemptIndex + 1,
        members: candidate.aliasMemberCount ?? ordered.length,
        preferredModel: candidates[0].resolvedId,
        usedAlternative: candidate.aliasMemberIndex > 0 || candidate.resolvedId !== candidates[0].resolvedId,
        readyAlternativeAvailable: ordered
          .slice(attemptIndex + 1)
          .some((alternative) => readySet.has(alternative.resolvedId)),
        strategy,
        ...(strategy === 'fastest'
          ? { reason: 'recent-performance', estimatedCompletionMs: candidate.performanceScoreMs }
          : candidate !== candidates[0]
            ? { reason: 'preferred-member-unavailable' }
            : {})
      }
    }));
  }

  async function resolveRequestModel(modelId) {
    return (await resolveRequestModels(modelId))[0];
  }
  function appendRequestLog(entry) {
    if (config.logging?.requestLog !== true && process.env.LLOOM_REQUEST_LOG !== '1') return;
    const home = process.env.HOME ? `${process.env.HOME}/.lloom/logs` : './.lloom/logs';
    const logPath = config.logging?.requestLogPath || `${home}/requests.ndjson`;
    try {
      mkdirSync(path.dirname(logPath), { recursive: true });
      appendFileSync(logPath, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`);
    } catch (error) {
      logger.error?.(error);
    }
  }

  const performanceSampler = createPerformanceSampler();
  const metricsPersistence = createMetricsPersistence(config, { logger });
  const restoredMetrics = metricsPersistence.loadSnapshot();
  const baseMetrics = createMetricsStore({ initialSnapshot: restoredMetrics });
  // Rewrite a restored history once at start, so its first full encoding is not paid by a request.
  if (restoredMetrics) metricsPersistence.schedule(baseMetrics.persistenceSnapshot);
  const metrics = {
    begin(entry) {
      const id = baseMetrics.begin(entry);
      performanceSampler.begin(id, entry);
      return id;
    },
    end(id) {
      baseMetrics.end(id);
      performanceSampler.end(id);
    },
    update(id, patch) {
      baseMetrics.update(id, patch);
    },
    record(entry) {
      baseMetrics.record(entry);
      performanceSampler.record(entry);
      appendRequestLog({
        route: entry.route,
        model: entry.requestedModel ?? entry.model,
        resolvedModel: entry.resolvedModel ?? entry.model,
        failoverAttempt: entry.failoverAttempt ?? undefined,
        failoverTargets: entry.failoverTargets ?? undefined,
        failoverReason: entry.failoverReason ?? undefined,
        failedOver: entry.failedOver === true || undefined,
        caller: entry.caller ?? undefined,
        entity: entry.entity ?? undefined,
        purpose: entry.purpose ?? undefined,
        interrupted: entry.interrupted || undefined,
        errorCode: entry.errorCode,
        status: entry.status,
        durationMs: entry.durationMs,
        firstContentMs: entry.firstContentMs,
        stream: entry.stream === true,
        inputTokens: entry.usage?.input_tokens ?? 0,
        cachedTokens: metricCachedTokens(entry) ?? undefined,
        outputTokens: metricOutputTokens(entry),
        totalTokens: entry.usage?.total_tokens ?? (entry.usage?.input_tokens ?? 0) + metricOutputTokens(entry),
        error: entry.ok === false ? (entry.error ?? entry.status) : undefined
      });
      metricsPersistence.schedule(baseMetrics.persistenceSnapshot);
    },
    snapshot(...args) {
      return {
        ...baseMetrics.snapshot(...args),
        persistence: metricsPersistence.metadata(),
        performance: performanceSampler.snapshot(args[0]?.model)
      };
    },
    flush() {
      metricsPersistence.flush();
    }
  };

  async function startRuntime(
    runtimeId,
    {
      alternativeAvailable = false,
      allowEviction = true,
      adaptive = false,
      admissionGuard = null,
      waitForCapacity = null
    } = {}
  ) {
    if (config.runtimePolicy?.autoEvict === true) {
      const waitMs = Math.max(0, Number(config.runtimePolicy?.admissionWaitMs ?? 120000));
      const deadline = adaptive ? Infinity : Date.now() + waitMs;
      let queued = false;
      const pausedBlockers = new Set();
      try {
        while (true) {
          try {
            admissionGuard?.();
            return await applyRuntimePolicyPlan(config, runtimeManager, {
              requestedRuntimeId: runtimeId,
              dryRun: false,
              yes: true,
              warmup: true,
              force: false,
              reason: 'model-request',
              alternativeAvailable,
              allowEviction: allowEviction && !alternativeAvailable,
              admissionGuard,
              allowPreemption: !adaptive
            });
          } catch (error) {
            if (alternativeAvailable && error instanceof RuntimeAdmissionError) throw error;
            if (!(error instanceof RuntimeAdmissionError) || !error.temporary || Date.now() >= deadline) throw error;
            admissionGuard?.();
            if (!queued) {
              runtimeManager.markAdmissionQueued(runtimeId, true, 'waiting-for-capacity');
              queued = true;
            }
            for (const blocker of runtimeAdmissionBlockers(error.plan).active) {
              // Adaptive priority already withdraws lower runtime waiters.
              // Let eligible work drain; pausing its queue would pin residency
              // forever when queueTimeoutMs is zero, and could steal a pause
              // owned by maintenance or watchdog recovery.
              if (
                adaptive ||
                pausedBlockers.has(blocker.runtimeId) ||
                runtimeManager.pausedRuntimes?.has(blocker.runtimeId)
              )
                continue;
              runtimeManager.pauseRuntime?.(blocker.runtimeId, `capacity-for:${runtimeId}`);
              pausedBlockers.add(blocker.runtimeId);
            }
            const delayMs = Math.min(error.retryAfterSeconds * 1000, deadline - Date.now());
            if (waitForCapacity) await waitForCapacity(delayMs);
            else await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      } finally {
        if (queued) runtimeManager.markAdmissionQueued(runtimeId, false);
        for (const blocker of pausedBlockers) runtimeManager.resumeRuntime?.(blocker);
      }
    }
    return runtimeManager.ensure(runtimeId);
  }

  function startRuntimeOperation(
    runtimeId,
    {
      alternativeAvailable = false,
      allowEviction = true,
      deploymentFenceToken = null,
      adaptive = false,
      admissionGuard = null,
      waitForCapacity = null
    } = {}
  ) {
    deploymentFenceToken = deploymentFence.captureMutation({
      operation: `runtime recovery (${runtimeId})`,
      token: deploymentFenceToken
    });
    let operation = runtimeStartOperations.get(runtimeId);
    if (operation) return operation;
    operation = withDeploymentMutationScope(deploymentFenceToken, () =>
      startRuntime(runtimeId, { alternativeAvailable, allowEviction, adaptive, admissionGuard, waitForCapacity })
    ).catch((error) => {
      if (STARTUP_WAIT_CODES.has(error?.code) && runtimeStartOperations.get(runtimeId) === operation) {
        runtimeStartOperations.delete(runtimeId);
      }
      throw error;
    });
    operation.lloomAlternativeAvailable = alternativeAvailable;
    runtimeStartOperations.set(runtimeId, operation);
    operation
      .then(() => runtimeRecoveryBackoffs.delete(runtimeId))
      .catch((error) => {
        if (STARTUP_WAIT_CODES.has(error?.code)) return;
        if (alternativeAvailable) noteRuntimeRecoveryFailure(runtimeId, error);
        logger.error?.(`runtime ${runtimeId} background start failed: ${error?.message ?? error}`);
      })
      .finally(() => {
        if (runtimeStartOperations.get(runtimeId) === operation) runtimeStartOperations.delete(runtimeId);
      });
    return operation;
  }

  async function ensureRuntime(
    runtimeId,
    {
      alternativeAvailable = false,
      allowEviction = true,
      signal = null,
      deploymentFenceToken = null,
      adaptive = false,
      admissionGuard = null,
      waitForCapacity = null
    } = {}
  ) {
    signal?.throwIfAborted();
    if (!runtimeId) return { runtimeId, started: false, reason: 'no-runtime' };
    if (
      typeof runtimeManager.isHealthy === 'function' &&
      (await waitForRequest(runtimeManager.isHealthy(runtimeId), signal))
    ) {
      runtimeRecoveryBackoffs.delete(runtimeId);
      return { runtimeId, started: false, healthy: true, reason: 'already-healthy' };
    }

    let operation = runtimeStartOperations.get(runtimeId);
    if (!alternativeAvailable) runtimeRecoveryBackoffs.delete(runtimeId);
    if (operation?.lloomAlternativeAvailable === true && !alternativeAvailable) {
      // A speculative backswing recovery may be deliberately non-evicting.
      // Once all ready alternatives have actually failed, let that operation
      // settle and retry under the foreground request's ordinary admission
      // authority instead of inheriting its weaker constraint.
      await waitForRequest(
        operation.catch(() => {}),
        signal
      );
      if (typeof runtimeManager.isHealthy === 'function' && (await runtimeManager.isHealthy(runtimeId))) {
        return { runtimeId, started: false, healthy: true, reason: 'background-recovery-completed' };
      }
      if (runtimeStartOperations.get(runtimeId) === operation) runtimeStartOperations.delete(runtimeId);
      operation = null;
    }
    signal?.throwIfAborted();
    admissionGuard?.();
    operation ??= startRuntimeOperation(runtimeId, {
      alternativeAvailable,
      allowEviction,
      deploymentFenceToken,
      adaptive,
      admissionGuard,
      waitForCapacity
    });

    if (adaptive && !alternativeAvailable) {
      try {
        const result = await waitForRequest(operation, signal);
        if (
          typeof runtimeManager.isHealthy !== 'function' ||
          (await waitForRequest(runtimeManager.isHealthy(runtimeId), signal))
        ) {
          return result;
        }
        throw new RuntimeUnavailableError(runtimeId, result?.reason ?? 'startup completed without a healthy endpoint');
      } catch (error) {
        if (runtimeStartOperations.get(runtimeId) === operation && error?.code === 'REQUEST_ADMISSION_DEFERRED') {
          runtimeStartOperations.delete(runtimeId);
        }
        throw error;
      }
    }

    const runtime = config.runtimes?.[runtimeId] ?? {};
    const foregroundWaitMs = Math.max(0, Number(runtime.requestStartupWaitMs ?? 1000));
    if (foregroundWaitMs > 0) {
      const stillStarting = Symbol('runtime-still-starting');
      const result = await waitForRequest(
        Promise.race([
          operation,
          new Promise((resolve) => {
            const timer = setTimeout(() => resolve(stillStarting), foregroundWaitMs);
            timer.unref?.();
          })
        ]),
        signal
      );
      if (result !== stillStarting) {
        if (typeof runtimeManager.isHealthy !== 'function' || (await runtimeManager.isHealthy(runtimeId))) {
          return result;
        }
        const reason =
          result?.reason ??
          result?.results?.find?.((entry) => entry.runtimeId === runtimeId && entry.type === 'start')?.result?.reason ??
          'startup completed without a healthy endpoint';
        throw new RuntimeUnavailableError(runtimeId, reason);
      }
    }

    const retryAfterSeconds = Math.max(1, Math.ceil(Number(runtime.startupRetryAfterSeconds ?? 15)));
    throw new RuntimeStartingError(runtimeId, retryAfterSeconds);
  }

  function noteRuntimeRequestOutcome(runtimeId, outcome) {
    if (deploymentFence.isFenced()) return { runtimeId, action: 'observed', reason: 'deployment-fenced' };
    try {
      runtimeManager.noteRequestOutcome?.(runtimeId, outcome);
    } catch (error) {
      logger.error?.(`Runtime watchdog observation failed for ${runtimeId}: ${error?.message ?? error}`);
    }
  }

  /**
   * Gate a request through every rateLimit declared on its resolution chain
   * (the requested alias, any nested aliases, and the concrete model). Limits
   * compose: the outer alias and the model each enforce their own concurrency
   * and rate budget. A single limiter per scope id is shared across aliases so
   * a model reachable through two aliases contributes to one queue.
   */
  async function admitRateLimited(
    resolved,
    scopeIds,
    { signal = null, started = Date.now(), requestClass = 'standard' } = {}
  ) {
    if (!scopeIds.length) return () => {};
    const limited = scopeIds.filter((id) => rateLimitRegistry.limiter(id, { requestClass }));
    if (!limited.length) return () => {};
    // FIFO fairness across scopes: acquire semaphore slots first (queued in
    // call order), then rate budget. Failover between candidates happens
    // outside this function and re-admits with its own scope ids.
    const releases = [];
    const releaseAll = () => {
      while (releases.length) releases.pop()();
    };
    try {
      for (const id of limited) {
        const entry = rateLimitRegistry.limiter(id, { requestClass });
        if (!entry) continue;
        if ((entry.semaphore?.queued ?? 0) + entry.rateQueued >= RATE_LIMIT_QUEUE_CAPACITY) {
          throw new ModelRateLimitError(resolved.requestedId, 5, { queueFull: true });
        }
        releases.push(await acquireRateLimitSlot(rateLimitRegistry, id, { signal, rateBudget: false, requestClass }));
      }
      // Consume rate budget only once every concurrency slot is held, and
      // atomically, so an inner rejection cannot burn the budget of the outer
      // scopes the request already passed. Queue-mode limiters wait here.
      await awaitRateBudget(rateLimitRegistry, limited, {
        signal,
        started,
        capacity: RATE_LIMIT_QUEUE_CAPACITY,
        requestClass
      });
      return releaseAll;
    } catch (error) {
      releaseAll();
      if (error instanceof ModelRateLimitError) throw error;
      if (error?.code === 'INTERACTIVE_PRIORITY') throw error;
      if (isClientClosedError(error)) {
        throw Object.assign(new ClientClosedError(), { cause: error });
      }
      // The rate-queue bound maps to the existing queue-full 429 so clients see
      // the same retryable contract as a saturated concurrency queue.
      if (error instanceof RateQueueFullError) {
        throw new ModelRateLimitError(resolved.requestedId, 5, { queueFull: true });
      }
      if (error?.name === 'RateBudgetExhaustedError') {
        const retryAfterSeconds = Math.max(1, Math.ceil(Number(error.retryAfterMs ?? 1000) / 1000));
        throw new ModelRateLimitError(resolved.requestedId, retryAfterSeconds);
      }
      // Queue timeout or unexpected limiter failure maps to a retryable 429.
      const waited = Math.max(1, Math.ceil((Date.now() - started) / 1000));
      throw new ModelRateLimitError(resolved.requestedId, Math.max(2, waited), {
        queueFull: error?.name === 'TimeoutError'
      });
    }
  }

  async function recordModelRequest(
    { route, resolved, stream, binaryResponse = false, req, res },
    fn,
    { deferUnsentErrors = false } = {}
  ) {
    const standbyGate = await standbyEndpointGate(config, resolved);
    if (standbyGate) {
      sendJson(res, standbyGate.status, standbyGate.body, { 'retry-after': '2' }, config);
      return { status: standbyGate.status, stream };
    }
    if (isStandby(config) && resolved.backend && !resolved.backend[STANDBY_BACKEND]) {
      Object.defineProperty(resolved.backend, STANDBY_BACKEND, { value: true });
    }
    const started = Date.now();
    const requestBytes = Number(req.headers['content-length']) || 0;
    const attribution = requestEnntityAttribution(req);
    const requestClass = req.lloomRequestClass ?? classifyRequest(req);
    const deploymentCanary = req.deploymentCanary ?? null;
    if (deploymentCanary && !deploymentFence.isCanaryAuthorized(deploymentCanary)) {
      throw new DeploymentFenceError('deployment canary authorization is stale or invalid', {
        code: 'deployment_fence_canary_unauthorized',
        statusCode: 409,
        retryAfterSeconds: 0
      });
    }
    const rateLimitScopeIds = [...new Set([resolved.requestedId, ...(resolved.aliasChain ?? []), resolved.model.id])];
    const client = createClientCloseTracker(req, res);
    const adaptive = requestScheduler.mode === 'adaptive';
    const queueTimeoutMs = adaptive ? requestScheduler.settingsFor().queueTimeoutMs : 0;
    const admissionController = adaptive ? new AbortController() : null;
    if (admissionController) pendingAdmissionControllers.add(admissionController);
    const admissionSignal = admissionController
      ? AbortSignal.any([client.signal, admissionController.signal])
      : client.signal;
    let admissionTimer = queueTimeoutMs
      ? setTimeout(() => {
          admissionController.abort(new RequestSchedulingTimeoutError({ timeoutMs: queueTimeoutMs }));
        }, queueTimeoutMs)
      : null;
    const clearAdmissionTimer = () => {
      clearTimeout(admissionTimer);
      admissionTimer = null;
      if (admissionController) pendingAdmissionControllers.delete(admissionController);
    };
    let schedulingLease = null;
    let rateLimitRelease = () => {};
    let rateAdmitted = false;
    const readyForAdmission = () =>
      requestScheduler.readyFor(schedulingLease) &&
      !requestScheduler.higherDemandForScopes(
        schedulingLease,
        rateLimitScopeIds.filter((id) => rateLimitRegistry.limiter(id, { requestClass })),
        (id, otherClass) => Boolean(rateLimitRegistry.limiter(id, { requestClass: otherClass }))
      );
    const canAdmit = () => {
      if (!readyForAdmission()) return false;
      if (rateAdmitted) return true;
      try {
        const release = rateLimitRegistry.tryAcquireChain(rateLimitScopeIds, { requestClass });
        if (!release) return false;
        rateLimitRelease = release;
        rateAdmitted = true;
        clearAdmissionTimer();
        requestScheduler.markStarted(schedulingLease);
        return true;
      } catch (error) {
        if (error.name === 'RateBudgetExhaustedError')
          throw new ModelRateLimitError(resolved.requestedId, Math.max(1, Math.ceil(error.retryAfterMs / 1000)));
        throw error;
      }
    };
    try {
      if (adaptive)
        schedulingLease = await requestScheduler.admit({
          requestClass,
          groupId: computeGroupForRequest(config, resolved),
          scopeIds: rateLimitScopeIds,
          signal: admissionSignal
        });
      else
        rateLimitRelease = await admitRateLimited(resolved, rateLimitScopeIds, {
          signal: client.signal,
          started,
          requestClass
        });
    } catch (error) {
      // A rejected admission never reaches the request lifecycle that would
      // otherwise dispose these listeners.
      schedulingLease?.release();
      clearAdmissionTimer();
      client.dispose();
      throw error;
    }
    const connectionId = metrics.begin({
      route,
      model: resolved.model.id,
      requestedModel: resolved.requestedId,
      upstreamModel: resolved.model.upstreamModel,
      kind: resolved.model.kind ?? 'chat',
      backend: resolved.model.backend,
      runtime: resolved.model.runtime,
      resolvedModel: resolved.resolvedId,
      failoverAttempt: resolved.routeSelection?.attempt,
      failoverTargets: resolved.routeSelection?.members,
      failoverReason: resolved.routeSelection?.reason,
      failedOver: resolved.routeSelection?.usedAlternative === true,
      target: resolved.model.selectedTarget,
      node: resolved.model.selectedNode,
      caller: requestCallerLabel(req),
      ...attribution,
      requestClass,
      requestBytes,
      stream
    });
    const timing = createResponseTiming(started);
    const watchdogConfig = runtimeWatchdogConfig(config.runtimes?.[resolved.model.runtime]);
    let watchdogTimer = null;
    let watchdogArmed = false;
    let runtimeStartedAt = null;
    let queueStartedAt = null;
    let lastProgressAt = started;
    let forwardedBytes = 0;
    let watchdogHadContent = false;
    const clearWatchdogTimer = () => {
      if (watchdogTimer) clearTimeout(watchdogTimer);
      watchdogTimer = null;
    };
    const armWatchdogTimer = () => {
      // Buffered responses cannot expose upstream progress before their complete
      // body is available. Treating that silence as a stall can restart a
      // healthy runtime during an otherwise successful long request.
      if (!watchdogConfig.enabled || stream !== true) return;
      watchdogArmed = true;
      clearWatchdogTimer();
      const timeoutMs = watchdogHadContent ? watchdogConfig.idleContentTimeoutMs : watchdogConfig.firstContentTimeoutMs;
      const onTimeout = () => {
        watchdogTimer = null;
        const stallDurationMs = Date.now() - lastProgressAt;
        // A timer may wake slightly before the wall-clock deadline. Keep
        // waiting rather than report a stall that classification must ignore.
        if (stallDurationMs < timeoutMs) {
          watchdogTimer = setTimeout(onTimeout, timeoutMs - stallDurationMs);
          watchdogTimer.unref?.();
          return;
        }
        noteRuntimeRequestOutcome(resolved.model.runtime, {
          id: connectionId,
          route,
          model: resolved.model.id,
          status: 504,
          ok: false,
          durationMs: Date.now() - started,
          runtimeDurationMs: runtimeStartedAt == null ? 0 : Date.now() - runtimeStartedAt,
          stallDurationMs,
          hadContent: watchdogHadContent,
          responseBytes: 0,
          stalled: true
        });
      };
      watchdogTimer = setTimeout(onTimeout, timeoutMs);
      watchdogTimer.unref?.();
    };
    const progress = (patch) => {
      forwardedBytes += Number(patch?.responseBytesDelta ?? 0);
      metrics.update(connectionId, patch);
      if (!watchdogArmed) return;
      const bytes = Number(patch?.responseBytesDelta ?? 0);
      const chars = Number(patch?.outputCharsDelta ?? 0);
      if (patch?.modelProgress ?? (bytes > 0 || chars > 0)) {
        watchdogHadContent = true;
        lastProgressAt = Date.now();
        armWatchdogTimer();
      }
    };
    const watchdog = { arm: armWatchdogTimer };
    try {
      const result = await clusterCoordinator.withTarget(resolved, async () => {
        client.signal.throwIfAborted();
        const runInSlot = async () => {
          queueStartedAt ??= Date.now();
          if (adaptive && (!resolved.model.runtime || !runtimeManager.getRuntime?.(resolved.model.runtime))) {
            await requestScheduler.waitFor(schedulingLease, canAdmit, admissionSignal);
          }
          return runtimeManager.withSlot(
            resolved.model.runtime,
            () => {
              client.signal.throwIfAborted();
              runtimeStartedAt = Date.now();
              lastProgressAt = runtimeStartedAt;
              return fn({ signal: client.signal, timing, progress, watchdog });
            },
            {
              signal: admissionSignal,
              requestClass,
              ...(adaptive
                ? {
                    canAdmit,
                    canWait: readyForAdmission,
                    strictPriority: true,
                    maxQueuedRequests: requestScheduler.settingsFor().maxQueuedRequests,
                    queueTimeoutMs: requestScheduler.settingsFor().queueTimeoutMs
                  }
                : {})
            }
          );
        };
        if (deploymentCanary) {
          if (resolved.model.selectedNode && !clusterCoordinator.isLocalNode(resolved.model.selectedNode)) {
            throw new DeploymentFenceError('deployment canary cannot route to a remote node', {
              code: 'deployment_fence_canary_remote_target',
              statusCode: 409,
              retryAfterSeconds: 0
            });
          }
          if (
            !resolved.model.runtime ||
            typeof runtimeManager.isHealthy !== 'function' ||
            !(await waitForRequest(runtimeManager.isHealthy(resolved.model.runtime), client.signal))
          ) {
            throw new DeploymentFenceError('deployment canary requires an already healthy runtime', {
              code: 'deployment_fence_canary_runtime_unhealthy',
              statusCode: 409,
              retryAfterSeconds: 0
            });
          }
        } else {
          const admissionGuard = adaptive
            ? () => {
                if (admissionSignal.aborted || !readyForAdmission()) {
                  throw Object.assign(new Error('runtime admission yielded to higher priority work'), {
                    code: 'REQUEST_ADMISSION_DEFERRED'
                  });
                }
                return true;
              }
            : null;
          while (true) {
            if (adaptive) {
              await requestScheduler.waitFor(schedulingLease, readyForAdmission, admissionSignal);
            }
            try {
              await ensureRuntime(resolved.model.runtime, {
                signal: admissionSignal,
                alternativeAvailable: resolved.routeSelection?.readyAlternativeAvailable === true,
                allowEviction: resolved.model.kind !== 'embedding',
                deploymentFenceToken: req.deploymentFenceToken ?? null,
                adaptive,
                admissionGuard,
                waitForCapacity: adaptive
                  ? (timeoutMs) => requestScheduler.waitForChange({ signal: admissionSignal, timeoutMs })
                  : null
              });
              return await runInSlot();
            } catch (error) {
              if (!adaptive || runtimeStartedAt != null || !STARTUP_WAIT_CODES.has(error?.code)) throw error;
              if (error.code !== 'REQUEST_ADMISSION_DEFERRED') {
                // A coalesced legacy recovery can still report admission busy
                // or preempted. Wait for its lifecycle to settle, then retry
                // under the same scheduling lease without poisoning routing.
                await waitForRequest(runtimeManager.admissionQueue ?? Promise.resolve(), admissionSignal);
                await waitForRequest(new Promise((resolve) => setTimeout(resolve, 25)), admissionSignal);
              }
            }
          }
        }
        return runInSlot();
      });
      const status = result?.status ?? 200;
      const outcome = {
        id: connectionId,
        route,
        model: resolved.model.id,
        requestedModel: resolved.requestedId,
        upstreamModel: resolved.model.upstreamModel,
        kind: resolved.model.kind ?? 'chat',
        backend: resolved.model.backend,
        runtime: resolved.model.runtime,
        resolvedModel: resolved.resolvedId,
        failoverAttempt: resolved.routeSelection?.attempt,
        failoverTargets: resolved.routeSelection?.members,
        failoverReason: resolved.routeSelection?.reason,
        failedOver: resolved.routeSelection?.usedAlternative === true,
        target: resolved.model.selectedTarget,
        node: resolved.model.selectedNode,
        caller: requestCallerLabel(req),
        ...attribution,
        status,
        ok: status >= 200 && status < 400,
        stream: result?.stream ?? stream,
        durationMs: Date.now() - started,
        runtimeDurationMs: runtimeStartedAt == null ? 0 : Date.now() - runtimeStartedAt,
        queueWaitMs: queueStartedAt == null ? null : (runtimeStartedAt ?? Date.now()) - queueStartedAt,
        firstContentMs: result?.firstContentMs ?? timing.firstContentMs,
        lastContentMs: result?.lastContentMs ?? timing.lastContentMs,
        responseBytes: result?.responseBytes ?? 0,
        requestBytes,
        usage: result?.usage ?? null
      };
      metrics.record(outcome);
      noteRuntimeRequestOutcome(resolved.model.runtime, outcome);
      if (!deploymentCanary) clusterCoordinator.noteTargetOutcome(resolved, outcome);
      return result;
    } catch (error) {
      const status = client.closed
        ? 499
        : clientClosedStatus(error) ||
          errorStatusCode(error) ||
          (error instanceof PromptTooLargeError || error instanceof StructuredOutputError ? error.statusCode : 0) ||
          502;
      const outcome = {
        id: connectionId,
        route,
        model: resolved.model.id,
        requestedModel: resolved.requestedId,
        upstreamModel: resolved.model.upstreamModel,
        kind: resolved.model.kind ?? 'chat',
        backend: resolved.model.backend,
        runtime: resolved.model.runtime,
        resolvedModel: resolved.resolvedId,
        failoverAttempt: resolved.routeSelection?.attempt,
        failoverTargets: resolved.routeSelection?.members,
        failoverReason: resolved.routeSelection?.reason,
        failedOver: resolved.routeSelection?.usedAlternative === true,
        target: resolved.model.selectedTarget,
        node: resolved.model.selectedNode,
        caller: requestCallerLabel(req),
        ...attribution,
        status,
        ok: false,
        // Binary generation is not progress-observable before artifact headers.
        stream: stream && (!binaryResponse || res.headersSent),
        durationMs: Date.now() - started,
        runtimeDurationMs: runtimeStartedAt == null ? 0 : Date.now() - runtimeStartedAt,
        queueWaitMs: queueStartedAt == null ? null : (runtimeStartedAt ?? Date.now()) - queueStartedAt,
        firstContentMs: timing.firstContentMs,
        lastContentMs: timing.lastContentMs,
        responseBytes: forwardedBytes,
        requestBytes,
        error: error?.message ?? String(error),
        errorCode: error?.code,
        interrupted: error?.code === 'INTERACTIVE_PRIORITY',
        upstreamGenerationId: error?.upstreamGenerationId,
        upstreamHeadersReceived: error?.upstreamHeadersReceived
      };
      metrics.record(outcome);
      noteRuntimeRequestOutcome(resolved.model.runtime, outcome);
      if (!deploymentCanary) clusterCoordinator.noteTargetOutcome(resolved, outcome);
      if (status === 499 || isClientClosedError(error)) {
        if (binaryResponse && res.headersSent) res.destroy();
        else endResponseWithError(res, error, { stream: stream && !binaryResponse, config, status: 499 });
        return {
          status: 499,
          stream,
          responseBytes: 0,
          usage: null
        };
      }
      if (
        deferUnsentErrors &&
        !res.headersSent &&
        !res.writableEnded &&
        !res.destroyed &&
        shouldFailoverModelRequest(error, res)
      ) {
        throw error;
      }
      if (binaryResponse && res.headersSent) {
        // A partial artifact cannot carry an SSE error suffix or a clean EOF.
        res.destroy();
        return { status, stream: true, responseBytes: forwardedBytes, usage: null, error: error.message };
      }
      // Upstream death mid-stream (Metal abort, connection reset): finish SSE/JSON without
      // rethrowing into the outer handler (which would try writeHead again and crash Node).
      if (res.headersSent || (stream && !binaryResponse)) {
        endResponseWithError(res, error, {
          stream: true,
          config,
          status
        });
        return {
          status,
          stream: true,
          responseBytes: 0,
          usage: null,
          error: error?.message ?? String(error),
          interrupted: error?.code === 'INTERACTIVE_PRIORITY'
        };
      }
      throw error;
    } finally {
      clearWatchdogTimer();
      clearAdmissionTimer();
      rateLimitRelease();
      schedulingLease?.release();
      metrics.end(connectionId);
      client.dispose();
    }
  }

  async function recordModelRequestWithFailover({ route, modelId, stream, req, res, kind = 'chat', request = {} }, fn) {
    req.foregroundPrioritySignal?.throwIfAborted();
    const deploymentCanary = req.deploymentCanary ?? null;
    let candidates = await resolveRequestModels(modelId, request, {
      suppressRecovery: Boolean(deploymentCanary),
      deploymentFenceToken: req.deploymentFenceToken ?? null
    });
    if (!candidates.length) throw new UnknownModelError(modelId);
    if (deploymentCanary) {
      const candidate = candidates[0];
      const model = candidate?.model ?? {};
      const runtimeId = model.runtime;
      const runtime = runtimeId ? config.runtimes?.[runtimeId] : null;
      const placementNode = runtime?.node ?? runtime?.placement?.node ?? null;
      const selectedNode = model.selectedNode ?? null;
      const localTarget = !selectedNode || clusterCoordinator.isLocalNode(selectedNode);
      const localPlacement = !placementNode || clusterCoordinator.isLocalNode(placementNode);
      const placement = runtime ? runtimePlacement(runtime, config) : null;
      const localDistributedHead =
        placement?.mode !== 'distributed' ||
        placement.members.some(
          (member) => member.role === 'head' && (!member.node || clusterCoordinator.isLocalNode(member.node))
        );
      const federatedBackend = isFederatedGatewayBackend(config, model.backend);
      const localBackend = isLoopbackBackend(candidate?.backend) && !federatedBackend;
      const concreteLocal =
        candidates.length === 1 &&
        candidate?.alias == null &&
        candidate?.aliasMemberCount === 1 &&
        candidate?.requestedId === candidate?.resolvedId &&
        (!Array.isArray(model.targets) || model.targets.length <= 1) &&
        Boolean(runtimeId && runtime?.enabled === true) &&
        localDistributedHead &&
        localTarget &&
        localPlacement &&
        localBackend &&
        !candidate?.backend?.openrouterProvider &&
        !model.provider;
      if (!concreteLocal) {
        throw new DeploymentFenceError(
          'deployment canary requires one exact model mapped to one healthy local runtime',
          {
            code: 'deployment_fence_canary_target_invalid',
            statusCode: 409,
            retryAfterSeconds: 0,
            details: {
              requestedModel: candidate?.requestedId ?? modelId,
              resolvedModel: candidate?.resolvedId ?? null,
              runtime: runtimeId ?? null,
              candidates: candidates.length,
              alias: candidate?.alias != null,
              multiTarget: Array.isArray(model.targets) && model.targets.length > 1,
              distributedHeadLocal: localDistributedHead,
              federatedBackend,
              localBackend,
              provider: Boolean(candidate?.backend?.openrouterProvider || model.provider)
            }
          }
        );
      }
      candidates = [candidate];
    }
    // Re-rank immediately before begin() so concurrent resolutions observe work
    // admitted by earlier requests rather than stampeding the same fast member.
    if (candidates[0].alias?.strategy === 'fastest') {
      const ready = candidates.filter((candidate) => Object.hasOwn(candidate, 'performanceScoreMs'));
      const ranked = performanceSampler.rank(ready, {
        metric: candidates[0].alias.performanceMetric,
        outputTokens:
          Number(request.max_completion_tokens ?? request.max_tokens ?? request.max_output_tokens) > 0
            ? Number(request.max_completion_tokens ?? request.max_tokens ?? request.max_output_tokens)
            : 256,
        runtimes: routingStatusCache.value?.runtimes ?? {}
      });
      candidates = [
        ...ranked,
        ...candidates.filter((candidate) => !Object.hasOwn(candidate, 'performanceScoreMs'))
      ].map((candidate, index) => ({
        ...candidate,
        routeSelection: {
          ...candidate.routeSelection,
          attempt: index + 1,
          readyAlternativeAvailable: index < ranked.length - 1,
          estimatedCompletionMs: candidate.performanceScoreMs
        }
      }));
    }
    if ((candidates[0].model.kind ?? 'chat') !== kind) {
      sendJson(
        res,
        400,
        errorBody(`model ${candidates[0].requestedId} is not a ${kind} model`, {
          code: 'wrong_model_kind',
          model: candidates[0].requestedId
        })
      );
      return;
    }
    for (const [index, resolved] of candidates.entries()) {
      const hasNext = index < candidates.length - 1;
      const gate = targetGate(resolved);
      if (!gate.allowed) {
        if (hasNext) {
          logger.warn?.(`model target bypass ${resolved.requestedId}: ${resolved.resolvedId} (${gate.error.message})`);
          continue;
        }
        throw gate.error;
      }
      try {
        const result = await recordModelRequest(
          { route, resolved, stream, req, res },
          (context) => fn(resolved, { ...context, hasNext }),
          { deferUnsentErrors: hasNext }
        );
        if (deploymentCanary) {
          releaseTargetProbe(resolved);
        } else if (result?.interrupted === true) {
          releaseTargetProbe(resolved);
        } else if (MODEL_FAILOVER_STATUS_CODES.has(Number(result?.status))) {
          noteTargetFailure(
            resolved,
            Object.assign(new Error(`upstream status ${result.status}`), { statusCode: result.status })
          );
        } else {
          noteTargetSuccess(resolved);
        }
        return result;
      } catch (error) {
        if (deploymentCanary) {
          releaseTargetProbe(resolved);
          throw error;
        }
        if (error instanceof ModelRateLimitError) {
          // A route-level limit rejection says nothing about target health; do
          // not poison the target backoff or attempt failover past the cap.
          releaseTargetProbe(resolved);
          throw error;
        }
        if (isQueueBackpressureError(error)) releaseTargetProbe(resolved);
        else if (shouldFailoverModelRequest(error, res)) noteTargetFailure(resolved, error);
        else if (!isClientClosedError(error)) noteTargetSuccess(resolved);
        else releaseTargetProbe(resolved);
        if (!hasNext || !shouldFailoverModelRequest(error, res)) throw error;
        logger.warn?.(
          `model failover ${resolved.requestedId}: ${resolved.resolvedId} -> ${candidates[index + 1].resolvedId} (${error?.message ?? error})`
        );
      }
    }
    throw new UnknownModelError(modelId);
  }

  function inferenceGatewayHeaders(req, resolved) {
    if (!isFederatedGatewayBackend(config, resolved.model.backend)) return {};
    const requestClass = req.lloomRequestClass ?? classifyRequest(req);
    return { 'x-lloom-request-class': requestClass };
  }

  // The single egress policy for model requests. It runs after protocol
  // translation, so Chat, Responses, Anthropic and media routes, streaming or
  // not, share it. Embeddings and transcriptions are never rewritten: changing
  // their input changes the vectors, and a transcription payload is audio.
  function egressBody(resolved, path, body) {
    if (UNREDACTED_EGRESS_PATHS.has(path) || !shouldRedactEgress(config, resolved.model.backend, resolved.backend)) {
      return body;
    }
    const result = redactEgressBody(body);
    if (result.count) {
      logger.info?.(`egress redaction: replaced ${result.count} secret(s) for backend ${resolved.model.backend}`);
    }
    return result.body;
  }

  function fetchModelUpstream(req, resolved, { path, body, ...options }) {
    return fetchUpstream({
      ...options,
      headers: inferenceGatewayHeaders(req, resolved),
      backend: resolved.backend,
      path,
      body: egressBody(resolved, path, body)
    });
  }

  async function handleOpenAIChat(req, res, { bodyOverride = null } = {}) {
    const body = bodyOverride ?? (await readJson(req));
    return recordModelRequestWithFailover(
      {
        route: '/v1/chat/completions',
        modelId: body.model ?? config.defaults?.chatModel,
        request: body,
        stream: body.stream === true,
        req,
        res
      },
      async (resolved, { signal, timing, progress, watchdog }) => {
        assertPromptWithinBudget(resolved, body, { logger });
        watchdog.arm();
        if (req.deploymentCanary && body.stream === true) {
          throw new DeploymentFenceError('deployment canary requires a buffered response', {
            code: 'deployment_fence_canary_stream_unsupported',
            statusCode: 400,
            retryAfterSeconds: 0
          });
        }
        // Normalize history so reasoning_content is OpenAI-shaped before MTPLX render.
        const normalizedRequest = prepareStructuredOutputForBackend(
          translateReasoningEffortForBackend(normalizeOpenAIChatRequestBody(body), resolved),
          resolved
        );
        if (req.deploymentCanary) {
          const timeoutController = new AbortController();
          const timeout = setTimeout(() => timeoutController.abort(), DEPLOYMENT_CANARY_TIMEOUT_MS);
          const canarySignal = AbortSignal.any([signal, timeoutController.signal]);
          try {
            const upstream = await fetchModelUpstream(req, resolved, {
              path: '/v1/chat/completions',
              signal: canarySignal,
              body: {
                ...normalizedRequest.body,
                model: resolved.model.upstreamModel
              }
            });
            if (!upstream.ok) {
              // Avoid opening an SSE response for an already-failed upstream.
              throw await upstreamStatusError(upstream);
            }
            const responseBody = await readDeploymentCanaryBody(upstream, {
              signal: canarySignal,
              maxBytes: DEPLOYMENT_CANARY_MAX_RESPONSE_BYTES
            });
            if (!responseBody.length) {
              throw new DeploymentFenceError('deployment canary returned an empty response', {
                code: 'deployment_fence_canary_empty_response',
                statusCode: 502,
                retryAfterSeconds: 0
              });
            }
            parseDeploymentCanaryCompletion(responseBody);
            const contentType = String(upstream.headers.get('content-type') ?? '').toLowerCase();
            return {
              status: upstream.status,
              stream: false,
              responseBytes: responseBody.length,
              usage: usageFromJsonBuffer(responseBody, { 'content-type': contentType }),
              responseFinished: true,
              canary: {
                healthy: true,
                fenced: true,
                privileged: true,
                aliasUsed: false,
                cloudFallback: false,
                source: 'local',
                gatewayModelId: resolved.requestedId,
                runtimeId: resolved.model.runtime,
                responseStatus: upstream.status,
                responseFinished: true
              }
            };
          } catch (error) {
            if (timeoutController.signal.aborted) {
              throw new DeploymentFenceError('deployment canary timed out', {
                code: 'deployment_fence_canary_timeout',
                statusCode: 504,
                retryAfterSeconds: 0,
                details: { timeoutMs: DEPLOYMENT_CANARY_TIMEOUT_MS }
              });
            }
            throw error;
          } finally {
            clearTimeout(timeout);
          }
        }
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/chat/completions',
          signal,
          body: {
            ...normalizedRequest.body,
            model: resolved.model.upstreamModel
          }
        });
        if (!upstream.ok) {
          // Avoid opening an SSE response for an already-failed upstream.
          throw await upstreamStatusError(upstream);
        }
        return body.stream === true
          ? proxyOpenAIChatStream(res, upstream, resolved.requestedId, { signal, timing, progress, corsConfig: config })
          : proxyOpenAIChatResponse(res, upstream, resolved.requestedId, {
              signal,
              timing,
              progress,
              structuredOutput: normalizedRequest.output,
              corsConfig: config
            });
      }
    );
  }

  async function handleOpenAIImages(req, res) {
    const body = await readJson(req);
    const modelId = body.model ?? config.defaults?.imageModel;
    const resolved = await resolveRequestModel(modelId);
    if ((resolved.model.kind ?? 'chat') !== 'image') {
      sendJson(
        res,
        400,
        errorBody(`model ${resolved.requestedId} is not an image-generation model`, {
          code: 'wrong_model_kind',
          model: resolved.requestedId
        })
      );
      return;
    }
    await recordModelRequest(
      {
        route: '/v1/images/generations',
        resolved,
        stream: false,
        req,
        res
      },
      async ({ signal, timing, watchdog }) => {
        watchdog.arm();
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/images/generations',
          signal,
          dispatcher: longRunningMediaDispatcher,
          body: prepareImageRequest(resolved.backend.baseUrl, resolved.model.upstreamModel, body)
        });
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  async function handleOpenAIImageEdits(req, res) {
    const type = contentType(req);
    if (!/^multipart\/form-data\b/i.test(type)) {
      sendJson(
        res,
        400,
        errorBody('image edit request must use multipart/form-data', {
          code: 'invalid_content_type'
        })
      );
      return;
    }

    const raw = await readBodyBuffer(req);
    const modelId = multipartTextField(raw, type, 'model') ?? config.defaults?.imageModel;
    const resolved = await resolveRequestModel(modelId);
    if ((resolved.model.kind ?? 'chat') !== 'image') {
      sendJson(
        res,
        400,
        errorBody(`model ${resolved.requestedId} is not an image-generation model`, {
          code: 'wrong_model_kind',
          model: resolved.requestedId
        })
      );
      return;
    }
    const modelInputs = new Set(resolved.model.input ?? []);
    const modelCapabilities = new Set(resolved.model.capabilities ?? []);
    if (!modelInputs.has('image') && !modelCapabilities.has('image-editing')) {
      sendJson(
        res,
        400,
        errorBody(`model ${resolved.requestedId} does not support image editing`, {
          code: 'unsupported_model_capability',
          model: resolved.requestedId,
          capability: 'image-editing'
        })
      );
      return;
    }

    const isOpenRouterBackend = (() => {
      try {
        return new URL(resolved.backend.baseUrl).hostname === 'openrouter.ai';
      } catch {
        return false;
      }
    })();

    if (isOpenRouterBackend) {
      const prompt = multipartTextField(raw, type, 'prompt');
      if (!prompt) {
        sendJson(res, 400, errorBody('image edit request requires prompt', { code: 'invalid_multipart' }));
        return;
      }
      const images = multipartFileFields(raw, type, ['image', 'image[]']);
      if (!images.length) {
        sendJson(res, 400, errorBody('image edit request requires at least one image', { code: 'invalid_multipart' }));
        return;
      }
      const size = multipartTextField(raw, type, 'size');
      const responseFormat = multipartTextField(raw, type, 'response_format');
      const jsonBody = {
        model: resolved.model.upstreamModel,
        prompt,
        ...(size ? { size } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
        input_references: images.map((img) => {
          const mime = /^image\/(png|jpeg|webp)$/i.test(img.contentType) ? img.contentType : 'image/png';
          return {
            type: 'image_url',
            image_url: { url: `data:${mime};base64,${img.content.toString('base64')}` }
          };
        })
      };
      await recordModelRequest(
        {
          route: '/v1/images/edits',
          resolved,
          stream: false,
          req,
          res
        },
        async ({ signal, timing, watchdog }) => {
          watchdog.arm();
          const upstream = await fetchModelUpstream(req, resolved, {
            path: '/v1/images/generations',
            signal,
            dispatcher: longRunningMediaDispatcher,
            body: jsonBody
          });
          return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
        }
      );
      return;
    }

    let upstreamBody;
    try {
      upstreamBody = multipartWithTextField(raw, type, 'model', resolved.model.upstreamModel);
    } catch (error) {
      sendJson(
        res,
        400,
        errorBody(error?.message ?? 'invalid multipart request', {
          code: 'invalid_multipart'
        })
      );
      return;
    }

    await recordModelRequest(
      {
        route: '/v1/images/edits',
        resolved,
        stream: false,
        req,
        res
      },
      async ({ signal, timing, watchdog }) => {
        watchdog.arm();
        const upstream = await fetchRawUpstream({
          backend: resolved.backend,
          path: '/v1/images/edits',
          signal,
          dispatcher: longRunningMediaDispatcher,
          headers: { ...inferenceGatewayHeaders(req, resolved), 'content-type': type },
          body: upstreamBody
        });
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  async function handleOpenAIVideos(req, res) {
    let body = await readJson(req);
    const modelId = body.model ?? config.defaults?.videoModel;
    if (!modelId) {
      sendJson(res, 400, errorBody('video request requires model', { code: 'missing_model' }));
      return;
    }
    const resolved = await resolveRequestModel(modelId);
    if ((resolved.model.kind ?? 'chat') !== 'video') {
      sendJson(
        res,
        400,
        errorBody(`model ${resolved.requestedId} is not a video-generation model`, {
          code: 'wrong_model_kind',
          model: resolved.requestedId
        })
      );
      return;
    }
    if (!resolved.backend.videoProvider) body = prepareVideoRequest(resolved.model.upstreamModel, body);
    await recordModelRequest(
      {
        route: '/v1/videos/generations',
        resolved,
        stream: false,
        req,
        res
      },
      async ({ signal, timing, watchdog }) => {
        watchdog.arm();
        if (resolved.backend.videoProvider) {
          const upstream = await generateProviderVideo({
            backend: resolved.backend,
            body: egressBody(resolved, '/v1/videos/generations', { ...body, model: resolved.model.upstreamModel }),
            signal,
            timeoutMs: resolved.backend.timeoutMs ?? 600000
          });
          return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
        }
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/videos/generations',
          signal,
          dispatcher: longRunningMediaDispatcher,
          body: {
            ...body,
            model: resolved.model.upstreamModel
          }
        });
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  async function handleOpenAIAudioGenerations(req, res) {
    const body = await readJson(req);
    const modelId = body.model ?? config.defaults?.audioGenerationModel;
    if (!modelId) {
      sendJson(res, 400, errorBody('audio generation request requires model', { code: 'missing_model' }));
      return;
    }
    const resolved = await resolveRequestModel(modelId);
    if ((resolved.model.kind ?? 'chat') !== 'audio_generation') {
      sendJson(
        res,
        400,
        errorBody(`model ${resolved.requestedId} is not an audio generation model`, {
          code: 'wrong_model_kind',
          model: resolved.requestedId
        })
      );
      return;
    }
    await recordModelRequest(
      {
        route: '/v1/audio/generations',
        resolved,
        stream: true,
        binaryResponse: true,
        req,
        res
      },
      async ({ signal, timing, progress, watchdog }) => {
        if (resolved.backend.audioProvider) {
          const upstream = await generateProviderAudio({
            backend: resolved.backend,
            fetchFn: undiciFetch,
            dispatcher: upstreamDispatcher ?? longRunningMediaDispatcher,
            body: egressBody(resolved, '/v1/audio/generations', { ...body, model: resolved.model.upstreamModel }),
            signal,
            timeoutMs: resolved.backend.timeoutMs ?? 600000
          });
          // The provider stream is fully validated before this point, so the
          // assembled artifact is written as a buffered binary response.
          return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
        }
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/audio/generations',
          signal,
          dispatcher: longRunningMediaDispatcher,
          body: {
            ...body,
            model: resolved.model.upstreamModel
          }
        });
        // Generation may take minutes without output; start the stall watchdog
        // only when the artifact response begins, then track each binary chunk.
        watchdog.arm();
        return proxyRawResponseStreaming(res, upstream, { signal, timing, progress, corsConfig: config });
      }
    );
  }

  async function handleOpenAIEmbeddings(req, res) {
    const body = await readJson(req);
    const modelId = body.model ?? config.defaults?.embeddingModel;
    if (!modelId) {
      sendJson(
        res,
        400,
        errorBody('embedding request requires model', {
          code: 'missing_model'
        })
      );
      return;
    }
    await recordModelRequestWithFailover(
      {
        route: '/v1/embeddings',
        modelId,
        stream: false,
        req,
        res,
        kind: 'embedding'
      },
      async (resolved, { signal, timing, watchdog, hasNext }) => {
        watchdog.arm();
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/embeddings',
          signal,
          body: {
            ...body,
            model: resolved.model.upstreamModel
          }
        });
        if (!upstream.ok && hasNext && MODEL_FAILOVER_STATUS_CODES.has(upstream.status)) {
          throw await upstreamStatusError(upstream);
        }
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  // Token counting for backends that render a chat template. SparkGLM's Atlas
  // engine answers `POST /tokenize` with `{tokens, count}` and applies the same
  // template serving uses, so the count matches what a chat request of the same
  // messages will really render. The gateway passes the body through untouched
  // (including `chat_template_kwargs`) because altering it would change the count
  // this endpoint exists to report.
  //
  // The upstream path is the backend's own route, not the gateway path: an
  // OpenAI-typed backend already carries `/v1` in its baseUrl, and `upstreamUrl`
  // only strips a `/v1/` prefix when the baseUrl lacks one. Passing `/v1/tokenize`
  // here would therefore request `…/v1/v1/tokenize` and 404.
  async function handleOpenAITokenize(req, res) {
    const body = await readJson(req);
    const modelId = body.model ?? config.defaults?.chatModel;
    if (body.prompt == null && body.messages == null) {
      sendJson(
        res,
        400,
        errorBody("tokenize request requires 'prompt' or 'messages'", {
          code: 'missing_input'
        })
      );
      return;
    }
    if (!modelId) {
      sendJson(
        res,
        400,
        errorBody('tokenize request requires model', {
          code: 'missing_model'
        })
      );
      return;
    }
    await recordModelRequestWithFailover(
      {
        route: '/v1/tokenize',
        modelId,
        stream: false,
        req,
        res
      },
      async (resolved, { signal, timing, watchdog, hasNext }) => {
        watchdog.arm();
        const upstream = await fetchModelUpstream(req, resolved, {
          // Absolute URL: `fetchUpstream` passes it through untouched, which is
          // what keeps the request off the backend's `/v1` base path.
          path: tokenizeUpstreamUrl(resolved.backend),
          signal,
          body: {
            ...body,
            model: resolved.model.upstreamModel
          }
        });
        if (!upstream.ok && hasNext && MODEL_FAILOVER_STATUS_CODES.has(upstream.status)) {
          throw await upstreamStatusError(upstream);
        }
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  async function resolveSpeechModelOrError(modelId) {
    try {
      const resolved = await resolveRequestModel(modelId);
      if ((resolved.model.kind ?? 'chat') !== 'audio_speech') {
        const error = new Error(`model ${resolved.requestedId} is not a speech model`);
        error.code = 'wrong_model_kind';
        error.modelId = resolved.requestedId;
        throw error;
      }
      return { resolved: { ...resolved, tts: resolveTtsDescriptor(resolved.model) } };
    } catch (error) {
      if (error?.code === 'wrong_model_kind') {
        return {
          error: errorBody(error.message, {
            code: 'wrong_model_kind',
            model: error.modelId
          })
        };
      }
      if (error instanceof UnknownModelError || error?.code === 'unknown_model') {
        return {
          error: errorBody(error.message, {
            code: 'unknown_model',
            model: error.modelId
          })
        };
      }
      throw error;
    }
  }

  function voicesRoot() {
    return config.paths?.voicesRoot ?? process.env.LLOOM_VOICES_ROOT ?? defaultVoicesRoot(process.env);
  }

  async function expandSpeechBody(body) {
    return resolveSpeechVoice(body, { voicesRoot: voicesRoot() });
  }

  async function proxySpeechJson(req, res, body, { profile = null } = {}) {
    const modelId = body.model ?? config.defaults?.speechModel;
    if (!modelId) {
      sendJson(
        res,
        400,
        errorBody('speech request requires model (or an installed voice profile)', {
          code: 'missing_model'
        })
      );
      return;
    }
    const { resolved, error } = await resolveSpeechModelOrError(modelId);
    if (error) {
      sendJson(res, error.error?.code === 'unknown_model' ? 404 : 400, error);
      return;
    }
    const normalized = normalizeSpeechRequestBody(body, {
      upstreamModel: resolved.model.upstreamModel
    });
    // Keep named profile id in voice for logging; clone backends ignore unknown speakers.
    if (profile?.id) normalized.voice = profile.id;
    // Opt-in low-latency streaming: only real PCM payloads can be streamed as
    // bytes (WAV needs a header with the final length). Any other combination
    // falls back to the buffered compatibility path so normal WAV is unchanged.
    const wantsStream = normalized.stream === true && String(normalized.response_format ?? '').toLowerCase() === 'pcm';
    normalized.stream = wantsStream;
    await recordModelRequest(
      {
        route: '/v1/audio/speech',
        resolved,
        stream: wantsStream,
        binaryResponse: wantsStream,
        req,
        res,
        voiceProfile: profile?.id ?? null
      },
      async ({ signal, timing, progress, watchdog }) => {
        watchdog.arm();
        const upstream =
          resolved.backend.audioProvider === 'openrouter'
            ? await generateProviderSpeech({
                backend: resolved.backend,
                body: egressBody(resolved, '/v1/audio/speech', normalized),
                signal,
                dispatcher: longRunningMediaDispatcher,
                timeoutMs: resolved.backend.timeoutMs ?? 180000
              })
            : await fetchModelUpstream(req, resolved, {
                path: '/v1/audio/speech',
                signal,
                body: normalized
              });
        if (wantsStream) {
          if (!upstream.ok) {
            // Let upstream validation errors (400/404/…) surface as buffered JSON
            // with their original status instead of a partial byte stream.
            return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
          }
          return proxyRawResponseStreaming(res, upstream, {
            signal,
            timing,
            progress,
            corsConfig: config
          });
        }
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  async function handleOpenAISpeech(req, res) {
    const type = contentType(req);

    // Multipart: may be raw clone upload OR named voice profile (+ optional overrides).
    if (/^multipart\/form-data\b/i.test(type)) {
      const raw = await readBodyBuffer(req);
      const fields = {
        model: multipartTextField(raw, type, 'model'),
        voice: multipartTextField(raw, type, 'voice'),
        input: multipartTextField(raw, type, 'input') ?? multipartTextField(raw, type, 'text'),
        instructions: multipartTextField(raw, type, 'instructions') ?? multipartTextField(raw, type, 'instruct'),
        instruct: multipartTextField(raw, type, 'instruct'),
        ref_text: multipartTextField(raw, type, 'ref_text') ?? multipartTextField(raw, type, 'refText'),
        language: multipartTextField(raw, type, 'language') ?? multipartTextField(raw, type, 'lang_code'),
        temperature: multipartTextField(raw, type, 'temperature'),
        top_p: multipartTextField(raw, type, 'top_p'),
        top_k: multipartTextField(raw, type, 'top_k'),
        repetition_penalty: multipartTextField(raw, type, 'repetition_penalty'),
        exaggeration: multipartTextField(raw, type, 'exaggeration'),
        cfg_weight: multipartTextField(raw, type, 'cfg_weight') ?? multipartTextField(raw, type, 'cfgWeight'),
        min_p: multipartTextField(raw, type, 'min_p'),
        language_id: multipartTextField(raw, type, 'language_id'),
        audio_prompt_path: multipartTextField(raw, type, 'audio_prompt_path'),
        response_format: multipartTextField(raw, type, 'response_format'),
        stream: multipartTextField(raw, type, 'stream') === 'true'
      };
      const expanded = await expandSpeechBody(fields);
      // Named profile: expand to JSON clone request (ref on disk) so clients only send voice+input.
      if (expanded.applied) {
        await proxySpeechJson(req, res, expanded.body, { profile: expanded.profile });
        return;
      }

      const modelId = fields.model ?? config.defaults?.speechModel;
      const { resolved, error } = await resolveSpeechModelOrError(modelId);
      if (error) {
        sendJson(res, error.error?.code === 'unknown_model' ? 404 : 400, error);
        return;
      }
      if (resolved.backend.audioProvider === 'openrouter') {
        await proxySpeechJson(req, res, { ...fields, model: modelId });
        return;
      }
      let upstreamBody;
      try {
        upstreamBody = multipartWithTextField(raw, type, 'model', resolved.model.upstreamModel);
        const instruct =
          multipartTextField(upstreamBody, type, 'instruct') ?? multipartTextField(upstreamBody, type, 'instructions');
        if (instruct != null) {
          upstreamBody = multipartWithTextField(upstreamBody, type, 'instruct', instruct);
          upstreamBody = multipartWithTextField(upstreamBody, type, 'instructions', instruct);
        }
      } catch (multipartError) {
        sendJson(
          res,
          400,
          errorBody(multipartError?.message ?? 'invalid multipart request', {
            code: 'invalid_multipart'
          })
        );
        return;
      }
      const multipartWantsStream =
        String(fields.stream ?? '').toLowerCase() === 'true' &&
        String(fields.response_format ?? '').toLowerCase() === 'pcm';
      await recordModelRequest(
        {
          route: '/v1/audio/speech',
          resolved,
          stream: multipartWantsStream,
          binaryResponse: multipartWantsStream,
          req,
          res
        },
        async ({ signal, timing, progress, watchdog }) => {
          watchdog.arm();
          if (multipartWantsStream) {
            const upstream = await fetchRawUpstream({
              backend: resolved.backend,
              path: '/v1/audio/speech',
              body: upstreamBody,
              signal,
              headers: {
                ...inferenceGatewayHeaders(req, resolved),
                'content-type': type
              }
            });
            if (!upstream.ok) {
              return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
            }
            return proxyRawResponseStreaming(res, upstream, {
              signal,
              timing,
              progress,
              corsConfig: config
            });
          }
          const upstream = await fetchRawUpstream({
            backend: resolved.backend,
            path: '/v1/audio/speech',
            body: upstreamBody,
            signal,
            headers: {
              ...inferenceGatewayHeaders(req, resolved),
              'content-type': type
            }
          });
          return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
        }
      );
      return;
    }

    if (!/^application\/json\b/i.test(type) && type) {
      sendJson(
        res,
        415,
        errorBody('speech request must use application/json or multipart/form-data', {
          code: 'unsupported_content_type'
        })
      );
      return;
    }

    const body = await readJson(req);
    const expanded = await expandSpeechBody(body);
    await proxySpeechJson(req, res, expanded.body, { profile: expanded.profile });
  }

  async function handleSpeechVoices(req, res, url) {
    const modelId = firstQueryParam(url.searchParams, ['model', 'model_id', 'model-id']);
    const profiles = await listVoiceProfiles({ voicesRoot: voicesRoot() });

    let modelVoices = null;
    if (modelId) {
      try {
        modelVoices = registry.voices(modelId);
      } catch {
        modelVoices = null;
      }
    } else {
      // Default speech model built-ins (CustomVoice list) plus all profiles.
      const defaultSpeech = config.defaults?.speechModel;
      if (defaultSpeech) {
        try {
          modelVoices = registry.voices(defaultSpeech);
        } catch {
          modelVoices = null;
        }
      }
    }

    sendJson(
      res,
      200,
      listVoicesDiscovery({
        profiles,
        modelVoices,
        modelId: modelId ?? config.defaults?.speechModel ?? null
      })
    );
  }

  async function handleSpeechSchema(req, res, url) {
    const modelId =
      firstQueryParam(url.searchParams, ['model', 'model_id', 'model-id']) ?? config.defaults?.speechModel;
    if (!modelId) {
      sendJson(
        res,
        400,
        errorBody('speech schema request requires model', {
          code: 'missing_model'
        })
      );
      return;
    }
    const { resolved, error } = await resolveSpeechModelOrError(modelId);
    if (error) {
      sendJson(res, error.error?.code === 'unknown_model' ? 404 : 400, error);
      return;
    }
    sendJson(res, 200, registry.speechSchema(resolved.requestedId));
  }

  function handleTranscriptionSchema(req, res, url) {
    const modelId =
      firstQueryParam(url.searchParams, ['model', 'model_id', 'model-id']) ?? config.defaults?.transcriptionModel;
    if (!modelId) {
      sendJson(
        res,
        400,
        errorBody('transcription schema request requires model', {
          code: 'missing_model'
        })
      );
      return;
    }
    try {
      sendJson(res, 200, registry.transcriptionSchema(modelId));
    } catch (error) {
      if (error?.code === 'wrong_model_kind' || error instanceof UnknownModelError) {
        sendJson(
          res,
          error instanceof UnknownModelError ? 404 : 400,
          errorBody(error.message, {
            code: error.code ?? 'unknown_model',
            model: error.modelId
          })
        );
        return;
      }
      throw error;
    }
  }

  async function handleSpeechCatalog(_req, res) {
    const profiles = await listVoiceProfiles({ voicesRoot: voicesRoot() });
    sendJson(res, 200, registry.speechCatalog({ voiceProfiles: profiles }));
  }

  async function handleAudioGenerationCatalog(_req, res) {
    sendJson(res, 200, registry.audioGenerationCatalog());
  }

  async function resolveTranscriptionModel(modelId) {
    if (!modelId) {
      return {
        error: errorBody('transcription request requires model', {
          code: 'missing_model'
        })
      };
    }
    const resolved = await resolveRequestModel(modelId);
    if ((resolved.model.kind ?? 'chat') !== 'audio_transcription') {
      return {
        error: errorBody(`model ${resolved.requestedId} is not a transcription model`, {
          code: 'wrong_model_kind',
          model: resolved.requestedId
        })
      };
    }
    return { resolved };
  }

  async function handleOpenAITranscription(req, res) {
    const type = contentType(req);
    if (/^application\/json\b/i.test(type)) {
      const body = await readJson(req);
      const { resolved, error } = await resolveTranscriptionModel(body.model ?? config.defaults?.transcriptionModel);
      if (error) {
        sendJson(res, 400, error);
        return;
      }
      await recordModelRequest(
        {
          route: '/v1/audio/transcriptions',
          resolved,
          stream: false,
          req,
          res
        },
        async ({ signal, timing, watchdog }) => {
          watchdog.arm();
          const upstream =
            resolved.backend.audioProvider === 'openrouter'
              ? await (() => {
                  const decoded = decodeAudioDataInput(body.audio ?? body.file);
                  if (!decoded?.buffer?.length) {
                    throw Object.assign(new Error('transcription request requires audio'), { statusCode: 400 });
                  }
                  return transcribeProviderAudio({
                    backend: resolved.backend,
                    audio: decoded.buffer,
                    mimeType: body.mime_type ?? decoded.mimeType,
                    filename: body.filename ?? '',
                    model: resolved.model.upstreamModel,
                    language: body.language ?? null,
                    prompt: body.prompt ?? null,
                    responseFormat: body.response_format ?? 'json',
                    signal,
                    dispatcher: longRunningMediaDispatcher,
                    timeoutMs: resolved.backend.timeoutMs ?? 180000
                  });
                })()
              : await fetchModelUpstream(req, resolved, {
                  path: '/v1/audio/transcriptions',
                  signal,
                  body: {
                    ...body,
                    model: resolved.model.upstreamModel
                  }
                });
          return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
        }
      );
      return;
    }

    if (!/^multipart\/form-data\b/i.test(type)) {
      sendJson(
        res,
        415,
        errorBody('transcription request must use multipart/form-data or application/json', {
          code: 'unsupported_content_type'
        })
      );
      return;
    }

    const raw = await readBodyBuffer(req);
    const modelId = multipartTextField(raw, type, 'model') ?? config.defaults?.transcriptionModel;
    const { resolved, error } = await resolveTranscriptionModel(modelId);
    if (error) {
      sendJson(res, 400, error);
      return;
    }
    if (resolved.backend.audioProvider === 'openrouter') {
      const audioFile = multipartFileField(raw, type, 'file');
      if (!audioFile?.content?.length) {
        sendJson(
          res,
          400,
          errorBody('transcription multipart request is missing file', {
            code: 'invalid_multipart'
          })
        );
        return;
      }
      const language = multipartTextField(raw, type, 'language');
      const prompt = multipartTextField(raw, type, 'prompt');
      const responseFormat = multipartTextField(raw, type, 'response_format') ?? 'json';
      await recordModelRequest(
        {
          route: '/v1/audio/transcriptions',
          resolved,
          stream: false,
          req,
          res
        },
        async ({ signal, timing, watchdog }) => {
          watchdog.arm();
          const upstream = await transcribeProviderAudio({
            backend: resolved.backend,
            audio: audioFile.content,
            mimeType: audioFile.contentType,
            filename: audioFile.filename,
            model: resolved.model.upstreamModel,
            language,
            prompt,
            responseFormat,
            signal,
            dispatcher: longRunningMediaDispatcher,
            timeoutMs: resolved.backend.timeoutMs ?? 180000
          });
          return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
        }
      );
      return;
    }
    let upstreamBody;
    try {
      upstreamBody = multipartWithTextField(raw, type, 'model', resolved.model.upstreamModel);
    } catch (error) {
      sendJson(
        res,
        400,
        errorBody(error?.message ?? 'invalid multipart request', {
          code: 'invalid_multipart'
        })
      );
      return;
    }
    await recordModelRequest(
      {
        route: '/v1/audio/transcriptions',
        resolved,
        stream: false,
        req,
        res
      },
      async ({ signal, timing, watchdog }) => {
        watchdog.arm();
        const upstream = await fetchRawUpstream({
          backend: resolved.backend,
          path: '/v1/audio/transcriptions',
          body: upstreamBody,
          signal,
          headers: {
            ...inferenceGatewayHeaders(req, resolved),
            'content-type': type
          }
        });
        return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
      }
    );
  }

  async function handleOpenAIResponses(req, res) {
    const body = await readJson(req);
    await recordModelRequestWithFailover(
      {
        route: '/v1/responses',
        modelId: body.model ?? config.defaults?.chatModel,
        request: body,
        stream: body.stream === true,
        req,
        res
      },
      async (resolved, { signal, timing, watchdog, progress, hasNext }) => {
        watchdog.arm();
        const normalizedRequest = prepareStructuredOutputForBackend(responsesToOpenAIChat(body, resolved), resolved);
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/chat/completions',
          signal,
          body: normalizedRequest.body
        });
        if (!upstream.ok && hasNext && MODEL_FAILOVER_STATUS_CODES.has(upstream.status)) {
          throw await upstreamStatusError(upstream);
        }
        if (body.stream === true) {
          if (!upstream.ok) return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
          return streamResponsesFromOpenAI(res, upstream, resolved.requestedId, {
            tools: body.tools,
            signal,
            timing,
            progress,
            writeSse,
            throwIfClientClosed,
            setCors: (r) => setCors(r, config),
            sseHeaders,
            markFirstContent
          });
        }
        const text = await upstream.text();
        throwIfClientClosed(signal, res);
        if (!upstream.ok) {
          setCors(res, config);
          res.writeHead(upstream.status, copyResponseHeaders(upstream));
          res.end(text);
          return {
            status: upstream.status,
            stream: false,
            responseBytes: Buffer.byteLength(text),
            usage: usageFromJsonText(text)
          };
        }
        const responseJson = normalizeStructuredOutputChatCompletion(JSON.parse(text), normalizedRequest.output);
        sendJson(res, 200, openAIToResponses(responseJson, resolved.requestedId, { tools: body.tools }));
        return {
          status: 200,
          stream: false,
          responseBytes: Buffer.byteLength(text),
          usage: metricUsageFromOpenAI(responseJson.usage)
        };
      }
    );
  }

  async function handleAnthropicMessages(req, res) {
    const body = await readJson(req);
    await recordModelRequestWithFailover(
      {
        route: '/v1/messages',
        modelId: body.model ?? config.defaults?.chatModel,
        request: body,
        stream: body.stream === true,
        req,
        res
      },
      async (resolved, { signal, timing, watchdog, progress, hasNext }) => {
        watchdog.arm();
        const upstream = await fetchModelUpstream(req, resolved, {
          path: '/v1/chat/completions',
          signal,
          body: anthropicMessagesToOpenAI(body, resolved)
        });
        if (!upstream.ok && hasNext && MODEL_FAILOVER_STATUS_CODES.has(upstream.status)) {
          throw await upstreamStatusError(upstream);
        }
        if (body.stream === true) {
          if (!upstream.ok) return proxyRawResponse(res, upstream, { signal, timing, corsConfig: config });
          return streamAnthropicFromOpenAI(res, upstream, resolved.requestedId, {
            signal,
            timing,
            progress,
            writeSse,
            throwIfClientClosed,
            setCors: (r) => setCors(r, config),
            sseHeaders,
            markFirstContent
          });
        }
        const text = await upstream.text();
        throwIfClientClosed(signal, res);
        if (!upstream.ok) {
          setCors(res, config);
          res.writeHead(upstream.status, copyResponseHeaders(upstream));
          res.end(text);
          return {
            status: upstream.status,
            stream: false,
            responseBytes: Buffer.byteLength(text),
            usage: usageFromJsonText(text)
          };
        }
        const responseJson = JSON.parse(text);
        sendJson(res, 200, openAIToAnthropic(responseJson, resolved.requestedId));
        return {
          status: 200,
          stream: false,
          responseBytes: Buffer.byteLength(text),
          usage: metricUsageFromOpenAI(responseJson.usage)
        };
      }
    );
  }

  async function handleSchedule(req, res, url) {
    if (!schedule) throw new ScheduleError(scheduleUnavailable, { code: 'schedule_unavailable', statusCode: 503 });
    if (req.method !== 'GET' || url.pathname.replace(/\/+$/, '') !== '/gateway/schedule')
      throw new ScheduleError('Sessions, reservations and jobs moved to Accord. Use the Accord skill or CLI.', {
        code: 'use_accord',
        statusCode: 410
      });
    sendJson(res, 200, await scheduleView(config, schedule));
  }

  async function handleRequest(req, res) {
    setCors(res, config);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
    let priorityLease;
    let deploymentLease;
    let releaseDeploymentLease;
    try {
      const auth = authorizeRequest(req, config, {
        method: req.method,
        pathname: url.pathname
      });
      if (!auth.ok) {
        sendJson(
          res,
          auth.status,
          errorBody(auth.message, {
            type: auth.status === 403 ? 'permission_error' : 'authentication_error',
            code: auth.code
          })
        );
        return;
      }

      deploymentLease = deploymentFence.requestAdmission({
        routeKind: auth.routeKind,
        method: req.method,
        pathname: url.pathname
      });
      req.deploymentFenceToken = deploymentLease.mutationToken ?? null;
      releaseDeploymentLease = () => {
        if (!deploymentLease) return;
        deploymentLease.release();
        if (releaseDeploymentLease) {
          res.off('finish', releaseDeploymentLease);
          res.off('close', releaseDeploymentLease);
        }
      };
      if (deploymentLease.id) {
        res.once('finish', releaseDeploymentLease);
        res.once('close', releaseDeploymentLease);
      }

      if (auth.routeKind === 'inference' && config.server?.inferenceEnabled === false) {
        sendJson(
          res,
          503,
          errorBody('this LLooM node is control-plane only; send inference to the cluster leader', {
            type: 'service_unavailable',
            code: 'worker_control_plane_only'
          }),
          { 'retry-after': '5' },
          config
        );
        return;
      }

      if (
        isStandby(config) &&
        (auth.routeKind === 'admin-write' ||
          (url.pathname.startsWith('/gateway/') && !['GET', 'HEAD'].includes(req.method)))
      ) {
        sendJson(
          res,
          403,
          errorBody('standby gateway is read-only; configuration changes require a controlled process restart', {
            type: 'permission_error',
            code: 'standby_read_only'
          }),
          {},
          config
        );
        return;
      }

      if (
        isStandby(config) &&
        auth.routeKind === 'inference' &&
        req.method === 'POST' &&
        ['/v1/web/search', '/v1/web/read'].includes(url.pathname)
      ) {
        sendJson(
          res,
          503,
          errorBody('inference-only standby gateways do not execute web functions', {
            type: 'service_unavailable',
            code: 'standby_endpoint_unsupported'
          }),
          { 'retry-after': '2' },
          config
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/health') {
        sendJson(res, 200, { ok: true, name: config.name ?? 'LLooM', pid: process.pid }, {}, config);
        return;
      }

      if (isDeploymentFencePath(url.pathname)) {
        requireDeploymentAdmin(req);
        if (req.method === 'GET' && url.pathname === '/gateway/deployment-fence/status') {
          sendJson(res, 200, deploymentFence.status(), {}, config);
          return;
        }
        if (req.method === 'POST' && url.pathname === '/gateway/deployment-fence/prepare') {
          const body = await readJson(req);
          const result = await deploymentFence.prepare({
            opId: body.opId ?? body.operationId,
            timeoutMs: body.timeoutMs
          });
          sendJson(res, 200, result, {}, config);
          return;
        }
        if (req.method === 'POST' && url.pathname === '/gateway/deployment-fence/release') {
          const body = await readJson(req);
          const result = await deploymentFence.release({
            opId: body.opId ?? body.operationId,
            generation: body.generation
          });
          sendJson(res, 200, result, {}, config);
          return;
        }
        if (req.method === 'POST' && url.pathname === '/gateway/deployment-fence/canary') {
          const body = await readJson(req);
          const opId = body.opId ?? body.operationId;
          const request = body.request;
          if (!request || typeof request !== 'object' || Array.isArray(request)) {
            throw Object.assign(new Error('deployment canary requires a request object'), { statusCode: 400 });
          }
          const canaryResult = await deploymentFence.runCanary({
            opId,
            generation: body.generation,
            run: async (context) => {
              req.deploymentCanary = context;
              try {
                const result = await handleOpenAIChat(req, res, { bodyOverride: request });
                return {
                  ...(result && typeof result === 'object' ? result : {}),
                  status: Number(result?.status ?? res.statusCode ?? 0),
                  ok:
                    typeof result?.ok === 'boolean'
                      ? result.ok
                      : Number(result?.status ?? res.statusCode ?? 0) >= 200 &&
                        Number(result?.status ?? res.statusCode ?? 0) < 400,
                  responseFinished: result?.responseFinished === true
                };
              } finally {
                req.deploymentCanary = null;
              }
            }
          });
          if (!canaryResult?.canary) {
            throw new DeploymentFenceError('deployment canary did not return a trusted receipt', {
              code: 'deployment_fence_canary_receipt_missing',
              statusCode: 502,
              retryAfterSeconds: 0
            });
          }
          sendJson(res, 200, canaryResult.canary, {}, config);
          return;
        }
        sendJson(res, 404, errorBody(`unknown deployment fence route: ${url.pathname}`, { code: 'not_found' }));
        return;
      }

      if (auth.routeKind === 'inference' && req.method === 'POST') req.lloomRequestClass = classifyRequest(req);
      if (auth.routeKind === 'inference' && req.method === 'POST' && requestScheduler.mode === 'interrupt') {
        priorityLease = foregroundPriority.begin(req.lloomRequestClass);
        req.foregroundPrioritySignal = priorityLease.signal;
        res.once('close', priorityLease.release);
      }

      if (req.method === 'GET' && url.pathname === '/gateway/security') {
        sendJson(res, 200, securityPublicStatus(config), {}, config);
        return;
      }

      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/gateway/dashboard')) {
        sendHtml(
          res,
          200,
          renderDashboardPage(),
          {
            'x-frame-options': 'DENY',
            'content-security-policy': "frame-ancestors 'none'; base-uri 'self'",
            'referrer-policy': 'same-origin'
          },
          config
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/v1/capabilities') {
        sendJson(
          res,
          200,
          { ...runtimeCapabilities, modelStatus: runtimeCapabilityModels(config), web: webFunctionStatus(config) },
          {},
          config
        );
        return;
      }
      if (req.method === 'POST' && ['/v1/web/search', '/v1/web/read'].includes(url.pathname)) {
        const name = url.pathname.split('/').at(-1);
        const body = await readJson(req);
        const controller = new AbortController();
        const onClose = () => {
          if (!res.writableEnded) controller.abort();
        };
        res.once('close', onClose);
        try {
          const result = await executeWebFunction(name, body, config, { signal: controller.signal });
          sendJson(res, result.status, result.body, result.headers || {}, config);
        } finally {
          res.off('close', onClose);
        }
        return;
      }

      if (req.method === 'GET' && url.pathname === '/v1/models') {
        sendJson(res, 200, {
          object: 'list',
          data: registry.openAIModels()
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/models') {
        sendJson(res, 200, {
          models: registry.catalogModels({ includeAliases: true })
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/routing') {
        const routes = routeProfileStatus(config);
        sendJson(res, 200, {
          aliases: config.aliases ?? {},
          defaults: config.defaults ?? {},
          routes,
          // Compatibility for clients that consumed the former profile-only
          // route listing.
          profiles: routes,
          targetBackoffs: targetBackoffStatus(),
          runtimeRecoveryBackoffs: runtimeRecoveryBackoffStatus(),
          rateLimits: rateLimitRegistry.status(),
          requestScheduling: requestScheduler.status()
        });
        return;
      }

      if (url.pathname === '/gateway/schedule' || url.pathname.startsWith('/gateway/schedule/')) {
        await handleSchedule(req, res, url);
        return;
      }

      const maintenanceMatch = url.pathname.match(/^\/gateway\/models\/([^/]+)\/(suspend|resume)$/);
      if (maintenanceMatch && req.method === 'POST') {
        const body = await readJson(req);
        const result = await modelMaintenance.run(decodeURIComponent(maintenanceMatch[1]), maintenanceMatch[2], {
          apply: body.apply ?? false,
          yes: body.yes ?? false,
          drainTimeoutMs: body.drainTimeoutMs ?? 300000,
          requestedBy:
            typeof body.requestedBy === 'string' && body.requestedBy.trim()
              ? body.requestedBy.trim().slice(0, 200)
              : undefined,
          requesterNode: runtimeRequesterNode(req, config)
        });
        sendJson(res, 200, result);
        return;
      }

      const routeProfileMatch = url.pathname.match(/^\/gateway\/routes\/([^/]+)\/profile$/);
      if (routeProfileMatch && req.method === 'POST') {
        const aliasId = decodeURIComponent(routeProfileMatch[1]);
        const body = await readJson(req);
        const result = await writeRouteProfile(config, aliasId, body.profile);
        if (result.changed) {
          reloadConfig();
          await reloadInFlight;
        }
        sendJson(res, 200, {
          ...result,
          route: routeProfileStatus(config, aliasId)[0] ?? null
        });
        return;
      }

      const routeMemberSuspensionMatch = url.pathname.match(
        /^\/gateway\/routes\/([^/]+)\/members\/([^/]+)\/suspension$/
      );
      if (routeMemberSuspensionMatch && req.method === 'POST') {
        const aliasId = decodeURIComponent(routeMemberSuspensionMatch[1]);
        const memberId = decodeURIComponent(routeMemberSuspensionMatch[2]);
        const body = await readJson(req);
        if (typeof body.suspended !== 'boolean') {
          sendJson(res, 400, errorBody('suspended must be a boolean', { code: 'bad_request' }));
          return;
        }
        const result = await writeRouteMemberSuspension(config, aliasId, memberId, body.suspended);
        if (result.changed) {
          reloadConfig();
          await reloadInFlight;
        }
        sendJson(res, 200, {
          ...result,
          route: routeProfileStatus(config, aliasId)[0] ?? null
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/fleet/profiles') {
        sendJson(res, 200, { ok: true, ...(await fleetProfiles.list()) });
        return;
      }
      const fleetProfileMatch = url.pathname.match(/^\/gateway\/fleet\/profiles\/([^/]+)$/);
      if (fleetProfileMatch) {
        const name = decodeURIComponent(fleetProfileMatch[1]);
        if (req.method === 'GET') {
          sendJson(res, 200, { ok: true, ...(await fleetProfiles.plan(name)) });
          return;
        }
        if (req.method === 'POST') {
          const body = await readJson(req);
          for (const key of Object.keys(body))
            if (!['yes', 'description', 'overwrite'].includes(key))
              throw Object.assign(new Error('Fleet profile accepts only yes, description, and overwrite.'), {
                statusCode: 400
              });
          const isApply = url.searchParams.get('apply') === '1';
          const result = isApply
            ? await fleetProfiles.apply(name, { yes: body.yes })
            : await fleetProfiles.save(name, {
                yes: body.yes,
                description: body.description,
                overwrite: body.overwrite
              });
          if (isApply) {
            reloadConfig();
            await reloadInFlight;
          }
          sendJson(res, 200, { ok: true, ...result });
          return;
        }
      }

      if (req.method === 'GET' && url.pathname === '/gateway/status') {
        const runtimeStatus = await runtimeManager.status({
          // Process sampling (ps, lsof, footprint probing) runs only when the
          // memory scene asks for it; plain status polls skip the cost.
          includeMemoryUsage: url.searchParams.get('memoryUsage') === '1'
        });
        const clustered = Object.keys(config.cluster?.nodes ?? {}).length > 0;
        const localRuntimeStatus = clustered
          ? {
              runtimes: Object.fromEntries(
                Object.entries(runtimeStatus.runtimes ?? {}).filter(
                  ([, runtime]) => runtime.remote !== true && runtime.distributed !== true
                )
              ),
              events: runtimeStatus.events
            }
          : runtimeStatus;
        const fenceStatus = deploymentFence.status();
        sendJson(res, 200, {
          ok: true,
          protocol: 1,
          gatewayProtocol: 1,
          serviceActive: true,
          atomicLayout: fenceStatus.identity?.atomicLayout === true,
          releaseIdentity: fenceStatus.releaseIdentity,
          loadedIdentity: fenceStatus.releaseIdentity,
          runtimeSnapshot: runtimeStatus,
          preservationSnapshot: deploymentPreservationSnapshot(
            runtimeStatus,
            fenceStatus.identity?.release?.effectiveConfigSha256 ?? null
          ),
          server: config.server,
          gateway: standbyGatewayStatus(config),
          defaults: config.defaults,
          deploymentFence: fenceStatus,
          runtimeManager: runtimeStatus,
          requestScheduling: requestScheduler.status(),
          cluster: await clusterCoordinator.status({ localRuntimeStatus })
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/node') {
        sendJson(res, 200, {
          ok: true,
          node: await clusterCoordinator.localNodeStatus({
            includeMemoryUsage: url.searchParams.get('memoryUsage') === '1',
            includeInventory: url.searchParams.get('inventory') === '1'
          })
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/cluster') {
        sendJson(res, 200, {
          ok: true,
          cluster: await clusterCoordinator.status({ inventory: url.searchParams.get('inventory') === '1' })
        });
        return;
      }

      if (url.pathname.startsWith('/gateway/pool/')) {
        await handlePoolMembership(req, res, url);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/cluster/readiness') {
        const runtimeId = firstQueryParam(url.searchParams, ['runtime', 'runtime_id', 'runtime-id']);
        if (!runtimeId) {
          sendJson(
            res,
            400,
            errorBody('runtime is required', {
              code: 'invalid_request'
            })
          );
          return;
        }
        const readiness = await clusterCoordinator.runtimeReadiness(runtimeId, {
          includeFederation: queryBool(
            url.searchParams,
            ['include_federation', 'include-federation', 'includeFederation'],
            false
          )
        });
        sendJson(res, 200, { ok: readiness.readyForServing && readiness.readyForControl, ...readiness });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/runtimes/plan') {
        const runtimeStatus = await runtimeManager.status();
        runtimeStatus.cluster = await clusterCoordinator.status();
        sendJson(
          res,
          200,
          await createRuntimePolicyPlan(config, {
            requestedRuntimeId: firstQueryParam(url.searchParams, ['runtime', 'runtime_id', 'runtime-id']),
            status: runtimeStatus
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/profile') {
        const profile = await profileMachine();
        const validationErrors = validateMachineProfile(profile);
        if (validationErrors.length) {
          sendJson(
            res,
            500,
            errorBody('generated machine profile is invalid', {
              code: 'internal_error',
              validationErrors
            })
          );
          return;
        }
        sendJson(res, 200, profile, {
          'content-type': `${MACHINE_PROFILE_MEDIA_TYPE}; charset=utf-8`
        });
        return;
      }

      if (req.method === 'GET' && (url.pathname === '/gateway/integrations' || url.pathname === '/v1/integrations')) {
        const manifest = buildClientIntegrationManifest(
          config,
          registry.clientModels({
            kinds: ['chat', 'audio_speech', 'audio_generation', 'audio_transcription', 'image', 'video', 'embedding']
          })
        );
        const validationErrors = validateClientIntegrationManifest(manifest);
        if (validationErrors.length) {
          sendJson(
            res,
            500,
            errorBody('generated client integrations manifest is invalid', {
              code: 'internal_error',
              validationErrors
            })
          );
          return;
        }
        sendJson(res, 200, manifest, {
          'content-type': `${CLIENT_INTEGRATIONS_MEDIA_TYPE}; charset=utf-8`
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/integrations/status') {
        sendJson(
          res,
          200,
          await createClientIntegrationStatus(config, registry, {
            clientId: firstQueryParam(url.searchParams, ['client', 'client_id', 'client-id']) ?? 'all',
            home: firstQueryParam(url.searchParams, ['home']) ?? process.env.HOME,
            generatedRoot: firstQueryParam(url.searchParams, ['generated_root', 'generated-root'])
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/metrics') {
        const snapshot = metrics.snapshot({
          model: firstQueryParam(url.searchParams, ['model']),
          period: firstQueryParam(url.searchParams, ['period']) ?? 'all'
        });
        snapshot.host = await hostTelemetry.snapshot();
        sendJson(res, 200, snapshot);
        return;
      }

      const metricsModelMatch = url.pathname.match(/^\/gateway\/metrics\/models\/(.+)$/);
      if (req.method === 'GET' && metricsModelMatch) {
        sendJson(
          res,
          200,
          metrics.snapshot({
            model: decodeURIComponent(metricsModelMatch[1]),
            period: firstQueryParam(url.searchParams, ['period']) ?? 'all'
          })
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/setup/status') {
        if (standbyCommunityRequested(config, url.searchParams)) {
          sendStandbyEndpointUnsupported(res, config);
          return;
        }
        const noRuntimes = queryBool(url.searchParams, ['no_runtimes', 'no-runtimes'], false);
        const runtimes = firstQueryParam(url.searchParams, ['runtimes']);
        const recipeId = firstQueryParam(url.searchParams, ['recipe', 'recipe_id', 'recipe-id']);
        const communityContext = await communityStatusContextFromQuery(config, url.searchParams, { recipeId });
        const status = await createSetupStatus(config, {
          recipeId: communityContext.recipeId ?? recipeId,
          modelRoot: firstQueryParam(url.searchParams, ['model_root', 'model-root']),
          clientId: firstQueryParam(url.searchParams, ['client', 'client_id', 'client-id']) ?? 'all',
          statePath: firstQueryParam(url.searchParams, ['state', 'state_path', 'state-path']),
          generatedRoot: firstQueryParam(url.searchParams, ['generated_root', 'generated-root']),
          home: firstQueryParam(url.searchParams, ['home']),
          recipesRoot:
            communityContext.recipesRoot ?? firstQueryParam(url.searchParams, ['recipes_root', 'recipes-root']),
          recipeDocuments: communityContext.recipeDocuments,
          backendCatalogPath:
            communityContext.backendCatalogPath ??
            firstQueryParam(url.searchParams, [
              'backend_catalog',
              'backend-catalog',
              'backend_catalog_path',
              'backend-catalog-path'
            ]),
          includeRuntimes:
            runtimes == null ? !noRuntimes : !['0', 'false', 'no', 'off'].includes(runtimes.toLowerCase())
        });
        const community = communityStatusSummary(communityContext);
        if (community) status.community = community;
        sendJson(res, 200, redactSecretValues(status));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/doctor') {
        if (standbyCommunityRequested(config, url.searchParams)) {
          sendStandbyEndpointUnsupported(res, config);
          return;
        }
        const scopedRuntimeId = firstQueryParam(url.searchParams, ['runtime', 'runtime_id', 'runtime-id']);
        if (scopedRuntimeId) {
          const readiness = await clusterCoordinator.runtimeReadiness(scopedRuntimeId, {
            includeFederation: queryBool(
              url.searchParams,
              ['include_federation', 'include-federation', 'includeFederation'],
              false
            )
          });
          sendJson(
            res,
            200,
            redactSecretValues({ ok: readiness.readyForServing && readiness.readyForControl, ...readiness })
          );
          return;
        }
        const options = doctorOptionsFromQuery(url.searchParams);
        const communityContext = await communityStatusContextFromQuery(config, url.searchParams, {
          recipeId: options.recipeId
        });
        const report = await createDoctorReport(config, {
          ...options,
          recipeId: communityContext.recipeId ?? options.recipeId,
          benchmarksRoot: communityContext.benchmarksRoot ?? options.benchmarksRoot,
          benchmarkDocuments: communityContext.benchmarkDocuments,
          recipesRoot: communityContext.recipesRoot ?? options.recipesRoot,
          recipeDocuments: communityContext.recipeDocuments,
          backendCatalogPath: communityContext.backendCatalogPath ?? options.backendCatalogPath
        });
        const community = communityStatusSummary(communityContext);
        if (community) report.community = community;
        sendJson(res, 200, redactSecretValues(report));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/onboarding/plan') {
        if (standbyCommunityRequested(config, url.searchParams)) {
          sendStandbyEndpointUnsupported(res, config);
          return;
        }
        sendJson(
          res,
          200,
          redactSecretValues(await createOnboardingPlan(config, onboardingOptionsFromQuery(config, url.searchParams)))
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/library') {
        sendJson(res, 200, await createLibraryPlan(config, url.searchParams));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/community/recommendations') {
        if (isStandby(config)) {
          sendStandbyEndpointUnsupported(res, config);
          return;
        }
        try {
          sendJson(res, 200, await createCommunityPlan(config, communityOptionsFromQuery(config, url.searchParams)));
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/backends') {
        const catalog = await loadBackendCatalog();
        sendJson(res, 200, {
          catalog: {
            schemaVersion: catalog.schemaVersion,
            filePath: catalog.filePath,
            count: catalog.backends.length
          },
          backends: await planBackendCatalog(catalog, {
            checkCommands: true
          })
        });
        return;
      }

      const backendPlanMatch = url.pathname.match(/^\/gateway\/backends\/([^/]+)\/plan$/);
      if (req.method === 'GET' && backendPlanMatch) {
        const backendId = decodeURIComponent(backendPlanMatch[1]);
        const catalog = await loadBackendCatalog();
        const backend = getBackend(catalog, backendId);
        if (!backend) {
          sendJson(
            res,
            404,
            errorBody(`unknown backend: ${backendId}`, {
              code: 'not_found'
            })
          );
          return;
        }
        sendJson(
          res,
          200,
          await planBackend(backend, {
            checkCommands: true
          })
        );
        return;
      }

      const backendInstallMatch = url.pathname.match(/^\/gateway\/backends\/([^/]+)\/install$/);
      if (req.method === 'POST' && backendInstallMatch) {
        const backendId = decodeURIComponent(backendInstallMatch[1]);
        const body = await readJson(req);
        const catalog = await loadBackendCatalog();
        const backend = getBackend(catalog, backendId);
        if (!backend) {
          sendJson(
            res,
            404,
            errorBody(`unknown backend: ${backendId}`, {
              code: 'not_found'
            })
          );
          return;
        }
        try {
          sendJson(
            res,
            200,
            await applyBackend(backend, {
              dryRun: false,
              yes: body.yes === true,
              statePath: body.statePath ?? body.state_path,
              onlyStep: body.step ?? body.onlyStep ?? body.only_step,
              variables: backendVariablesFromBody(body)
            })
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'GET' && url.pathname === '/gateway/setup/plan') {
        const options = setupPlanOptionsFromQuery(url.searchParams);
        sendJson(
          res,
          200,
          redactSecretValues(
            await createSetupPlan(config, { ...options, configPath: options.configPath ?? config.sourcePath })
          )
        );
        return;
      }

      if (url.pathname === '/gateway/installations' && req.method === 'GET') {
        sendJson(res, 200, { job: dashboardInstallation.snapshot() });
        return;
      }
      if (url.pathname === '/gateway/installations/plan' && req.method === 'POST') {
        try {
          sendJson(res, 200, await dashboardInstallation.review(await readJson(req)));
        } catch (error) {
          sendJson(res, error.statusCode || 400, errorBody(error.message, { code: 'installation_plan_failed' }));
        }
        return;
      }
      if (url.pathname === '/gateway/installations' && req.method === 'POST') {
        try {
          sendJson(res, 202, { job: dashboardInstallation.start(await readJson(req)) });
        } catch (error) {
          sendJson(res, error.statusCode || 400, errorBody(error.message, { code: 'installation_start_failed' }));
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/onboarding/apply') {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            redactSecretValues(
              await applyOnboarding(config, {
                ...setupOptionsFromBody(config, body),
                dryRun: false,
                yes: body.yes === true
              })
            )
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/setup/apply') {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            redactSecretValues(
              await applySetup(config, {
                ...setupOptionsFromBody(config, body),
                dryRun: false,
                yes: body.yes === true
              })
            )
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/models/import-plan') {
        const body = await readJson(req);
        try {
          sendJson(res, 200, createModelImportPlan(config, modelImportOptionsFromBody(config, body)));
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/models/import') {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            await applyModelImport(config, {
              ...modelImportOptionsFromBody(config, body),
              dryRun: false,
              yes: body.yes === true
            })
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/recipe-packs/plan') {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            await createRecipePackPlan(recipePackSourceFromBody(body), config, recipePackOptionsFromBody(config, body))
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/recipe-packs/import') {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            await applyRecipePack(recipePackSourceFromBody(body), config, {
              ...recipePackOptionsFromBody(config, body),
              dryRun: false,
              yes: body.yes === true
            })
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/community/import') {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            await applyCommunityRecommendations(config, {
              ...communityOptionsFromBody(config, body),
              dryRun: false,
              yes: body.yes === true
            })
          );
        } catch (error) {
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/runtimes/stop-all') {
        sendJson(res, 200, await runtimeManager.stopAll());
        return;
      }

      if (req.method === 'POST' && url.pathname === '/gateway/runtimes/keep-warm') {
        const body = await readJson(req);
        if (body.reloadConfig === true) {
          reloadConfig();
          await reloadInFlight;
        }
        sendJson(res, 200, {
          keepWarm: runtimeManager.keepWarmRuntimeIds(),
          preferredWarm: runtimeManager.preferredWarmRuntimeIds?.() ?? [],
          results: await runRuntimeAdminAction(() => runtimeManager.startKeepWarm())
        });
        return;
      }

      const residencyMatch = url.pathname.match(/^\/gateway\/runtimes\/([^/]+)\/residency$/);
      if (req.method === 'GET' && residencyMatch) {
        sendJson(res, 200, { ok: true, job: runtimePreferences.snapshot(decodeURIComponent(residencyMatch[1])) });
        return;
      }
      if (req.method === 'POST' && residencyMatch) {
        const body = await readJson(req);
        const result = await runtimePreferences.request(decodeURIComponent(residencyMatch[1]), {
          policy: body.policy,
          yes: body.yes,
          requestedBy: runtimeRequesterNode(req, config)
        });
        sendJson(res, 202, result);
        return;
      }

      const stopMatch = url.pathname.match(/^\/gateway\/runtimes\/([^/]+)\/stop$/);
      if (req.method === 'POST' && stopMatch) {
        sendJson(
          res,
          200,
          await runtimeManager.stop(decodeURIComponent(stopMatch[1]), {
            requestedBy: runtimeRequesterNode(req, config)
          })
        );
        return;
      }

      const startMatch = url.pathname.match(/^\/gateway\/runtimes\/([^/]+)\/start$/);
      if (req.method === 'POST' && startMatch) {
        const body = await readJson(req);
        sendJson(
          res,
          200,
          await runRuntimeAdminAction(() =>
            runtimeManager.start(decodeURIComponent(startMatch[1]), {
              force: body.force !== false,
              warmup: body.warmup !== false,
              reason: 'admin-start',
              requestedBy: runtimeRequesterNode(req, config)
            })
          )
        );
        return;
      }

      const admitMatch = url.pathname.match(/^\/gateway\/runtimes\/([^/]+)\/admit$/);
      if (req.method === 'POST' && admitMatch) {
        const body = await readJson(req);
        try {
          sendJson(
            res,
            200,
            await runRuntimeAdminAction(() =>
              applyRuntimePolicyPlan(config, runtimeManager, {
                requestedRuntimeId: decodeURIComponent(admitMatch[1]),
                dryRun: body.apply !== true,
                yes: body.yes === true,
                force: body.force !== false,
                warmup: body.warmup !== false,
                reason: 'admin-admit',
                requesterNode: runtimeRequesterNode(req, config)
              })
            )
          );
        } catch (error) {
          if (error?.statusCode) throw error;
          sendJson(
            res,
            400,
            errorBody(error?.message ?? String(error), {
              code: 'bad_request'
            })
          );
        }
        return;
      }

      const warmupMatch = url.pathname.match(/^\/gateway\/runtimes\/([^/]+)\/warmup$/);
      if (req.method === 'POST' && warmupMatch) {
        sendJson(res, 200, await runtimeManager.warmupById(decodeURIComponent(warmupMatch[1])));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/chat/completions') {
        await handleOpenAIChat(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/images/generations') {
        await handleOpenAIImages(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/images/edits') {
        await handleOpenAIImageEdits(req, res);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/v1/videos/generations/models') {
        sendJson(res, 200, videoCatalog(registry.catalogModels({ kinds: ['video'] })));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/videos/generations') {
        await handleOpenAIVideos(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/embeddings') {
        await handleOpenAIEmbeddings(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/tokenize') {
        await handleOpenAITokenize(req, res);
        return;
      }

      if (req.method === 'GET' && (url.pathname === '/v1/audio/voices' || url.pathname === '/gateway/audio/voices')) {
        await handleSpeechVoices(req, res, url);
        return;
      }

      if (
        req.method === 'GET' &&
        (url.pathname === '/v1/audio/speech/schema' || url.pathname === '/gateway/audio/speech/schema')
      ) {
        await handleSpeechSchema(req, res, url);
        return;
      }

      if (
        req.method === 'GET' &&
        (url.pathname === '/v1/audio/speech/models' ||
          url.pathname === '/v1/audio/models' ||
          url.pathname === '/gateway/audio/speech/models')
      ) {
        await handleSpeechCatalog(req, res);
        return;
      }

      if (
        req.method === 'GET' &&
        (url.pathname === '/v1/audio/generations/models' || url.pathname === '/gateway/audio/generations/models')
      ) {
        await handleAudioGenerationCatalog(req, res);
        return;
      }

      if (
        req.method === 'GET' &&
        (url.pathname === '/v1/audio/transcriptions/schema' || url.pathname === '/gateway/audio/transcriptions/schema')
      ) {
        handleTranscriptionSchema(req, res, url);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/audio/speech') {
        await handleOpenAISpeech(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/audio/generations') {
        await handleOpenAIAudioGenerations(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/audio/transcriptions') {
        await handleOpenAITranscription(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/responses') {
        await handleOpenAIResponses(req, res);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/messages') {
        await handleAnthropicMessages(req, res);
        return;
      }

      sendJson(
        res,
        404,
        errorBody(`unknown route: ${url.pathname}`, {
          code: 'not_found'
        })
      );
    } catch (error) {
      if (isClientClosedError(error) || req.aborted || (res.destroyed && !res.writableEnded)) {
        endResponseWithError(res, error, { stream: false, config, status: 499 });
        return;
      }
      if (error instanceof UnknownModelError) {
        sendJson(
          res,
          error.statusCode,
          errorBody(error.message, {
            code: error.code,
            model: error.modelId
          })
        );
        return;
      }
      if (error instanceof PromptTooLargeError) {
        sendJson(
          res,
          error.statusCode,
          errorBody(error.message, {
            type: error.type,
            code: error.code,
            model: error.model
          })
        );
        return;
      }
      if (error instanceof StructuredOutputError) {
        sendJson(
          res,
          error.statusCode,
          errorBody(error.message, {
            code: error.code
          })
        );
        return;
      }
      if (error instanceof ScheduleError && !res.headersSent) {
        sendJson(
          res,
          error.statusCode,
          errorBody(error.message, { type: error.type, code: error.code, details: error.details })
        );
        return;
      }
      if (error instanceof DeploymentFenceError) {
        if (res.headersSent) {
          endResponseWithError(res, error, {
            stream: res.headersSent,
            config,
            status: error.statusCode
          });
        } else {
          sendJson(
            res,
            error.statusCode,
            errorBody(error.message, {
              type: error.type,
              code: error.code,
              details: error.details
            }),
            error.retryAfterSeconds > 0 ? { 'retry-after': String(error.retryAfterSeconds) } : {},
            config
          );
        }
        return;
      }
      if (error instanceof RuntimeAdmissionError) {
        endResponseWithError(res, error, {
          stream: res.headersSent,
          config,
          status: error.statusCode
        });
        return;
      }
      if (error?.code !== 'INTERACTIVE_PRIORITY') logger.error?.(error);
      endResponseWithError(res, error, {
        stream: res.headersSent,
        config,
        status: errorStatusCode(error) || 500
      });
    } finally {
      // `writableEnded` only means end() was called; keep the admission until
      // finish/close so the complete response stream is outside the drain.
      if (releaseDeploymentLease && res.destroyed) releaseDeploymentLease();
      if (priorityLease) {
        res.off('close', priorityLease.release);
        priorityLease.release();
      }
    }
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      if (isClientClosedError(error) || req.aborted || (res.destroyed && !res.writableEnded)) {
        endResponseWithError(res, error, { stream: res.headersSent, config, status: 499 });
        return;
      }
      logger.error?.(error);
      // Never throw from the HTTP server callback — a second writeHead takes down the process.
      endResponseWithError(res, error, {
        stream: res.headersSent,
        config,
        status: 500
      });
    });
  });
  // Inference deadlines belong to the selected backend/runtime contract. The
  // Node server default (five minutes) otherwise severs healthy long-prefill
  // or long-generation requests before the configured upstream timeout.
  server.requestTimeout = 0;
  server.on('clientError', (error, socket) => {
    logger.error?.(error);
    try {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    } catch {
      // ignore
    }
  });

  return {
    server,
    registry,
    runtimeManager,
    deploymentFence,
    metrics,
    requestScheduler,
    listen() {
      const bind = assertBindAllowed(config, { logger });
      if (!bind.ok) {
        return Promise.reject(new Error(bind.message));
      }
      return new Promise((resolve, reject) => {
        const onError = (error) => {
          reject(error);
        };
        server.once('error', onError);
        server.listen(config.server.port, config.server.host, () => {
          server.off('error', onError);
          residencyStartup = deploymentFence.isFenced()
            ? Promise.resolve({ skipped: 'deployment-fenced' })
            : isStandby(config)
              ? Promise.resolve()
              : runtimeManager
                  .startKeepWarm()
                  .then(() => {
                    // The periodic preferred-restore timer starts only after the
                    // pinned (and then preferred) residency boot pass has settled.
                    if (!runtimeManager.shuttingDown) residencyReconciler.start();
                  })
                  .catch((error) => logger.error?.(error));
          if (configPath && !isStandby(config)) watchFile(configPath, { interval: 500 }, reloadConfig);
          registerAccordResources(server.address().port);
          workloadReporter?.start();
          startPoolHeartbeat();
          resolve(server);
        });
      });
    },
    async close({ stopRuntimes = true, httpGraceMs = 5000 } = {}) {
      runtimeManager.shuttingDown = true;
      clearTimeout(accordRegistrationTimer);
      await workloadReporter?.stop();
      if (configPath && !isStandby(config)) unwatchFile(configPath, reloadConfig);
      await poolHeartbeat.stop();
      const closingError = Object.assign(new Error('gateway is closing'), {
        statusCode: 503,
        code: 'REQUEST_SCHEDULER_CLOSED'
      });
      for (const controller of pendingAdmissionControllers) controller.abort(closingError);
      requestScheduler.close(closingError);
      runtimeManager.cancelQueuedRequests?.(closingError);
      runtimeManager.cancelAdmissionOperations?.(closingError);
      rateLimitRegistry.close();
      await provider?.close();
      await schedule?.close();
      unsubscribeScheduling();
      unsubscribeLimits();
      await reloadInFlight;
      await residencyReconciler.stop();
      await residencyStartup;
      await runtimeManager.admissionQueue;
      metrics.flush();
      let runtimeError = null;
      if (stopRuntimes && !isStandby(config)) {
        try {
          await runtimeManager.stopAll();
        } catch (error) {
          runtimeError = error;
        }
      }
      await new Promise((resolve, reject) => {
        const forceClose = setTimeout(() => server.closeAllConnections?.(), Math.max(0, httpGraceMs));
        forceClose.unref?.();
        server.close((error) => {
          clearTimeout(forceClose);
          if (error) reject(error);
          else resolve();
        });
        server.closeIdleConnections?.();
      });
      metrics.flush();
      if (runtimeError) throw runtimeError;
    }
  };
}
