"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDocuments } from "@/lib/api/documents";
import { MEMORY_CARDS, MEMORY_TYPES } from "@/lib/const/walkthroughSteps";
import { pickDoc } from "@/lib/jsonLines";
import JsonViewer from "./JsonViewer";
import styles from "./DataLayerView.module.css";

const DB_NAME = { insurance: "Insurance DB", clinical: "Clinical DB" };

/** Fetches one card's example document, trimmed to what the card is about. */
function useExample(example, vars, enabled) {
  const [state, setState] = useState({ status: "loading" });
  const [key, value] = Object.entries(example.filter)[0];
  const resolved = value.startsWith("$") ? vars[value.slice(1)] : value;

  useEffect(() => {
    if (!enabled) return undefined;
    if (!resolved) {
      setState({ status: "missing" });
      return undefined;
    }

    let cancelled = false;
    setState({ status: "loading" });
    fetchDocuments(example.collection, key, resolved, 1)
      .then(({ documents }) => {
        if (cancelled) return;
        const doc = documents[0];
        setState(
          doc
            ? { status: "ready", doc: example.pick ? pickDoc(doc, example.pick) : doc, full: doc }
            : { status: "missing" }
        );
      })
      .catch((cause) => !cancelled && setState({ status: "error", error: cause.message }));

    return () => {
      cancelled = true;
    };
  }, [example, key, resolved, enabled]);

  return state;
}

/** The whole stored document, large, in a dialog over the page. Esc or a click outside closes it. */
function DocumentModal({ card, doc, onClose }) {
  const closeRef = useRef(null);
  const memory = MEMORY_TYPES[card.type];

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      opener?.focus?.();
    };
  }, [onClose]);

  return (
    <div className={styles.modalBackdrop} onClick={onClose}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label={`${card.example.collection} document`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleBlock}>
            <div className={styles.modalMeta}>
              <span className={styles.chip} style={{ background: memory.tint, color: memory.color }}>
                {memory.label} memory
              </span>
              <span className={styles.mono}>{card.example.collection}</span>
              <span className={styles.muted}>· {DB_NAME[card.example.db]}</span>
            </div>
            <h2 className={styles.modalTitle}>{card.heading}</h2>
            <p className={styles.modalText}>{card.body}</p>
          </div>
          <button ref={closeRef} type="button" className={styles.closeButton} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className={styles.modalBody}>
          <JsonViewer doc={doc} highlight={card.example.highlight} memory={card.type} large />
        </div>
      </div>
    </div>
  );
}

function MemoryCard({ card, vars, enabled }) {
  const memory = MEMORY_TYPES[card.type];
  const state = useExample(card.example, vars, enabled);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <article className={styles.memoryCard}>
      <div>
        <span className={styles.chip} style={{ background: memory.tint, color: memory.color }}>
          {memory.label}
        </span>
      </div>
      <h2 className={styles.memoryHeading}>{card.heading}</h2>
      <p className={styles.memoryBody}>{card.body}</p>
      <p className={styles.collections}>{card.collections.join(" · ")}</p>

      <div className={styles.example}>
        <b className={styles.documentName}>
          {card.example.collection} <span className={styles.muted}>· {DB_NAME[card.example.db]}</span>
        </b>
        {state.status === "ready" ? (
          <>
            <button
              type="button"
              className={styles.preview}
              onClick={() => setOpen(true)}
              aria-label={`View the full ${card.example.collection} document`}
            >
              <JsonViewer doc={state.doc} highlight={card.example.highlight} memory={card.type} />
              <span className={styles.previewHint}>Click to view full document</span>
            </button>
            {open && <DocumentModal card={card} doc={state.full} onClose={close} />}
          </>
        ) : (
          <p className={styles.panelNote}>
            {state.status === "loading"
              ? "Loading the stored document…"
              : state.status === "error"
                ? `Could not load it (${state.error}).`
                : "Nothing to show yet. Run a case from the dashboard first."}
          </p>
        )}
        <p className={styles.caption}>{card.caption}</p>
      </div>
    </article>
  );
}

/**
 * Agent memory and data: what each kind of memory is, which collections hold it, and a real
 * stored document of each.
 *
 * @param {object} props.vars  The case keys from `useCaseDocuments` (memberId, traceId, …).
 */
export default function MemoryTab({ vars, ready }) {
  return (
    <section className={styles.memorySection}>
      <div className={styles.memoryIntro}>
        <h2 className={styles.sectionTitle}>Four kinds of memory, one data layer</h2>
        <p className={styles.sectionSub}>
          The agents carry no state in their prompts. Everything they remember is a document in MongoDB.
        </p>
      </div>
      <div className={styles.memoryGrid}>
        {MEMORY_CARDS.map((card) => (
          <MemoryCard key={card.type} card={card} vars={vars} enabled={ready} />
        ))}
      </div>
    </section>
  );
}
