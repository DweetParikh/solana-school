import type { Metadata } from "next";
import { EmptyState } from "@/components/brand/empty-state";
import { Markdown } from "@/components/site/markdown";
import { PageHero } from "@/components/site/page-hero";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getFaqs } from "@/lib/data/public";

export const metadata: Metadata = { title: "FAQ" };

export default async function Page() {
  const faqs = await getFaqs();
  return (
    <>
      <PageHero tag="Solana School · FAQ" headline={"Good\nquestions"} highlight="questions" />
      <div className="wrap">
        <h2 className="sr-only">Frequently asked questions</h2>
        {faqs.length > 0 ? (
          <Accordion type="multiple" className="max-w-3xl">
            {faqs.map((faq) => (
              <AccordionItem key={faq.id} value={faq.id} className="border-b-2 border-dashed">
                <AccordionTrigger className="cursor-pointer py-5 text-lg font-bold">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-base">
                  <Markdown>{faq.answer}</Markdown>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        ) : (
          <EmptyState title="Answers coming soon" />
        )}
      </div>
    </>
  );
}
