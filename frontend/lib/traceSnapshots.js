import { NEXT_ACTOR, STAGE_ORDER } from "@/lib/const/walkthroughSteps";

const rank = (stage) => STAGE_ORDER.indexOf(stage);

/** A step is recorded by the stage that follows its domain's work. */
const STEP_STAGE = { administrative: "ADMIN_CLEARED", clinical: "CLINICAL_RECOMMENDED" };

/**
 * Whether the case passed through `stage`. Reads the trace's own workflow history; a trace
 * with no history falls back to "at or before the stage it is now at".
 */
export function reachedStage(trace, stage) {
  const history = trace?.workflow?.history ?? [];
  if (history.length) return history.some((entry) => entry.stage === stage);
  return rank(stage) <= rank(trace?.workflow?.stage);
}

/**
 * The trace as it stood when it entered `stage`, cut back from the final stored trace.
 *
 * Nothing here is invented: every value is taken from the real trace, and fields that only
 * appeared later are removed. Two things are rules rather than data and mirror the backend:
 * `nextActor` per stage (`backend/traces/stages.py`) and `status`, which is `pending` until
 * the case is escalated.
 *
 * Returns `null` when the case never reached `stage`.
 *
 * @param {object} trace  A raw `audit_log` document.
 * @param {string | string[]} stage  A stage, or candidates in order of preference.
 */
export function snapshotAt(trace, stage) {
  const candidates = Array.isArray(stage) ? stage : [stage];
  const target = candidates.find((candidate) => reachedStage(trace, candidate));
  if (!trace || !target) return null;

  const at = rank(target);
  const snapshot = structuredClone(trace);

  const history = trace.workflow?.history ?? [];
  const cut = history.findIndex((entry) => entry.stage === target);
  snapshot.workflow = {
    ...trace.workflow,
    stage: target,
    nextActor: NEXT_ACTOR[target],
    history: history.length ? history.slice(0, cut + 1) : [],
  };
  const last = snapshot.workflow.history.at(-1);
  if (last?.at) snapshot.updatedAt = last.at;

  snapshot.steps = (trace.steps ?? []).filter((step) => {
    const owner = STEP_STAGE[step.domain] ?? "ADMIN_CLEARED";
    return rank(owner) <= at;
  });

  if (at < rank("ADMIN_CLEARED")) delete snapshot.administrativeGates;

  if (at < rank("CLINICAL_RECOMMENDED")) {
    delete snapshot.outcome;
  } else if (snapshot.outcome && at < rank("CLOSED")) {
    // Only a person's override arrives with the closing write.
    delete snapshot.outcome.overrideFlag;
    delete snapshot.outcome.overrideBy;
    delete snapshot.outcome.overrideReason;
  }

  if (at < rank("ESCALATED")) {
    delete snapshot.review;
  } else if (snapshot.review && at < rank("CLOSED")) {
    snapshot.review = {
      routedToHuman: snapshot.review.routedToHuman,
      finalDecisionMaker: snapshot.review.finalDecisionMaker,
    };
  }

  if (at < rank("CLOSED")) snapshot.status = at === rank("ESCALATED") ? "pending_review" : "pending";

  return snapshot;
}
