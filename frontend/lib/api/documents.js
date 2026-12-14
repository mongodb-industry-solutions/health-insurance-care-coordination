import { apiFetch } from "./client";

/**
 * GET /api/documents/{collection}?{key}={value} — raw stored documents for the
 * "Behind the scenes" page. Each collection can be looked up by one business key only
 * (see `backend/views/documents.py`); the backend refuses anything else.
 *
 * @param {string} collection
 * @param {string} key    The collection's business key, e.g. "traceId".
 * @param {string} value
 * @param {number} [limit]
 * @returns {Promise<{ collection: string, database: string, documents: object[] }>}
 */
export function fetchDocuments(collection, key, value, limit = 5) {
  const params = new URLSearchParams({ [key]: value, limit: String(limit) });
  return apiFetch(`/api/documents/${collection}?${params}`);
}
