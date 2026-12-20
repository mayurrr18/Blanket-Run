import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';

export interface TourStep {
  title: string;
  route: string;
  duration: string;
  prompt: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: '01 · Role-aware operations overview',
    route: '/',
    duration: '10s',
    prompt:
      'Switch between Admin, Collection Centre, Volunteer, and Donor in the top-right menu to see each tailored dashboard and server-enforced API permissions.',
  },
  {
    title: '02 · Deterministic smart donation matching',
    route: '/requests',
    duration: '12s',
    prompt:
      'Click "Match" on Rohini Rain Basera or Yamuna Pushta to rank available lots by Delhi NCR hub distance, coverage ratio, readiness, and priority—then reserve atomically.',
  },
  {
    title: '03 · Interactive metro hub & route map',
    route: '/network',
    duration: '12s',
    prompt:
      'Click any hub or shelter node to inspect stock utilization, active courier routes, and district shortfalls directly from live server records.',
  },
  {
    title: '04 · Unsafe vs. Atomic concurrency lab',
    route: '/concurrency',
    duration: '16s',
    prompt:
      'Run the side-by-side comparison to watch a naive read-then-write oversell 10 blankets to -1 while DynamoDB-style conditional locking cleanly returns 201 and 409.',
  },
  {
    title: '05 · Cold-snap surge planner & PoD receipts',
    route: '/surge',
    duration: '10s',
    prompt:
      'Toggle Severe Cold Wave (1°C) to model Delhi NCR demand deficits, or open Deliveries to inspect SHA-256 verified Proof-of-Delivery QR receipts.',
  },
];

export function JudgeTourBar({
  stepIndex,
  onStepChange,
  onExit,
}: {
  stepIndex: number | null;
  onStepChange: (nextIdx: number) => void;
  onExit: () => void;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    if (stepIndex === null) return;
    const step = TOUR_STEPS[stepIndex];
    if (step) navigate(step.route);
  }, [stepIndex, navigate]);

  if (stepIndex === null) return null;
  const current = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl bg-[#172B4D] text-white rounded-lg shadow-xl border border-[#10203A] px-4 py-3 print:hidden"
      role="region"
      aria-label="60-second guided judge tour"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span>{current.title}</span>
            <span className="text-white/50" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] font-normal text-[#D99A45]">
              {stepIndex + 1} / {TOUR_STEPS.length} ({current.duration})
            </span>
          </div>
          <p className="mt-1 text-xs text-white/80 leading-relaxed">{current.prompt}</p>
        </div>
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit guided tour"
          className="p-1 rounded text-white/65 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {TOUR_STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onStepChange(idx)}
              aria-label={`Jump to step ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIndex ? 'w-6 bg-[#D99A45]' : 'w-2 bg-white/30 hover:bg-white/55'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white/85 hover:text-white border border-white/20 rounded disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="w-3 h-3" />
            Back
          </button>
          <button
            type="button"
            onClick={() => (isLast ? onExit() : onStepChange(stepIndex + 1))}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[#172B4D] bg-white hover:bg-[#F2F4F7] rounded cursor-pointer"
          >
            {isLast ? 'Finish tour' : 'Next stop'}
            {!isLast && <ArrowRight className="w-3 h-3" />}
          </button>
        </div>
      </div>
    </div>
  );
}
