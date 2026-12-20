import React, { useMemo } from 'react';
import { CheckCircle2, Copy, Printer, X } from 'lucide-react';
import { formatDateTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { Delivery } from '../types';
import { BrandMark } from './ui/Primitives';

/**
 * Deterministic self-contained 21x21 QR-style verification matrix SVG
 * seeded strictly from the server-issued PoD payload and SHA-256 digest.
 */
function VerificationQrSvg({ payload, size = 112 }: { payload: string; size?: number }) {
  const cells = useMemo(() => {
    const N = 21;
    const grid: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = border || center;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    // Timing patterns
    for (let i = 8; i < N - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Deterministic pseudo-random bit stream from payload characters
    let seed = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      seed ^= payload.charCodeAt(i);
      seed = Math.imul(seed, 16777619) >>> 0;
    }

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= N - 8;
        const inBottomLeft = r >= N - 8 && c < 8;
        const onTiming = r === 6 || c === 6;
        if (inTopLeft || inTopRight || inBottomLeft || onTiming) continue;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        grid[r][c] = (seed >>> 24) % 2 === 0;
      }
    }

    const rects: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c]) rects.push({ x: c, y: r });
      }
    }
    return rects;
  }, [payload]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 21 21"
      shapeRendering="crispEdges"
      className="bg-white p-1.5 border border-[#E5E9EF] rounded"
      role="img"
      aria-label={`Verification QR code for ${payload}`}
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      {cells.map((pt, idx) => (
        <rect key={idx} x={pt.x} y={pt.y} width="1" height="1" fill="#172B4D" />
      ))}
    </svg>
  );
}

export function ReceiptModal({
  open,
  delivery,
  centreName,
  onClose,
}: {
  open: boolean;
  delivery: Delivery | null;
  centreName: string;
  onClose: () => void;
}) {
  const { notify } = useAuth();

  if (!open || !delivery || !delivery.proofOfDelivery) return null;
  const pod = delivery.proofOfDelivery;

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(pod.verificationHash);
      notify('info', 'Verification hash copied', 'SHA-256 digest copied to clipboard.');
    } catch {
      notify('error', 'Copy unavailable', 'Clipboard access was blocked by the browser.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 print:static print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`Proof of delivery receipt for ${delivery.id}`}
    >
      <div
        className="fixed inset-0 bg-[#172B4D]/35 backdrop-blur-[1px] print:hidden"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-2xl bg-white border border-[#E5E9EF] rounded-lg shadow-2xl overflow-hidden print:shadow-none print:border-0">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-[#E5E9EF] bg-[#F7F8FA] print:hidden">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#172B4D]">
            <CheckCircle2 className="w-4 h-4 text-[#23845B]" />
            Verified Proof-of-Delivery Receipt
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="p-1.5 rounded-md text-[#475569] hover:text-[#172B4D] hover:bg-[#EDF1F7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Body */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#E5E9EF]">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <BrandMark className="w-6 h-6" />
                <span className="text-base font-semibold tracking-tight text-[#172B4D]">
                  Blanket Run
                </span>
              </div>
              <p className="text-xs text-[#64748B]">
                Delhi NCR Winter Relief · Chain-of-Custody Confirmation
              </p>
              <div className="pt-1 font-mono text-sm font-semibold text-[#172B4D]">
                {delivery.id}
                <span className="mx-2 text-[#CBD5E1] font-normal">/</span>
                Lot {delivery.donationId}
              </div>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
              <VerificationQrSvg payload={pod.qrPayload} size={104} />
              <span className="font-mono text-[10px] text-[#64748B]">{pod.qrPayload}</span>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
            <div>
              <dt className="text-[#64748B]">Origin collection centre</dt>
              <dd className="mt-0.5 font-semibold text-[#172B4D]">{centreName}</dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Destination shelter</dt>
              <dd className="mt-0.5 font-semibold text-[#172B4D]">
                {delivery.shelterName} · {delivery.district}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Delivered supplies</dt>
              <dd className="mt-0.5 font-semibold font-mono tabular-nums text-[#172B4D]">
                {delivery.quantity} × {delivery.itemType}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Completed timestamp</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-[#172B4D]">
                {formatDateTime(pod.deliveredAt)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Received &amp; signed by</dt>
              <dd className="mt-0.5 font-medium text-[#172B4D]">{pod.recipientName}</dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Courier / verified by</dt>
              <dd className="mt-0.5 font-medium text-[#172B4D]">{pod.verifiedBy}</dd>
            </div>
          </dl>

          <div className="p-3.5 bg-[#F7F8FA] border border-[#E5E9EF] rounded-md text-xs">
            <div className="font-medium text-[#172B4D]">Handoff condition note</div>
            <p className="mt-1 text-[#475569]">{pod.conditionNote}</p>
          </div>

          <div className="pt-4 border-t border-[#E5E9EF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-[#64748B]">SHA-256 verification digest</div>
              <div className="font-mono text-[11px] text-[#172B4D] truncate">
                {pod.verificationHash}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyHash}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#172B4D] border border-[#E5E9EF] hover:bg-[#F2F4F7] rounded cursor-pointer shrink-0 print:hidden"
            >
              <Copy className="w-3 h-3" />
              Copy hash
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
