import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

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
    <pre role="region" aria-label="Code block" tabIndex={0} className="overflow-x-auto rounded-lg bg-slate-100 p-4">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div role="region" aria-label="Lesson table" tabIndex={0} className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

export function LessonMarkdown({ source }: { source: string }) {
  return (
    <div className="min-w-0 space-y-4 break-words leading-relaxed [&_a]:text-blue-800 [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-4 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_table]:w-full [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2 [&_ul]:list-disc">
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
