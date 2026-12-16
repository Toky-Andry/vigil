import type { Locale } from "@/lib/landing-copy";
import styles from "./landing.module.css";

// Illustrations of the detection rules, separate from the benchmark data.
export function MethodSignal({ index, locale }: { index: number; locale: Locale }) {
  const en = locale === "en";
  const descriptions = en
    ? ["CPU stays above 85% for five minutes", "Measurements move away from the average", "One sample stands apart from the cluster"]
    : ["Le CPU dépasse 85 % pendant cinq minutes", "Les mesures s’écartent de la moyenne", "Un point se détache du groupe"];
  const point = [[276, 23], [252, 22], [238, 24]][index];
  return (
    <svg viewBox="0 0 300 112" role="img" aria-label={descriptions[index]} className={styles.methodSignal}>
      <path d="M8 16H292 M8 43H292 M8 70H292 M8 97H292 M22 8V104 M86 8V104 M150 8V104 M214 8V104 M278 8V104"
        stroke="#a2cdee" strokeOpacity=".11" fill="none" />
      {index === 0 && <>
        <path d="M143 8H276V43H143Z" fill="currentColor" opacity=".1" />
        <path d="M8 43H292" stroke="currentColor" strokeDasharray="4 4" />
        <text x="12" y="34">85 %</text>
        <path d="M8 87L27 79L42 83L55 30L64 76L76 73L91 84L111 75L125 78L143 36L162 29L177 34L193 22L211 27L224 20L241 32L261 19L276 23"
          stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round" />
        <path d="M143 55v6h133v-6" stroke="currentColor" fill="none" opacity=".65" />
        <text x="210" y="79" textAnchor="middle">5 min</text>
      </>}
      {index === 1 && <>
        <path d="M8 70 Q130 78 252 45 L252 73 Q130 103 8 92Z" fill="currentColor" opacity=".1" />
        <path d="M8 81 Q130 90 252 59" stroke="currentColor" strokeDasharray="4 4" fill="none" />
        <path d="M8 87L20 75L34 83L48 80L66 87L81 78L94 82L109 78L120 81L139 72L151 76L170 64L182 66L200 50L212 55L229 31L242 35L252 22"
          stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round" />
        <path d="M261 22h6v37h-6" stroke="currentColor" fill="none" />
        <text x="272" y="45">Δ</text>
        <text x="14" y="34">{en ? "Baseline" : "Référence"}</text>
        <path d="M14 41H74" stroke="currentColor" strokeDasharray="4 4" />
      </>}
      {index === 2 && <>
        <ellipse cx="112" cy="62" rx="89" ry="36" transform="rotate(-8 112 62)" fill="currentColor" fillOpacity=".06" stroke="currentColor" strokeOpacity=".45" strokeDasharray="3 5" />
        {Array.from({length: 52}, (_, i) => {
          const radius = Math.sqrt(i / 52);
          const x = Math.cos(i * 2.4) * radius;
          const y = Math.sin(i * 2.4) * radius;
          return <circle key={i} cx={Math.round(112 + x * 78)} cy={Math.round(62 + y * 30 - x * 10)}
            r={i % 3 === 0 ? 2.6 : 1.8} fill="currentColor" opacity={.85 - radius * .5} />;
        })}
        <path d="M214 8V53H292" fill="none" stroke="currentColor" strokeDasharray="4 4" />
        <text x="219" y="73">{en ? "Outlier" : "Anomalie"}</text>
      </>}
      <g transform={`translate(${point.join(" ")})`} fill="currentColor">
        <circle r="11" opacity=".16" />
        <circle r="5" stroke="#08111d" strokeWidth="2" />
      </g>
    </svg>
  );
}
