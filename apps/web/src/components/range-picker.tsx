import { SegmentedControl } from "@/components/segmented-control";
import type { RangeKey } from "@/lib/api";

const OPTIONS = (["1h", "6h", "24h", "7d"] as const).map(value => ({
  value, label: value === "7d" ? "7 j" : value.replace("h", " h"),
}));

type Props = { value: RangeKey; onChange: (r: RangeKey) => void };

export function RangePicker({ value, onChange }: Props) {
  return (
    <div role="group" aria-label="Période des graphiques">
      <SegmentedControl options={OPTIONS} value={value} onChange={onChange} />
    </div>
  );
}
