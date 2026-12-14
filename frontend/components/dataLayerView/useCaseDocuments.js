import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDocuments } from "@/lib/api/documents";
import { fetchMemberTraces } from "@/lib/api/members";
import { pickDoc } from "@/lib/jsonLines";
import { snapshotAt } from "@/lib/traceSnapshots";

const first = (response) => response?.documents?.[0] ?? null;

/**
 * Loads the case this page talks about: the member's latest real trace (raw, as stored) and
 * the keys that link it to the other documents.
 *
 * Nothing is hard-coded. With no run yet there is no trace, and the page says so; the
 * documents that only need the member (member, policy, plan) still load.
 *
 * @param {string} memberId
 * @param {boolean} enabled  Load only once the page is on screen.
 * @param {string} runStatus  Reload when a run finishes, so the new case shows.
 */
export function useCaseDocuments(memberId, enabled, runStatus) {
  const [state, setState] = useState({ status: "idle", trace: null, vars: { memberId } });

  const load = useCallback(async () => {
    setState((previous) => ({ ...previous, status: "loading" }));

    try {
      const { traces = [] } = await fetchMemberTraces(memberId);
      // Newest first. ISO timestamps sort as text.
      const latest = [...traces].sort((a, b) =>
        String(b.createdAt ?? b.created_at ?? "").localeCompare(String(a.createdAt ?? a.created_at ?? ""))
      )[0];
      const traceId = latest?.traceId ?? latest?.trace_id ?? null;

      const [traceResponse, memberResponse] = await Promise.all([
        traceId ? fetchDocuments("audit_log", "traceId", traceId, 1) : null,
        fetchDocuments("members", "memberId", memberId, 1),
      ]);

      const trace = first(traceResponse);
      const member = first(memberResponse);
      const policy = member?.policyId
        ? first(await fetchDocuments("policies", "policyId", member.policyId, 1))
        : null;

      setState({
        status: "ready",
        trace,
        vars: {
          memberId,
          traceId,
          policyId: member?.policyId ?? null,
          planId: policy?.planId ?? null,
          guidelineId: trace?.contextSnapshot?.guidelineRef ?? trace?.outcome?.guidelineRef ?? null,
        },
      });
    } catch (cause) {
      setState({ status: "error", trace: null, vars: { memberId }, error: cause.message });
    }
  }, [memberId]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load, runStatus === "finished"]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, reload: load };
}

/** Fills `$name` placeholders from the case. Returns null when one is missing. */
function resolveFilter(filter, vars) {
  const [key, template] = Object.entries(filter)[0];
  const value = template.startsWith("$") ? vars[template.slice(1)] : template;
  return value ? { key, value } : null;
}

/** A fetched collection shows one document, or the list when the step reads several. */
const asDocument = (documents) => (documents.length === 1 ? documents[0] : documents);

/**
 * Resolves what one step shows on the right: for each document, its After (and Before, where
 * the step changes the document) as real data.
 *
 * Returns `{ status, documents }`, where each document is
 * `{ label, db, collection, before, after, highlight, missing }`:
 *   - `before === undefined`  the step only reads this document (no Before / After toggle)
 *   - `before === null`       the document did not exist yet
 *   - `missing`               why there is nothing to show (no run, stage not reached, …)
 */
export function useStepDocuments(step, caseData, enabled) {
  const cache = useRef(new Map());
  const [result, setResult] = useState({ status: "loading", documents: [] });
  const { trace, vars, status: caseStatus } = caseData;

  useEffect(() => {
    if (!enabled || caseStatus !== "ready") return undefined;
    let cancelled = false;

    const resolveOne = async (spec) => {
      const base = { label: spec.label, db: spec.db, collection: spec.collection };

      if (spec.snapshot) {
        if (!trace) return { ...base, missing: "No case has run for this member yet. Start a process from the dashboard." };

        const { before, after, highlight, pick } = spec.snapshot;
        const afterDoc = snapshotAt(trace, after);
        if (!afterDoc) return { ...base, missing: "This case did not reach that stage." };

        const shape = (doc) => (doc && pick ? pickDoc(doc, pick) : doc);
        const hasBefore = "before" in spec.snapshot;
        const beforeDoc = hasBefore ? (before ? snapshotAt(trace, before) : null) : undefined;
        return { ...base, before: shape(beforeDoc), after: shape(afterDoc), highlight };
      }

      const lookup = resolveFilter(spec.filter, vars);
      if (!lookup) {
        const needsRun = ["traceId", "guidelineId"].includes(Object.values(spec.filter)[0].slice(1));
        return {
          ...base,
          missing: needsRun
            ? "No case has run for this member yet. Start a process from the dashboard."
            : "This document could not be located for the member.",
        };
      }

      const key = `${spec.collection}:${lookup.key}:${lookup.value}:${spec.limit ?? 5}`;
      if (!cache.current.has(key)) {
        cache.current.set(key, fetchDocuments(spec.collection, lookup.key, lookup.value, spec.limit ?? 5));
      }
      const { documents } = await cache.current.get(key);
      if (!documents.length) return { ...base, missing: "No document was found for this case." };
      return { ...base, after: asDocument(documents) };
    };

    setResult((previous) => ({ ...previous, status: "loading" }));
    Promise.all(step.documents.map(resolveOne))
      .then((documents) => !cancelled && setResult({ status: "ready", documents }))
      .catch((cause) => !cancelled && setResult({ status: "error", documents: [], error: cause.message }));

    return () => {
      cancelled = true;
    };
  }, [step, trace, vars, caseStatus, enabled]);

  // A new case changes every cached lookup that depended on it.
  useEffect(() => {
    cache.current.clear();
  }, [trace]);

  return result;
}

/**
 * The memory steps a step wrote, read from the real trace: the steps that the "after"
 * snapshot has and the "before" one does not.
 */
export function memoryWrittenBy(documents) {
  const trace = documents.find((entry) => entry.collection === "audit_log" && entry.before !== undefined);
  if (!trace?.after) return [];
  const known = new Set((trace.before?.steps ?? []).map((entry) => entry.stepId));
  return (trace.after.steps ?? [])
    .filter((entry) => !known.has(entry.stepId) && entry.memoryType)
    .map((entry) => ({ name: entry.name, memoryType: entry.memoryType }));
}
