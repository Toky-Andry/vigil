"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RangeKey } from "@/lib/api";
import type { Row, RowKey } from "@/lib/chart-data";
import { formatDateTime, formatTick } from "@/lib/format";

export type Series = { key: RowKey; label: string; color: string };

type Props = {
  rows: Row[];
  series: Series[];
  range: RangeKey;
  unit: string;
  domain: [number, number | "auto"];
  syncId?: string;
  locale?: "fr" | "en";
};

const TOOLTIP_STYLE = {
  background: "#1c1f2a",
  border: "1px solid #424754",
  borderRadius: 8,
  fontSize: 12,
};

export function TimeChart({ rows, series, range, unit, domain, syncId, locale }: Props) {
  if (!rows.some(row => series.some(item => row[item.key] !== null))) {
    return <p className="grid h-full place-items-center text-sm text-muted">{locale === "en" ? "No measurements available" : "Aucune mesure disponible"}</p>;
  }
  const single = rows.length === 1;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} syncId={syncId} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="#424754" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={single ? [rows[0].t - 60000, rows[0].t + 60000] : ["dataMin", "dataMax"]}
          ticks={single ? [rows[0].t] : undefined}
          minTickGap={24}
          tickLine={false}
          axisLine={false}
          tickFormatter={(t: number) => formatTick(t, range)}
          stroke="#c2c6d6"
          fontSize={11}
        />
        <YAxis domain={domain} stroke="#c2c6d6" fontSize={11} width={38} tickLine={false} axisLine={false} />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          isAnimationActive={false}
          cursor={{ stroke: "#adc6ff", strokeDasharray: "4 4" }}
          labelFormatter={(t) => formatDateTime(Number(t), locale)}
          formatter={(v) => (typeof v === "number" ? `${v.toFixed(1)} ${unit}` : "—")}
        />
        {series.map((s) => (
          <Line
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stroke={s.color}
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
        ))}
        {series.map(({ key, color }) => rows.map((row, index) => {
          const value = row[key];
          if (value === null || rows[index - 1]?.[key] != null || rows[index + 1]?.[key] != null) return null;
          return <ReferenceDot key={key + row.t} x={row.t} y={value} r={3} fill={color} stroke={color} />;
        }))}
      </LineChart>
    </ResponsiveContainer>
  );
}
