/**
 * Script for "Behind the scenes": the nine steps of a prior-authorization case, seen from the
 * data layer.
 *
 * This file holds words and pointers, never documents. Every JSON document on the page is
 * read from the backend (`GET /api/documents/...`) or cut from a real trace; a step only says
 * which one (`documents`), and the diagram only says what to light up (`touches`).
 *
 * Which collections a step reads or writes was taken from the agents' tools
 * (`tools.py` in each package under `care-coordination-health-insurance/agents`) and their
 * system messages.
 */

// -- Memory ----------------------------------------------------------------------------

/**
 * The four memory types the agents record on every step (`memoryType` on the trace). Colours
 * are LeafyGreen palette tokens; the type is always printed as text beside the swatch.
 */
export const MEMORY_TYPES = {
  episodic: { label: "Episodic", color: "#1254B7", tint: "#E1F7FF", tintStrong: "#C3E7FE" },
  procedural: { label: "Procedural", color: "#5E0C9E", tint: "#F9EBFF", tintStrong: "#F1D4FD" },
  semantic: { label: "Semantic", color: "#00684A", tint: "#E3FCF7", tintStrong: "#C0FAE6" },
  taxonomic: { label: "Taxonomic", color: "#944F01", tint: "#FEF7DB", tintStrong: "#FFEC9E" },
};

/**
 * Collection to memory type. INFERRED from what each collection holds and which step type
 * reads it (see the hand-over notes): the agents label steps, not collections.
 */
export const COLLECTION_MEMORY = {
  members: "semantic",
  clinical_profiles: "semantic",
  plans: "taxonomic",
  policies: "procedural",
  guidelines: "procedural",
  claims: "episodic",
  admin_reasoning: "episodic",
  clinical_reasoning: "episodic",
  dispense_history: "episodic",
  audit_log: "episodic",
};

/** The collections drawn in each database block, in display order. */
export const DATABASE_COLLECTIONS = {
  insurance: ["members", "plans", "policies", "claims", "admin_reasoning"],
  clinical: ["clinical_profiles", "guidelines", "dispense_history", "clinical_reasoning"],
};

/**
 * The cards of the memory tab. The example document of each is fetched live (`filter`, as in
 * a step), trimmed to the subtree that matters (`pick`), with `highlight` marking the lines
 * that show the memory at work. Wording of episodic, procedural and semantic is the brief's;
 * taxonomic is added because the agents record it on their steps.
 */
export const MEMORY_CARDS = [
  {
    type: "episodic",
    heading: "What happened",
    body: "An ordered record of events: which agent did what, when and why. It lets an agent pick a case back up and lets a person audit it.",
    collections: ["audit_log", "admin_reasoning", "claims", "clinical_reasoning", "dispense_history"],
    example: { db: "insurance", collection: "admin_reasoning", filter: { traceId: "$traceId" }, highlight: ["detail"] },
    caption: "Written at step 4. The trace keeps only a pointer to it.",
  },
  {
    type: "procedural",
    heading: "How to decide",
    body: "The rules an agent follows, kept as data. Changing a rule is a document update, not a code deploy.",
    collections: ["policies", "guidelines"],
    example: {
      db: "clinical",
      collection: "guidelines",
      filter: { guidelineId: "$guidelineId" },
      pick: ["guidelineId", "condition", "criteria", "confidence_threshold"],
      highlight: ["criteria.step_therapy"],
    },
    caption: "Read at step 6. The Care Agent applies the step-therapy criteria.",
  },
  {
    type: "semantic",
    heading: "What is known",
    body: "Stable facts about the member and the clinical profile, such as eligibility and diagnoses. The agents match a request against them.",
    collections: ["members", "clinical_profiles"],
    example: {
      db: "insurance",
      collection: "members",
      filter: { memberId: "$memberId" },
      pick: ["memberId", "policyId", "eligibility"],
      highlight: ["eligibility"],
    },
    caption: "Read at step 2. The eligibility gate checks this record.",
  },
  {
    type: "taxonomic",
    heading: "How things are grouped",
    body: "Categories and tiers used to place a request: benefit categories in the plan, treatment classes in the guideline.",
    collections: ["plans"],
    example: {
      db: "insurance",
      collection: "plans",
      filter: { planId: "$planId" },
      pick: ["planId", "planName", "coverage.tiers.specialty"],
      highlight: ["coverage"],
    },
    caption: "Read at step 2. The coverage gate places the service in a tier.",
  },
];

