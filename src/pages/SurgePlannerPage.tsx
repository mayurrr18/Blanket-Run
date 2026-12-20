import React, { useEffect, useState } from 'react';
import { CloudSnow, Plus } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import type { ForecastDistrictAlert, ForecastReport, ForecastSeverity, ItemType } from '../types';
import { StatusText } from '../components/ui/Primitives';

const SEVERITIES: Array<{ key: ForecastSeverity; label: string; temp: string }> = [
  { key: 'mild', label: 'Mild Chill', temp: '8°C' },
  { key: 'hard', label: 'Cold Wave', temp: '4°C' },
  { key: 'arctic', label: 'Severe Cold Wave', temp: '1°C' },
];

export function SurgePlannerPage() {
  const { user, notify, bumpDataVersion, dataVersion } = useAuth();
  const [severity, setSeverity] = useState<ForecastSeverity>('hard');
  const [report, setReport] = useState<ForecastReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingKey, setCreatingKey] = useState<string | null>(null);

  const canCreateRequest = user?.role === 'admin' || user?.role === 'centre';

  useEffect(() => {
    setLoading(true);
    apiRequest<ForecastReport>(`/api/forecast?severity=${severity}`)
      .then((res) => setReport(res))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [severity, dataVersion]);

  const handleCreateRestockRequest = async (districtAlert: ForecastDistrictAlert) => {
    if (!canCreateRequest) return;
    setCreatingKey(districtAlert.district);
    try {
      const qty = Math.max(10, districtAlert.deficit || 15);
      await apiRequest('/api/requests', {
        method: 'POST',
        body: {
          shelterName: districtAlert.primaryShelter,
          district: districtAlert.district,
          itemType: 'Blankets' as ItemType,
          requiredQuantity: qty,
          priority: districtAlert.riskLevel,
          neededBy: `Before ${districtAlert.projectedLowC}°C peak`,
          notes: `Generated from Cold-Snap Surge Planner (${report?.label}). Estimated ${districtAlert.extraCotsNeeded} additional cots.`,
        },
      });
      notify(
        'success',
        `Surge request created`,
        `${qty} Blankets requested for ${districtAlert.primaryShelter}.`
      );
      bumpDataVersion();
    } catch (err) {
      notify(
        'error',
        'Could not create request',
        err instanceof ApiError ? err.message : 'Check permissions.'
      );
    } finally {
      setCreatingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Surge Planner</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Deterministic 7-day cold-snap demand projection compared against live inventory (simulated model).
          </p>
        </div>

        <div className="inline-flex items-center p-0.5 bg-[#EDF1F7] border border-[#E5E9EF] rounded-md shrink-0">
          {SEVERITIES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSeverity(s.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                severity === s.key
                  ? 'bg-white text-[#172B4D] shadow-xs'
                  : 'text-[#475569] hover:text-[#172B4D]'
              }`}
            >
              {s.label} ({s.temp})
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        <div className="p-4">
          <div className="text-xs text-[#475569] flex items-center gap-1.5">
            <CloudSnow className="w-3.5 h-3.5 text-[#64748B]" />
            Projected low
          </div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#172B4D]">
            {report ? `${report.minTempC}°C` : '—'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#475569]">Demand multiplier</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#172B4D]">
            {report ? `${report.demandMultiplier.toFixed(2)}×` : '—'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#475569]">Projected unit deficit</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#C45151]">
            {report?.totalDeficitUnits ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#475569]">Districts at risk</div>
          <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#8F5E17]">
            {report ? `${report.districtsAtRisk} / 5` : '—'}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E5E9EF] rounded-md p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#172B4D]">Supply vs. projected surge demand</h3>
            <p className="text-xs text-[#64748B]">Current available stock compared against {report?.label ?? 'scenario'} demand</p>
          </div>
          <div className="h-[260px] w-full">
            {loading || !report ? (
              <div className="h-full bg-[#F7F8FA] rounded animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.byItem} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#E5E9EF" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="itemType" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#E5E9EF' }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E9EF',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="currentAvailable" name="Available now" fill="#172B4D" radius={[3, 3, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="surgeDemand" name="Surge demand" fill="#D99A45" radius={[3, 3, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E9EF] rounded-md p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#172B4D]">7-day demand curve</h3>
            <p className="text-xs text-[#64748B]">Network-wide daily surge load vs. available buffer</p>
          </div>
          <div className="h-[260px] w-full">
            {loading || !report ? (
              <div className="h-full bg-[#F7F8FA] rounded animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.dailyCurve} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="#E5E9EF" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#E5E9EF' }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E9EF',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Line type="monotone" dataKey="projectedDemand" name="Projected demand" stroke="#C45151" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="availableBuffer" name="Available buffer" stroke="#23845B" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* District readiness table */}
      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E9EF]">
          <h3 className="text-sm font-semibold text-[#172B4D]">District surge readiness</h3>
          <p className="text-xs text-[#64748B]">
            Generate real shelter restock requests directly from projected cold-snap deficits.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E5E9EF] text-[11px] font-medium text-[#475569]">
                <th className="px-5 py-2.5">District</th>
                <th className="px-4 py-2.5">Primary shelter</th>
                <th className="px-4 py-2.5 text-right">Low</th>
                <th className="px-4 py-2.5 text-right">Available</th>
                <th className="px-4 py-2.5 text-right">Surge demand</th>
                <th className="px-4 py-2.5 text-right">Deficit</th>
                <th className="px-4 py-2.5">Risk</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF]">
              {report?.byDistrict.map((d) => (
                <tr key={d.district} className="hover:bg-[#F7F8FA]">
                  <td className="px-5 py-3 font-semibold text-[#172B4D]">{d.district}</td>
                  <td className="px-4 py-3 text-[#475569]">{d.primaryShelter}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                    {d.projectedLowC}°C
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172B4D]">
                    {d.currentAvailable}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                    {d.projectedDemand}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                      d.deficit > 0 ? 'text-[#C45151]' : 'text-[#23845B]'
                    }`}
                  >
                    {d.deficit > 0 ? `-${d.deficit}` : '0'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusText value={d.riskLevel} />
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    {canCreateRequest && d.deficit > 0 ? (
                      <button
                        type="button"
                        disabled={creatingKey === d.district}
                        onClick={() => handleCreateRestockRequest(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" />
                        {creatingKey === d.district ? 'Creating…' : 'Create request'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#94A3B8]">
                        {d.deficit === 0 ? 'Covered' : 'Admin/Centre only'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
