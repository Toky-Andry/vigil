type Props = {
  size?: number;
  className?: string;
};

/**
 * Marque Vigil : tuile de verre et œil, dessinés en SVG.
 * `currentColor` pilote la teinte, donc aucun identifiant de dégradé à dupliquer.
 */
export function BrandMark({ size = 28, className }: Props) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" fillOpacity="0.09" />
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="9"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="1"
      />
      <path
        d="M5.9 16c2.9-4.4 6.1-6.6 10.1-6.6S23.2 11.6 26.1 16c-2.9 4.4-6.1 6.6-10.1 6.6S8.8 20.4 5.9 16Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="3.15" fill="currentColor" fillOpacity="0.18" />
      <circle cx="16" cy="16" r="3.15" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="1.1" fill="currentColor" />
    </svg>
  );
}
