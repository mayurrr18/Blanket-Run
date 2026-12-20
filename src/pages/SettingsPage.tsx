import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { ROLE_LABELS } from '../lib/format';
import type { PublicUser, UserRole } from '../types';
import { Avatar, ConfirmDialog } from '../components/ui/Primitives';

const PERMISSION_MATRIX: Array<{
  capability: string;
  donor: boolean;
  centre: boolean;
  volunteer: boolean;
  admin: boolean;
}> = [
  { capability: 'Register & edit own donations', donor: true, centre: true, volunteer: false, admin: true },
  { capability: 'Mark inventory batches prepared', donor: false, centre: true, volunteer: false, admin: true },
  { capability: 'Create & cancel shelter requests', donor: false, centre: true, volunteer: false, admin: true },
  { capability: 'Run smart supply matching & reserve', donor: false, centre: true, volunteer: false, admin: true },
  { capability: 'Claim available delivery tasks', donor: false, centre: false, volunteer: true, admin: true },
  { capability: 'Advance delivery status timeline', donor: false, centre: true, volunteer: true, admin: true },
  { capability: 'Manage user directory & demo reset', donor: false, centre: false, volunteer: false, admin: true },
];

export function SettingsPage() {
  const { user, switchRole, notify, bumpDataVersion, dataVersion } = useAuth();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const canViewDirectory = user?.role === 'admin' || user?.role === 'centre';

  useEffect(() => {
    if (!canViewDirectory) {
      setUsers([]);
      return;
    }
    apiRequest<{ users: PublicUser[] }>('/api/users')
      .then((res) => setUsers(res.users))
      .catch(() => undefined);
  }, [canViewDirectory, dataVersion]);

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await apiRequest('/api/admin/reset-demo', { method: 'POST' });
      notify('success', 'Demo data restored', 'All inventory lots, requests, and deliveries reset to seed state.');
      setResetOpen(false);
      bumpDataVersion();
    } catch (err) {
      notify('error', 'Reset failed', err instanceof Error ? err.message : 'Unable to reset demo state.');
      setResetOpen(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Settings</h2>
        <p className="mt-1 text-sm text-[#475569]">
          Account profile, server-enforced role permissions, and AWS deployment architecture.
        </p>
      </div>

      {/* Active Profile & Quick Role Switch */}
      {user && (
        <section className="bg-white border border-[#E5E9EF] rounded-md p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar name={user.name} initials={user.initials} src={user.avatarUrl} size="md" />
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">{user.name}</h3>
              <p className="text-xs text-[#475569]">
                {ROLE_LABELS[user.role]} · {user.title} · {user.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['admin', 'centre', 'volunteer', 'donor'] as UserRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => switchRole(role)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  user.role === role
                    ? 'bg-[#172B4D] text-white border-[#172B4D]'
                    : 'bg-white text-[#475569] border-[#E5E9EF] hover:border-[#172B4D]'
                }`}
              >
                {ROLE_LABELS[role]}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Role-Based Access Matrix */}
      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E9EF]">
          <h3 className="text-sm font-semibold text-[#172B4D]">Backend RBAC permissions matrix</h3>
          <p className="text-xs text-[#64748B]">
            Permissions are enforced strictly on server API routes using signed Bearer tokens — never solely in the UI.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E5E9EF] text-[11px] font-medium text-[#475569]">
                <th className="px-5 py-2.5">Capability</th>
                <th className="px-4 py-2.5 text-center">Donor</th>
                <th className="px-4 py-2.5 text-center">Collection Centre</th>
                <th className="px-4 py-2.5 text-center">Volunteer</th>
                <th className="px-5 py-2.5 text-center">Administrator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF]">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="px-5 py-2.5 text-[#172B4D]">{row.capability}</td>
                  {(['donor', 'centre', 'volunteer', 'admin'] as const).map((r) => (
                    <td
                      key={r}
                      className={`px-4 py-2.5 text-center font-mono ${
                        row[r] ? 'text-[#23845B] font-medium' : 'text-[#CBD5E1]'
                      }`}
                    >
                      {row[r] ? 'Allowed' : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* AWS Serverless Package Summary */}
      <section className="bg-white border border-[#E5E9EF] rounded-md p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">AWS serverless architecture package</h3>
            <p className="text-xs text-[#64748B]">
              Deployable Python 3.12 backend included in <span className="font-mono">/aws-backend</span> (not yet deployed to a live AWS account)
            </p>
          </div>
          <span className="text-xs font-mono text-[#475569]">Live preview: Express atomic engine</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { title: 'Frontend Hosting', tech: 'AWS Amplify', detail: 'amplify.yml builds dist/ from Vite SPA.' },
            { title: 'API Layer', tech: 'Amazon API Gateway', detail: 'HTTP API routing REST endpoints with JWT auth.' },
            { title: 'Compute', tech: 'AWS Lambda · Python 3.12', detail: 'Handlers for reservation, matching, and dispatch.' },
            { title: 'Database', tech: 'Amazon DynamoDB', detail: 'TransactWriteItems conditional stock expressions.' },
          ].map((item) => (
            <div key={item.title} className="p-3.5 bg-[#F7F8FA] border border-[#E5E9EF] rounded-md">
              <div className="text-[11px] text-[#64748B]">{item.title}</div>
              <div className="mt-1 font-semibold text-[#172B4D]">{item.tech}</div>
              <p className="mt-1 text-[11px] text-[#475569] leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>

        <div className="p-3.5 bg-[#172B4D] text-white/90 rounded-md font-mono text-[11px] overflow-x-auto leading-relaxed">
          <div># Deploy AWS stack &amp; run Python concurrency tests</div>
          <div>cd aws-backend &amp;&amp; sam build &amp;&amp; sam deploy --guided</div>
          <div>pytest tests/test_concurrency.py -v</div>
        </div>
      </section>

      {/* Network Users Directory (Admin & Centre only) */}
      {canViewDirectory && users.length > 0 && (
        <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E9EF]">
            <h3 className="text-sm font-semibold text-[#172B4D]">Network accounts</h3>
            <p className="text-xs text-[#64748B]">Seeded sample operators and volunteers</p>
          </div>
          <div className="divide-y divide-[#E5E9EF]">
            {users.map((u) => (
              <div key={u.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={u.name} initials={u.initials} src={u.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#172B4D] truncate">{u.name}</div>
                    <div className="text-[11px] text-[#64748B] truncate">{u.email}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-medium text-[#172B4D]">{ROLE_LABELS[u.role]}</div>
                  <div className="text-[11px] text-[#64748B]">{u.district}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Admin demo reset */}
      {user?.role === 'admin' && (
        <section className="bg-white border border-[#E5E9EF] rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">Reset demonstration dataset</h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Restore all sample donations, shelter requests, deliveries, and concurrency logs to their initial state.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-[#C45151] bg-white border border-[#C45151]/30 hover:bg-[#FBEEEE] rounded-md cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset sample data
          </button>
        </section>
      )}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetDemo}
        loading={resetting}
        tone="danger"
        title="Reset all sample data?"
        description="This restores the northern metro inventory lots, shelter requests, and deliveries back to their original demonstration baseline."
        confirmLabel="Reset dataset"
      />
    </div>
  );
}
