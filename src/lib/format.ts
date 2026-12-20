import type {
  DeliveryStatus,
  DonationStatus,
  RequestPriority,
  RequestStatus,
  UserRole,
} from '../types';

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffMin = Math.max(0, Math.floor((now - then) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 14) return `${diffDays}d ago`;
  return formatDate(iso);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  centre: 'Collection Centre',
  volunteer: 'Volunteer',
  donor: 'Donor',
};

export const ROLE_SUMMARIES: Record<UserRole, string> = {
  admin: 'Oversee network supply, approve requests, audit concurrency, and export reports.',
  centre: 'Inspect incoming lots, prepare inventory batches, and dispatch shelter supplies.',
  volunteer: 'Browse staged runs, claim tasks atomically, and update delivery progress.',
  donor: 'Register winter donations, track delivery impact, and review contribution history.',
};

export const DELIVERY_PIPELINE: DeliveryStatus[] = [
  'Available',
  'Reserved',
  'Picked Up',
  'In Transit',
  'Delivered',
];

export function statusColorClass(
  status: DonationStatus | RequestStatus | DeliveryStatus | RequestPriority
): string {
  switch (status) {
    case 'Delivered':
    case 'Fulfilled':
    case 'Prepared':
      return 'text-[#23845B]';
    case 'Critical':
    case 'Cancelled':
      return 'text-[#C45151]';
    case 'High':
    case 'In Transit':
    case 'Partially Fulfilled':
    case 'Partially Allocated':
    case 'Incoming':
      return 'text-[#8F5E17]';
    case 'Reserved':
    case 'Picked Up':
    case 'Matched':
      return 'text-[#172B4D]';
    case 'Depleted':
    case 'Standard':
    case 'Available':
    case 'Open':
    default:
      return 'text-[#475569]';
  }
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (value: string | number) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
