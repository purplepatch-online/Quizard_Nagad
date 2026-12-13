/**
 * Lightweight native fetch wrapper providing an Axios-compatible interface.
 * Replaces Axios with native window.fetch / global fetch, trimming bundle size.
 */

import { adsCheckoutPayload } from '../helper/adsAttribution.js';
import trackTikTokEvent from '../helper/tiktokPixelEvent.js';
import { starcomAttributionPayload } from '../helper/starcomAttribution.js';

function buildUrl(rawUrl, params) {
  if (!params || typeof params !== 'object') return rawUrl;

  const [baseAndQuery, hash] = rawUrl.split('#');
  const [base, query] = baseAndQuery.split('?');

  const searchParams = new URLSearchParams(query || '');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      searchParams.append(key, String(value));
    }
  }

  const queryString = searchParams.toString();
  const fullUrl = queryString ? `${base}?${queryString}` : base;
  return hash ? `${fullUrl}#${hash}` : fullUrl;
}

export async function request(urlOrConfig, optionalConfig = {}) {
  let url = '';
  let config = {};

  if (typeof urlOrConfig === 'string') {
    url = urlOrConfig;
    config = optionalConfig || {};
  } else if (urlOrConfig && typeof urlOrConfig === 'object') {
    url = urlOrConfig.url || '';
    config = urlOrConfig;
  }

  const method = (config.method || 'GET').toUpperCase();
  const isCheckout = method === 'POST' && /\/subscription\/create\/?(?:\?|$)/.test(url);
  if (method === 'POST' && /\/api\/login\/?(?:\?|$)/.test(url) && config.data && typeof config.data === 'object') {
    config = { ...config, data: { ...starcomAttributionPayload(), ...config.data } };
  }
  if (isCheckout && config.data && typeof config.data === 'object' && !(config.data instanceof FormData)) {
    config = { ...config, data: { ...adsCheckoutPayload(), ...config.data } };
  }
  const finalUrl = buildUrl(url, config.params);

  const headers = { ...(config.headers || {}) };

  // Check if content-type is already specified
  const hasContentType = Object.keys(headers).some(
    (h) => h.toLowerCase() === 'content-type'
  );

  let body = undefined;
  if (config.data !== undefined && config.data !== null && method !== 'GET' && method !== 'HEAD') {
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      // Let browser/runtime set multipart boundary automatically
      body = config.data;
    } else if (typeof URLSearchParams !== 'undefined' && config.data instanceof URLSearchParams) {
      body = config.data;
    } else if (typeof config.data === 'string') {
      body = config.data;
      if (!hasContentType) {
        headers['Content-Type'] = 'application/json';
      }
    } else if (typeof config.data === 'object') {
      body = JSON.stringify(config.data);
      if (!hasContentType) {
        headers['Content-Type'] = 'application/json';
      }
    } else {
      body = String(config.data);
    }
  }

  // Setup abort controller for timeout and external signal
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timeoutId = null;

  if (controller && config.timeout && config.timeout > 0) {
    timeoutId = setTimeout(() => {
      controller.abort(new Error(`timeout of ${config.timeout}ms exceeded`));
    }, config.timeout);
  }

  if (controller && config.signal) {
    if (config.signal.aborted) {
      controller.abort(config.signal.reason);
    } else {
      config.signal.addEventListener(
        'abort',
        () => {
          controller.abort(config.signal.reason);
        },
        { once: true }
      );
    }
  }

  const fetchOptions = {
    method,
    headers,
    body,
    signal: controller ? controller.signal : config.signal,
    credentials: config.credentials,
    cache: config.cache,
  };

  try {
    const response = await fetch(finalUrl, fetchOptions);

    let parsedData = null;
    if (response.status !== 204) {
      const text = await response.text();
      if (text && text.length > 0) {
        try {
          parsedData = JSON.parse(text);
        } catch {
          parsedData = text;
        }
      }
    }

    const clientResponse = {
      data: parsedData,
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
      config,
      request: fetchOptions,
    };

    if (!response.ok) {
      if (response.status === 401 && typeof window !== 'undefined') {
        const authorizationHeader = Object.keys(headers).find(
          (header) => header.toLowerCase() === 'authorization'
        )
        if (authorizationHeader) {
          window.dispatchEvent(new CustomEvent('quizard:auth-invalid'))
        }
      }
      const error = new Error(`Request failed with status code ${response.status}`);
      error.name = 'AxiosError';
      error.code = `ERR_BAD_RESPONSE_${response.status}`;
      error.response = clientResponse;
      error.status = response.status;
      error.config = config;
      throw error;
    }

    if (isCheckout && response.ok && parsedData?.subscriptionRequestId && !parsedData.isSubscribe) {
      try {
        const price = Number(parsedData.firstPaymentAmount ?? parsedData.amount);
        localStorage.setItem(`ads_checkout_${parsedData.subscriptionRequestId}`, JSON.stringify({
          eventId: config.data?.tiktok_event_id, amount: price,
          currency: parsedData.currency || 'BDT', serviceType: parsedData.serviceType,
        }));
        if (Number.isFinite(price) && price > 0) trackTikTokEvent('InitiateCheckout', {
          value: price, currency: parsedData.currency || 'BDT', content_name: parsedData.serviceType,
        }, config.data?.tiktok_event_id);
      } catch { /* Optional tracking must not fail checkout. */ }
    }
    return clientResponse;
  } catch (err) {
    if (err.name === 'AbortError' || err.name === 'CanceledError' || err.message?.includes('timeout of') || config.signal?.aborted) {
      const isUserCancel = Boolean(config.signal && config.signal.aborted);
      const userReason = config.signal?.reason instanceof Error
        ? config.signal.reason.message
        : typeof config.signal?.reason === 'string' && config.signal.reason
          ? config.signal.reason
          : 'canceled';
      const message = isUserCancel ? userReason : (err.message || `timeout of ${config.timeout}ms exceeded`);
      const abortError = new Error(message);
      abortError.name = isUserCancel ? 'CanceledError' : 'AxiosError';
      abortError.code = isUserCancel ? 'ERR_CANCELED' : 'ECONNABORTED';
      abortError.config = config;
      throw abortError;
    }
    throw err;
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

const clientFetch = function (urlOrConfig, optionalConfig) {
  return request(urlOrConfig, optionalConfig);
};

clientFetch.get = function (url, config = {}) {
  return request(url, { ...config, method: 'GET' });
};

clientFetch.post = function (url, data, config = {}) {
  return request(url, { ...config, method: 'POST', data });
};

clientFetch.put = function (url, data, config = {}) {
  return request(url, { ...config, method: 'PUT', data });
};

clientFetch.delete = function (url, config = {}) {
  return request(url, { ...config, method: 'DELETE' });
};

clientFetch.patch = function (url, data, config = {}) {
  return request(url, { ...config, method: 'PATCH', data });
};

clientFetch.isCancel = function (err) {
  return Boolean(
    err &&
      (err.code === 'ERR_CANCELED' ||
        err.name === 'CanceledError' ||
        err.name === 'AbortError')
  );
};

clientFetch.request = request;

export { clientFetch };
export default clientFetch;
