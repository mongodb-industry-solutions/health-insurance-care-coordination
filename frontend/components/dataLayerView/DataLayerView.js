"use client";

import { useState } from "react";
import MemoryTab from "./MemoryTab";
import WalkthroughTab from "./WalkthroughTab";
import { useCaseDocuments } from "./useCaseDocuments";
import { useDataLayerTimeline } from "./useDataLayerTimeline";
import styles from "./DataLayerView.module.css";

const TABS = [
  { id: "walkthrough", label: "Case walkthrough" },
  { id: "memory", label: "Agent memory & data" },
];

/**
 * "Behind the scenes": how the documents of one prior-authorization case move through the
 * data layer. Two tabs, one page: the step-by-step walkthrough, and the kinds of memory.
 *
 * Stays mounted while hidden (the dashboard owns `visible`), so a run in progress keeps
 * feeding the walkthrough and it is already on the right step when the presenter flips over.
 * Nothing is fetched until the page is first shown.
 *
 * @param {object} props.run  The `useAuthorizationRun` state.
 * @param {boolean} props.visible
 * @param {string} props.memberId  The member whose case is shown.
 */
export default function DataLayerView({ run, visible, memberId }) {
  const [tab, setTab] = useState("walkthrough");
  const timeline = useDataLayerTimeline({ run, enabled: visible });
  const caseData = useCaseDocuments(memberId, visible, run.status);
  const live = timeline.mode === "live";

  return (
    <section className={styles.view} hidden={!visible} aria-label="Behind the scenes">
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div className={styles.titleText}>
            <h1 className={styles.title}>Behind the scenes</h1>
            <p className={styles.subtitle}>
              Every document the agents read and write while a case runs, and what MongoDB does with it.
            </p>
          </div>

          <div className={styles.modes} role="group" aria-label="Playback source">
            <button
              type="button"
              aria-pressed={!live}
              className={`${styles.mode} ${!live ? styles.modeOn : ""}`}
              onClick={() => timeline.chooseMode("guided")}
            >
              Guided
            </button>
            <button
              type="button"
              aria-pressed={live}
              className={`${styles.mode} ${live ? styles.modeOn : ""}`}
              onClick={() => timeline.chooseMode("live")}
            >
              Live run
            </button>
          </div>
        </div>

        <div className={styles.tabBar} role="tablist" aria-label="Behind the scenes">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              className={`${styles.pageTab} ${tab === entry.id ? styles.pageTabOn : ""}`}
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        {visible && tab === "walkthrough" && (
          <WalkthroughTab timeline={timeline} caseData={caseData} live={live} runStatus={run.status} />
        )}
        {visible && tab === "memory" && (
          <MemoryTab vars={caseData.vars} ready={caseData.status === "ready"} />
        )}
      </div>
    </section>
  );
}
