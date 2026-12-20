import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Map as MapIcon,
  PackageCheck,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ThermometerSnowflake,
  Truck,
} from 'lucide-react';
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
import { apiRequest } from '../lib/api';
import { formatDate, formatRelativeTime, ROLE_LABELS } from '../lib/format';
import type {
  CollectionCentre,
  DashboardSummary,
  Delivery,
  DeliveryStatus,
  Donation,
} from '../types';
import { StatusText } from '../components/ui/Primitives';
import { ReceiptModal } from '../components/ReceiptModal';

const NEXT_STATUS: Partial<Record<DeliveryStatus, DeliveryStatus>> = {
  Reserved: 'Picked Up',
  'Picked Up': 'In Transit',
};

export function OverviewPage() {
  const { user, dataVersion, notify, bumpDataVersion } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [centres, setCentres] = useState<CollectionCentre[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptDelivery, setReceiptDelivery] = useState<Delivery | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumData, cData, donData, delData] = await Promise.all([
        apiRequest<DashboardSummary>('/api/dashboard'),
        apiRequest<{ centres: CollectionCentre[] }>('/api/centres'),
        apiRequest<{ donations: Donation[] }>('/api/donations'),
        apiRequest<{ deliveries: Delivery[] }>('/api/deliveries'),
      ]);
      setSummary(sumData);
      setCentres(cData.centres);
      setDonations(donData.donations);
      setDeliveries(delData.deliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [dataVersion, user?.id, user?.role]);

  const centreName = (id: string) => centres.find((c) => c.id === id)?.name ?? id;

  const handleMarkPrepared = async (donationId: string) => {
    setBusyId(donationId);
    try {
      await apiRequest(`/api/donations/${donationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Prepared' }),
      });
      notify('success', 'Lot marked prepared', `${donationId} is now available for allocation.`);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Update failed', err instanceof Error ? err.message : 'Could not update lot.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimRun = async (del: Delivery) => {
    setBusyId(del.id);
    try {
      await apiRequest(`/api/deliveries/${del.id}/claim`, {
        method: 'POST',
        body: JSON.stringify({ expectedVersion: del.version }),
      });
      notify('success', 'Run claimed atomically', `${del.id} assigned to your shift.`);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Claim rejected', err instanceof Error ? err.message : 'Run is no longer available.');
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickAdvance = async (del: Delivery) => {
    const next = NEXT_STATUS[del.status];
    if (!next) return;
    setBusyId(del.id);
    try {
      await apiRequest(`/api/deliveries/${del.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      notify('success', 'Status updated', `${del.id} moved to ${next}.`);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Update failed', err instanceof Error ? err.message : 'Could not advance delivery.');
    } finally {
      setBusyId(null);
    }
  };

  if (error) {
    return (
      <div className="bg-white border border-[#E5E9EF] rounded-md p-8 text-center">
        <p className="text-sm font-medium text-[#C45151]">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#172B4D] rounded-md cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const role = user?.role ?? 'admin';

  return (
    <div className="space-y-6">
      {role === 'centre' && (
        <CentreOverview
          centre={centres.find((c) => c.id === user?.centreId) ?? centres[0]}
          donations={donations}
          deliveries={deliveries}
          summary={summary}
          userName={user?.name ?? 'Centre Coordinator'}
          loading={loading}
          busyId={busyId}
          centreName={centreName}
          onRefresh={load}
          onMarkPrepared={handleMarkPrepared}
        />
      )}

      {role === 'volunteer' && (
        <VolunteerOverview
          userId={user?.id ?? ''}
          userName={user?.name ?? 'Volunteer Courier'}
          deliveries={deliveries}
          loading={loading}
          busyId={busyId}
          centreName={centreName}
          onRefresh={load}
          onClaim={handleClaimRun}
          onAdvance={handleQuickAdvance}
          onOpenReceipt={setReceiptDelivery}
        />
      )}

      {role === 'donor' && (
        <DonorOverview
          userId={user?.id ?? ''}
          userName={user?.name ?? 'Donor'}
          donations={donations}
          deliveries={deliveries}
          loading={loading}
          centreName={centreName}
          onRefresh={load}
          onOpenReceipt={setReceiptDelivery}
        />
      )}

      {role === 'admin' && (
        <AdminOverview
          userName={user?.name ?? 'Administrator'}
          summary={summary}
          loading={loading}
          centreName={centreName}
          onRefresh={load}
        />
      )}

      <ReceiptModal
        open={Boolean(receiptDelivery)}
        delivery={receiptDelivery}
        centreName={receiptDelivery ? centreName(receiptDelivery.centreId) : ''}
        onClose={() => setReceiptDelivery(null)}
      />
    </div>
  );
}

/* =========================================================================
   1. ADMINISTRATOR — Full Network Operations Summary
   ========================================================================= */

function AdminOverview({
  userName,
  summary,
  loading,
  centreName,
  onRefresh,
}: {
  userName: string;
  summary: DashboardSummary | null;
  loading: boolean;
  centreName: (id: string) => string;
  onRefresh: () => void;
}) {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">
            Winter operations summary
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Viewing as {userName} · {ROLE_LABELS.admin}
            <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
            Delhi NCR Network (Sample data)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:bg-[#F2F4F7] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <Link
            to="/concurrency"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap"
          >
            Open Concurrency Lab
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        <KpiCell
          label="Total donations"
          loading={loading || !summary}
          value={summary?.kpis.totalUnitsReceived.toLocaleString() ?? '0'}
          sub={`${summary?.kpis.totalDonations ?? 0} recorded lots`}
        />
        <KpiCell
          label="Available inventory"
          loading={loading || !summary}
          value={summary?.kpis.availableInventory.toLocaleString() ?? '0'}
          sub={`${summary?.kpis.reservedInventory ?? 0} currently reserved`}
        />
        <KpiCell
          label="Pending requests"
          loading={loading || !summary}
          value={String(summary?.kpis.pendingRequests ?? 0)}
          sub={`${summary?.kpis.urgentRequestsCount ?? 0} urgent or critical`}
          subTone="amber"
        />
        <KpiCell
          label="Active deliveries"
          loading={loading || !summary}
          value={String(summary?.kpis.activeDeliveries ?? 0)}
          sub={`${summary?.kpis.deliveredUnits ?? 0} units delivered overall`}
          subTone="success"
        />
      </div>

      {/* Quick command strip for new judge-facing modules */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/network"
          className="group bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md px-4 py-3.5 transition-colors flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <MapIcon className="w-4 h-4 text-[#475569] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#172B4D]">Metro Hub &amp; Route Map</div>
              <div className="text-[11px] text-[#64748B] truncate">Hub stock, shelter shortfalls &amp; corridors</div>
            </div>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#172B4D] shrink-0 transition-colors" />
        </Link>

        <Link
          to="/surge"
          className="group bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md px-4 py-3.5 transition-colors flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <ThermometerSnowflake className="w-4 h-4 text-[#D99A45] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#172B4D]">Cold-Snap Surge Planner</div>
              <div className="text-[11px] text-[#64748B] truncate">Simulate 8°C to 1°C cold-wave deficits</div>
            </div>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#172B4D] shrink-0 transition-colors" />
        </Link>

        <Link
          to="/concurrency"
          className="group bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md px-4 py-3.5 transition-colors flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#23845B] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#172B4D]">Unsafe vs. Atomic Proof</div>
              <div className="text-[11px] text-[#64748B] truncate">Side-by-side race swimlane &amp; 5-test suite</div>
            </div>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#172B4D] shrink-0 transition-colors" />
        </Link>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E5E9EF] rounded-md p-5">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Inventory distribution</h3>
              <p className="text-xs text-[#64748B]">Available, reserved, and delivered units by item category</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#475569] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#172B4D]" aria-hidden="true" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D99A45]" aria-hidden="true" />
                Reserved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#23845B]" aria-hidden="true" />
                Delivered
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            {loading || !summary ? (
              <div className="h-full w-full bg-[#F7F8FA] rounded animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.inventoryByItem} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#E5E9EF" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="itemType" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#E5E9EF' }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E9EF',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#172B4D',
                    }}
                  />
                  <Bar dataKey="available" name="Available" stackId="a" fill="#172B4D" maxBarSize={42} />
                  <Bar dataKey="reserved" name="Reserved" stackId="a" fill="#D99A45" maxBarSize={42} />
                  <Bar dataKey="delivered" name="Delivered" stackId="a" fill="#23845B" radius={[3, 3, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E9EF] rounded-md p-5">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Activity over time</h3>
              <p className="text-xs text-[#64748B]">Daily units received vs delivered (last 10 days)</p>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
              {summary ? `${summary.kpis.fulfillmentRate}% fulfillment` : ''}
            </span>
          </div>

          <div className="h-[260px] w-full">
            {loading || !summary ? (
              <div className="h-full w-full bg-[#F7F8FA] rounded animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={summary.activitySeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#E5E9EF" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#E5E9EF' }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E9EF',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#172B4D',
                    }}
                  />
                  <Line type="monotone" dataKey="donated" name="Units donated" stroke="#172B4D" strokeWidth={2} dot={{ r: 2.5, fill: '#172B4D' }} activeDot={{ r: 4 }} />
                  <Line type="monotone" dataKey="delivered" name="Units delivered" stroke="#23845B" strokeWidth={2} dot={{ r: 2.5, fill: '#23845B' }} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Operational Lists Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Urgent shelter requests</h3>
              <p className="text-xs text-[#64748B]">Prioritized by overnight temperature risk and remaining need</p>
            </div>
            <Link to="/requests" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
              View all
            </Link>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {loading || !summary ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-[#F7F8FA] rounded animate-pulse" />
                ))}
              </div>
            ) : summary.urgentRequests.length === 0 ? (
              <p className="p-6 text-xs text-[#64748B] text-center">No open shelter requests.</p>
            ) : (
              summary.urgentRequests.map((req) => {
                const pct = Math.min(
                  100,
                  Math.round(((req.fulfilledQuantity + req.reservedQuantity) / req.requiredQuantity) * 100)
                );
                return (
                  <div key={req.id} className="px-5 py-3.5 hover:bg-[#F7F8FA] transition-colors">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[#172B4D] truncate">{req.shelterName}</span>
                          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                          <StatusText value={req.priority} />
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B]">
                          {req.itemType} · {req.district} · Due {req.neededBy}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums text-xs">
                        <div className="font-medium text-[#172B4D]">
                          {req.fulfilledQuantity + req.reservedQuantity}/{req.requiredQuantity}
                        </div>
                        <div className="text-[11px] text-[#64748B]">{pct}% allocated</div>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-[#EDF1F7] rounded-full overflow-hidden">
                      <div className="h-full bg-[#172B4D] rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Available volunteer runs</h3>
              <p className="text-xs text-[#64748B]">Staged at collection centres and ready for atomic claim</p>
            </div>
            <Link to="/volunteers" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
              Open board
            </Link>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {loading || !summary ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-[#F7F8FA] rounded animate-pulse" />
                ))}
              </div>
            ) : summary.availableTasks.length === 0 ? (
              <p className="p-6 text-xs text-[#64748B] text-center">All staged delivery runs are assigned.</p>
            ) : (
              summary.availableTasks.map((task) => (
                <div
                  key={task.id}
                  className="px-5 py-3.5 hover:bg-[#F7F8FA] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#172B4D] truncate">
                      {centreName(task.centreId)} → {task.shelterName}
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B]">
                      <span className="font-mono">{task.id}</span> · {task.itemType} ·{' '}
                      <span className="font-mono tabular-nums">{task.quantity} units</span>
                    </div>
                  </div>
                  <Link
                    to="/volunteers"
                    className="px-3 py-1.5 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Review
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Recent delivery activity */}
      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">Recent delivery activity</h3>
            <p className="text-xs text-[#64748B]">Latest status updates across the winter dispatch pipeline</p>
          </div>
          <Link to="/deliveries" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
            Track deliveries
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                <th className="px-5 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Supplies</th>
                <th className="px-4 py-2.5">Destination</th>
                <th className="px-4 py-2.5">Volunteer</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-xs">
              {loading || !summary
                ? [1, 2, 3].map((i) => (
                    <tr key={i}>
                      <td colSpan={7} className="px-5 py-3">
                        <div className="h-4 bg-[#EDF1F7] rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                : summary.recentDeliveries.map((del) => (
                    <tr key={del.id} className="hover:bg-[#F7F8FA] transition-colors">
                      <td className="px-5 py-3 font-mono text-[#172B4D] whitespace-nowrap">{del.id}</td>
                      <td className="px-4 py-3 text-[#172B4D] whitespace-nowrap">{del.itemType}</td>
                      <td className="px-4 py-3 text-[#475569] whitespace-nowrap">{del.shelterName}</td>
                      <td className="px-4 py-3 text-[#475569] whitespace-nowrap">
                        {del.volunteerName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172B4D]">
                        {del.quantity}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText value={del.status} />
                      </td>
                      <td className="px-5 py-3 text-right text-[#64748B] whitespace-nowrap tabular-nums">
                        {formatRelativeTime(del.updatedAt)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/* =========================================================================
   2. COLLECTION CENTRE — Hub Intake, Capacity & Outbound Dispatch
   ========================================================================= */

function CentreOverview({
  centre,
  donations,
  deliveries,
  summary,
  userName,
  loading,
  busyId,
  centreName,
  onRefresh,
  onMarkPrepared,
}: {
  centre: CollectionCentre | undefined;
  donations: Donation[];
  deliveries: Delivery[];
  summary: DashboardSummary | null;
  userName: string;
  loading: boolean;
  busyId: string | null;
  centreName: (id: string) => string;
  onRefresh: () => void;
  onMarkPrepared: (id: string) => void;
}) {
  const hubId = centre?.id;
  const hubDonations = useMemo(
    () => donations.filter((d) => !hubId || d.centreId === hubId),
    [donations, hubId]
  );
  const incomingLots = useMemo(
    () => hubDonations.filter((d) => d.status === 'Incoming'),
    [hubDonations]
  );
  const hubOutbound = useMemo(
    () =>
      deliveries
        .filter((d) => (!hubId || d.centreId === hubId) && d.status !== 'Delivered' && d.status !== 'Cancelled')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [deliveries, hubId]
  );

  const hubAvailable = hubDonations.reduce((acc, d) => acc + d.availableQuantity, 0);
  const hubReserved = hubDonations.reduce((acc, d) => acc + d.reservedQuantity, 0);
  const capacityPct = centre ? Math.min(100, Math.round(((hubAvailable + hubReserved) / centre.capacity) * 100)) : 0;

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">
            {centre ? `${centre.name} operations` : 'Collection centre workspace'}
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            {userName} · {ROLE_LABELS.centre}
            {centre ? ` · ${centre.address} · ${centre.hours}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:bg-[#F2F4F7] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap"
          >
            Manage inventory
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        <KpiCell
          label="Available at hub"
          loading={loading}
          value={hubAvailable.toLocaleString()}
          sub={`${hubDonations.length} active lots recorded`}
        />
        <KpiCell
          label="Reserved for pickup"
          loading={loading}
          value={hubReserved.toLocaleString()}
          sub="Locked for scheduled runs"
          subTone="amber"
        />
        <KpiCell
          label="Incoming inspection"
          loading={loading}
          value={String(incomingLots.length)}
          sub={incomingLots.length > 0 ? 'Lots awaiting check-in' : 'Queue clear'}
          subTone={incomingLots.length > 0 ? 'amber' : 'success'}
        />
        <KpiCell
          label="Hub capacity used"
          loading={loading}
          value={`${capacityPct}%`}
          sub={centre ? `${hubAvailable + hubReserved} / ${centre.capacity} units` : 'Sample capacity'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Incoming lots awaiting check-in</h3>
              <p className="text-xs text-[#64748B]">Verify item counts and mark prepared to unlock allocation</p>
            </div>
            <Link to="/donations" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
              All donations
            </Link>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {loading ? (
              <div className="p-5 h-24 bg-[#F7F8FA] animate-pulse" />
            ) : incomingLots.length === 0 ? (
              <div className="p-8 text-center">
                <PackageCheck className="w-5 h-5 text-[#23845B] mx-auto" />
                <p className="mt-2 text-xs font-medium text-[#172B4D]">No incoming lots waiting at this hub</p>
                <p className="mt-0.5 text-xs text-[#64748B]">All received lots are checked in and ready for matching.</p>
              </div>
            ) : (
              incomingLots.map((lot) => (
                <div key={lot.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F8FA] transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-[#64748B]">{lot.id}</span>
                      <span className="font-semibold text-[#172B4D] truncate">{lot.itemType}</span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#172B4D]">{lot.totalQuantity} units</span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B] truncate">
                      {lot.description} · From {lot.donorName}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === lot.id}
                    onClick={() => onMarkPrepared(lot.id)}
                    className="h-8 px-3 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {busyId === lot.id ? 'Updating...' : 'Mark prepared'}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E9EF] rounded-md p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#172B4D]">Network hub stock comparison</h3>
            <p className="text-xs text-[#64748B]">Available vs reserved inventory across all centres</p>
          </div>
          <div className="h-[220px] w-full">
            {loading || !summary ? (
              <div className="h-full w-full bg-[#F7F8FA] rounded animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.inventoryByCentre} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke="#E5E9EF" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="district"
                    width={84}
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E9EF',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#172B4D',
                    }}
                  />
                  <Bar dataKey="available" name="Available" stackId="h" fill="#172B4D" maxBarSize={22} />
                  <Bar dataKey="reserved" name="Reserved" stackId="h" fill="#D99A45" radius={[0, 3, 3, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">Outbound runs leaving {centre ? centre.name : 'your hub'}</h3>
            <p className="text-xs text-[#64748B]">Active staged, reserved, and in-transit pickups</p>
          </div>
          <Link to="/deliveries" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
            View deliveries
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                <th className="px-5 py-2.5">Delivery</th>
                <th className="px-4 py-2.5">Destination</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">Volunteer</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-xs">
              {hubOutbound.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-[#64748B]">
                    No active outbound runs from {centre ? centreName(centre.id) : 'this hub'}.
                  </td>
                </tr>
              ) : (
                hubOutbound.map((del) => (
                  <tr key={del.id} className="hover:bg-[#F7F8FA] transition-colors">
                    <td className="px-5 py-3 font-mono text-[#172B4D]">{del.id}</td>
                    <td className="px-4 py-3 text-[#172B4D]">{del.shelterName}</td>
                    <td className="px-4 py-3 text-[#475569]">{del.itemType}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172B4D]">{del.quantity}</td>
                    <td className="px-4 py-3 text-[#475569]">{del.volunteerName || 'Unassigned'}</td>
                    <td className="px-5 py-3"><StatusText value={del.status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/* =========================================================================
   3. VOLUNTEER — Personal Shift Console & One-Click Run Claim
   ========================================================================= */

function VolunteerOverview({
  userId,
  userName,
  deliveries,
  loading,
  busyId,
  centreName,
  onRefresh,
  onClaim,
  onAdvance,
  onOpenReceipt,
}: {
  userId: string;
  userName: string;
  deliveries: Delivery[];
  loading: boolean;
  busyId: string | null;
  centreName: (id: string) => string;
  onRefresh: () => void;
  onClaim: (del: Delivery) => void;
  onAdvance: (del: Delivery) => void;
  onOpenReceipt: (del: Delivery) => void;
}) {
  const myActive = useMemo(
    () =>
      deliveries.filter(
        (d) =>
          d.volunteerId === userId &&
          (d.status === 'Reserved' || d.status === 'Picked Up' || d.status === 'In Transit')
      ),
    [deliveries, userId]
  );
  const myCompleted = useMemo(
    () => deliveries.filter((d) => d.volunteerId === userId && d.status === 'Delivered'),
    [deliveries, userId]
  );
  const openRuns = useMemo(
    () => deliveries.filter((d) => d.status === 'Available'),
    [deliveries]
  );
  const unitsDelivered = myCompleted.reduce((acc, d) => acc + d.quantity, 0);

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">
            Your courier shift
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            {userName} · {ROLE_LABELS.volunteer} · Atomic run claiming enabled
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:bg-[#F2F4F7] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <Link
            to="/network"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap"
          >
            View route map
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        <KpiCell label="Active assigned runs" loading={loading} value={String(myActive.length)} sub="In your current shift" />
        <KpiCell label="Open runs nearby" loading={loading} value={String(openRuns.length)} sub="Ready for atomic claim" subTone="amber" />
        <KpiCell label="Completed deliveries" loading={loading} value={String(myCompleted.length)} sub="Verified with PoD" subTone="success" />
        <KpiCell label="Units delivered" loading={loading} value={unitsDelivered.toLocaleString()} sub="Total winter supplies moved" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">My active runs</h3>
              <p className="text-xs text-[#64748B]">Advance status step-by-step; capture QR handoff at shelter</p>
            </div>
            <Link to="/deliveries" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
              Full tracker
            </Link>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {loading ? (
              <div className="p-5 h-24 bg-[#F7F8FA] animate-pulse" />
            ) : myActive.length === 0 ? (
              <div className="p-8 text-center">
                <Truck className="w-5 h-5 text-[#94A3B8] mx-auto" />
                <p className="mt-2 text-xs font-medium text-[#172B4D]">No active deliveries assigned</p>
                <p className="mt-0.5 text-xs text-[#64748B]">Claim an open run on the right to start dispatching.</p>
              </div>
            ) : (
              myActive.map((del) => {
                const next = NEXT_STATUS[del.status];
                return (
                  <div key={del.id} className="px-5 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-[#64748B]">{del.id}</span>
                        <StatusText value={del.status} />
                      </div>
                      <div className="mt-1 text-xs font-semibold text-[#172B4D] truncate">
                        {centreName(del.centreId)} → {del.shelterName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        {del.itemType} · <span className="font-mono tabular-nums">{del.quantity} units</span>
                      </div>
                    </div>
                    {next ? (
                      <button
                        type="button"
                        disabled={busyId === del.id}
                        onClick={() => onAdvance(del)}
                        className="h-8 px-3 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {busyId === del.id ? 'Saving...' : `Mark ${next}`}
                      </button>
                    ) : (
                      <Link
                        to="/deliveries"
                        className="h-8 px-3 inline-flex items-center text-xs font-medium text-[#23845B] bg-white border border-[#23845B]/40 hover:border-[#23845B] rounded-md whitespace-nowrap shrink-0"
                      >
                        Complete PoD
                      </Link>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Open runs ready to claim</h3>
              <p className="text-xs text-[#64748B]">Version-checked so two couriers cannot claim the same load</p>
            </div>
            <Link to="/volunteers" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
              Open board
            </Link>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {loading ? (
              <div className="p-5 h-24 bg-[#F7F8FA] animate-pulse" />
            ) : openRuns.length === 0 ? (
              <p className="p-8 text-xs text-[#64748B] text-center">All staged runs are currently assigned.</p>
            ) : (
              openRuns.map((del) => (
                <div key={del.id} className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[#F7F8FA] transition-colors">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#172B4D] truncate">
                      {centreName(del.centreId)} → {del.shelterName}
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B]">
                      <span className="font-mono">{del.id}</span> · {del.itemType} ·{' '}
                      <span className="font-mono tabular-nums">{del.quantity} units</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === del.id}
                    onClick={() => onClaim(del)}
                    className="h-8 px-3 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {busyId === del.id ? 'Claiming...' : 'Claim run'}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {myCompleted.length > 0 && (
        <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E9EF]">
            <h3 className="text-sm font-semibold text-[#172B4D]">Completed handoffs</h3>
            <p className="text-xs text-[#64748B]">Your signed deliveries with SHA-256 verification receipts</p>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {myCompleted.map((del) => (
              <div key={del.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <span className="font-mono text-[#172B4D]">{del.id}</span>
                  <span className="mx-2 text-[#CBD5E1]">·</span>
                  <span className="text-[#475569]">
                    {del.quantity} {del.itemType} to {del.shelterName}
                  </span>
                </div>
                {del.proofOfDelivery && (
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(del)}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-3 h-3" />
                    Receipt
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/* =========================================================================
   4. DONOR — Personal Contribution Impact & Verified Receipts
   ========================================================================= */

function DonorOverview({
  userId,
  userName,
  donations,
  deliveries,
  loading,
  centreName,
  onRefresh,
  onOpenReceipt,
}: {
  userId: string;
  userName: string;
  donations: Donation[];
  deliveries: Delivery[];
  loading: boolean;
  centreName: (id: string) => string;
  onRefresh: () => void;
  onOpenReceipt: (del: Delivery) => void;
}) {
  const myDonations = useMemo(
    () => donations.filter((d) => d.donorId === userId),
    [donations, userId]
  );
  const myDonationIds = useMemo(() => new Set(myDonations.map((d) => d.id)), [myDonations]);
  const linkedDeliveries = useMemo(
    () => deliveries.filter((d) => myDonationIds.has(d.donationId) && d.status !== 'Cancelled'),
    [deliveries, myDonationIds]
  );

  const totalGiven = myDonations.reduce((acc, d) => acc + d.totalQuantity, 0);
  const totalDelivered = myDonations.reduce((acc, d) => acc + d.deliveredQuantity, 0);
  const totalReserved = myDonations.reduce((acc, d) => acc + d.reservedQuantity, 0);
  const totalAvailable = myDonations.reduce((acc, d) => acc + d.availableQuantity, 0);

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">
            Your winter impact
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            {userName} · {ROLE_LABELS.donor} · Every lot tracked through shelter handoff
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:bg-[#F2F4F7] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <Link
            to="/donations"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap"
          >
            Log new donation
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        <KpiCell label="Total units given" loading={loading} value={totalGiven.toLocaleString()} sub={`${myDonations.length} recorded lots`} />
        <KpiCell label="Delivered to shelters" loading={loading} value={totalDelivered.toLocaleString()} sub="Confirmed receipt handoffs" subTone="success" />
        <KpiCell label="In transit / reserved" loading={loading} value={totalReserved.toLocaleString()} sub="Allocated to open runs" subTone="amber" />
        <KpiCell label="Staged at centres" loading={loading} value={totalAvailable.toLocaleString()} sub="Available for matching" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Your donated lots</h3>
              <p className="text-xs text-[#64748B]">Real-time breakdown of available, reserved, and delivered units</p>
            </div>
            <Link to="/donations" className="text-xs font-medium text-[#172B4D] hover:underline whitespace-nowrap">
              Manage
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                  <th className="px-5 py-2.5">Lot</th>
                  <th className="px-4 py-2.5">Item</th>
                  <th className="px-4 py-2.5">Centre</th>
                  <th className="px-4 py-2.5 text-right">Delivered</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EF] text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-6">
                      <div className="h-5 bg-[#EDF1F7] rounded animate-pulse" />
                    </td>
                  </tr>
                ) : myDonations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#64748B]">
                      You have not logged any donations yet.
                    </td>
                  </tr>
                ) : (
                  myDonations.map((lot) => (
                    <tr key={lot.id} className="hover:bg-[#F7F8FA] transition-colors">
                      <td className="px-5 py-3 font-mono text-[#172B4D]">{lot.id}</td>
                      <td className="px-4 py-3 text-[#172B4D]">{lot.itemType}</td>
                      <td className="px-4 py-3 text-[#475569]">{centreName(lot.centreId)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#23845B]">
                        {lot.deliveredQuantity}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172B4D]">
                        {lot.totalQuantity}
                      </td>
                      <td className="px-5 py-3">
                        <StatusText value={lot.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E9EF]">
            <h3 className="text-sm font-semibold text-[#172B4D]">Shelter handoff receipts</h3>
            <p className="text-xs text-[#64748B]">Verified proof-of-delivery tied directly to your donated lots</p>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {loading ? (
              <div className="p-5 h-24 bg-[#F7F8FA] animate-pulse" />
            ) : linkedDeliveries.length === 0 ? (
              <p className="p-8 text-xs text-[#64748B] text-center">
                No deliveries dispatched from your lots yet.
              </p>
            ) : (
              linkedDeliveries.map((del) => (
                <div key={del.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-[#172B4D]">{del.id}</span>
                      <StatusText value={del.status} />
                    </div>
                    <div className="mt-0.5 text-xs text-[#64748B] truncate">
                      {del.quantity} {del.itemType} → {del.shelterName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                      Updated {formatDate(del.updatedAt)}
                    </div>
                  </div>
                  {del.proofOfDelivery ? (
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(del)}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Receipt
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] shrink-0">
                      <CheckCircle2 className="w-3 h-3 text-[#94A3B8]" />
                      In progress
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
}

/* =========================================================================
   Shared KPI Cell (strict hairline grid, zero-pill, tabular numerals)
   ========================================================================= */

function KpiCell({
  label,
  loading,
  value,
  sub,
  subTone = 'muted',
}: {
  label: string;
  loading: boolean;
  value: string;
  sub: string;
  subTone?: 'muted' | 'amber' | 'success';
}) {
  const toneClass =
    subTone === 'amber'
      ? 'text-[#8F5E17]'
      : subTone === 'success'
      ? 'text-[#23845B]'
      : 'text-[#64748B]';

  return (
    <div className="p-5">
      <div className="text-xs font-medium text-[#475569]">{label}</div>
      {loading ? (
        <div className="mt-2 h-8 w-24 rounded bg-[#EDF1F7] animate-pulse" />
      ) : (
        <>
          <div className="mt-2 text-2xl font-semibold text-[#172B4D] tabular-nums font-mono">
            {value}
          </div>
          <div className={`mt-1 text-xs tabular-nums ${toneClass}`}>{sub}</div>
        </>
      )}
    </div>
  );
}
