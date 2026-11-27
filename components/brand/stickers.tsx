import { useId } from "react";

type StickerProps = { className?: string; style?: React.CSSProperties };

const shadow = "drop-shadow-[0_8px_10px_rgb(0_0_0/0.5)]";

export function LeafSticker({ className = "", style }: StickerProps) {
  return (
    <svg
      viewBox="0 0 100 110"
      aria-hidden="true"
      className={`${shadow} ${className}`}
      style={style}
    >
      <path
        d="M50 4 59 24 72 16 69 38 90 32 81 48 97 55 77 65 82 76 61 72 58 90 50 88 42 90 39 72 18 76 23 65 3 55 19 48 10 32 31 38 28 16 41 24Z"
        fill="#d2692e"
        stroke="#f7f0e6"
        strokeWidth="8"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
      <path d="M50 92 56 106" stroke="#f7f0e6" strokeWidth="7" strokeLinecap="round" />
      <path
        d="M50 92V26M50 72 26 54M50 72 74 54M50 54 34 38M50 54 66 38"
        stroke="#8c3c14"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
        opacity=".7"
      />
    </svg>
  );
}

const FLAKE_ARM = "M50 50V9M50 27 36 15M50 27 64 15M50 40 40 32M50 40 60 32";

export function FlakeSticker({ className = "", style }: StickerProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`${shadow} ${className}`}
      style={style}
    >
      {[
        { stroke: "#f4f9ff", width: 13 },
        { stroke: "#6fa9f5", width: 4.5 },
      ].map(({ stroke, width }) => (
        <g key={stroke} stroke={stroke} strokeWidth={width} strokeLinecap="round" fill="none">
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path key={deg} d={FLAKE_ARM} transform={`rotate(${deg} 50 50)`} />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** Four-point sparkle, used for seasons without their own sticker art yet. */
export function SparkSticker({ className = "", style }: StickerProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`${shadow} ${className}`}
      style={style}
    >
      <path
        d="M50 6Q57 43 94 50 57 57 50 94 43 57 6 50 43 43 50 6Z"
        fill="#f3c32c"
        stroke="#f7f0e6"
        strokeWidth="8"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}

export function SquiggleSticker({ className = "", style }: StickerProps) {
  const gradient = useId();
  return (
    <svg
      viewBox="0 0 190 130"
      aria-hidden="true"
      className={`${shadow} ${className}`}
      style={style}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b98cff" />
          <stop offset=".55" stopColor="#7a52f0" />
          <stop offset="1" stopColor="#5a8bff" />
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
          stroke="#fff"
          strokeOpacity=".35"
          strokeWidth="5"
        />
      </g>
    </svg>
  );
}

export function ClassBlob({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div
      className={`rounded-[54%_46%_50%_50%/60%_52%_48%_40%] bg-green px-5 py-11 text-center font-display text-[clamp(2rem,4.6vw,3.6rem)] leading-[1.02] whitespace-pre-line text-white uppercase shadow-[10px_10px_0_rgb(31_122_87/0.55)] [text-shadow:3px_3px_0_rgb(0_0_0/0.22)] ${className}`}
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
      className={`grid size-[88px] place-items-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#fff6b0,#f0e068_38%,#7fcf9a_80%)] text-5xl font-extrabold text-purple shadow-[0_10px_18px_rgb(0_0_0/0.5)] ${className}`}
    >
      @
    </div>
  );
}

export function VolumeSticker({ className = "" }: { className?: string }) {
  return (
    <div
      className={`w-48 -rotate-4 rounded-md border-2 border-white bg-[#d9d6d0] px-3.5 pt-2.5 pb-3 text-xs font-semibold text-[#333] shadow-[0_10px_16px_rgb(0_0_0/0.45)] ${className}`}
    >
      Volume
      <span className="mt-2 block h-2 rounded bg-[#8f8c86]">
        <span className="block h-full w-[62%] rounded bg-[#6b6862]" />
      </span>
    </div>
  );
}
