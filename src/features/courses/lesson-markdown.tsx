import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./lesson-markdown.module.css";

const components: Components = {
  a: ({ href, children }) => href
    ? <a href={href} rel="noreferrer">{children}</a>
    : <span>{children}</span>,
  img: ({ alt }) => alt ? <span>{alt}</span> : null,
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h4>{children}</h4>,
  h4: ({ children }) => <h5>{children}</h5>,
  h5: ({ children }) => <h6>{children}</h6>,
  h6: ({ children }) => <h6>{children}</h6>,
  pre: ({ children }) => (
    <pre role="region" aria-label="Code block" tabIndex={0}>
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div role="region" aria-label="Lesson table" tabIndex={0} className={styles.tableWrap}>
      <table>{children}</table>
    </div>
  ),
};

export function LessonMarkdown({ source }: { source: string }) {
  return (
    <div className={styles.prose}>
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        components={components}
        urlTransform={(url, key) => key === "href" && /^https?:\/\//i.test(url) ? defaultUrlTransform(url) : undefined}
      >
        {source}
      </Markdown>
    </div>
  );
}
