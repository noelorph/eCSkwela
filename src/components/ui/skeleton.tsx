import type { CSSProperties } from "react";
import styles from "./skeleton.module.css";

export function Skeleton({ width, height, style }: { width: string; height: string; style?: CSSProperties }) {
  return <div className={styles.skeleton} style={{ inlineSize: width, blockSize: height, maxInlineSize: "100%", ...style }} />;
}
