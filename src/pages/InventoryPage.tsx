import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import type { CollectionCentre, District, Donation } from '../types';
import { SkeletonRows, SlideDrawer, StatusText } from '../components/ui/Primitives';

const DISTRICTS: District[] = ['Rohini', 'Yamuna Bazaar', 'Dwarka', 'Noida Sec 18', 'Connaught Place'];

export function InventoryPage() {
  const { user, notify, bumpDataVersion, dataVersion } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [centres, setCentres] = useState<CollectionCentre[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCentre, setActiveCentre] = useState<string>('all');

  const [reserveLot, setReserveLot] = useState<Donation | null>(null);
  const [reserveQty, setReserveQty] = useState('5');
  const [shelterName, setShelterName] = useState('Rohini Sector 3 Rain Basera');
  const [district, setDistrict] = useState<District>('Rohini');
  const [assignSelf, setAssignSelf] = useState(false);
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [reserving, setReserving] = useState(false);

  const canReserve = user?.role === 'admin' || user?.role === 'centre' || user?.role === 'volunteer';
  const canPrepare = user?.role === 'admin' || user?.role === 'centre';

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<{ donations: Donation[] }>('/api/donations'),
      apiRequest<{ centres: CollectionCentre[] }>('/api/centres'),
    ])
      .then(([dRes, cRes]) => {
        setDonations(dRes.donations);
        setCentres(cRes.centres);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [dataVersion]);

  const filteredLots =
    activeCentre === 'all' ? donations : donations.filter((d) => d.centreId === activeCentre);

  const handleMarkPrepared = async (d: Donation) => {
    try {
      await apiRequest(`/api/donations/${d.id}`, {
        method: 'PATCH',
        body: { status: 'Prepared' },
      });
      notify('success', `${d.id} marked Prepared`, 'Lot is staged for volunteer dispatch.');
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Update failed', err instanceof Error ? err.message : 'Unable to mark lot prepared.');
    }
  };

  const handleReserveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveLot) return;
    setReserveError(null);
    const qty = Number(reserveQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setReserveError('Enter a positive whole quantity.');
      return;
    }

    setReserving(true);
    try {
      const idempotencyKey = `web-res-${reserveLot.id}-${qty}-${Date.now()}`;
      const result = await apiRequest<{ delivery: { id: string } }>('/api/reservations', {
        method: 'POST',
        idempotencyKey,
        body: {
          donationId: reserveLot.id,
          quantity: qty,
          shelterName: shelterName.trim(),
          district,
          expectedVersion: reserveLot.version,
          idempotencyKey,
          assignVolunteer: assignSelf,
        },
      });
      notify(
        'success',
        `Reserved ${qty} units (${result.delivery.id})`,
        `Atomic version check succeeded on ${reserveLot.id}.`
      );
      setReserveLot(null);
      bumpDataVersion();
    } catch (err) {
      setReserveError(
        err instanceof ApiError
          ? err.code === 'ConditionalCheckFailedException'
            ? `Conflict prevented (HTTP 409): ${err.message}`
            : err.message
          : 'Could not reserve inventory.'
      );
    } finally {
      setReserving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Inventory</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Live hub capacity, preparation status, and optimistic version keys protecting every unit.
          </p>
        </div>
        <Link
          to="/concurrency"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          Test concurrent reservations
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Collection Centres Capacity Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {centres.map((centre) => {
          const lots = donations.filter((d) => d.centreId === centre.id);
          const avail = lots.reduce((s, d) => s + d.availableQuantity, 0);
          const reserved = lots.reduce((s, d) => s + d.reservedQuantity, 0);
          const utilPct = Math.min(100, Math.round(((avail + reserved) / centre.capacity) * 100));
          const isSelected = activeCentre === centre.id;

          return (
            <button
              key={centre.id}
              type="button"
              onClick={() => setActiveCentre(isSelected ? 'all' : centre.id)}
              className={`text-left bg-white border rounded-md p-4 transition-colors cursor-pointer ${
                isSelected ? 'border-[#172B4D] ring-1 ring-[#172B4D]' : 'border-[#E5E9EF] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#172B4D] truncate">{centre.name}</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">{centre.district}</div>
                </div>
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">{utilPct}%</span>
              </div>
              <div className="mt-3 h-1.5 w-full bg-[#EDF1F7] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${utilPct > 85 ? 'bg-[#D99A45]' : 'bg-[#172B4D]'}`}
                  style={{ width: `${utilPct}%` }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-[#475569] font-mono tabular-nums">
                <span>{avail} avail</span>
                <span>{reserved} rsv</span>
                <span>cap {centre.capacity}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Ledger table */}
      <div className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5E9EF]">
          <div className="text-xs font-semibold text-[#172B4D]">
            {activeCentre === 'all'
              ? 'All collection centre lots'
              : `Lots at ${centres.find((c) => c.id === activeCentre)?.name ?? activeCentre}`}
          </div>
          {activeCentre !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveCentre('all')}
              className="text-xs text-[#475569] hover:text-[#172B4D] hover:underline cursor-pointer"
            >
              Show all hubs
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E9EF] bg-[#F7F8FA] text-[11px] font-medium text-[#475569]">
                <th className="px-4 py-2.5">Lot</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5">Hub</th>
                <th className="px-4 py-2.5 text-right">Available</th>
                <th className="px-4 py-2.5 text-right">Reserved</th>
                <th className="px-4 py-2.5 text-right">Version</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-xs">
              {loading ? (
                <SkeletonRows rows={6} cols={8} />
              ) : (
                filteredLots.map((lot) => (
                  <tr key={lot.id} className="hover:bg-[#F7F8FA] transition-colors">
                    <td className="px-4 py-3 font-mono text-[#172B4D] whitespace-nowrap">{lot.id}</td>
                    <td className="px-4 py-3 font-medium text-[#172B4D] whitespace-nowrap">{lot.itemType}</td>
                    <td className="px-4 py-3 text-[#475569] whitespace-nowrap">
                      {centres.find((c) => c.id === lot.centreId)?.name ?? lot.centreId}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#172B4D]">
                      {lot.availableQuantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                      {lot.reservedQuantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                      v{lot.version}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText value={lot.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {canPrepare && lot.status === 'Incoming' && (
                          <button
                            type="button"
                            onClick={() => handleMarkPrepared(lot)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#23845B] border border-[#23845B]/30 hover:bg-[#EAF5F0] rounded transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Mark prepared
                          </button>
                        )}
                        {canReserve && lot.availableQuantity > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setReserveLot(lot);
                              setReserveQty(String(Math.min(5, lot.availableQuantity)));
                              setAssignSelf(user?.role === 'volunteer');
                              setReserveError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded transition-colors cursor-pointer"
                          >
                            <Lock className="w-3 h-3" />
                            Reserve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Atomic Reserve Drawer */}
      <SlideDrawer
        open={Boolean(reserveLot)}
        onClose={() => setReserveLot(null)}
        title={reserveLot ? `Reserve stock from ${reserveLot.id}` : ''}
        subtitle={
          reserveLot
            ? `${reserveLot.itemType} · ${reserveLot.availableQuantity} available · Optimistic lock v${reserveLot.version}`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setReserveLot(null)}
              className="px-4 py-2 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="reserve-form"
              disabled={reserving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md disabled:opacity-60 cursor-pointer"
            >
              {reserving ? 'Committing lock…' : 'Confirm reservation'}
            </button>
          </>
        }
      >
        <form id="reserve-form" onSubmit={handleReserveSubmit} className="space-y-4">
          <div className="p-3 bg-[#F7F8FA] border border-[#E5E9EF] rounded-md text-xs text-[#475569] leading-relaxed">
            This request submits <span className="font-mono text-[#172B4D]">expectedVersion={reserveLot?.version}</span> and
            an idempotency key so concurrent reservations can never produce negative stock.
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Quantity to reserve
            </label>
            <input
              type="number"
              min={1}
              max={reserveLot ? reserveLot.availableQuantity + 10 : 100}
              value={reserveQty}
              onChange={(e) => setReserveQty(e.target.value)}
              className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            />
            <p className="mt-1 text-[11px] text-[#64748B]">
              Try entering more than {reserveLot?.availableQuantity} to verify server-side HTTP 409 rejection.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Destination shelter
            </label>
            <input
              type="text"
              value={shelterName}
              onChange={(e) => setShelterName(e.target.value)}
              className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">District</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value as District)}
              className="w-full h-9 px-3 text-sm border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            >
              {DISTRICTS.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#172B4D] cursor-pointer">
            <input
              type="checkbox"
              checked={assignSelf}
              onChange={(e) => setAssignSelf(e.target.checked)}
              className="rounded border-[#CBD5E1]"
            />
            Immediately assign this delivery run to me ({user?.name})
          </label>

          {reserveError && (
            <div role="alert" className="text-xs text-[#C45151] bg-[#FBEEEE] border border-[#C45151]/25 rounded-md px-3 py-2.5">
              {reserveError}
            </div>
          )}
        </form>
      </SlideDrawer>
    </div>
  );
}
