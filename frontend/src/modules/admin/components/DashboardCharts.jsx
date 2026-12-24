import { useCallback, useEffect, useRef, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, RefreshCw } from "lucide-react";
import API from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 84, label: "12 weeks" },
];

// Colours are set per theme in index.css.
const STATUS = [
  { key: "completed", label: "Completed", color: "var(--chart-green)" },
  { key: "inProgress", label: "In progress", color: "var(--chart-blue)" },
  { key: "pending", label: "Pending", color: "var(--chart-amber)" },
  { key: "cancelled", label: "Cancelled", color: "var(--chart-red)" },
];

const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const shortRupees = (n) => {
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${+(n / 1e3).toFixed(1)}k`;
  return `₹${n}`;
};

const axis = { axisLine: false, tickLine: false, tick: { fontSize: 11.5, fill: "var(--chart-text)" } };
const grid = <CartesianGrid vertical={false} stroke="var(--chart-grid)" />;
const MARGIN = { top: 8, right: 8, left: 0, bottom: 0 };

const ChartTip = ({ active, payload, format = (v) => v }) => {
  if (!active || !payload?.length) return null;
  const { date, until } = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] shadow-lg">
      <p className="mb-1 text-slate-500">{until ? `${date} – ${until}` : date}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}
          <span className="ml-auto pl-3 font-semibold text-slate-900">{format(p.value)}</span>
        </p>
      ))}
    </div>
  );
};

const Card = ({ title, note, value, children, className = "" }) => (
  <section aria-label={title} className={`flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 ${className}`}>
    <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
    {value && <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>}
    {note && <div className="mt-0.5 text-[12.5px] text-slate-500">{note}</div>}
    <div className="mt-4 flex-1">{children}</div>
  </section>
);

const Empty = ({ children }) => (
  <div className="flex h-full min-h-[180px] items-center justify-center text-center text-[13px] text-slate-500">{children}</div>
);

const Legend = ({ items }) => (
  <span className="flex flex-wrap gap-x-4 gap-y-1">
    {items.map(({ label, color, value }) => (
      <span key={label} className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
        {label}
        {value !== undefined && <span className="font-semibold text-slate-900">{value}</span>}
      </span>
    ))}
  </span>
);

const Change = ({ now, before, span }) => {
  if (!before) return <>Nothing in the {span} before to compare with</>;
  const pct = Math.round(((now - before) / before) * 100);
  const Icon = pct < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className={`flex items-center font-semibold ${pct < 0 ? "text-red-600" : "text-emerald-700"}`}>
        <Icon className="h-3.5 w-3.5" />
        {Math.abs(pct)}%
      </span>
      {pct < 0 ? "less" : "more"} than the {span} before
    </span>
  );
};

const DashboardCharts = ({ isTeamView }) => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    // Only the last range asked for is drawn, whichever answer comes first.
    const mine = (latest.current += 1);
    setFailed(false);
    try {
      const res = await API.get(`/admin/stats/charts?days=${days}`);
      if (mine === latest.current) setData(res.data);
    } catch {
      if (mine === latest.current) setFailed(true);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const span = RANGES.find((r) => r.days === days).label;
  const loading = data?.days !== days;
  const per = data?.weekly ? "week" : "day";
  const newPeople = [
    ...(isTeamView ? [] : [{ key: "customers", label: "Customers", color: "var(--chart-blue)" }]),
    { key: "partners", label: isTeamView ? "Sewaks" : "Partners", color: "var(--chart-amber)" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">{isTeamView ? "Your team's performance" : "Performance"}</h2>
        <div role="group" aria-label="Time range" className="flex rounded-full border border-slate-200 bg-slate-50 p-1">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              aria-pressed={days === r.days}
              onClick={() => setDays(r.days)}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${days === r.days ? "bg-blue-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {failed ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white py-12 text-[13.5px] text-slate-600">
          The graphs could not be loaded.
          <button type="button" onClick={load} className="flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" /> Try again
          </button>
        </div>
      ) : loading ? (
        <div aria-label="Loading graphs" className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-[350px] rounded-2xl lg:col-span-2" />
          <Skeleton className="h-[350px] rounded-2xl" />
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-[300px] rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card
            title="Sales"
            value={rupees(data.totals.sales)}
            note={<Change now={data.totals.sales} before={data.previous.sales} span={span} />}
            className="lg:col-span-2"
          >
            {data.totals.sales > 0 ? (
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={data.series} margin={MARGIN}>
                  <defs>
                    <linearGradient id="dash-sales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-blue)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--chart-blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  {grid}
                  <XAxis dataKey="date" {...axis} minTickGap={28} />
                  <YAxis {...axis} width={52} tickFormatter={shortRupees} />
                  <Tooltip content={<ChartTip format={rupees} />} cursor={{ stroke: "var(--chart-text)", strokeDasharray: "3 3" }} />
                  {/* monotone never dips below the points, so a quiet day stays at zero */}
                  <Area animationDuration={600} type="monotone" dataKey="sales" name="Sales" stroke="var(--chart-blue)" strokeWidth={2} fill="url(#dash-sales)" activeDot={{ r: 5, stroke: "var(--chart-surface)", strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <Empty>No completed work in the last {span}.</Empty>
            )}
          </Card>

          <Card title="Booking status" note={`Bookings made in the last ${span}`}>
            {data.totals.bookings > 0 ? (
              <>
                <div className="relative mx-auto h-[180px] w-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        animationDuration={600}
                        data={STATUS.map((s) => ({ ...s, date: s.label, value: data.totals[s.key] })).filter((s) => s.value > 0)}
                        dataKey="value"
                        nameKey="label"
                        innerRadius={62}
                        outerRadius={86}
                        startAngle={90}
                        endAngle={-270}
                        stroke="var(--chart-surface)"
                        strokeWidth={2}
                      >
                        {STATUS.filter((s) => data.totals[s.key] > 0).map((s) => <Cell key={s.key} fill={s.color} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-semibold text-slate-900">{data.totals.bookings.toLocaleString("en-IN")}</span>
                    <span className="text-[12px] text-slate-500">bookings</span>
                  </div>
                </div>
                <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 text-[13px] text-slate-600">
                  {STATUS.map((s) => (
                    <li key={s.key} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
                      {s.label}
                      <span className="ml-auto font-semibold text-slate-900">{data.totals[s.key]}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Empty>No bookings in the last {span}.</Empty>
            )}
          </Card>

          <Card title={`Bookings per ${per}`} note={<Change now={data.totals.bookings} before={data.previous.bookings} span={span} />}>
            {data.totals.bookings > 0 ? (
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={data.series} margin={MARGIN} barCategoryGap="22%">
                  {grid}
                  <XAxis dataKey="date" {...axis} minTickGap={24} />
                  <YAxis {...axis} width={30} allowDecimals={false} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: "var(--chart-grid)", opacity: 0.6 }} />
                  <Bar animationDuration={600} dataKey="bookings" name="Bookings" fill="var(--chart-blue)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty>No bookings in the last {span}.</Empty>
            )}
          </Card>

          <Card title="Top categories" note="By sales">
            {data.categories.length > 0 ? (
              <ul className="space-y-3.5">
                {data.categories.map((c) => (
                  <li key={c.name}>
                    <div className="flex justify-between gap-3 text-[13px]">
                      <span className="truncate text-slate-700" title={c.name}>{c.name}</span>
                      <span className="shrink-0 font-semibold text-slate-900">{rupees(c.sales)}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, (c.sales / Math.max(...data.categories.map((x) => x.sales))) * 100)}%`,
                          background: c.name === "Other" ? "var(--chart-text)" : "var(--chart-blue)",
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No completed work in the last {span}.</Empty>
            )}
          </Card>

          <Card title={isTeamView ? "New sewaks" : "New customers and partners"} note={<Legend items={newPeople.map((p) => ({ ...p, value: data.totals[p.key] }))} />}>
            {newPeople.some((p) => data.totals[p.key] > 0) ? (
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={data.series} margin={MARGIN} barCategoryGap="22%">
                  {grid}
                  <XAxis dataKey="date" {...axis} minTickGap={24} />
                  <YAxis {...axis} width={30} allowDecimals={false} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: "var(--chart-grid)", opacity: 0.6 }} />
                  {newPeople.map((p) => <Bar animationDuration={600} key={p.key} dataKey={p.key} name={p.label} stackId="new" fill={p.color} radius={[3, 3, 0, 0]} maxBarSize={28} />)}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty>Nobody new joined in the last {span}.</Empty>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

export default DashboardCharts;
