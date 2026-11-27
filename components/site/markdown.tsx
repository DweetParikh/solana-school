import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/** Markdown from the database. Raw HTML is ignored and the output is sanitised (SPEC §10). */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div
      className={cn(
        "space-y-4 text-muted [&_a]:text-green [&_a]:underline [&_code]:rounded [&_code]:bg-bg-deep [&_code]:px-1.5 [&_code]:font-mono [&_code]:text-sm [&_h2]:pt-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-cream [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-cream [&_img]:max-w-full [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-bg-deep [&_pre]:p-4 [&_strong]:text-cream [&_ul]:list-disc [&_ul]:pl-6",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        // The page already has its h1.
        components={{ h1: "h2" }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
