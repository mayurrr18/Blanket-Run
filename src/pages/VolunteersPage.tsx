import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { CollectionCentre, Delivery } from '../types';
import { ConfirmDialog, EmptyState, StatusText } from '../components/ui/Primitives';

export function VolunteersPage() {
  const { user, notify, bumpDataVersion, dataVersion } = useAuth();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [centres, setCentres] = useState<CollectionCentre[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'available' | 'assigned' | 'completed'>('available');

  const [claimTarget, setClaimTarget] = useState<Delivery | null>(null);
  const [claiming, setClaiming] = useState(false);

  const canClaim = user?.role === 'volunteer' || user?.role === 'admin';

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<{ deliveries: Delivery[] }>('/api/deliveries'),
      apiRequest<{ centres: CollectionCentre[] }>('/api/centres'),
    ])
      .then(([delRes, cRes]) => {
        setDeliveries(delRes.deliveries);
        setCentres(cRes.centres);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [dataVersion]);

  const centreName = (id: string) => centres.find((c) => c.id === id)?.name ?? id;

  const available = deliveries.filter((d) => d.status === 'Available');
  const assigned = deliveries.filter(
    (d) =>
      (d.status === 'Reserved' || d.status === 'Picked Up' || d.status === 'In Transit') &&
      (user?.role === 'volunteer' ? d.volunteerId === user.id : true)
  );
  const completed = deliveries.filter(
    (d) => d.status === 'Delivered' && (user?.role === 'volunteer' ? d.volunteerId === user.id : true)
  );

  const list = tab === 'available' ? available : tab === 'assigned' ? assigned : completed;

  const handleConfirmClaim = async () => {
    if (!claimTarget) return;
    setClaiming(true);
    try {
      await apiRequest(`/api/deliveries/${claimTarget.id}/claim`, {
        method: 'POST',
        body: { expectedVersion: claimTarget.version },
      });
      notify(
        'success',
        `Claimed ${claimTarget.id}`,
        `Assigned exclusively to ${user?.name}. Proceed to ${centreName(claimTarget.centreId)}.`
      );
      setClaimTarget(null);
      setTab('assigned');
      bumpDataVersion();
    } catch (err) {
      notify(
        'error',
        'Claim conflict (HTTP 409)',
        err instanceof ApiError ? err.message : 'Another volunteer claimed this task first.'
      );
      setClaimTarget(null);
      bumpDataVersion();
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Volunteers</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Claim staged winter delivery runs exclusively. Conditional locks prevent double assignment.
          </p>
        </div>

        <div className="inline-flex items-center p-0.5 bg-[#EDF1F7] border border-[#E5E9EF] rounded-md shrink-0">
          <button
            type="button"
            onClick={() => setTab('available')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'available' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#475569]'
            }`}
          >
            Available ({available.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('assigned')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'assigned' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#475569]'
            }`}
          >
            Assigned ({assigned.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('completed')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'completed' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#475569]'
            }`}
          >
            Completed ({completed.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-white border border-[#E5E9EF] rounded-md animate-pulse" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="bg-white border border-[#E5E9EF] rounded-md">
          <EmptyState
            title={
              tab === 'available'
                ? 'All delivery runs are currently claimed'
                : tab === 'assigned'
                  ? 'No active delivery assignments'
                  : 'No completed deliveries yet'
            }
            description={
              tab === 'available'
                ? 'New runs appear automatically as soon as collection centres stage matched shelter requests.'
                : 'Claim an available delivery task to start tracking pickup and drop-off.'
            }
            actionLabel={tab !== 'available' ? 'Browse available runs' : undefined}
            onAction={tab !== 'available' ? () => setTab('available') : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((task) => (
            <article
              key={task.id}
              className="flex flex-col justify-between bg-white border border-[#E5E9EF] rounded-md p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#64748B]">{task.id}</span>
                  <StatusText value={task.status} />
                </div>

                <h3 className="mt-3 text-sm font-semibold text-[#172B4D]">
                  {task.itemType}
                  <span className="ml-2 font-mono font-normal text-[#475569] tabular-nums">
                    {task.quantity} units
                  </span>
                </h3>

                <div className="mt-3 space-y-1.5 text-xs text-[#475569]">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span className="truncate">
                      <span className="text-[#64748B]">From:</span> {centreName(task.centreId)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span className="truncate">
                      <span className="text-[#64748B]">To:</span> {task.shelterName} ({task.district})
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3.5 border-t border-[#E5E9EF] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#64748B] truncate">
                  {task.volunteerName ? `Assigned · ${task.volunteerName}` : `Updated ${formatRelativeTime(task.updatedAt)}`}
                </span>
                {tab === 'available' && canClaim && (
                  <button
                    type="button"
                    onClick={() => setClaimTarget(task)}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Claim run
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(claimTarget)}
        onClose={() => setClaimTarget(null)}
        onConfirm={handleConfirmClaim}
        loading={claiming}
        title={`Claim ${claimTarget?.id ?? 'delivery'}?`}
        description={
          claimTarget
            ? `You are reserving exclusive pickup of ${claimTarget.quantity} ${claimTarget.itemType} from ${centreName(claimTarget.centreId)} to ${claimTarget.shelterName}. If another volunteer claims first, this request fails safely with HTTP 409.`
            : ''
        }
        confirmLabel="Confirm claim"
      />
    </div>
  );
}
