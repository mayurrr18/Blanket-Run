import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import { formatDate, formatDateTime } from '../lib/format';
import type { CollectionCentre, Donation, DonationStatus, ItemType } from '../types';
import { EmptyState, SkeletonRows, SlideDrawer, StatusText } from '../components/ui/Primitives';

const ITEM_TYPES: ItemType[] = [
  'Blankets',
  'Winter Coats',
  'Thermal Kits',
  'Sleeping Bags',
  'Socks & Gloves',
];

export function DonationsPage() {
  const { user, notify, bumpDataVersion, dataVersion } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [centres, setCentres] = useState<CollectionCentre[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [itemFilter, setItemFilter] = useState<string>('all');
  const [availFilter, setAvailFilter] = useState<'all' | 'available' | 'allocated' | 'depleted'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Donation | null>(null);
  const [viewing, setViewing] = useState<Donation | null>(null);

  // Form state
  const [itemType, setItemType] = useState<ItemType>('Blankets');
  const [description, setDescription] = useState('');
  const [centreId, setCentreId] = useState('CTR-ROH');
  const [totalQuantity, setTotalQuantity] = useState('20');
  const [donorName, setDonorName] = useState('');
  const [statusVal, setStatusVal] = useState<DonationStatus>('Prepared');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canCreate = user?.role === 'donor' || user?.role === 'centre' || user?.role === 'admin';

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dRes, cRes] = await Promise.all([
        apiRequest<{ donations: Donation[] }>('/api/donations'),
        apiRequest<{ centres: CollectionCentre[] }>('/api/centres'),
      ]);
      setDonations(dRes.donations);
      setCentres(cRes.centres);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load donations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [dataVersion]);

  const centreName = (id: string) => centres.find((c) => c.id === id)?.name ?? id;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donations.filter((d) => {
      if (itemFilter !== 'all' && d.itemType !== itemFilter) return false;
      if (availFilter === 'available' && d.availableQuantity <= 0) return false;
      if (availFilter === 'allocated' && d.reservedQuantity <= 0) return false;
      if (availFilter === 'depleted' && d.availableQuantity > 0) return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.itemType.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.donorName.toLowerCase().includes(q) ||
        centreName(d.centreId).toLowerCase().includes(q)
      );
    });
  }, [donations, search, itemFilter, availFilter, centres]);

  const openCreate = () => {
    setEditing(null);
    setItemType('Blankets');
    setDescription('');
    setCentreId(user?.centreId || centres[0]?.id || 'CTR-ROH');
    setTotalQuantity('25');
    setDonorName(user?.role === 'donor' ? user.name : '');
    setStatusVal(user?.role === 'donor' ? 'Incoming' : 'Prepared');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (d: Donation) => {
    setEditing(d);
    setItemType(d.itemType);
    setDescription(d.description);
    setCentreId(d.centreId);
    setTotalQuantity(String(d.totalQuantity));
    setDonorName(d.donorName);
    setStatusVal(d.status);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const qty = Number(totalQuantity);
    if (!description.trim() || description.trim().length < 3) {
      setFormError('Enter a brief description (at least 3 characters).');
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0 || qty > 5000) {
      setFormError('Quantity must be a whole number between 1 and 5,000.');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await apiRequest(`/api/donations/${editing.id}`, {
          method: 'PATCH',
          body: {
            description: description.trim(),
            centreId,
            totalQuantity: qty,
            ...(user?.role === 'admin' || user?.role === 'centre' ? { status: statusVal } : {}),
          },
        });
        notify('success', `Updated ${editing.id}`, 'Inventory ledger updated atomically.');
      } else {
        const res = await apiRequest<{ donation: Donation }>('/api/donations', {
          method: 'POST',
          body: {
            itemType,
            description: description.trim(),
            centreId,
            totalQuantity: qty,
            donorName: donorName.trim() || undefined,
          },
        });
        notify('success', `Registered ${res.donation.id}`, `${qty} ${itemType} added to ${centreName(centreId)}.`);
      }
      setFormOpen(false);
      bumpDataVersion();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save donation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Donations</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Track incoming pledges, verified hub stock, and full lot audit history.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add donation
          </button>
        )}
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-[#E5E9EF] rounded-md p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, item, donor, or hub…"
            className="w-full h-9 pl-9 pr-3 text-xs text-[#172B4D] bg-[#F7F8FA] border border-[#E5E9EF] rounded-md focus:outline-none focus:bg-white focus:border-[#172B4D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by item type"
            value={itemFilter}
            onChange={(e) => setItemFilter(e.target.value)}
            className="h-9 px-3 text-xs text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D] cursor-pointer"
          >
            <option value="all">All item types</option>
            {ITEM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="flex items-center p-0.5 bg-[#F2F4F7] rounded-md border border-[#E5E9EF]">
            {(
              [
                ['all', 'All'],
                ['available', 'In stock'],
                ['allocated', 'Reserved'],
                ['depleted', 'Depleted'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAvailFilter(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  availFilter === key
                    ? 'bg-white text-[#172B4D] shadow-xs'
                    : 'text-[#475569] hover:text-[#172B4D]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Data table */}
      <div className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        {error ? (
          <div className="p-8 text-center">
            <p className="text-xs text-[#C45151]">{error}</p>
            <button
              type="button"
              onClick={load}
              className="mt-3 px-3 py-1.5 text-xs font-medium text-white bg-[#172B4D] rounded-md cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                  <th className="px-4 py-2.5">Donation ID</th>
                  <th className="px-4 py-2.5">Item</th>
                  <th className="px-4 py-2.5">Collection centre</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Available</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Date</th>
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
                        title="No donations match your filters"
                        description="Adjust search terms or register a new winter donation lot."
                        actionLabel={canCreate ? 'Add donation' : undefined}
                        onAction={canCreate ? openCreate : undefined}
                      />
                    </td>
                  </tr>
                ) : (
                  filtered.map((d) => {
                    const canEdit =
                      user?.role === 'admin' ||
                      user?.role === 'centre' ||
                      (user?.role === 'donor' && d.donorId === user.id);
                    return (
                      <tr key={d.id} className="hover:bg-[#F7F8FA] transition-colors">
                        <td className="px-4 py-3 font-mono text-[#172B4D] whitespace-nowrap">
                          {d.id}
                          <span className="ml-1.5 text-[10px] text-[#94A3B8]">v{d.version}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#172B4D]">{d.itemType}</div>
                          <div className="text-[11px] text-[#64748B] truncate max-w-[260px]">
                            {d.donorName} · {d.description}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#475569] whitespace-nowrap">
                          {centreName(d.centreId)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                          {d.totalQuantity}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-[#172B4D]">
                          {d.availableQuantity}
                        </td>
                        <td className="px-4 py-3">
                          <StatusText value={d.status} />
                        </td>
                        <td className="px-4 py-3 text-[#64748B] whitespace-nowrap tabular-nums">
                          {formatDate(d.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setViewing(d)}
                              aria-label={`View ${d.id}`}
                              className="p-1.5 rounded text-[#475569] hover:text-[#172B4D] hover:bg-[#EDF1F7] transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEdit(d)}
                                aria-label={`Edit ${d.id}`}
                                className="p-1.5 rounded text-[#475569] hover:text-[#172B4D] hover:bg-[#EDF1F7] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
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
        )}
      </div>

      {/* Create / Edit Drawer */}
      <SlideDrawer
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.id}` : 'Register new donation'}
        subtitle={
          editing
            ? `Version v${editing.version} · ${editing.reservedQuantity + editing.deliveredQuantity} units already committed`
            : 'All inventory lots receive an optimistic version key for atomic reservation.'
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md hover:bg-[#F2F4F7] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="donation-form"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving…' : editing ? 'Save changes' : 'Create donation'}
            </button>
          </>
        }
      >
        <form id="donation-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-[#172B4D] mb-1.5">Item category</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value as ItemType)}
                className="w-full h-9 px-3 text-sm bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Collection centre
            </label>
            <select
              value={centreId}
              onChange={(e) => setCentreId(e.target.value)}
              className="w-full h-9 px-3 text-sm bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            >
              {centres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.district})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
                Total quantity
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={totalQuantity}
                onChange={(e) => setTotalQuantity(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
              />
            </div>

            {!editing && (
              <div>
                <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
                  Donor name
                </label>
                <input
                  type="text"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder={user?.name || 'Optional'}
                  className="w-full h-9 px-3 text-sm bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
                />
              </div>
            )}

            {editing && (user?.role === 'admin' || user?.role === 'centre') && (
              <div>
                <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
                  Intake status
                </label>
                <select
                  value={statusVal}
                  onChange={(e) => setStatusVal(e.target.value as DonationStatus)}
                  className="w-full h-9 px-3 text-sm bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
                >
                  <option value="Incoming">Incoming</option>
                  <option value="Prepared">Prepared</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Item description &amp; packaging notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Heavyweight wool blankets in moisture-sealed totes of 10"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-[#C45151] bg-[#FBEEEE] border border-[#C45151]/25 rounded-md px-3 py-2">
              {formError}
            </p>
          )}
        </form>
      </SlideDrawer>

      {/* Details & History Drawer */}
      <SlideDrawer
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `${viewing.id} · ${viewing.itemType}` : ''}
        subtitle={viewing ? `${centreName(viewing.centreId)} · Version v${viewing.version}` : ''}
      >
        {viewing && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-3 pb-5 border-b border-[#E5E9EF]">
              <div>
                <div className="text-[11px] text-[#64748B]">Available</div>
                <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#172B4D]">
                  {viewing.availableQuantity}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Reserved</div>
                <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#8F5E17]">
                  {viewing.reservedQuantity}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Delivered</div>
                <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#23845B]">
                  {viewing.deliveredQuantity}
                </div>
              </div>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-[#64748B]">Donor</dt>
                <dd className="font-medium text-[#172B4D]">{viewing.donorName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#64748B]">Status</dt>
                <dd><StatusText value={viewing.status} /></dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#64748B]">Registered</dt>
                <dd className="text-[#172B4D] tabular-nums">{formatDateTime(viewing.createdAt)}</dd>
              </div>
              <div className="pt-2">
                <dt className="text-[#64748B] mb-1">Description</dt>
                <dd className="text-[#172B4D] leading-relaxed">{viewing.description}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-[#E5E9EF]">
              <h4 className="text-xs font-semibold text-[#172B4D] mb-3">Lot history</h4>
              <ol className="space-y-3">
                {[...viewing.history].reverse().map((h) => (
                  <li key={h.id} className="border-b border-[#E5E9EF] last:border-b-0 pb-3 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-[#172B4D]">{h.action}</span>
                      <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                        {formatDateTime(h.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">{h.note}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {h.actor} ({h.role})
                      {typeof h.deltaAvailable === 'number' && (
                        <span className="ml-2 font-mono tabular-nums">
                          {h.deltaAvailable > 0 ? `+${h.deltaAvailable}` : h.deltaAvailable} avail
                        </span>
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
