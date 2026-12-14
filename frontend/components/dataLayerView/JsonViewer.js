"use client";

import { useMemo } from "react";
import { MEMORY_TYPES } from "@/lib/const/walkthroughSteps";
import { diffPaths, isMarked, toLines } from "@/lib/jsonLines";
import styles from "./DataLayerView.module.css";

function Scalar({ value }) {
  if (typeof value === "string") return <span className={styles.jsonString}>&quot;{value}&quot;</span>;
  if (typeof value === "number") return <span className={styles.jsonNumber}>{value}</span>;
  return <span className={styles.jsonLiteral}>{String(value)}</span>;
}

/**
 * A stored document, line by line, in the code font.
 *
 * Marking works one of two ways. With `before`, every line that is new or different from that
 * version gets a green background and a "+" in the gutter (the Before / After view). With
 * `highlight`, the lines under those dotted paths are tinted in the colour of `memory`
 * (the memory tab). With neither, nothing is marked.
 *
 * @param {object | object[]} props.doc
 * @param {object | null} [props.before]  The previous version. `null` means "did not exist".
 * @param {string[]} [props.highlight]
 * @param {"episodic" | "procedural" | "semantic" | "taxonomic"} [props.memory]
 * @param {boolean} [props.gutter]  Reserve the "+" column.
 * @param {boolean} [props.large]  Bigger type and no height cap, for the full-document dialog.
 */
export default function JsonViewer({ doc, before, highlight, memory, gutter = false, large = false }) {
  const lines = useMemo(() => toLines(doc), [doc]);
  const diff = useMemo(
    () => (before === undefined ? null : diffPaths(before, doc)),
    [before, doc]
  );
  const tint = memory ? MEMORY_TYPES[memory].tintStrong : undefined;

  return (
    <pre className={`${styles.json} ${large ? styles.jsonLarge : ""}`} aria-label="Document as stored in MongoDB">
      {lines.map((line, i) => {
        const marked = isMarked(line, { diff, highlight });
        return (
          <div
            key={i}
            className={`${styles.jsonLine} ${marked && !tint ? styles.jsonMarked : ""}`}
            style={marked && tint ? { background: tint } : undefined}
          >
            {gutter && (
              <span className={styles.gutter} aria-hidden="true">
                {marked && diff ? "+" : ""}
              </span>
            )}
            <span style={{ paddingLeft: `${line.indent * 16}px` }}>
              {line.key !== null && line.key !== undefined && (
                <>
                  <span className={styles.jsonKey}>&quot;{line.key}&quot;</span>
                  <span className={styles.jsonPunct}>: </span>
                </>
              )}
              {line.raw !== undefined ? (
                <span className={styles.jsonPunct}>{line.raw}</span>
              ) : (
                <Scalar value={line.value} />
              )}
              {line.comma && <span className={styles.jsonPunct}>,</span>}
            </span>
          </div>
        );
      })}
    </pre>
  );
}
