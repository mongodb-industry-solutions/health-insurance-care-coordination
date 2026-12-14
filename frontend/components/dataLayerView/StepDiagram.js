"use client";

import { useId } from "react";
import {
  ARROWS,
  COLLECTION_MEMORY,
  DATABASE_COLLECTIONS,
  MEMORY_TYPES,
} from "@/lib/const/walkthroughSteps";
import styles from "./StepDiagram.module.css";

const GREEN = "#00684A";
const GRAY = "#889397";

// Grid sizes shared with StepDiagram.module.css: the gap between columns, and the row of
// vertical arrows between an agent and its database.
const GAP = 166;
const ROW_GAP = 56;

/**
 * One arrow. Horizontal arrows sit in the gap between two blocks, vertical ones between an
 * agent and its database. Lit by the step, never by hand: `on` comes from `touches.arrows`.
 */
function Arrow({ id, on, label, vertical, className }) {
  const markerId = useId();
  const spec = ARROWS[id];
  const color = on ? GREEN : GRAY;
  const width = on ? 2.5 : 1.5;
  const text = label ?? spec.label;
  const aria = on && label ? `${spec.aria}: ${label}` : spec.aria;

  return (
    <div className={`${styles.arrow} ${vertical ? styles.arrowVertical : styles.arrowHorizontal} ${className}`}>
      <svg
        role="img"
        aria-label={aria}
        width={vertical ? 8 : "100%"}
        height={vertical ? ROW_GAP : 8}
        viewBox={vertical ? undefined : `0 0 ${GAP} 8`}
        preserveAspectRatio={vertical ? undefined : "none"}
        className={styles.arrowSvg}
        style={{ stroke: color, strokeWidth: width }}
      >
        <defs>
          <marker id={markerId} orient="auto-start-reverse" markerWidth="5" markerHeight="5" refX="2" refY="2" overflow="visible">
            <path d="M0 0 L4 2 L0 4 Z" fill={color} stroke="none" />
          </marker>
        </defs>
        {vertical ? (
          <line x1="4" y1="2" x2="4" y2={ROW_GAP - 4} markerEnd={`url(#${markerId})`} strokeLinecap="round" />
        ) : (
          <line
            x1="4"
            y1="4"
            x2={GAP - 6}
            y2="4"
            markerEnd={`url(#${markerId})`}
            markerStart={spec.double ? `url(#${markerId})` : undefined}
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className={`${styles.arrowLabel} ${on ? styles.arrowLabelOn : ""}`}>{text}</span>
    </div>
  );
}

function Agent({ name, on, className }) {
  return (
    <div className={`${styles.block} ${on ? styles.blockOn : ""} ${className}`}>
      <b className={styles.blockTitle}>{name}</b>
      <span className={styles.blockSub}>Atlas Agent Engine</span>
    </div>
  );
}

function Database({ name, collections, lit, className }) {
  return (
    <div className={`${styles.db} ${className}`}>
      <div className={styles.dbHeader}>
        <b className={styles.mono}>{name}</b>
        <span>isolated database</span>
      </div>
      {collections.map((collection) => {
        const memory = MEMORY_TYPES[COLLECTION_MEMORY[collection]];
        const on = lit.has(collection);
        return (
          <div key={collection} className={`${styles.row} ${on ? styles.rowOn : ""}`}>
            <span className={styles.rowName}>
              <span className={styles.swatch} style={{ background: memory.color }} aria-hidden="true" />
              {collection}
            </span>
            <span className={styles.rowMemory}>{memory.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The architecture for one step: two agents, the shared trace between them, and each agent's
 * own database with its collections and memory types.
 *
 * Every highlight comes from `step.touches`, so a new step needs no change here.
 *
 * @param {object} props.step  An entry of `STEPS`.
 */
export default function StepDiagram({ step }) {
  const { agents, collections, arrows, labels = {} } = step.touches;
  const lit = new Set(collections);
  const arrow = (id) => ({ id, on: arrows.includes(id), label: arrows.includes(id) ? labels[id] : undefined });

  return (
    <div className={styles.scroll}>
      <div className={styles.diagram}>
        <Agent name="Insurance Agent" on={agents.includes("insurance")} className={styles.insAgent} />
        <div className={`${styles.block} ${styles.audit} ${lit.has("audit_log") ? styles.blockOn : ""}`}>
          <b className={`${styles.blockTitle} ${styles.mono}`}>audit_log</b>
          <span className={styles.blockSub}>Shared case trace</span>
        </div>
        <Agent name="Care Coordination Agent" on={agents.includes("care")} className={styles.careAgent} />

        <Arrow {...arrow("ins->audit")} className={styles.arrowInsAudit} />
        <Arrow {...arrow("audit->care")} className={styles.arrowAuditCare} />
        <Arrow {...arrow("ins->db")} vertical className={styles.arrowInsDb} />
        <Arrow {...arrow("care->db")} vertical className={styles.arrowCareDb} />

        <Database name="insurance_db" collections={DATABASE_COLLECTIONS.insurance} lit={lit} className={styles.insDb} />
        <p className={styles.auditNote}>
          The only collection both agents can read. It is the case&rsquo;s episodic record.
        </p>
        <Database name="clinical_db" collections={DATABASE_COLLECTIONS.clinical} lit={lit} className={styles.careDb} />
      </div>
    </div>
  );
}
