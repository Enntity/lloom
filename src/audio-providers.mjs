/**
 * OpenRouter audio-generation (Lyria) adapter.
 *
 * `POST /v1/audio/generations` normally proxies an OpenAI-compatible media
 * backend that streams finished audio bytes. A backend configured with
 * `audioProvider: "openrouter"` instead runs the provider's SSE chat-style
 * audio generation inside LLooM and returns the assembled audio artifact.
 *
 * Official contract:
 *   POST https://openrouter.ai/api/v1/chat/completions
 *   { model, messages: [{ role: 'user', content }], modalities: ['text', 'audio'],
 *     audio: { format: 'wav' | 'mp3' }, stream: true }
 *
 * Audio arrives as SSE `choices[0].delta.audio.data` base64 chunks, terminated
 * by `data: [DONE]` (a successful `stop` followed by clean EOF is also accepted). The
 * provider API origin is fixed, redirects are rejected, credentials come from
 * the backend only, and unknown caller fields are refused rather than
 * forwarded. Nothing is returned until a complete, validated stream has been
 * aggregated, and billable generations are never retried automatically.
 */

import { spawn } from 'node:child_process';
import { fetch as undiciFetch } from 'undici';
import { applyOpenRouterProviderPolicy } from './protocol/openrouter-provider.mjs';

const OPENROUTER_ORIGIN = 'https://openrouter.ai';
const CHAT_COMPLETIONS_URL = `${OPENROUTER_ORIGIN}/api/v1/chat/completions`;
const AUDIO_FORMATS = new Set(['wav', 'mp3']);
const SPEECH_FORMATS = new Set(['wav', 'mp3', 'pcm']);
const TRANSCRIPTION_RESPONSE_FORMATS = new Set(['json', 'text', 'verbose_json']);
const OPENROUTER_SPEECH_VOICES = new Set([
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'nova',
  'onyx',
  'sage',
  'shimmer',
  'verse'
]);
const FALLBACK_VOICE_POOL = ['coral', 'sage', 'shimmer', 'nova', 'alloy', 'verse'];
const OPENROUTER_PCM_SAMPLE_RATE = 24000;
const MAX_TRANSCRIPTION_AUDIO_BYTES = 25 * 1024 * 1024;
const AUDIO_MIME_TO_FORMAT = new Map([
  ['audio/wav', 'wav'],
  ['audio/x-wav', 'wav'],
  ['audio/wave', 'wav'],
  ['audio/mpeg', 'mp3'],
  ['audio/mp3', 'mp3'],
  ['audio/flac', 'flac'],
  ['audio/x-flac', 'flac'],
  ['audio/ogg', 'ogg'],
  ['audio/mp4', 'm4a'],
  ['audio/x-m4a', 'm4a'],
  ['audio/aac', 'aac'],
  ['audio/webm', 'webm']
]);
const AUDIO_EXT_TO_FORMAT = new Map([
  ['wav', 'wav'],
  ['mp3', 'mp3'],
  ['flac', 'flac'],
  ['ogg', 'ogg'],
  ['m4a', 'm4a'],
  ['mp4', 'm4a'],
  ['aac', 'aac'],
  ['webm', 'webm']
]);
// Caller fields that map to the provider contract. Everything else is refused
// so a caller cannot believe local generation controls (steps, cfg, seeds)
// were honored when the provider never received them.
const ALLOWED_FIELDS = new Set([
  'model',
  'prompt',
  'instructions',
  'lyrics',
  'input',
  'duration',
  'format',
  'response_format',
  'image',
  'reference_image'
]);
const MAX_TEXT_CHARS = 8000;
const MAX_IMAGE_CHARS = 8 * 1024 * 1024;
const MAX_DURATION_SECONDS = 600;
const DEFAULT_TIMEOUT_MS = 600000;
const DEFAULT_MAX_BYTES = 100 * 1024 * 1024;
const DEFAULT_MAX_EVENT_BYTES = 16 * 1024 * 1024;
const BASE64_CHUNK = /^[A-Za-z0-9+/]+={0,2}$/;
const IMAGE_DATA_URI = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

function boundedText(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw invalid(`Audio generation ${label} must be a string`);
  const text = value.trim();
  if (!text) return null;
  if (text.length > MAX_TEXT_CHARS) throw invalid(`Audio generation ${label} is too long`);
  return text;
}

