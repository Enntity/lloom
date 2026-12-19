/** Shared OpenAI text, usage, and stream-chunk helpers. */

export function openAIChoiceText(choice) {
  const content = choice?.message?.content ?? choice?.text ?? '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => part?.text ?? '')
      .filter(Boolean)
      .join('');
  }
  return '';
}

export function stringFromUnknown(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === 'string') return part;
        const text = part?.text ?? part?.content ?? part?.reasoning ?? part?.reasoning_content ?? '';
        return typeof text === 'string' ? text : '';
      })
      .filter(Boolean)
      .join('');
  }
  if (value && typeof value === 'object') {
    const text = value.text ?? value.content ?? value.reasoning ?? value.reasoning_content ?? '';
    return typeof text === 'string' ? text : '';
  }
  return '';
}

export function openAIReasoningText(source = {}) {
  return stringFromUnknown(
    source.reasoning_content ?? source.reasoning_text ?? source.reasoning ?? source.thinking ?? ''
  );
}

export function openAIReasoningSummaryText(source = {}) {
  return stringFromUnknown(source.reasoning_summary ?? source.summary ?? source.reasoning?.summary ?? '');
}

export function openAIChoiceReasoning(choice = {}) {
  return openAIReasoningText(choice.message ?? choice.delta ?? choice);
}

export function openAIChoiceReasoningSummary(choice = {}) {
  return openAIReasoningSummaryText(choice.message ?? choice.delta ?? choice);
}

export function openAIChoiceReasoningSignature(choice = {}) {
  const source = choice.message ?? choice.delta ?? choice;
  return stringFromUnknown(source.reasoning_signature ?? source.signature ?? '');
}

export function responseUsageFromOpenAI(usage = {}) {
  const inputTokens = usage.prompt_tokens ?? usage.input_tokens ?? 0;
  const outputTokens = usage.completion_tokens ?? usage.output_tokens ?? 0;
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: usage.total_tokens ?? inputTokens + outputTokens,
    input_tokens_details: { cached_tokens: 0, ...(usage.prompt_tokens_details ?? usage.input_tokens_details ?? {}) },
    output_tokens_details: {
      reasoning_tokens: 0,
      ...(usage.completion_tokens_details ?? usage.output_tokens_details ?? {})
    }
  };
}

export function anthropicUsageFromOpenAI(usage = {}) {
  const normalized = responseUsageFromOpenAI(usage);
  return {
    input_tokens: normalized.input_tokens,
    output_tokens: normalized.output_tokens,
    ...(usage.cache_creation_input_tokens != null
      ? { cache_creation_input_tokens: usage.cache_creation_input_tokens }
      : {}),
    ...(usage.cache_read_input_tokens != null || normalized.input_tokens_details?.cached_tokens != null
      ? { cache_read_input_tokens: usage.cache_read_input_tokens ?? normalized.input_tokens_details.cached_tokens }
      : {})
  };
}

export function metricUsageFromOpenAI(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const hasInput = usage.prompt_tokens != null || usage.input_tokens != null;
  const hasOutput = usage.completion_tokens != null || usage.output_tokens != null;
  const hasTotal = usage.total_tokens != null;
  if (!hasInput && !hasOutput && !hasTotal) return null;
  const inputTokens = Number(usage.prompt_tokens ?? usage.input_tokens ?? 0);
  const outputTokens = Number(usage.completion_tokens ?? usage.output_tokens ?? 0);
  const rawCached =
    usage.prompt_tokens_details?.cached_tokens ??
    usage.input_tokens_details?.cached_tokens ??
    usage.cache_read_input_tokens ??
    usage.cached_tokens;
  const cachedTokens = rawCached != null && Number.isFinite(Number(rawCached)) ? Math.max(0, Number(rawCached)) : null;
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: Number(usage.total_tokens ?? inputTokens + outputTokens),
    ...(cachedTokens != null ? { cached_tokens: cachedTokens } : {})
  };
}

export function usageFromJsonText(text) {
  if (!text?.trim()) return null;
  try {
    return metricUsageFromOpenAI(JSON.parse(text).usage);
  } catch {
    return null;
  }
}

export function usageFromJsonBuffer(buffer, headers = {}) {
  const contentTypeValue = String(headers['content-type'] ?? '');
  if (!/json/i.test(contentTypeValue)) return null;
  return usageFromJsonText(buffer.toString('utf8'));
}
export function responseIncompleteDetails(finishReason) {
  if (finishReason === 'length') return { reason: 'max_output_tokens' };
  if (finishReason === 'content_filter') return { reason: 'content_filter' };
  return null;
}

export function responseStatusFromFinishReason(finishReason) {
  if (responseIncompleteDetails(finishReason)) return 'incomplete';
  return responseStopIsSuccessful(finishReason) ? 'completed' : 'failed';
}

// A successful stop is an explicit, affirmative terminal signal. Anything else
// — an error, a cancellation, an unknown string, or a missing reason — means the
// backend never told us the answer finished, so the output must not be treated
// as completed or handed to an executor.
export function responseStopIsSuccessful(finishReason) {
  return finishReason === 'stop' || finishReason === 'tool_calls' || finishReason === 'function_call';
}

/** Human-readable source reason for a non-successful terminal finish. */
export function responseFailureReason(finishReason) {
  if (finishReason == null) return 'missing finish reason';
  if (typeof finishReason !== 'string') return String(finishReason);
  if (finishReason === 'error') return 'upstream error';
  if (finishReason === 'cancelled') return 'request cancelled';
  return `unknown finish reason: ${finishReason}`;
}

/** Responses API `error` object for a failed (not incomplete) completion. */
export function responseFailureError(finishReason) {
  return {
    code: 'server_error',
    message: `Upstream did not complete the response: ${responseFailureReason(finishReason)}`
  };
}
export function rewriteJsonModelText(text, model) {
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value, 'model')) {
      value.model = model;
      return {
        rewritten: true,
        text: JSON.stringify(value),
        value
      };
    }
    return {
      rewritten: false,
      text,
      value
    };
  } catch {
    return {
      rewritten: false,
      text,
      value: null
    };
  }
}
export function openAIChunkText(chunk) {
  const delta = chunk?.choices?.[0]?.delta ?? {};
  const content = delta.content ?? delta.text ?? '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => part?.text ?? '')
      .filter(Boolean)
      .join('');
  }
  return '';
}

export function openAIStreamChunkHasContent(chunk) {
  const choice = chunk?.choices?.[0];
  if (!choice) return false;
  if (openAIChunkText(chunk)) return true;
  if (openAIChoiceReasoning(choice)) return true;
  if (openAIChoiceReasoningSummary(choice)) return true;
  if (openAIChoiceReasoningSignature(choice)) return true;
  return (choice.delta?.tool_calls?.length ?? 0) > 0 || (choice.message?.tool_calls?.length ?? 0) > 0;
}

/** Count generated deltas only; usage and completed message snapshots repeat output. */
export function openAIStreamChunkGeneratedChars(chunk, { firstChoiceOnly = false } = {}) {
  const choices = chunk?.choices ?? [];
  return (firstChoiceOnly ? choices.slice(0, 1) : choices).reduce((total, choice) => {
    const delta = choice?.delta;
    if (!delta) return total;
    const toolChars = (delta.tool_calls ?? []).reduce(
      (sum, call) => sum + (typeof call?.function?.arguments === 'string' ? call.function.arguments.length : 0),
      0
    );
    return (
      total +
      stringFromUnknown(delta.content ?? delta.text).length +
      openAIReasoningText(delta).length +
      openAIReasoningSummaryText(delta).length +
      toolChars
    );
  }, 0);
}
