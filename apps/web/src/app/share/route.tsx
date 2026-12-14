import { ImageResponse } from "next/og";

const size = { width: 1200, height: 630 };

export function GET() {
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", background: "#080e19", color: "#eef6ff", width: "100%", height: "100%", padding: 72 }}>
      <div style={{ display: "flex", fontSize: 112, fontWeight: 700 }}>Vigil</div>
      <div style={{ display: "flex", fontSize: 38, color: "#9cbce8" }}>Server monitoring & anomaly detection</div>
      <svg width="1056" height="210" viewBox="0 0 1056 210" style={{ marginTop: 28 }}>
        {[28, 90, 152, 209].map(y => <path key={y} d={`M0 ${y}H1056`} stroke="#243654" />)}
        <path d="M0 160L60 157L91 162L134 148L210 160L247 154L305 161L343 150L370 157L434 155L480 166L532 153L554 154L567 29L620 37L672 25L745 34L810 20L873 29L950 24L1008 35L1056 23" fill="none" stroke="#68c7ff" strokeWidth="6" />
        <path d="M0 109Q75 96 150 109T300 109T450 109T600 109T750 109T900 109T1056 109" fill="none" stroke="#52dfae" strokeWidth="5" />
      </svg>
      <div style={{ display: "flex", marginTop: 20, fontSize: 28, color: "#68c7ff" }}>CPU 94% <span style={{ marginLeft: 48, color: "#52dfae" }}>RAM 54%</span></div>
    </div>, size,
  );
}