/** Drain the provider body without echoing it into the error message. */
async function closeBody(body) {
  try {
    await boundedCleanup(() => body?.cancel());
  } catch {
    // The stream may already be errored or released; nothing to cancel.
  }
}

export async function generateProviderAudio({
  backend,
  body,
  signal,
  // Match the installed undici dispatcher contract.
  fetchFn = undiciFetch,
  dispatcher,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxBytes = DEFAULT_MAX_BYTES,
  maxEventBytes = DEFAULT_MAX_EVENT_BYTES
}) {
  if (backend?.audioProvider !== 'openrouter') throw new Error('Unsupported audio provider');
  const key = backend.apiKeyEnv ? process.env[backend.apiKeyEnv] : backend.apiKey;
  if (!key) throw new Error('Audio backend credential is not configured');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid audio provider timeout');
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) throw new Error('Invalid audio provider size limit');
  if (!Number.isFinite(maxEventBytes) || maxEventBytes <= 0) throw new Error('Invalid audio provider event limit');
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw invalid('Audio generation request body is required');

  for (const field of Object.keys(body)) {
    if (!ALLOWED_FIELDS.has(field)) throw invalid(`Audio provider does not support field "${field}"`);
  }
  const model = typeof body.model === 'string' ? body.model.trim() : '';
  if (!model || model.length > 200 || /\s/.test(model)) throw invalid('A valid audio generation model is required');
  if (body.format && body.response_format && body.format !== body.response_format)
    throw invalid('Conflicting audio formats');
  const format = body.response_format ?? body.format ?? 'wav';
  if (typeof format !== 'string' || !AUDIO_FORMATS.has(format)) throw invalid('Audio format must be wav or mp3');

  const prompt = boundedText(body.prompt, 'prompt');
  const instructions = boundedText(body.instructions, 'instructions');
  if (!prompt && !instructions) throw invalid('Audio generation requires a prompt or instructions');
  const lyrics = boundedText(body.lyrics, 'lyrics');
  const input = boundedText(body.input, 'input');

  let durationLine = null;
  if (body.duration !== undefined && body.duration !== null) {
    if (!Number.isFinite(body.duration) || body.duration <= 0 || body.duration > MAX_DURATION_SECONDS)
      throw invalid(`Audio duration must be between 0 and ${MAX_DURATION_SECONDS} seconds`);
    durationLine = `Duration: ${body.duration} seconds.`;
  }

  const referenceImage = body.image ?? body.reference_image;
  let image = null;
  if (referenceImage !== undefined && referenceImage !== null && referenceImage !== '') {
    if (
      typeof referenceImage !== 'string' ||
      referenceImage.length > MAX_IMAGE_CHARS ||
      !IMAGE_DATA_URI.test(referenceImage)
    )
      throw invalid('Reference image must be an inline PNG or JPEG data URI');
    image = referenceImage;
  }

  // Local music controls have no provider equivalent, so they are folded into
  // the prompt text instead of being faked as provider parameters.
  const text = [prompt, instructions, lyrics, input, durationLine].filter(Boolean).join('\n');
  const content = image
    ? [
        { type: 'text', text },
        { type: 'image_url', image_url: { url: image } }
      ]
    : text;

  const payload = applyOpenRouterProviderPolicy(
    {
      model,
      messages: [{ role: 'user', content }],
      modalities: ['text', 'audio'],
      audio: { format },
      stream: true
    },
    { ...backend, baseUrl: OPENROUTER_ORIGIN }
  );

  const boundedSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(timeoutMs)]);
  let response;
  try {
    response = await fetchFn(CHAT_COMPLETIONS_URL, {
      method: 'POST',
      signal: boundedSignal,
      redirect: 'error',
      ...(dispatcher ? { dispatcher } : {}),
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'User-Agent': 'LLooM'
      },
      body: JSON.stringify(payload)
    });
  } catch {
    if (boundedSignal.aborted) throw new Error('Audio generation timed out or was cancelled');
    throw new Error('Audio provider request failed');
  }
  if (boundedSignal.aborted) {
    await closeBody(response?.body);
    throw new Error('Audio generation timed out or was cancelled');
  }

  if (!response.ok) {
    await closeBody(response.body);
    const error = new Error(`Audio provider openrouter returned HTTP ${response.status}`);
    error.statusCode = response.status;
    throw error;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType && !contentType.toLowerCase().includes('text/event-stream')) {
    await closeBody(response.body);
    throw new Error('Audio provider returned a non-SSE response');
  }

  let audio;
  try {
    audio = await collectAudio(response.body, boundedSignal, maxBytes, maxEventBytes);
  } catch (error) {
    await closeBody(response.body);
    throw error;
  }
  const actualFormat = identifyAudio(audio);
  validateAudio(audio, actualFormat);
  if (!actualFormat) throw new Error('Audio provider returned unrecognized audio');
  if (actualFormat !== format) audio = await convertAudio(audio, format, boundedSignal, maxBytes);
  return new Response(audio, {
    status: 200,
    headers: {
      'content-type': format === 'mp3' ? 'audio/mpeg' : 'audio/wav',
      'content-length': String(audio.length),
      'x-lloom-provider': 'openrouter',
      'x-lloom-provider-origin': OPENROUTER_ORIGIN,
      'x-lloom-audio-format': format,
      'x-lloom-upstream-model': model
    }
  });
}

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function identifyAudio(audio) {
  if (audio.length >= 44 && audio.toString('ascii', 0, 4) === 'RIFF' && audio.toString('ascii', 8, 12) === 'WAVE')
    return 'wav';
  if (
    audio.length >= 10 &&
    (audio.toString('ascii', 0, 3) === 'ID3' || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0))
  )
    return 'mp3';
  return null;
}

