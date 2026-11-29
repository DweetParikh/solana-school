import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const pillStyles = cva(
  "inline-flex items-center justify-center gap-2.5 rounded-full border-2 font-bold transition-[translate,box-shadow] duration-150",
  {
    variants: {
      variant: {
        primary: "border-transparent bg-green text-ink shadow-hard",
        secondary: "border-cream bg-transparent text-cream shadow-hard",
        cream: "border-transparent bg-cream text-bg-deep shadow-hard",
        /** For special calls to action only. */
        gradient: "border-transparent bg-sol-gradient text-ink shadow-hard",
        black:
          "border-transparent bg-black font-mono text-xs font-medium tracking-[0.08em] text-white uppercase",
      },
      size: { sm: "px-[18px] py-2.5 text-[13px]", md: "px-6 py-3.5 text-base" },
      disabled: {
        true: "cursor-default opacity-75",
        false: "cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5",
      },
    },
    compoundVariants: [
      { variant: "primary", disabled: false, class: "hover:bg-green-alt active:bg-green-alt" },
      {
        variant: ["primary", "secondary", "cream", "gradient"],
        disabled: false,
        class: "hover:shadow-hard-lg",
      },
    ],
    defaultVariants: { variant: "primary", size: "md", disabled: false },
  },
);

type PillProps = Omit<VariantProps<typeof pillStyles>, "disabled"> & {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
} & ({ href: string; type?: never } | { href?: undefined; type?: "button" | "submit" });

export function PillButton({
  href,
  type = "button",
  variant,
  size,
  disabled = false,
  className,
  children,
}: PillProps) {
  const classes = cn(pillStyles({ variant, size, disabled }), className);

  if (href === undefined) {
    return (
      <button type={type} disabled={disabled} className={classes}>
        {children}
      </button>
    );
  }
  if (disabled) {
    return (
      <span aria-disabled="true" className={classes}>
        {children}
      </span>
    );
  }
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
