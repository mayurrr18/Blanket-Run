import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, FileCheck2, History, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import { DELIVERY_PIPELINE, formatDateTime } from '../lib/format';
import type { CollectionCentre, Delivery, DeliveryStatus } from '../types';
import { ReceiptModal } from '../components/ReceiptModal';
import { ConfirmDialog, EmptyState, SkeletonRows, SlideDrawer, StatusText } from '../components/ui/Primitives';

const NEXT_STATUS: Partial<Record<DeliveryStatus, DeliveryStatus>> = {
  Reserved: 'Picked Up',
  'Picked Up': 'In Transit',
  'In Transit': 'Delivered',
};

export function DeliveriesPage() {
  const { user, notify, bumpDataVersion, dataVersion } = useAuth();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [centres, setCentres] = useState<CollectionCentre[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selected, setSelected] = useState<Delivery | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Delivery | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Proof-of-Delivery capture drawer state
  const [podTarget, setPodTarget] = useState<Delivery | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [conditionNote, setConditionNote] = useState('');
  const [savingPod, setSavingPod] = useState(false);

  // Printable QR receipt modal
  const [receiptDelivery, setReceiptDelivery] = useState<Delivery | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<{ deliveries: Delivery[] }>('/api/deliveries'),
      apiRequest<{ centres: CollectionCentre[] }>('/api/centres'),
    ])
      .then(([delRes, cRes]) => {
        setDeliveries(delRes.deliveries);
        setCentres(cRes.centres);
        if (selected) {
          const refreshed = delRes.deliveries.find((d) => d.id === selected.id);
          if (refreshed) setSelected(refreshed);
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [dataVersion]);

  const centreName = (id: string) => centres.find((c) => c.id === id)?.name ?? id;

  const filtered =
    statusFilter === 'all' ? deliveries : deliveries.filter((d) => d.status === statusFilter);

  const canAdvance = (del: Delivery): boolean => {
    if (!NEXT_STATUS[del.status]) return false;
    if (user?.role === 'admin' || user?.role === 'centre') return true;
    if (user?.role === 'volunteer' && del.volunteerId === user.id) return true;
    return false;
  };

  const canCancel = (del: Delivery): boolean => {
    if (del.status !== 'Available' && del.status !== 'Reserved') return false;
    if (user?.role === 'admin' || user?.role === 'centre') return true;
    if (user?.role === 'volunteer' && del.volunteerId === user.id) return true;
    return false;
  };

  const handleAdvance = async (del: Delivery) => {
    const next = NEXT_STATUS[del.status];
    if (!next) return;
    if (next === 'Delivered') {
      setPodTarget(del);
      setRecipientName(`${del.shelterName} Intake Desk`);
      setConditionNote('Supplies counted and received intact.');
      return;
    }
    setAdvancingId(del.id);
    try {
      const res = await apiRequest<{ delivery: Delivery }>(`/api/deliveries/${del.id}/status`, {
        method: 'PATCH',
        body: { status: next, note: `Updated via delivery tracker to ${next}.` },
      });
      notify('success', `${del.id} → ${next}`, `${del.quantity} ${del.itemType} for ${del.shelterName}.`);
      setSelected(res.delivery);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Update blocked', err instanceof ApiError ? err.message : 'Could not update delivery.');
    } finally {
      setAdvancingId(null);
    }
  };

  const handleConfirmPod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podTarget) return;
    setSavingPod(true);
    try {
      const res = await apiRequest<{ delivery: Delivery }>(`/api/deliveries/${podTarget.id}/status`, {
        method: 'PATCH',
        body: {
          status: 'Delivered',
          note: conditionNote.trim() || 'Delivered and signed off.',
          recipientName: recipientName.trim() || `${podTarget.shelterName} Intake Desk`,
          conditionNote: conditionNote.trim() || 'Supplies counted and received intact.',
        },
      });
      notify(
        'success',
        `${podTarget.id} completed & verified`,
        'SHA-256 Proof-of-Delivery receipt generated.'
      );
      setPodTarget(null);
      setSelected(res.delivery);
      setReceiptDelivery(res.delivery);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Completion failed', err instanceof ApiError ? err.message : 'Unable to save PoD.');
    } finally {
      setSavingPod(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/deliveries/${cancelTarget.id}/status`, {
        method: 'PATCH',
        body: { status: 'Cancelled', note: 'Cancelled before pickup; inventory restored.' },
      });
      notify(
        'info',
        `Cancelled ${cancelTarget.id}`,
        `${cancelTarget.quantity} units restored to available stock atomically.`
      );
      setCancelTarget(null);
      setSelected(null);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Cancel failed', err instanceof ApiError ? err.message : 'Unable to cancel delivery.');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Deliveries</h2>
        <p className="mt-1 text-sm text-[#475569]">
          Track runs through Available → Reserved → Picked Up → In Transit → Delivered with verifiable QR handoff receipts.
        </p>
      </div>

      {/* Pipeline summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 bg-white border border-[#E5E9EF] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E5E9EF]">
        {DELIVERY_PIPELINE.map((stage) => {
          const count = deliveries.filter((d) => d.status === stage).length;
          const active = statusFilter === stage;
          return (
            <button
              key={stage}
              type="button"
              onClick={() => setStatusFilter(active ? 'all' : stage)}
              className={`p-3.5 text-left transition-colors cursor-pointer ${
                active ? 'bg-[#EDF1F7]' : 'hover:bg-[#F7F8FA]'
              }`}
            >
              <div className="text-[11px] font-medium text-[#475569]">{stage}</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#172B4D]">
                {count}
              </div>
            </button>
          );
        })}
      </div>

      {statusFilter !== 'all' && (
        <div className="flex items-center gap-2 text-xs text-[#475569]">
          <span>Filtered by stage: {statusFilter}</span>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="text-[#172B4D] font-medium hover:underline cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* Deliveries table */}
      <div className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                <th className="px-4 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5">Supplies</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">Volunteer</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Updated</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-xs">
              {loading ? (
                <SkeletonRows rows={6} cols={8} />
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      title="No deliveries at this stage"
                      description="Select another stage filter or reserve supplies from Inventory or Shelter Requests."
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((del) => {
                  const next = NEXT_STATUS[del.status];
                  return (
                    <tr key={del.id} className="hover:bg-[#F7F8FA] transition-colors">
                      <td className="px-4 py-3 font-mono text-[#172B4D] whitespace-nowrap">
                        {del.id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#172B4D] whitespace-nowrap">
                          {centreName(del.centreId)} → {del.shelterName}
                        </div>
                        <div className="text-[11px] text-[#64748B] font-mono">
                          Lot {del.donationId}
                          {del.requestId ? ` · Req ${del.requestId}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#475569] whitespace-nowrap">{del.itemType}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172B4D]">
                        {del.quantity}
                      </td>
                      <td className="px-4 py-3 text-[#475569] whitespace-nowrap">
                        {del.volunteerName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText value={del.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-[#64748B] whitespace-nowrap tabular-nums">
                        {formatDateTime(del.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelected(del)}
                            aria-label={`Timeline for ${del.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:text-[#172B4D] border border-[#E5E9EF] rounded hover:bg-[#F2F4F7] cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            Timeline
                          </button>
                          {del.status === 'Delivered' && del.proofOfDelivery && (
                            <button
                              type="button"
                              onClick={() => setReceiptDelivery(del)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#23845B] border border-[#23845B]/30 hover:bg-[#EAF5F0] rounded cursor-pointer"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              Receipt
                            </button>
                          )}
                          {next && canAdvance(del) && (
                            <button
                              type="button"
                              disabled={advancingId === del.id}
                              onClick={() => handleAdvance(del)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded disabled:opacity-50 cursor-pointer"
                            >
                              {advancingId === del.id ? 'Updating…' : next}
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Timeline Drawer */}
      <SlideDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.id} · ${selected.itemType}` : ''}
        subtitle={selected ? `${centreName(selected.centreId)} → ${selected.shelterName}` : ''}
        footer={
          selected && (
            <>
              {canCancel(selected) && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(selected)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#C45151] bg-white border border-[#C45151]/30 hover:bg-[#FBEEEE] rounded-md cursor-pointer mr-auto"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel &amp; restore stock
                </button>
              )}
              {selected.status === 'Delivered' && selected.proofOfDelivery && (
                <button
                  type="button"
                  onClick={() => setReceiptDelivery(selected)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#23845B] hover:bg-[#1d704d] rounded-md cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  View QR receipt
                </button>
              )}
              {NEXT_STATUS[selected.status] && canAdvance(selected) && (
                <button
                  type="button"
                  disabled={advancingId === selected.id}
                  onClick={() => handleAdvance(selected)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  Mark {NEXT_STATUS[selected.status]}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-6">
            {/* Horizontal visual pipeline progress */}
            <div className="grid grid-cols-5 gap-1">
              {DELIVERY_PIPELINE.map((stage, idx) => {
                const currentIdx = DELIVERY_PIPELINE.indexOf(selected.status);
                const done = selected.status !== 'Cancelled' && idx <= currentIdx;
                return (
                  <div key={stage} className="space-y-1.5">
                    <div
                      className={`h-1.5 rounded-full ${
                        selected.status === 'Cancelled'
                          ? 'bg-[#E5E9EF]'
                          : done
                            ? stage === 'Delivered'
                              ? 'bg-[#23845B]'
                              : 'bg-[#172B4D]'
                            : 'bg-[#EDF1F7]'
                      }`}
                    />
                    <div
                      className={`text-[10px] leading-tight ${
                        done ? 'font-semibold text-[#172B4D]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {stage}
                    </div>
                  </div>
                );
              })}
            </div>

            <dl className="grid grid-cols-2 gap-3 py-4 border-y border-[#E5E9EF] text-xs">
              <div>
                <dt className="text-[#64748B]">Quantity</dt>
                <dd className="mt-0.5 font-semibold font-mono tabular-nums text-[#172B4D]">
                  {selected.quantity} units
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Volunteer</dt>
                <dd className="mt-0.5 font-semibold text-[#172B4D]">
                  {selected.volunteerName || 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Source lot</dt>
                <dd className="mt-0.5 font-mono text-[#172B4D]">{selected.donationId}</dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Record version</dt>
                <dd className="mt-0.5 font-mono text-[#172B4D]">v{selected.version}</dd>
              </div>
            </dl>

            {selected.proofOfDelivery && (
              <div className="p-3.5 bg-[#EAF5F0]/60 border border-[#23845B]/25 rounded-md text-xs space-y-1">
                <div className="font-semibold text-[#23845B]">Proof-of-Delivery verified</div>
                <div className="text-[#172B4D]">
                  Signed by {selected.proofOfDelivery.recipientName}
                </div>
                <div className="font-mono text-[10px] text-[#475569] truncate">
                  SHA-256: {selected.proofOfDelivery.verificationHash}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-[#172B4D] mb-4">Status audit history</h4>
              <ol className="relative space-y-4 border-l border-[#E5E9EF] ml-2 pl-5">
                {[...selected.history].reverse().map((entry, idx) => (
                  <li key={`${entry.status}-${idx}`} className="relative">
                    <span
                      className={`absolute -left-[25px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white flex items-center justify-center ${
                        entry.status === 'Delivered'
                          ? 'bg-[#23845B]'
                          : entry.status === 'Cancelled'
                            ? 'bg-[#C45151]'
                            : 'bg-[#172B4D]'
                      }`}
                    >
                      {entry.status === 'Delivered' && <Check className="w-2 h-2 text-white" />}
                    </span>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#172B4D]">{entry.status}</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#475569] leading-relaxed">{entry.note}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {entry.actor} ({entry.role})
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </SlideDrawer>

      {/* Proof-of-Delivery Capture Drawer */}
      <SlideDrawer
        open={Boolean(podTarget)}
        onClose={() => setPodTarget(null)}
        title={podTarget ? `Complete delivery · ${podTarget.id}` : ''}
        subtitle={
          podTarget
            ? `Capture recipient sign-off to generate a SHA-256 verified QR receipt.`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setPodTarget(null)}
              className="px-4 py-2 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="pod-form"
              disabled={savingPod}
              className="px-4 py-2 text-xs font-medium text-white bg-[#23845B] hover:bg-[#1d704d] rounded-md disabled:opacity-60 cursor-pointer"
            >
              {savingPod ? 'Generating receipt…' : 'Confirm handoff & issue receipt'}
            </button>
          </>
        }
      >
        <form id="pod-form" onSubmit={handleConfirmPod} className="space-y-4">
          <div className="p-3 bg-[#F7F8FA] border border-[#E5E9EF] rounded-md text-xs text-[#475569]">
            Completing this delivery atomically updates donor lot counts, shelter request fulfillment, and seals a SHA-256 chain-of-custody digest.
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Shelter recipient name &amp; role
            </label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Handoff condition note
            </label>
            <textarea
              rows={3}
              value={conditionNote}
              onChange={(e) => setConditionNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            />
          </div>
        </form>
      </SlideDrawer>

      <ReceiptModal
        open={Boolean(receiptDelivery)}
        delivery={receiptDelivery}
        centreName={receiptDelivery ? centreName(receiptDelivery.centreId) : ''}
        onClose={() => setReceiptDelivery(null)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancel}
        loading={cancelling}
        tone="danger"
        title={`Cancel ${cancelTarget?.id ?? 'delivery'}?`}
        description={
          cancelTarget
            ? `Cancelling before pickup will atomically restore ${cancelTarget.quantity} ${cancelTarget.itemType} back to lot ${cancelTarget.donationId}.`
            : ''
        }
        confirmLabel="Cancel and restore stock"
      />
    </div>
  );
}