async function collectAudio(body, signal, maxBytes, maxEventBytes) {
  if (!body) throw new Error('Audio provider returned no audio');
  const chunks = [];
  let decodedBytes = 0,
    rawBytes = 0,
    pending = '',
    sawDone = false,
    sawFinish = false;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const ingest = (data) => {
    if (data.trim() === '[DONE]') {
      sawDone = true;
      return;
    }
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      throw new Error('Audio provider sent a malformed event');
    }
    if (event?.error) throw new Error('Audio provider returned an error event');
    const choice = event?.choices?.find((value) => value.index === 0);
    if (choice?.finish_reason != null) {
      if (choice.finish_reason !== 'stop') throw new Error('Audio provider generation did not finish successfully');
      sawFinish = true;
    }
    const data64 = choice?.delta?.audio?.data;
    if (data64 === undefined || data64 === '') return;
    if (typeof data64 !== 'string' || data64.length % 4 || !BASE64_CHUNK.test(data64))
      throw new Error('Audio provider sent an invalid audio chunk');
    const chunk = Buffer.from(data64, 'base64');
    if (chunk.toString('base64') !== data64) throw new Error('Audio provider sent an invalid audio chunk');
    decodedBytes += chunk.length;
    if (decodedBytes > maxBytes) throw new Error('Audio generation exceeded the size limit');
    chunks.push(chunk);
  };
  // Race reads against cancellation even if an upstream stream stalls forever.
  const reader = body.getReader?.();
  const iterator = reader ? null : body[Symbol.asyncIterator]();
  let abort;
  const aborted = new Promise((_, reject) => {
    abort = () => reject(new Error('Audio generation timed out or was cancelled'));
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    while (!sawDone) {
      if (signal.aborted) throw new Error('Audio generation timed out or was cancelled');
      let next;
      try {
        next = await Promise.race([reader ? reader.read() : iterator.next(), aborted]);
      } catch {
        throw new Error(
          signal.aborted ? 'Audio generation timed out or was cancelled' : 'Audio provider stream failed'
        );
      }
      if (next.done) break;
      rawBytes += next.value.byteLength;
      if (rawBytes > maxBytes * 2 + maxEventBytes) throw new Error('Audio provider stream exceeded the size limit');
      try {
        pending += decoder.decode(next.value, { stream: true });
      } catch {
        throw new Error('Audio provider sent a malformed event');
      }
      // Match CRLF without rewriting chunks: a split CR/LF remains intact.
      let match;
      while ((match = /\r?\n\r?\n/.exec(pending))) {
        const block = pending.slice(0, match.index);
        pending = pending.slice(match.index + match[0].length);
        if (Buffer.byteLength(block) > maxEventBytes) throw new Error('Audio provider event exceeded the size limit');
        const data = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).replace(/^ /, ''))
          .join('\n');
        if (data) ingest(data);
        if (sawDone) break;
      }
      if (Buffer.byteLength(pending) > maxEventBytes) throw new Error('Audio provider event exceeded the size limit');
    }
    try {
      pending += decoder.decode();
    } catch {
      throw new Error('Audio provider stream ended mid-event');
    }
    if (!sawDone && pending.trim()) throw new Error('Audio provider stream ended mid-event');
    if (!sawDone && !sawFinish) throw new Error('Audio provider stream ended without a completion marker');
    if (!decodedBytes) throw new Error('Audio provider returned no audio');
    return Buffer.concat(chunks, decodedBytes);
  } finally {
    signal.removeEventListener('abort', abort);
    await boundedCleanup(() => (reader ? reader.cancel() : (body.cancel?.() ?? iterator.return?.())));
    reader?.releaseLock();
  }
}

