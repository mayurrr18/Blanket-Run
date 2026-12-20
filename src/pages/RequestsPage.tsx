import React, { useEffect, useState } from 'react';
import { GitCompare, Plus, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import { formatDate } from '../lib/format';
import type {
  District,
  ItemType,
  RequestPriority,
  ShelterRequest,
  SmartMatchCandidate,
} from '../types';
import { ConfirmDialog, EmptyState, SkeletonRows, SlideDrawer, StatusText } from '../components/ui/Primitives';

const ITEM_TYPES: ItemType[] = [
  'Blankets',
  'Winter Coats',
  'Thermal Kits',
  'Sleeping Bags',
  'Socks & Gloves',
];
const DISTRICTS: District[] = ['Rohini', 'Yamuna Bazaar', 'Dwarka', 'Noida Sec 18', 'Connaught Place'];

export function RequestsPage() {
  const { user, notify, bumpDataVersion, dataVersion } = useAuth();
  const [requests, setRequests] = useState<ShelterRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [shelterName, setShelterName] = useState('');
  const [district, setDistrict] = useState<District>('Rohini');
  const [itemType, setItemType] = useState<ItemType>('Blankets');
  const [requiredQuantity, setRequiredQuantity] = useState('20');
  const [priority, setPriority] = useState<RequestPriority>('High');
  const [neededBy, setNeededBy] = useState('Tomorrow, 18:00');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [matchReq, setMatchReq] = useState<ShelterRequest | null>(null);
  const [matches, setMatches] = useState<SmartMatchCandidate[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [allocatingId, setAllocatingId] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<ShelterRequest | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const canManage = user?.role === 'admin' || user?.role === 'centre';

  useEffect(() => {
    setLoading(true);
    apiRequest<{ requests: ShelterRequest[] }>('/api/requests')
      .then((res) => setRequests(res.requests))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [dataVersion]);

  const filtered =
    priorityFilter === 'all' ? requests : requests.filter((r) => r.priority === priorityFilter);

  const openMatches = async (req: ShelterRequest) => {
    setMatchReq(req);
    setLoadingMatches(true);
    setMatches([]);
    try {
      const res = await apiRequest<{ matches: SmartMatchCandidate[] }>(`/api/requests/${req.id}/matches`);
      setMatches(res.matches);
    } catch (err) {
      notify('error', 'Matching failed', err instanceof Error ? err.message : 'Unable to score inventory.');
    } finally {
      setLoadingMatches(false);
    }
  };

  const handleAllocate = async (candidate: SmartMatchCandidate) => {
    if (!matchReq) return;
    setAllocatingId(candidate.donationId);
    try {
      const idempotencyKey = `match-${matchReq.id}-${candidate.donationId}-${Date.now()}`;
      const res = await apiRequest<{ delivery: { id: string } }>('/api/reservations', {
        method: 'POST',
        idempotencyKey,
        body: {
          donationId: candidate.donationId,
          requestId: matchReq.id,
          quantity: candidate.suggestedQuantity,
          shelterName: matchReq.shelterName,
          district: matchReq.district,
          idempotencyKey,
          assignVolunteer: false,
        },
      });
      notify(
        'success',
        `Matched ${candidate.suggestedQuantity} ${candidate.itemType}`,
        `Delivery run ${res.delivery.id} staged for volunteer claim.`
      );
      setMatchReq(null);
      bumpDataVersion();
    } catch (err) {
      notify(
        'error',
        'Allocation conflict',
        err instanceof ApiError ? err.message : 'Unable to allocate stock.'
      );
    } finally {
      setAllocatingId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const qty = Number(requiredQuantity);
    if (!shelterName.trim() || shelterName.trim().length < 3) {
      setFormError('Enter the shelter name.');
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setFormError('Required quantity must be a positive whole number.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/requests', {
        method: 'POST',
        body: {
          shelterName: shelterName.trim(),
          district,
          itemType,
          requiredQuantity: qty,
          priority,
          neededBy: neededBy.trim() || 'Within 48 hours',
          notes: notes.trim(),
        },
      });
      notify('success', 'Shelter request created', `${qty} ${itemType} logged for ${shelterName.trim()}.`);
      setCreateOpen(false);
      setShelterName('');
      setNotes('');
      bumpDataVersion();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/requests/${cancelTarget.id}`, {
        method: 'PATCH',
        body: { status: 'Cancelled' },
      });
      notify('info', `Cancelled ${cancelTarget.id}`, 'Shelter request marked cancelled.');
      setCancelTarget(null);
      bumpDataVersion();
    } catch (err) {
      notify(
        'error',
        'Cannot cancel request',
        err instanceof ApiError ? err.message : 'Active reservations exist.'
      );
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Shelter Requests</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Monitor demand across partner shelters and run deterministic smart supply matching.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New request
          </button>
        )}
      </div>

      {/* Priority filter segmented control */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center p-0.5 bg-[#EDF1F7] rounded-md border border-[#E5E9EF]">
          {['all', 'Critical', 'High', 'Standard'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorityFilter(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                priorityFilter === p
                  ? 'bg-white text-[#172B4D] shadow-xs'
                  : 'text-[#475569] hover:text-[#172B4D]'
              }`}
            >
              {p === 'all' ? 'All priorities' : p}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                <th className="px-4 py-2.5">Shelter</th>
                <th className="px-4 py-2.5">Requested supplies</th>
                <th className="px-4 py-2.5 text-right">Required</th>
                <th className="px-4 py-2.5 text-right">Fulfilled</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Request date</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-xs">
              {loading ? (
                <SkeletonRows rows={5} cols={8} />
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      title="No requests in this view"
                      description="All requests for this priority level have been resolved or cleared."
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((req) => {
                  const remaining = Math.max(
                    0,
                    req.requiredQuantity - req.fulfilledQuantity - req.reservedQuantity
                  );
                  const eligibleCancel =
                    canManage &&
                    req.status !== 'Cancelled' &&
                    req.status !== 'Fulfilled' &&
                    req.fulfilledQuantity === 0 &&
                    req.reservedQuantity === 0;
                  return (
                    <tr key={req.id} className="hover:bg-[#F7F8FA] transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#172B4D]">{req.shelterName}</div>
                        <div className="text-[11px] text-[#64748B]">
                          <span className="font-mono">{req.id}</span> · {req.district} · Due {req.neededBy}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#172B4D] whitespace-nowrap">{req.itemType}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172B4D]">
                        {req.requiredQuantity}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {req.fulfilledQuantity}
                        {req.reservedQuantity > 0 && (
                          <span className="ml-1 text-[11px] text-[#8F5E17]">
                            (+{req.reservedQuantity})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText value={req.priority} />
                      </td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap tabular-nums">
                        {formatDate(req.requestedDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText value={req.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && req.status !== 'Cancelled' && remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => openMatches(req)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded transition-colors cursor-pointer"
                            >
                              <GitCompare className="w-3 h-3" />
                              Match
                            </button>
                          )}
                          {eligibleCancel && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(req)}
                              aria-label={`Cancel ${req.id}`}
                              className="p-1.5 rounded text-[#64748B] hover:text-[#C45151] hover:bg-[#FBEEEE] transition-colors cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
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

      {/* Create Request Drawer */}
      <SlideDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create shelter request"
        subtitle="Prioritized supply requests appear immediately in the dashboard and smart matcher."
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="request-form"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Creating…' : 'Submit request'}
            </button>
          </>
        }
      >
        <form id="request-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Shelter name</label>
            <input
              type="text"
              value={shelterName}
              onChange={(e) => setShelterName(e.target.value)}
              placeholder="e.g., Northside Winter Refuge"
              className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172B4D] mb-1.5">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value as District)}
                className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md"
              >
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Item type</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value as ItemType)}
                className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md"
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Required qty</label>
              <input
                type="number"
                min={1}
                value={requiredQuantity}
                onChange={(e) => setRequiredQuantity(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-[#E5E9EF] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as RequestPriority)}
                className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Standard">Standard</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Needed by</label>
            <input
              type="text"
              value={neededBy}
              onChange={(e) => setNeededBy(e.target.value)}
              className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Operational notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E9EF] rounded-md"
            />
          </div>
          {formError && (
            <p className="text-xs text-[#C45151] bg-[#FBEEEE] border border-[#C45151]/25 rounded-md px-3 py-2">
              {formError}
            </p>
          )}
        </form>
      </SlideDrawer>

      {/* Smart Matching Drawer */}
      <SlideDrawer
        open={Boolean(matchReq)}
        onClose={() => setMatchReq(null)}
        title={matchReq ? `Smart supply match · ${matchReq.id}` : ''}
        subtitle={
          matchReq
            ? `${matchReq.shelterName} needs ${
                matchReq.requiredQuantity - matchReq.fulfilledQuantity - matchReq.reservedQuantity
              } more ${matchReq.itemType}`
            : ''
        }
      >
        {loadingMatches ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-md bg-[#F2F4F7] animate-pulse" />
            ))}
          </div>
        ) : matches.length === 0 ? (
          <EmptyState
            title="No matching stock available"
            description="No available lots currently hold this item category across the network."
          />
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#475569] leading-relaxed">
              Ranked deterministically by district proximity, remaining coverage ratio, intake
              readiness, and shelter priority. Reserving executes an atomic conditional transaction.
            </p>
            {matches.map((m) => (
              <div
                key={m.donationId}
                className="border border-[#E5E9EF] rounded-md p-4 bg-white space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#172B4D]">
                      <span className="font-mono">{m.donationId}</span> · {m.centreName}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      {m.distanceLabel} · {m.availableQuantity} available · {m.donationStatus}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold font-mono tabular-nums text-[#172B4D]">
                      {m.score} / 100
                    </div>
                    <div className="text-[10px] text-[#64748B]">fit score</div>
                  </div>
                </div>
                <div className="text-[11px] text-[#475569]">{m.reasons.join(' · ')}</div>
                <div className="pt-1 flex items-center justify-between gap-3">
                  <span className="text-xs font-mono tabular-nums text-[#172B4D]">
                    Suggest: {m.suggestedQuantity} units
                  </span>
                  <button
                    type="button"
                    disabled={allocatingId !== null}
                    onClick={() => handleAllocate(m)}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {allocatingId === m.donationId ? 'Reserving…' : 'Reserve & stage run'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SlideDrawer>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelRequest}
        loading={cancelling}
        tone="danger"
        title={`Cancel ${cancelTarget?.id ?? 'request'}?`}
        description="This shelter request has no fulfilled or reserved inventory and can be safely cancelled."
        confirmLabel="Cancel request"
      />
    </div>
  );
}
