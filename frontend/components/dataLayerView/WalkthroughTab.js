"use client";

import { useRef, useState } from "react";
import { COLLECTION_MEMORY, MEMORY_TYPES, STEPS } from "@/lib/const/walkthroughSteps";
import JsonViewer from "./JsonViewer";
import StepDiagram from "./StepDiagram";
import { useBlurSwap } from "./useBlurSwap";
import { memoryWrittenBy, useStepDocuments } from "./useCaseDocuments";
import styles from "./DataLayerView.module.css";

const DB_NAME = { insurance: "Insurance DB", clinical: "Clinical DB" };

/** The numbered circles joined by a line. Left and right arrows move between them. */
const LIVE_STATUS = {
  idle: "Waiting for a run. Start one from the dashboard.",
  running: "Following the live run",
  finished: "Run finished",
  error: "Run failed",
};

function StepBar({ timeline, live, runStatus }) {
  const { index, jump } = timeline;
  const buttons = useRef([]);

  const onKeyDown = (event) => {
    if (live) return;
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const target = Math.min(Math.max(index + delta, 0), STEPS.length - 1);
    jump(target);
    buttons.current[target]?.focus();
  };

  return (
    <div className={styles.stepBar}>
      <div className={styles.stepName}>
        <span className={styles.overline}>
          Step {index + 1} of {STEPS.length}
        </span>
        <span className={styles.stepTitle}>{STEPS[index].name}</span>
      </div>

      <div className={styles.circles} onKeyDown={onKeyDown} role="group" aria-label="Steps">
        <div className={styles.track} aria-hidden="true" />
        <div
          className={styles.trackDone}
          style={{ width: `calc((100% - 28px) * ${index} / ${STEPS.length - 1})` }}
          aria-hidden="true"
        />
        {timeline.playing && !live && index < STEPS.length - 1 && (
          // Fills the stretch to the next circle over the autoplay delay; keyed so it restarts.
          <div
            key={index}
            className={styles.trackNext}
            style={{
              left: `calc(14px + (100% - 28px) * ${index} / ${STEPS.length - 1})`,
              width: `calc((100% - 28px) / ${STEPS.length - 1})`,
              animationDuration: `${timeline.autoplayMs}ms`,
            }}
            aria-hidden="true"
          />
        )}
        <div className={styles.circleRow}>
          {STEPS.map((step, i) => (
            <button
              key={step.id}
              ref={(node) => {
                buttons.current[i] = node;
              }}
              type="button"
              className={`${styles.circle} ${i < index ? styles.circleDone : ""} ${
                i === index ? styles.circleActive : ""
              }`}
              onClick={() => jump(i)}
              disabled={live}
              aria-label={`Step ${step.id}: ${step.name}`}
              aria-current={i === index ? "step" : undefined}
              title={step.name}
            >
              {step.id}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.controls}>
        {live ? (
          <span className={styles.liveStatus} data-state={runStatus}>
            {LIVE_STATUS[runStatus] ?? LIVE_STATUS.idle}
          </span>
        ) : (
          <>
            <button type="button" className={styles.button} onClick={timeline.previous} disabled={timeline.atStart}>
              Back
            </button>
            <button
              type="button"
              className={`${styles.button} ${styles.buttonPrimary}`}
              onClick={timeline.togglePlaying}
              disabled={timeline.atEnd && !timeline.playing}
            >
              {timeline.playing ? "Pause" : "Play"}
            </button>
            <button type="button" className={styles.button} onClick={timeline.next} disabled={timeline.atEnd}>
              Next
            </button>
            <button type="button" className={styles.button} onClick={timeline.replay}>
              Replay
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function MemoryChips({ written }) {
  if (!written.length) return null;
  return (
    <div className={styles.memoryWritten}>
      <span className={styles.overline}>Memory recorded in this step</span>
      <ul className={styles.memoryList}>
        {written.map((entry) => {
          const memory = MEMORY_TYPES[entry.memoryType];
          return (
            <li key={entry.name} className={styles.memoryItem}>
              <span className={styles.swatch} style={{ background: memory?.color }} aria-hidden="true" />
              <span className={styles.mono}>{entry.name}</span>
              <span className={styles.muted}>{memory?.label ?? entry.memoryType}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The right-hand document: tabs for the step's documents, and Before / After where it writes. */
function DocumentPanel({ result }) {
  const [tab, setTab] = useState(0);
  const [side, setSide] = useState("after");

  if (result.status === "loading") return <p className={styles.panelNote}>Loading the stored documents…</p>;
  if (result.status === "error") return <p className={styles.panelNote}>Could not load the documents ({result.error}).</p>;

  const documents = result.documents;
  const current = documents[Math.min(tab, documents.length - 1)];
  const writes = current.before !== undefined;
  const showing = writes && side === "before" ? current.before : current.after;
  const memory = MEMORY_TYPES[COLLECTION_MEMORY[current.collection]];

  return (
    <div className={styles.documentPanel}>
      <div className={styles.documentHeader}>
        <b className={styles.documentName}>
          {current.collection} <span className={styles.muted}>· {DB_NAME[current.db]}</span>
        </b>
        {writes && !current.missing && (
          <div className={styles.toggle} role="group" aria-label="Document version">
            {["before", "after"].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={side === value}
                className={`${styles.toggleButton} ${side === value ? styles.toggleOn : ""}`}
                onClick={() => setSide(value)}
              >
                {value === "before" ? "Before" : "After"}
              </button>
            ))}
          </div>
        )}
      </div>

      {documents.length > 1 && (
        <div className={styles.tabs} role="tablist" aria-label="Documents in this step">
          {documents.map((entry, i) => (
            <button
              key={entry.label}
              type="button"
              role="tab"
              aria-selected={i === tab}
              className={`${styles.docTab} ${i === tab ? styles.docTabOn : ""}`}
              onClick={() => setTab(i)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}

      {current.missing ? (
        <p className={styles.panelNote}>{current.missing}</p>
      ) : showing === null || showing === undefined ? (
        <p className={styles.panelNote}>This document does not exist yet. The step creates it.</p>
      ) : (
        <>
          <JsonViewer
            key={`${current.collection}-${writes ? side : "read"}`}
            doc={showing}
            before={writes && side === "after" ? current.before : undefined}
            highlight={current.highlight}
            gutter={writes}
          />
          <p className={styles.caption}>
            {writes
              ? side === "after"
                ? "Lines marked + are new or changed in this step."
                : "The document before this step."
              : "Read only: the step does not change this document."}{" "}
            <span className={styles.memoryTag}>
              <span className={styles.swatch} style={{ background: memory?.color }} aria-hidden="true" />
              {memory?.label} memory
            </span>
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Case walkthrough: the step bar and diagram on top, the step's explanation and real
 * documents below. Both cards are driven by the same step.
 *
 * @param {object} props.timeline  From `useDataLayerTimeline`.
 * @param {object} props.caseData  From `useCaseDocuments`.
 * @param {boolean} props.live
 * @param {string} props.runStatus  The live run's status, shown in Live run mode.
 */
export default function WalkthroughTab({ timeline, caseData, live, runStatus }) {
  // The diagram follows the real step at once and animates its own highlights; the written
  // explanation and documents blur out and back in, so a jump reads as one change.
  const { shown: step, phase } = useBlurSwap(timeline.step);
  const result = useStepDocuments(step, caseData, true);
  const swap = phase === "out" ? styles.swapOut : styles.swapIn;

  return (
    <>
      <section className={`${styles.card} ${styles.stepCard}`}>
        <StepBar timeline={timeline} live={live} runStatus={runStatus} />
        <StepDiagram step={timeline.step} />
        <div className={styles.legend}>
          {Object.values(MEMORY_TYPES).map((memory) => (
            <span key={memory.label} className={styles.legendItem}>
              <span className={styles.swatch} style={{ background: memory.color }} aria-hidden="true" />
              {memory.label}
            </span>
          ))}
          <span className={styles.muted}>Green marks what this step touches.</span>
        </div>
      </section>

      <section className={`${styles.card} ${styles.detailCard}`}>
        <div className={`${styles.detailText} ${swap}`}>
          <h2 className={styles.detailTitle}>{step.title}</h2>
          {step.body.map((paragraph) => (
            <p key={paragraph} className={styles.paragraph}>
              {paragraph}
            </p>
          ))}
          <MemoryChips written={memoryWrittenBy(result.documents)} />
          <pre className={styles.operation}>{step.operation}</pre>
        </div>
        {/* Keyed by step so the tab and the Before / After choice start fresh. */}
        <div className={swap}>
          <DocumentPanel key={step.id} result={result} />
        </div>
      </section>
    </>
  );
}