async function convertAudio(input, format, signal, maxBytes) {
  // Provider formats are best effort (Lyria currently returns MP3 for WAV).
  // Decode only buffered audio, with no shell, URLs, files or network protocols.
  const output = await new Promise((resolve, reject) => {
    const child = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-xerror',
        '-err_detect',
        'explode',
        '-protocol_whitelist',
        'pipe',
        '-i',
        'pipe:0',
        '-map',
        '0:a:0',
        '-vn',
        '-acodec',
        format === 'wav' ? 'pcm_s16le' : 'libmp3lame',
        '-f',
        format,
        'pipe:1'
      ],
      { stdio: ['pipe', 'pipe', 'ignore'], signal }
    );
    const parts = [];
    let length = 0,
      failure;
    child.on('error', () => {
      failure = new Error('Audio conversion requires a working ffmpeg executable');
    });
    child.stdin.on('error', () => {});
    child.stdout.on('data', (part) => {
      length += part.length;
      if (length > maxBytes) {
        failure = new Error('Audio conversion exceeded the size limit');
        child.kill('SIGKILL');
      } else parts.push(part);
    });
    child.on('close', (code) => {
      if (signal.aborted) reject(new Error('Audio generation timed out or was cancelled'));
      else if (failure) reject(failure);
      else if (code !== 0) reject(new Error('Audio conversion failed'));
      else resolve(Buffer.concat(parts, length));
    });
    child.stdin.end(input);
  });
  if (identifyAudio(output) !== format) throw new Error('Audio conversion returned an invalid format');
  if (format === 'wav') {
    // ffmpeg writes unknown sizes to pipes; make the completed WAV seekable.
    output.writeUInt32LE(output.length - 8, 4);
    for (let at = 12; at + 8 <= output.length;) {
      const size = output.readUInt32LE(at + 4);
      if (output.toString('ascii', at, at + 4) === 'data') {
        output.writeUInt32LE(output.length - at - 8, at + 4);
        break;
      }
      at += 8 + size + (size % 2);
    }
  }
  return output;
}

