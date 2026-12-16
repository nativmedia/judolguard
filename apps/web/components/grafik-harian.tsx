"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { angka, tanggalPendek } from "@/lib/format";

export interface TitikHarian {
  hari: string;
  diperiksa: number;
  disembunyikan: number;
  dryRun: number;
}

const SERI = [
  { kunci: "disembunyikan", label: "Disembunyikan", warna: "var(--series-1)" },
  { kunci: "dryRun", label: "Uji coba: akan disembunyikan", warna: "var(--series-2)" },
] as const;

interface BentukBatang {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  payload?: TitikHarian;
}

/** Kolom dengan ujung atas membulat 4px hanya bila segmen ini yang paling atas. */
function Batang(props: BentukBatang & { seri: "disembunyikan" | "dryRun" }) {
  const { x = 0, y = 0, width = 0, height = 0, fill, payload, seri } = props;
  if (height <= 0 || width <= 0) return null;
  const palingAtas = seri === "dryRun" || (payload?.dryRun ?? 0) === 0;
  // Celah 2px antar-segmen bertumpuk: segmen bawah dipendekkan dari atas.
  const h = palingAtas ? height : Math.max(height - 2, 0);
  const yy = palingAtas ? y : y + 2;
  const r = palingAtas ? Math.min(4, width / 2, h) : 0;
  const d = `M${x},${yy + h} L${x},${yy + r} Q${x},${yy} ${x + r},${yy} L${x + width - r},${yy} Q${x + width},${yy} ${x + width},${yy + r} L${x + width},${yy + h} Z`;
  return <path d={d} fill={fill} />;
}

function KontenTooltip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }> }) {
  if (!active || !payload?.length) return null;
  const t = payload[0]!.payload as TitikHarian;
  return (
    <div className="min-w-44 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <div className="mb-1.5 font-medium">{tanggalPendek(t.hari)}</div>
      {SERI.map((s) => (
        <div key={s.kunci} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2.5 rounded-[3px]" style={{ background: s.warna }} />
            {s.label}
          </span>
          <span className="font-medium tabular-nums">{angka(t[s.kunci])}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between gap-4 border-t pt-1 text-muted-foreground">
        <span>Komentar diperiksa</span>
        <span className="tabular-nums">{angka(t.diperiksa)}</span>
      </div>
    </div>
  );
}

export function GrafikHarian({ data }: { data: TitikHarian[] }) {
  const [tabel, setTabel] = useState(false);
  const adaDryRun = data.some((d) => d.dryRun > 0);
  const seri = adaDryRun ? SERI : SERI.slice(0, 1);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {seri.length > 1 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Keterangan">
            {seri.map((s) => (
              <li key={s.kunci} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-[3px]" style={{ background: s.warna }} />
                {s.label}
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-xs text-muted-foreground">Komentar disembunyikan per hari</span>
        )}
        <button
          type="button"
          onClick={() => setTabel((v) => !v)}
          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          {tabel ? "Lihat grafik" : "Lihat tabel"}
        </button>
      </div>

      {tabel ? (
        <div className="max-h-64 overflow-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Tanggal</th>
                <th className="px-3 py-2 text-right font-medium">Diperiksa</th>
                <th className="px-3 py-2 text-right font-medium">Disembunyikan</th>
                <th className="px-3 py-2 text-right font-medium">Uji coba</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.hari} className="border-t">
                  <td className="px-3 py-1.5">{tanggalPendek(d.hari)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{angka(d.diperiksa)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{angka(d.disembunyikan)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{angka(d.dryRun)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label={`Grafik komentar disembunyikan per hari selama ${data.length} hari terakhir`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: -16, bottom: 0 }} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="hari"
                tickFormatter={tanggalPendek}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                width={44}
              />
              <Tooltip content={KontenTooltip} cursor={{ fill: "var(--muted)", opacity: 0.6 }} />
              {seri.map((s) => (
                <Bar
                  key={s.kunci}
                  dataKey={s.kunci}
                  name={s.label}
                  stackId="a"
                  fill={s.warna}
                  maxBarSize={24}
                  isAnimationActive={false}
                  shape={(p: BentukBatang) => <Batang {...p} seri={s.kunci} />}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
