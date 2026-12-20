import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { exportToCsv } from '../lib/format';
import type { DashboardSummary, Delivery, Donation, ShelterRequest } from '../types';

export function ReportsPage() {
  const { notify, dataVersion } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [requests, setRequests] = useState<ShelterRequest[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<DashboardSummary>('/api/dashboard'),
      apiRequest<{ donations: Donation[] }>('/api/donations'),
      apiRequest<{ requests: ShelterRequest[] }>('/api/requests'),
      apiRequest<{ deliveries: Delivery[] }>('/api/deliveries'),
    ])
      .then(([s, d, r, del]) => {
        setSummary(s);
        setDonations(d.donations);
        setRequests(r.requests);
        setDeliveries(del.deliveries);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [dataVersion]);

  const handleExportDonations = () => {
    exportToCsv(
      'blanket-run-donations.csv',
      ['Donation ID', 'Item Type', 'Donor', 'Centre', 'Total', 'Available', 'Reserved', 'Delivered', 'Status', 'Version'],
      donations.map((d) => [
        d.id,
        d.itemType,
        d.donorName,
        d.centreId,
        d.totalQuantity,
        d.availableQuantity,
        d.reservedQuantity,
        d.deliveredQuantity,
        d.status,
        d.version,
      ])
    );
    notify('success', 'Exported donations CSV', `${donations.length} inventory lots downloaded.`);
  };

  const handleExportDeliveries = () => {
    exportToCsv(
      'blanket-run-deliveries.csv',
      ['Delivery ID', 'Donation ID', 'Request ID', 'Shelter', 'District', 'Item', 'Quantity', 'Volunteer', 'Status'],
      deliveries.map((del) => [
        del.id,
        del.donationId,
        del.requestId ?? '',
        del.shelterName,
        del.district,
        del.itemType,
        del.quantity,
        del.volunteerName ?? 'Unassigned',
        del.status,
      ])
    );
    notify('success', 'Exported deliveries CSV', `${deliveries.length} delivery records downloaded.`);
  };

  const totalReq = requests
    .filter((r) => r.status !== 'Cancelled')
    .reduce((s, r) => s + r.requiredQuantity, 0);
  const totalFulfilled = requests
    .filter((r) => r.status !== 'Cancelled')
    .reduce((s, r) => s + r.fulfilledQuantity, 0);
  const totalReserved = requests
    .filter((r) => r.status !== 'Cancelled')
    .reduce((s, r) => s + r.reservedQuantity, 0);
  const completedRuns = deliveries.filter((d) => d.status === 'Delivered').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Reports</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Operational metrics, collection hub utilization, and downloadable CSV exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportDonations}
            disabled={donations.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export donations CSV
          </button>
          <button
            type="button"
            onClick={handleExportDeliveries}
            disabled={deliveries.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export deliveries CSV
          </button>
        </div>
      </div>

      {/* Key operational ratios */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        <div className="p-5">
          <div className="text-xs font-medium text-[#475569]">Shelter demand fulfilled</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#172B4D]">
            {totalReq > 0 ? `${Math.round((totalFulfilled / totalReq) * 100)}%` : '0%'}
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            {totalFulfilled} delivered · {totalReserved} reserved of {totalReq} requested
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#475569]">Completed deliveries</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#23845B]">
            {completedRuns}
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            Of {deliveries.length} total dispatch records
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#475569]">Active network stock</div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#172B4D]">
            {summary?.kpis.availableInventory ?? 0}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Uncommitted units ready across 4 hubs
          </div>
        </div>
      </div>

      {/* Hub capacity utilization chart */}
      <section className="bg-white border border-[#E5E9EF] rounded-md p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[#172B4D]">Stock by collection centre</h3>
          <p className="text-xs text-[#64748B]">Available vs reserved inventory compared against hub capacity</p>
        </div>
        <div className="h-[280px] w-full">
          {loading || !summary ? (
            <div className="h-full bg-[#F7F8FA] rounded animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.inventoryByCentre}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="#E5E9EF" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="centreName"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#E5E9EF' }}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E5E9EF',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="available" name="Available" fill="#172B4D" radius={[3, 3, 0, 0]} maxBarSize={36} />
                <Bar dataKey="reserved" name="Reserved" fill="#D99A45" radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* District summary table */}
      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E9EF]">
          <h3 className="text-sm font-semibold text-[#172B4D]">Shelter request breakdown</h3>
          <p className="text-xs text-[#64748B]">Current allocations and open shortfalls by shelter</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E5E9EF] text-[11px] font-medium text-[#475569]">
                <th className="px-5 py-2.5">Shelter</th>
                <th className="px-4 py-2.5">District</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Required</th>
                <th className="px-4 py-2.5 text-right">Delivered</th>
                <th className="px-4 py-2.5 text-right">Reserved</th>
                <th className="px-5 py-2.5 text-right">Open shortfall</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF]">
              {requests.map((r) => {
                const shortfall =
                  r.status === 'Cancelled'
                    ? 0
                    : Math.max(0, r.requiredQuantity - r.fulfilledQuantity - r.reservedQuantity);
                return (
                  <tr key={r.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-5 py-2.5 font-medium text-[#172B4D]">{r.shelterName}</td>
                    <td className="px-4 py-2.5 text-[#475569]">{r.district}</td>
                    <td className="px-4 py-2.5 text-[#475569]">{r.itemType}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.requiredQuantity}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#23845B]">
                      {r.fulfilledQuantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#8F5E17]">
                      {r.reservedQuantity}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums font-medium text-[#172B4D]">
                      {shortfall}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