// Resource cleanup is bounded even for injected or broken upstream bodies.
async function boundedCleanup(cleanup) {
  let timer;
  try {
    await Promise.race([
      Promise.resolve()
        .then(cleanup)
        .catch(() => {}),
      new Promise((resolve) => {
        timer = setTimeout(resolve, 250);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function validateAudio(audio, format) {
  const malformed = () => {
    throw new Error('Audio provider returned truncated or malformed audio');
  };
  if (format === 'wav') {
    if (audio.readUInt32LE(4) + 8 !== audio.length) malformed();
    let at = 12,
      data = false,
      fmt = false;
    while (at + 8 <= audio.length) {
      const size = audio.readUInt32LE(at + 4),
        end = at + 8 + size;
      if (end > audio.length) malformed();
      const id = audio.toString('ascii', at, at + 4);
      if (id === 'fmt ') {
        if (size < 16) malformed();
        fmt = true;
      }
      if (id === 'data') {
        if (size === 0) malformed();
        data = true;
      }
      at = end + (size % 2);
    }
    if (at !== audio.length || !fmt || !data) malformed();
  } else if (format === 'mp3') {
    let at = 0,
      frames = 0;
    if (audio.toString('ascii', 0, 3) === 'ID3') {
      if ([6, 7, 8, 9].some((i) => audio[i] & 0x80)) malformed();
      at = 10 + ((audio[6] << 21) | (audio[7] << 14) | (audio[8] << 7) | audio[9]) + (audio[5] & 0x10 ? 10 : 0);
    }
    while (at < audio.length) {
      if (audio.length - at === 128 && audio.toString('ascii', at, at + 3) === 'TAG') {
        at += 128;
        break;
      }
      if (at + 4 > audio.length || audio[at] !== 255 || (audio[at + 1] & 0xe0) !== 0xe0) malformed();
      const version = (audio[at + 1] >> 3) & 3,
        layer = (audio[at + 1] >> 1) & 3;
      const rateIndex = (audio[at + 2] >> 2) & 3,
        bitrateIndex = audio[at + 2] >> 4;
      if (version === 1 || layer !== 1 || rateIndex === 3 || bitrateIndex === 0 || bitrateIndex === 15) malformed();
      const bitrate = (
        version === 3
          ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
          : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
      )[bitrateIndex];
      const sampleRate = [44100, 48000, 32000][rateIndex] / (version === 3 ? 1 : version === 2 ? 2 : 4);
      const size = Math.floor(((version === 3 ? 144 : 72) * bitrate * 1000) / sampleRate) + ((audio[at + 2] >> 1) & 1);
      if (at + size > audio.length) malformed();
      at += size;
      frames++;
    }
    if (!frames || at !== audio.length) malformed();
  }
}

export function resolveOpenRouterVoice(voice) {
  const normalized = typeof voice === 'string' ? voice.trim().toLowerCase() : '';
  if (!normalized) return 'coral';
  if (OPENROUTER_SPEECH_VOICES.has(normalized)) return normalized;
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_VOICE_POOL[hash % FALLBACK_VOICE_POOL.length];
}

export function buildPcm16Wav(pcm, sampleRate = OPENROUTER_PCM_SAMPLE_RATE, channels = 1) {
  const bytes = Buffer.isBuffer(pcm) ? pcm : Buffer.from(pcm);
  const header = Buffer.alloc(44);
  const blockAlign = channels * 2;
  const byteRate = sampleRate * blockAlign;
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + bytes.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(bytes.length, 40);
  return Buffer.concat([header, bytes], 44 + bytes.length);
}

function detectAudioFormat(buffer, mimeType = '', filename = '') {
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WAVE') {
    return 'wav';
  }
  if (buffer.length >= 4 && buffer.toString('ascii', 0, 4) === 'fLaC') return 'flac';
  if (buffer.length >= 4 && buffer.toString('ascii', 0, 4) === 'OggS') return 'ogg';
  if (
    buffer.length >= 3 &&
    (buffer.toString('ascii', 0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0))
  ) {
    return 'mp3';
  }
  if (buffer.length >= 8 && buffer.toString('ascii', 4, 8) === 'ftyp') return 'm4a';
  const cleanMime = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (AUDIO_MIME_TO_FORMAT.has(cleanMime)) return AUDIO_MIME_TO_FORMAT.get(cleanMime);
  const extMatch = /\.([a-z0-9]+)$/i.exec(String(filename || '').trim());
  if (extMatch && AUDIO_EXT_TO_FORMAT.has(extMatch[1].toLowerCase())) {
    return AUDIO_EXT_TO_FORMAT.get(extMatch[1].toLowerCase());
  }
  return 'wav';
}

function createPcmAudioStream(body, signal, maxBytes, maxEventBytes) {
  if (!body) throw new Error('Audio provider returned no audio');
  return new ReadableStream({
    async start(controller) {
      let decodedBytes = 0;
      let rawBytes = 0;
      let pending = '';
      let sawDone = false;
      let sawFinish = false;
      const decoder = new TextDecoder('utf-8', { fatal: true });
      const reader = body.getReader?.();
      const iterator = reader ? null : body[Symbol.asyncIterator]();
      let abort;
      const aborted = new Promise((_, reject) => {
        abort = () => reject(new Error('Speech generation timed out or was cancelled'));
        signal.addEventListener('abort', abort, { once: true });
      });

      const ingest = (data) => {
        if (data.trim() === '[DONE]') {
          sawDone = true;
          return;
        }
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          throw new Error('Audio provider sent a malformed event');
        }
        if (event?.error) throw new Error('Audio provider returned an error event');
        const choice = event?.choices?.find((value) => value.index === 0);
        if (choice?.finish_reason != null) {
          if (choice.finish_reason !== 'stop') throw new Error('Audio provider generation did not finish successfully');
          sawFinish = true;
        }
        const data64 = choice?.delta?.audio?.data;
        if (data64 === undefined || data64 === '') return;
        if (typeof data64 !== 'string' || data64.length % 4 || !BASE64_CHUNK.test(data64)) {
          throw new Error('Audio provider sent an invalid audio chunk');
        }
        const chunk = Buffer.from(data64, 'base64');
        if (chunk.toString('base64') !== data64) throw new Error('Audio provider sent an invalid audio chunk');
        decodedBytes += chunk.length;
        if (decodedBytes > maxBytes) throw new Error('Audio generation exceeded the size limit');
        controller.enqueue(new Uint8Array(chunk));
      };

      try {
        while (!sawDone) {
          if (signal.aborted) throw new Error('Speech generation timed out or was cancelled');
          let next;
          try {
            next = await Promise.race([reader ? reader.read() : iterator.next(), aborted]);
          } catch {
            throw new Error(
              signal.aborted ? 'Speech generation timed out or was cancelled' : 'Audio provider stream failed'
            );
          }
          if (next.done) break;
          rawBytes += next.value.byteLength;
          if (rawBytes > maxBytes * 2 + maxEventBytes) throw new Error('Audio provider stream exceeded the size limit');
          pending += decoder.decode(next.value, { stream: true });
          let match;
          while ((match = /\r?\n\r?\n/.exec(pending))) {
            const block = pending.slice(0, match.index);
            pending = pending.slice(match.index + match[0].length);
            if (Buffer.byteLength(block) > maxEventBytes)
              throw new Error('Audio provider event exceeded the size limit');
            const data = block
              .split(/\r?\n/)
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).replace(/^ /, ''))
              .join('\n');
            if (data) ingest(data);
            if (sawDone) break;
          }
          if (Buffer.byteLength(pending) > maxEventBytes)
            throw new Error('Audio provider event exceeded the size limit');
        }
        pending += decoder.decode();
        if (!sawDone && pending.trim()) throw new Error('Audio provider stream ended mid-event');
        if (!sawDone && !sawFinish) throw new Error('Audio provider stream ended without a completion marker');
        if (!decodedBytes) throw new Error('Audio provider returned no audio');
        controller.close();
      } catch (error) {
        controller.error(error);
      } finally {
        signal.removeEventListener('abort', abort);
        await boundedCleanup(() => (reader ? reader.cancel() : (body.cancel?.() ?? iterator.return?.())));
        reader?.releaseLock();
      }
    }
  });
}

/**
 * OpenRouter text-to-speech adapter (`POST /v1/audio/speech` -> OpenRouter
 * `/api/v1/chat/completions` with `modalities: ['text', 'audio']`, `audio.format: 'pcm16'`).
 */
export async function generateProviderSpeech({
  backend,
  body,
  signal,
  fetchFn = undiciFetch,
  dispatcher,
  timeoutMs = 180000,
  maxBytes = DEFAULT_MAX_BYTES,
  maxEventBytes = DEFAULT_MAX_EVENT_BYTES
}) {
  if (backend?.audioProvider !== 'openrouter') throw new Error('Unsupported speech provider');
  const key = backend.apiKeyEnv ? process.env[backend.apiKeyEnv] : backend.apiKey;
  if (!key) throw new Error('Speech backend credential is not configured');
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalid('Speech request body is required');
  }
  const model = typeof body.model === 'string' ? body.model.trim() : '';
  if (!model || model.length > 200 || /\s/.test(model)) throw invalid('A valid speech model is required');
  const input = boundedText(body.input ?? body.text, 'input');
  if (!input) throw invalid('Speech request requires non-empty input text');
  const format = String(body.response_format ?? body.format ?? 'wav')
    .trim()
    .toLowerCase();
  if (!SPEECH_FORMATS.has(format)) throw invalid('Speech format must be wav, mp3, or pcm');
  const wantsStream = body.stream === true && format === 'pcm';
  const voice = resolveOpenRouterVoice(body.voice);

  const systemLines = [
    'You are a text-to-speech engine. Read the user message aloud verbatim without adding, omitting, commenting on, or answering the text.'
  ];
  const instructions = boundedText(body.instructions ?? body.instruct, 'instructions');
  if (instructions) systemLines.push(`Voice and delivery direction: ${instructions}`);
  const language = boundedText(body.language, 'language');
  if (language) systemLines.push(`Language: ${language}`);
  const speed = body.speed != null ? Number(body.speed) : null;
  if (speed != null && Number.isFinite(speed) && speed >= 0.5 && speed <= 2.0 && Math.abs(speed - 1) > 0.05) {
    systemLines.push(`Speaking pace: ${speed < 1 ? 'slower' : 'faster'} (${speed}x).`);
  }

  const payload = applyOpenRouterProviderPolicy(
    {
      model,
      messages: [
        { role: 'system', content: systemLines.join('\n') },
        { role: 'user', content: input }
      ],
      modalities: ['text', 'audio'],
      audio: { voice, format: 'pcm16' },
      stream: true
    },
    { ...backend, baseUrl: OPENROUTER_ORIGIN }
  );

  const boundedSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(timeoutMs)]);
  let response;
  try {
    response = await fetchFn(CHAT_COMPLETIONS_URL, {
      method: 'POST',
      signal: boundedSignal,
      redirect: 'error',
      ...(dispatcher ? { dispatcher } : {}),
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'User-Agent': 'LLooM'
      },
      body: JSON.stringify(payload)
    });
  } catch {
    if (boundedSignal.aborted) throw new Error('Speech generation timed out or was cancelled');
    throw new Error('Speech provider request failed');
  }
  if (boundedSignal.aborted) {
    await closeBody(response?.body);
    throw new Error('Speech generation timed out or was cancelled');
  }
  if (!response.ok) {
    await closeBody(response.body);
    const error = new Error(`Speech provider openrouter returned HTTP ${response.status}`);
    error.statusCode = response.status;
    throw error;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType && !contentType.toLowerCase().includes('text/event-stream')) {
    await closeBody(response.body);
    throw new Error('Speech provider returned a non-SSE response');
  }

  const baseHeaders = {
    'x-lloom-provider': 'openrouter',
    'x-lloom-provider-origin': OPENROUTER_ORIGIN,
    'x-lloom-audio-format': format,
    'x-lloom-speech-voice': voice,
    'x-lloom-sample-rate': String(OPENROUTER_PCM_SAMPLE_RATE),
    'x-lloom-upstream-model': model
  };

  if (wantsStream) {
    const pcmStream = createPcmAudioStream(response.body, boundedSignal, maxBytes, maxEventBytes);
    return new Response(pcmStream, {
      status: 200,
      headers: {
        'content-type': 'audio/pcm',
        ...baseHeaders
      }
    });
  }

  let pcm;
  try {
    pcm = await collectAudio(response.body, boundedSignal, maxBytes, maxEventBytes);
  } catch (error) {
    await closeBody(response.body);
    throw error;
  }
  if (format === 'pcm') {
    return new Response(pcm, {
      status: 200,
      headers: {
        'content-type': 'audio/pcm',
        'content-length': String(pcm.length),
        ...baseHeaders
      }
    });
  }
  const wav = buildPcm16Wav(pcm, OPENROUTER_PCM_SAMPLE_RATE, 1);
  validateAudio(wav, 'wav');
  const out = format === 'mp3' ? await convertAudio(wav, 'mp3', boundedSignal, maxBytes) : wav;
  return new Response(out, {
    status: 200,
    headers: {
      'content-type': format === 'mp3' ? 'audio/mpeg' : 'audio/wav',
      'content-length': String(out.length),
      ...baseHeaders
    }
  });
}

