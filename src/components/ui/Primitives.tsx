import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { statusColorClass } from '../../lib/format';
import type {
  DeliveryStatus,
  DonationStatus,
  RequestPriority,
  RequestStatus,
} from '../../types';
import type { ToastMessage } from '../../context/AuthContext';

/**
 * Minimal geometric folded-blanket emblem — deep navy structure with a muted amber fold seam.
 */
export function BrandMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="6" fill="#172B4D" />
      <path d="M6 10.5C6 9.67 6.67 9 7.5 9H20.5C21.33 9 22 9.67 22 10.5V13H6V10.5Z" fill="#FFFFFF" />
      <path d="M6 15H22V17.5C22 18.33 21.33 19 20.5 19H7.5C6.67 19 6 18.33 6 17.5V15Z" fill="#FFFFFF" fillOpacity="0.82" />
      <rect x="6" y="13" width="16" height="2" fill="#D99A45" />
    </svg>
  );
}

export function Avatar({
  name,
  initials,
  src,
  size = 'sm',
}: {
  name: string;
  initials: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const dim =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'md'
        ? 'w-9 h-9 text-xs'
        : 'w-8 h-8 text-[11px]';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} rounded-full object-cover object-top shrink-0 border border-[#E5E9EF] bg-[#EDF1F7]`}
      />
    );
  }

  return (
    <span
      className={`${dim} rounded-full inline-flex items-center justify-center font-semibold shrink-0 bg-[#EDF1F7] text-[#172B4D] border border-[#E5E9EF]`}
      aria-label={name}
    >
      {initials}
    </span>
  );
}

/**
 * Unboxed typographic status indicator (no pill enclosures, clear semantic text).
 */
export function StatusText({
  value,
  className = '',
}: {
  value: DonationStatus | RequestStatus | DeliveryStatus | RequestPriority;
  className?: string;
}) {
  const color = statusColorClass(value);
  return <span className={`font-medium text-xs whitespace-nowrap ${color} ${className}`}>{value}</span>;
}

export function SkeletonRows({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-[#E5E9EF]">
          {Array.from({ length: cols }).map((_, cIdx) => (
            <td key={cIdx} className="px-4 py-3.5">
              <div
                className="h-3.5 rounded bg-[#EDF1F7] animate-pulse"
                style={{ width: cIdx === 0 ? '68%' : cIdx === cols - 1 ? '48%' : '76%' }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <h3 className="text-sm font-semibold text-[#172B4D]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#475569] max-w-sm">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172B4D]/40"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function SlideDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="fixed inset-0 bg-[#172B4D]/25 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 flex flex-col w-full max-w-lg bg-white h-full border-l border-[#E5E9EF] shadow-xl">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E5E9EF]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#172B4D] truncate">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#475569]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="p-1.5 rounded-md text-[#475569] hover:text-[#172B4D] hover:bg-[#F2F4F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-[#E5E9EF] bg-[#F7F8FA] flex items-center justify-end gap-2.5">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'primary',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="fixed inset-0 bg-[#172B4D]/30 backdrop-blur-[1px]"
        onClick={() => !loading && onClose()}
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-xl p-6">
        <h3 className="text-base font-semibold text-[#172B4D]">{title}</h3>
        <p className="mt-2 text-sm text-[#475569] leading-relaxed">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:bg-[#F7F8FA] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-medium text-white rounded-md transition-colors disabled:opacity-60 cursor-pointer ${
              tone === 'danger'
                ? 'bg-[#C45151] hover:bg-[#ad4343]'
                : 'bg-[#172B4D] hover:bg-[#10203A]'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'error'
              ? AlertCircle
              : Info;
        const iconColor =
          toast.tone === 'success'
            ? 'text-[#23845B]'
            : toast.tone === 'error'
              ? 'text-[#C45151]'
              : 'text-[#172B4D]';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 bg-white border border-[#E5E9EF] shadow-lg rounded-md px-4 py-3 text-left"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#172B4D]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[#475569] leading-snug">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#475569] hover:text-[#172B4D] p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