// -- Diagram ---------------------------------------------------------------------------

/** The four arrows, with the text a screen reader gets. `double` arrows read and write. */
export const ARROWS = {
  "ins->audit": {
    label: "compare-and-set",
    aria: "From Insurance Agent to audit_log, compare-and-set on the stage",
    double: true,
  },
  "audit->care": {
    label: "change stream",
    aria: "Between audit_log and Care Coordination Agent, change stream and trace updates",
    double: true,
  },
  "ins->db": {
    label: "own database only",
    aria: "From Insurance Agent to insurance_db, its own database",
  },
  "care->db": {
    label: "own database only",
    aria: "From Care Coordination Agent to clinical_db, its own database",
  },
};

// -- Stages (mirrors backend/traces/stages.py) -----------------------------------------

export const STAGE_ORDER = ["OPENED", "ADMIN_CLEARED", "CLINICAL_RECOMMENDED", "ROUTED", "ESCALATED", "CLOSED"];

/** Whose turn it is after each stage. Mirrors the stage machine the agents write. */
export const NEXT_ACTOR = {
  OPENED: "insurance",
  ADMIN_CLEARED: "care_coordination",
  CLINICAL_RECOMMENDED: "insurance",
  ROUTED: "insurance",
  ESCALATED: "medical_director",
  CLOSED: "none",
};

// -- Steps -----------------------------------------------------------------------------

/**
 * Each step:
 *   name / title / body[]   the step bar label, the detail heading, the explanation
 *   operation               the MongoDB operation, shown in the code block
 *   touches                 what the diagram lights up: agents, collections, arrows, and an
 *                           optional per-arrow label for this step
 *   documents[]             what the right-hand panel shows. `filter` values starting with `$`
 *                           come from the case (memberId, traceId, policyId, planId,
 *                           guidelineId). `snapshot` cuts the real trace at a stage; a
 *                           `before` makes the Before / After toggle and the diff.
 */
