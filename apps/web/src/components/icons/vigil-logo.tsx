type MarkProps = {
  size?: number;
  className?: string;
};

/**
 * Logo Vigil : un V plein aux branches effilées, dessiné en SVG.
 * Tout est en `currentColor`, donc la marque suit la couleur du contexte.
 */
export function VigilMark({ size = 24, className }: MarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4.6 5.2h6.2L16 17.4 21.2 5.2h6.2l-8.6 21.2h-5.6z"
        fill="currentColor"
      />
    </svg>
  );
}

type LogoProps = MarkProps & {
  wordmarkClassName?: string;
};

/** Verrouillage marque + mot « Vigil ». La taille du texte vient du parent. */
export function VigilLogo({ size = 24, className, wordmarkClassName }: LogoProps) {
  return (
    <span
      className={["inline-flex items-center gap-2", className].filter(Boolean).join(" ")}
    >
      <VigilMark size={size} />
      <span className={wordmarkClassName}>Vigil</span>
    </span>
  );
}