/**
 * OpenRouter speech-to-text adapter (`POST /v1/audio/transcriptions` -> OpenRouter
 * `/api/v1/chat/completions` with `input_audio`).
 */
export async function transcribeProviderAudio({
  backend,
  audio,
  mimeType = '',
  filename = '',
  model,
  language = null,
  prompt = null,
  responseFormat = 'json',
  signal,
  fetchFn = undiciFetch,
  dispatcher,
  timeoutMs = 180000
}) {
  if (backend?.audioProvider !== 'openrouter') throw new Error('Unsupported transcription provider');
  const key = backend.apiKeyEnv ? process.env[backend.apiKeyEnv] : backend.apiKey;
  if (!key) throw new Error('Transcription backend credential is not configured');
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  if (!cleanModel || cleanModel.length > 200 || /\s/.test(cleanModel)) {
    throw invalid('A valid transcription model is required');
  }
  const audioBuffer = Buffer.isBuffer(audio) ? audio : Buffer.from(audio ?? []);
  if (!audioBuffer.length) throw invalid('Transcription request requires non-empty audio');
  if (audioBuffer.length > MAX_TRANSCRIPTION_AUDIO_BYTES) {
    throw invalid(`Transcription audio exceeds ${MAX_TRANSCRIPTION_AUDIO_BYTES} bytes`);
  }
  const cleanFormat = String(responseFormat || 'json')
    .trim()
    .toLowerCase();
  if (!TRANSCRIPTION_RESPONSE_FORMATS.has(cleanFormat)) {
    throw invalid('response_format must be json, text, or verbose_json');
  }

  const audioFormat = detectAudioFormat(audioBuffer, mimeType, filename);
  const systemLines = [
    'You are a speech-to-text transcription engine. Transcribe the spoken audio accurately and verbatim. Output ONLY the plain transcript text with no markdown, labels, timestamps, quotes, or commentary. If there is no intelligible speech, output an empty string.'
  ];
  const cleanLanguage = boundedText(language, 'language');
  if (cleanLanguage) systemLines.push(`Expected spoken language: ${cleanLanguage}`);
  const cleanPrompt = boundedText(prompt, 'prompt');
  if (cleanPrompt) systemLines.push(`Context / terminology hint: ${cleanPrompt}`);

  const payload = applyOpenRouterProviderPolicy(
    {
      model: cleanModel,
      messages: [
        { role: 'system', content: systemLines.join('\n') },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Transcribe this audio verbatim.' },
            {
              type: 'input_audio',
              input_audio: { data: audioBuffer.toString('base64'), format: audioFormat }
            }
          ]
        }
      ],
      temperature: 0
    },
    { ...backend, baseUrl: OPENROUTER_ORIGIN }
  );

  const boundedSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(timeoutMs)]);
  let response;
  try {
    response = await fetchFn(CHAT_COMPLETIONS_URL, {
      method: 'POST',
      signal: boundedSignal,
      redirect: 'error',
      ...(dispatcher ? { dispatcher } : {}),
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'User-Agent': 'LLooM'
      },
      body: JSON.stringify(payload)
    });
  } catch {
    if (boundedSignal.aborted) throw new Error('Transcription timed out or was cancelled');
    throw new Error('Transcription provider request failed');
  }
  if (!response.ok) {
    await closeBody(response.body);
    const error = new Error(`Transcription provider openrouter returned HTTP ${response.status}`);
    error.statusCode = response.status;
    throw error;
  }
  let parsed;
  try {
    parsed = await response.json();
  } catch {
    throw new Error('Transcription provider returned a non-JSON response');
  }
  const rawContent = parsed?.choices?.[0]?.message?.content;
  const text = Array.isArray(rawContent)
    ? rawContent
        .map((part) => (typeof part === 'string' ? part : (part?.text ?? '')))
        .join('')
        .trim()
    : typeof rawContent === 'string'
      ? rawContent.trim()
      : '';

  const headers = {
    'x-lloom-provider': 'openrouter',
    'x-lloom-provider-origin': OPENROUTER_ORIGIN,
    'x-lloom-upstream-model': cleanModel
  };
  if (cleanFormat === 'text') {
    return new Response(text, {
      status: 200,
      headers: { 'content-type': 'text/plain; charset=utf-8', ...headers }
    });
  }
  const bodyObj =
    cleanFormat === 'verbose_json'
      ? { task: 'transcribe', language: cleanLanguage ?? 'en', text, model: cleanModel }
      : { text, model: cleanModel };
  return new Response(JSON.stringify(bodyObj), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers }
  });
}
