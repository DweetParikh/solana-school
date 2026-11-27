import { PillButton } from "@/components/brand/pill-button";
import { DisplayHeadline } from "@/components/brand/display-headline";
import { TagLabel } from "@/components/brand/tag-label";

export default function NotFound() {
  return (
    <main className="wrap pt-24 text-center">
      <TagLabel>404</TagLabel>
      <DisplayHeadline size="page" text="Page not found" highlight="found" className="my-8" />
      <PillButton href="/">Back home</PillButton>
    </main>
  );
}