export const STEPS = [
  {
    id: 1,
    name: "Request",
    title: "A pending action becomes a request",
    body: [
      "The workspace asks the backend to start the case. The backend assembles a small request and invokes the Insurance Agent. It is the one component allowed to hold connections to both databases.",
      "Nothing is stored until the agent opens the trace in step 3. The document on the right is that request, as the trace records it.",
    ],
    operation: "invoke(insurance_agent, { memberId, actionId, requestedService })",
    touches: { agents: ["insurance"], collections: [], arrows: [] },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { after: "OPENED", pick: ["traceId", "subjectRef", "request"] },
      },
    ],
  },
  {
    id: 2,
    name: "Administrative read",
    title: "The Insurance Agent reads only insurance documents",
    body: [
      "To check eligibility and coverage, the agent reads the member, the policy and the plan. They join on business keys (memberId, policyId, planId), never on _id. The member is semantic memory, the policy is procedural, and the plan's coverage tiers are taxonomic.",
      "The agent's connection points at the insurance database only, so clinical data is simply out of reach from here.",
    ],
    operation: 'db.members.find({ memberId })\ndb.policies.find({ policyId })\ndb.plans.find({ planId })',
    touches: {
      agents: ["insurance"],
      collections: ["members", "policies", "plans", "claims"],
      arrows: ["ins->db"],
      labels: { "ins->db": "read" },
    },
    documents: [
      { label: "members", db: "insurance", collection: "members", filter: { memberId: "$memberId" } },
      { label: "policies", db: "insurance", collection: "policies", filter: { policyId: "$policyId" } },
      { label: "plans", db: "insurance", collection: "plans", filter: { planId: "$planId" } },
    ],
  },
  {
    id: 3,
    name: "Open the trace",
    title: "One document per case: the authorization trace",
    body: [
      "The agent inserts the case as a single document in audit_log. It is an envelope: header, workflow stage, request and an empty list of steps. This is the case's episodic record, and both agents keep appending to this same document.",
      "There is no schema migration and no join to reassemble the case. A unique index on traceId prevents duplicates.",
    ],
    operation: "db.audit_log.insertOne({ traceId, subjectRef, workflow: { stage: \"OPENED\", … }, request, steps: [] })",
    touches: {
      agents: ["insurance"],
      collections: ["audit_log"],
      arrows: ["ins->audit"],
      labels: { "ins->audit": "insert" },
    },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { before: null, after: "OPENED" },
      },
    ],
  },
  {
    // The copy of this step is final, from the design brief.
    id: 4,
    name: "Administrative gates",
    title: "Stage moves with a compare-and-set",
    body: [
      "Eligibility and coverage both pass. The agent advances the stage with an update whose filter includes the current stage. If another writer got there first, the filter matches nothing and the write is refused.",
      "Single-document updates are atomic, so this guarantee needs no transaction. The reasoning text goes to admin_reasoning and the trace keeps only a pointer.",
    ],
    operation:
      'db.audit_log.updateOne(\n  { traceId, "workflow.stage": "OPENED" },\n  { $set: { "workflow.stage": "ADMIN_CLEARED", … } }\n)',
    touches: {
      agents: ["insurance"],
      collections: ["audit_log", "admin_reasoning"],
      arrows: ["ins->audit", "ins->db"],
      labels: { "ins->db": "write reasoning" },
    },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { before: "OPENED", after: "ADMIN_CLEARED" },
      },
      { label: "admin_reasoning", db: "insurance", collection: "admin_reasoning", filter: { traceId: "$traceId" } },
    ],
  },
  {
    id: 5,
    name: "Change stream",
    title: "The backend hears the write the moment it happens",
    body: [
      "The backend holds a change stream open on audit_log. When the stage changes, the event arrives without polling, and the backend relays it to the browser over server-sent events. This is what makes the dashboard progress live.",
      "nextActor now says care_coordination, so the backend invokes the second agent. Change streams need a replica set, which every Atlas cluster is.",
    ],
    operation: 'db.audit_log.watch([{ $match: { "fullDocument.subjectRef": memberId } }])',
    touches: {
      agents: ["care"],
      collections: ["audit_log"],
      arrows: ["audit->care"],
      labels: { "audit->care": "change stream" },
    },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { after: "ADMIN_CLEARED", highlight: ["workflow.stage", "workflow.nextActor"] },
      },
    ],
  },
  {
    id: 6,
    name: "Clinical read",
    title: "The Care Agent reads clinical data the Insurance Agent never sees",
    body: [
      "The Care Agent reads the clinical profile, the pharmacy dispense history and the guideline for the condition. Matching the request to the record is semantic memory, and classifying the treatment against the guideline is taxonomic.",
      "Its connection points at the clinical database only. The insurance collections are out of reach, exactly as the clinical ones were for the other agent. The trace is the only thing both can see.",
    ],
    operation:
      'db.clinical_profiles.find({ memberId })\ndb.dispense_history.find({ memberId })\ndb.guidelines.find({ guidelineId })',
    touches: {
      agents: ["care"],
      collections: ["clinical_profiles", "dispense_history", "guidelines"],
      arrows: ["care->db"],
      labels: { "care->db": "read" },
    },
    documents: [
      { label: "clinical_profiles", db: "clinical", collection: "clinical_profiles", filter: { memberId: "$memberId" } },
      { label: "guidelines", db: "clinical", collection: "guidelines", filter: { guidelineId: "$guidelineId" } },
      { label: "dispense_history", db: "clinical", collection: "dispense_history", filter: { memberId: "$memberId" }, limit: 3 },
    ],
  },
  {
    id: 7,
    name: "Clinical recommendation",
    title: "Only a pointer crosses the boundary",
    body: [
      "The agent reviews the trial history (episodic), applies the step-therapy criteria (procedural) and records a recommendation with a confidence score. The full clinical text is written to clinical_reasoning, inside the clinical database.",
      "The shared trace receives only the step envelope and a detailRef pointer: no diagnosis, no clinical note. The stage moves with the same compare-and-set.",
    ],
    operation:
      'db.audit_log.updateOne(\n  { traceId, "workflow.stage": "ADMIN_CLEARED" },\n  { $push: { steps: … }, $set: { "workflow.stage": "CLINICAL_RECOMMENDED", outcome: … } }\n)',
    touches: {
      agents: ["care"],
      collections: ["audit_log", "clinical_reasoning"],
      arrows: ["audit->care", "care->db"],
      labels: { "audit->care": "step + pointer", "care->db": "write reasoning" },
    },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { before: "ADMIN_CLEARED", after: "CLINICAL_RECOMMENDED" },
      },
      { label: "clinical_reasoning", db: "clinical", collection: "clinical_reasoning", filter: { traceId: "$traceId" } },
    ],
  },
  {
    id: 8,
    name: "Route",
    title: "Confidence below threshold: route to a person",
    body: [
      "The Insurance Agent reads the trace back and decides what happens next. When the recommendation's confidence is below the guideline's threshold, it does not close the case: it routes it, then escalates it.",
      "Each hop is another guarded write on the same document, and nextActor now names a human. The whole case history stays in one place.",
    ],
    operation:
      'db.audit_log.updateOne(\n  { traceId, "workflow.stage": "CLINICAL_RECOMMENDED" },\n  { $set: { "workflow.stage": "ROUTED", … } }\n)',
    touches: {
      agents: ["insurance"],
      collections: ["audit_log"],
      arrows: ["ins->audit"],
    },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { before: "CLINICAL_RECOMMENDED", after: ["ESCALATED", "ROUTED"] },
      },
    ],
  },
  {
    id: 9,
    name: "Human decision",
    title: "The medical director closes the case",
    body: [
      "The workspace joins the trace with the reasoning from both databases, the only place the two are composed, and only for a person who is allowed to read them.",
      "The medical director records the final decision, the one stage transition an agent does not make. The trace now holds the whole case: who did what, when and why.",
    ],
    operation:
      'db.audit_log.updateOne(\n  { traceId, "workflow.stage": "ESCALATED" },\n  { $set: { "workflow.stage": "CLOSED", "review.closedBy": …, … } }\n)',
    touches: { agents: [], collections: ["audit_log"], arrows: [] },
    documents: [
      {
        label: "audit_log",
        db: "insurance",
        collection: "audit_log",
        snapshot: { before: "ESCALATED", after: "CLOSED" },
      },
    ],
  },
];

/**
 * Where a live run's events land on the steps (1-based ids as indexes - 1). Only ever moves
 * forward. `agent` strings come from the backend's `turn_started`; anything mentioning
 * "care" is the Care Coordination Agent.
 */
export function liveIndexFromEvents(events) {
  let index = -1;
  let recommended = false;

  for (const { event, data } of events) {
    let next = index;

    switch (event) {
      case "accepted":
        next = 0;
        break;
      case "turn_started":
        if (/care/i.test(data?.agent ?? "")) next = 5;
        else next = recommended ? 7 : 1;
        break;
      case "trace_opened":
        next = 2;
        break;
      case "step":
        next = /care|clinical/i.test(`${data?.domain ?? ""} ${data?.recorded_by ?? ""}`)
          ? Math.max(index, 5)
          : 3;
        break;
      case "turn_finished":
        if (index === 3) next = 4;
        break;
      case "recommendation":
        recommended = true;
        next = 6;
        break;
      case "escalated":
        next = 7;
        break;
      case "closed":
        next = 8;
        break;
      default:
        break;
    }

    if (next > index) index = next;
  }

  return Math.max(index, 0);
}
