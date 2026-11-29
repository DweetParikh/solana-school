/**
 * Decorative art (UI_PROMPT §2.5 and §2.6). Colours come from the palette tokens, through
 * `fill-*`, `stroke-*` and `var(--…)`. Every sticker keeps its white outline.
 */
import { useId } from "react";

type StickerProps = { className?: string; style?: React.CSSProperties };

const shadow = "drop-shadow-[0_8px_10px_rgb(0_0_0/0.5)]";
/** The white sticker edge, painted behind the fill. */
const edge = { strokeWidth: 8, strokeLinejoin: "round", paintOrder: "stroke" } as const;

function Art({
  viewBox = "0 0 100 100",
  className = "",
  style,
  children,
}: StickerProps & { viewBox?: string; children: React.ReactNode }) {
  return (
    <svg viewBox={viewBox} aria-hidden="true" className={`${shadow} ${className}`} style={style}>
      {children}
    </svg>
  );
}

/** Line art in layers: a white edge under one or more coloured strokes. */
function Layers({
  paths,
  layers,
}: {
  paths: React.ReactNode;
  layers: { className: string; width: number }[];
}) {
  return layers.map(({ className, width }) => (
    <g
      key={className}
      className={className}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      {paths}
    </g>
  ));
}

export function LeafSticker(props: StickerProps) {
  return (
    <Art viewBox="0 0 100 110" {...props}>
      <path
        d="M50 4 59 24 72 16 69 38 90 32 81 48 97 55 77 65 82 76 61 72 58 90 50 88 42 90 39 72 18 76 23 65 3 55 19 48 10 32 31 38 28 16 41 24Z"
        className="fill-brand-coral stroke-white"
        {...edge}
      />
      <path d="M50 92 56 106" className="stroke-white" strokeWidth="7" strokeLinecap="round" />
      <path
        d="M50 92V26M50 72 26 54M50 72 74 54M50 54 34 38M50 54 66 38"
        className="stroke-brand-coral-dark"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
    </Art>
  );
}

const FLAKE_ARM = "M50 50V9M50 27 36 15M50 27 64 15M50 40 40 32M50 40 60 32";

export function FlakeSticker(props: StickerProps) {
  return (
    <Art {...props}>
      <Layers
        layers={[
          { className: "stroke-white", width: 13 },
          { className: "stroke-brand-tide-light", width: 7 },
          { className: "stroke-brand-sky", width: 2.5 },
        ]}
        paths={[0, 60, 120, 180, 240, 300].map((deg) => (
          <path key={deg} d={FLAKE_ARM} transform={`rotate(${deg} 50 50)`} />
        ))}
      />
    </Art>
  );
}

/** Spring. */
export function BlossomSticker(props: StickerProps) {
  const petal = "M50 50C30 36 32 8 50 15 68 8 70 36 50 50Z";
  return (
    <Art {...props}>
      {/* The edges go down first, so no petal's outline crosses another petal. */}
      {["fill-white stroke-white", "fill-brand-charge"].map((className, layer) => (
        <g key={className} className={className} {...(layer === 0 ? edge : {})}>
          {[0, 72, 144, 216, 288].map((deg) => (
            <path key={deg} d={petal} transform={`rotate(${deg} 50 50)`} />
          ))}
        </g>
      ))}
      <circle cx="50" cy="50" r="11" className="fill-brand-kelp" />
    </Art>
  );
}

/** Spring. */
export function SproutSticker(props: StickerProps) {
  return (
    <Art {...props}>
      <Layers
        layers={[
          { className: "stroke-white", width: 17 },
          { className: "stroke-brand-kelp-dark", width: 8 },
        ]}
        paths={<path d="M50 92V52" />}
      />
      <path
        d="M50 56C22 60 8 40 12 22 38 18 52 34 50 56ZM50 56C52 30 66 12 90 14 94 40 76 60 50 56Z"
        className="fill-brand-kelp stroke-white"
        {...edge}
      />
    </Art>
  );
}

/** Summer. */
export function SunSticker(props: StickerProps) {
  return (
    <Art {...props}>
      <Layers
        layers={[
          { className: "stroke-white", width: 15 },
          { className: "stroke-brand-beach", width: 7 },
        ]}
        paths={[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <path key={deg} d="M50 19V9" transform={`rotate(${deg} 50 50)`} />
        ))}
      />
      <circle cx="50" cy="50" r="22" className="fill-brand-beach stroke-white" {...edge} />
    </Art>
  );
}

/** Summer. */
export function WaveSticker(props: StickerProps) {
  return (
    <Art {...props}>
      <Layers
        layers={[
          { className: "stroke-white", width: 21 },
          { className: "stroke-brand-sky", width: 11 },
        ]}
        paths={<path d="M12 38q9.5-12 19 0t19 0 19 0 19 0M12 66q9.5-12 19 0t19 0 19 0 19 0" />}
      />
    </Art>
  );
}

export function SquiggleSticker(props: StickerProps) {
  const gradient = useId();
  return (
    <Art viewBox="0 0 190 130" {...props}>
      <defs>
        {/* Measured on the drawing, so it matches --sol-gradient: purple to green. */}
        <linearGradient
          id={gradient}
          gradientUnits="userSpaceOnUse"
          x1="18"
          y1="0"
          x2="172"
          y2="56"
        >
          <stop offset="0" style={{ stopColor: "var(--sol-purple)" }} />
          <stop offset="1" style={{ stopColor: "var(--sol-green)" }} />
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M18 108 54 26 96 108 138 26 172 96"
          stroke={`url(#${gradient})`}
          strokeWidth="30"
        />
        <path
          d="M18 104 54 22 96 104 138 22 172 92"
          className="stroke-white"
          strokeOpacity=".35"
          strokeWidth="5"
        />
      </g>
    </Art>
  );
}

export function ClassBlob({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div
      className={`rounded-[54%_46%_50%_50%/60%_52%_48%_40%] bg-green px-5 py-11 text-center font-poster text-[clamp(2rem,4.6vw,3.6rem)] leading-[1.02] whitespace-pre-line text-ink uppercase shadow-[10px_10px_0_var(--sol-green-dark)] ${className}`}
    >
      {label}
    </div>
  );
}

export function CodeSnippet({
  className = "",
  children = '"name": "cou…"\n"version": "1"\n"spec": "0.1"\n"descripti…',
}: {
  className?: string;
  children?: string;
}) {
  return (
    <pre aria-hidden="true" className={`font-mono text-[12.5px] leading-normal ${className}`}>
      {children}
    </pre>
  );
}

export function OrbSticker({ className = "" }: { className?: string }) {
  return (
    <div
      className={`grid size-[88px] place-items-center rounded-full bg-[radial-gradient(circle_at_30%_25%,var(--kelp-light),var(--beach-light)_72%)] text-5xl font-extrabold text-purple shadow-[0_10px_18px_rgb(0_0_0/0.5)] ${className}`}
    >
      @
    </div>
  );
}

export function VolumeSticker({ className = "" }: { className?: string }) {
  return (
    <div
      className={`w-48 -rotate-4 rounded-md border-2 border-white bg-cream px-3.5 pt-2.5 pb-3 text-xs font-semibold text-bg shadow-[0_10px_16px_rgb(0_0_0/0.45)] ${className}`}
    >
      Volume
      <span className="mt-2 block h-2 rounded bg-muted">
        <span className="block h-full w-[62%] rounded bg-line" />
      </span>
    </div>
  );
}
