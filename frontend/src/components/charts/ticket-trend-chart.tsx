"use client";

import { format } from "date-fns";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { parseApiDate } from "@/lib/format";
import type { TicketTrendPoint } from "@/types/domain";

/** Opened vs resolved bars, styled exactly like the Source A chart. */
export function TicketTrendChart({ points }: { points: TicketTrendPoint[] }) {
  const data = points.map((point) => {
    const date = parseApiDate(`${point.date}T00:00:00Z`);
    return {
      day: date ? format(date, points.length <= 7 ? "EEE" : "d MMM") : point.date,
      opened: point.created,
      resolved: point.resolved,
    };
  });
  const max = Math.max(10, ...data.flatMap((row) => [row.opened, row.resolved]));
  return (
    <div className="bar-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 5 }} barGap={5}>
          <CartesianGrid vertical={false} stroke="#edf2ee" />
          <XAxis dataKey="day" tick={{ fill: "#8a9b92", fontSize: 9 }} axisLine={{ stroke: "#e7eee9" }} tickLine={false} interval="preserveStartEnd" />
          <YAxis domain={[0, max]} allowDecimals={false} tick={{ fill: "#a0afa8", fontSize: 8 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "#F0F9FF" }} contentStyle={{ border: "1px solid #e2ebe5", borderRadius: 9, boxShadow: "0 8px 20px rgba(18, 33, 27, .08)", fontSize: 10 }} />
          <Bar dataKey="opened" name="Opened" fill="#0369A1" radius={[4, 4, 0, 0]} maxBarSize={13} />
          <Bar dataKey="resolved" name="Resolved" fill="#38BDF8" radius={[4, 4, 0, 0]} maxBarSize={13} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
