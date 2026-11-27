import Image from "next/image";
import { borderAccent, initials, type Accent } from "@/lib/palette";
import { cn } from "@/lib/utils";

/** Photo or initials inside a coloured ring. */
export function Avatar({
  name,
  src,
  ring = "purple",
  size = 60,
  className,
}: {
  name: string;
  src?: string | null;
  ring?: Accent;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full border-[3px] bg-line/40 font-display text-cream",
        borderAccent[ring],
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {src ? (
        <Image src={src} alt={name} width={size} height={size} className="size-full object-cover" />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  );
}
