import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type {
  AutomatedTestSuiteResult,
  ConcurrencyAuditEvent,
  RaceComparisonResult,
  SwimlaneStep,
} from '../types';

interface SimCaller {
  id: string;
  actor: string;
  quantity: number;
}

function SwimlaneBoard({
  steps,
  actors,
  tone,
}: {
  steps: SwimlaneStep[];
  actors: string[];
  tone: 'unsafe' | 'atomic';
}) {
  return (
    <div className="space-y-2.5">
      {actors.slice(0, 6).map((actor) => {
        const actorSteps = steps.filter((s) => s.actor === actor);
        return (
          <div key={actor} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#172B4D] truncate">{actor}</span>
              <span className="font-mono text-[#64748B] tabular-nums shrink-0">
                {actorSteps.find((s) => s.phase !== 'wait')?.note ?? ''}
              </span>
            </div>
            <div className="relative h-6 w-full bg-[#F2F4F7] rounded overflow-hidden border border-[#E5E9EF]">
              {actorSteps.map((st, idx) => {
                const bg =
                  st.phase === 'wait'
                    ? 'bg-[#CBD5E1]'
                    : st.phase === 'read'
                      ? 'bg-[#94A3B8]'
                      : st.phase === 'rejected'
                        ? tone === 'atomic'
                          ? 'bg-[#D99A45]'
                          : 'bg-[#C45151]'
                        : tone === 'unsafe' && (st.writeValue ?? 0) < 0
                          ? 'bg-[#C45151]'
                          : 'bg-[#23845B]';
                const label =
                  st.phase === 'wait'
                    ? 'Lock wait'
                    : st.phase === 'read'
                      ? `GET ${st.readValue}`
                      : st.phase === 'rejected'
                        ? '409'
                        : `SET ${st.writeValue}`;
                return (
                  <div
                    key={idx}
                    title={st.note}
                    style={{ left: `${st.startPct}%`, width: `${Math.max(10, st.widthPct)}%` }}
                    className={`absolute top-0.5 bottom-0.5 ${bg} text-white rounded-[3px] flex items-center justify-center text-[10px] font-mono font-medium overflow-hidden whitespace-nowrap px-1`}
                  >
                    {label}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ConcurrencyLabPage() {
  const { notify, dataVersion } = useAuth();

  const [initialStock, setInitialStock] = useState(10);
  const [callers, setCallers] = useState<SimCaller[]>([
    { id: 'c1', actor: 'Volunteer A (Priya)', quantity: 6 },
    { id: 'c2', actor: 'Volunteer B (Kabir)', quantity: 5 },
  ]);

  const [runningCompare, setRunningCompare] = useState(false);
  const [comparison, setComparison] = useState<RaceComparisonResult | null>(null);

  const [runningSuite, setRunningSuite] = useState(false);
  const [suiteResult, setSuiteResult] = useState<AutomatedTestSuiteResult | null>(null);

  const [auditEvents, setAuditEvents] = useState<ConcurrencyAuditEvent[]>([]);

  const loadAudit = () => {
    apiRequest<{ events: ConcurrencyAuditEvent[] }>('/api/concurrency/events')
      .then((res) => setAuditEvents(res.events))
      .catch(() => undefined);
  };

  useEffect(() => {
    loadAudit();
  }, [dataVersion]);

  const applyPreset = (preset: 'classic' | 'burst' | 'exact') => {
    setComparison(null);
    if (preset === 'classic') {
      setInitialStock(10);
      setCallers([
        { id: 'p1', actor: 'Volunteer A (Priya)', quantity: 6 },
        { id: 'p2', actor: 'Volunteer B (Kabir)', quantity: 5 },
      ]);
    } else if (preset === 'burst') {
      setInitialStock(10);
      setCallers(
        Array.from({ length: 6 }, (_, idx) => ({
          id: `b-${idx}`,
          actor: `Volunteer ${idx + 1}`,
          quantity: 3,
        }))
      );
    } else {
      setInitialStock(10);
      setCallers([
        { id: 'e1', actor: 'Volunteer A (Priya)', quantity: 4 },
        { id: 'e2', actor: 'Volunteer B (Meera)', quantity: 6 },
      ]);
    }
  };

  const handleRunComparison = async () => {
    setRunningCompare(true);
    try {
      const result = await apiRequest<RaceComparisonResult>('/api/concurrency/compare', {
        method: 'POST',
        body: {
          initialStock: Math.max(1, Math.min(500, Number(initialStock) || 10)),
          requests: callers.map((c) => ({
            actor: c.actor.trim() || 'Volunteer',
            quantity: Math.max(1, Math.min(500, Number(c.quantity) || 1)),
          })),
        },
      });
      setComparison(result);
      loadAudit();
      notify(
        result.atomic.invariantsPassed ? 'success' : 'error',
        `Side-by-side comparison complete`,
        result.unsafe.corrupted
          ? `Unsafe oversold to ${result.unsafe.finalStock}; Atomic kept ${result.atomic.finalAvailable} safe.`
          : `Atomic engine kept ${result.atomic.finalAvailable} available with all invariants passing.`
      );
    } catch (err) {
      notify('error', 'Comparison failed', err instanceof Error ? err.message : 'Unable to execute race test.');
    } finally {
      setRunningCompare(false);
    }
  };

  const handleRunSuite = async () => {
    setRunningSuite(true);
    try {
      const res = await apiRequest<AutomatedTestSuiteResult>('/api/concurrency/run-tests', {
        method: 'POST',
      });
      setSuiteResult(res);
      loadAudit();
      notify(
        res.allPassed ? 'success' : 'error',
        `Test suite: ${res.passedCount}/${res.totalTests} passed`,
        res.allPassed ? 'All atomic reservation invariants verified.' : 'One or more tests failed.'
      );
    } catch (err) {
      notify('error', 'Test run failed', err instanceof Error ? err.message : 'Unable to execute test suite.');
    } finally {
      setRunningSuite(false);
    }
  };

  const totalRequested = callers.reduce((s, c) => s + (Number(c.quantity) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Concurrency Lab</h2>
          <p className="mt-1 text-sm text-[#475569] max-w-2xl">
            Compare a naive unsynchronized read-then-write race directly against Blanket Run’s atomic conditional write mirroring DynamoDB <span className="font-mono text-xs">TransactWriteItems</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunSuite}
          disabled={runningSuite}
          className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-[#172B4D] bg-white border border-[#E5E9EF] hover:border-[#172B4D] rounded-md transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {runningSuite ? 'Running 5 tests…' : 'Run automated suite'}
        </button>
      </div>

      {/* Workload configuration strip */}
      <section className="bg-white border border-[#E5E9EF] rounded-md p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[#172B4D] mr-2">Scenario presets:</span>
            <button
              type="button"
              onClick={() => applyPreset('classic')}
              className="px-2.5 py-1 text-[11px] font-medium text-[#172B4D] bg-[#F2F4F7] hover:bg-[#EDF1F7] rounded cursor-pointer"
            >
              10 blankets · 6 vs 5
            </button>
            <button
              type="button"
              onClick={() => applyPreset('burst')}
              className="px-2.5 py-1 text-[11px] font-medium text-[#172B4D] bg-[#F2F4F7] hover:bg-[#EDF1F7] rounded cursor-pointer"
            >
              6-way burst · 3 each
            </button>
            <button
              type="button"
              onClick={() => applyPreset('exact')}
              className="px-2.5 py-1 text-[11px] font-medium text-[#172B4D] bg-[#F2F4F7] hover:bg-[#EDF1F7] rounded cursor-pointer"
            >
              Exact fit · 4 + 6
            </button>
            <button
              type="button"
              onClick={() => applyPreset('classic')}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#64748B] hover:text-[#172B4D] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <button
            type="button"
            disabled={runningCompare}
            onClick={handleRunComparison}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {runningCompare ? 'Running both engines…' : 'Run Unsafe vs. Atomic comparison'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[#E5E9EF]">
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-[#172B4D] mb-1.5">
              Initial available blankets
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={initialStock}
              onChange={(e) => setInitialStock(Math.max(1, Number(e.target.value)))}
              className="w-full h-9 px-3 text-sm font-mono tabular-nums border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
            />
            <p className="mt-1 text-[11px] font-mono tabular-nums text-[#64748B]">
              Demand: {totalRequested} units
              {totalRequested > initialStock && (
                <span className="text-[#C45151]"> (+{totalRequested - initialStock} over)</span>
              )}
            </p>
          </div>

          <div className="lg:col-span-9">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-[#172B4D]">Competing concurrent callers</span>
              {callers.length < 10 && (
                <button
                  type="button"
                  onClick={() =>
                    setCallers((prev) => [
                      ...prev,
                      { id: `c-${Date.now()}`, actor: `Volunteer ${prev.length + 1}`, quantity: 3 },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#172B4D] hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add caller
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {callers.map((caller, idx) => (
                <div key={caller.id} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label={`Caller ${idx + 1} name`}
                    value={caller.actor}
                    onChange={(e) =>
                      setCallers((prev) =>
                        prev.map((c) => (c.id === caller.id ? { ...c, actor: e.target.value } : c))
                      )
                    }
                    className="flex-1 min-w-0 h-8 px-2.5 text-xs border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={500}
                    aria-label={`Caller ${idx + 1} quantity`}
                    value={caller.quantity}
                    onChange={(e) =>
                      setCallers((prev) =>
                        prev.map((c) =>
                          c.id === caller.id ? { ...c, quantity: Math.max(1, Number(e.target.value)) } : c
                        )
                      )
                    }
                    className="w-16 h-8 px-2 text-xs font-mono tabular-nums border border-[#E5E9EF] rounded-md focus:outline-none focus:border-[#172B4D]"
                  />
                  {callers.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setCallers((prev) => prev.filter((c) => c.id !== caller.id))}
                      aria-label="Remove caller"
                      className="p-1.5 text-[#64748B] hover:text-[#C45151] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* LEFT: Naive Unsynchronized Race */}
        <section className="bg-white border border-[#E5E9EF] rounded-md p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Naive Read-Then-Write (Unsafe)</h3>
              <p className="text-xs text-[#64748B]">Separate GetItem → check → PutItem with no lock</p>
            </div>
            {comparison ? (
              <span
                className={`inline-flex items-center gap-1 text-xs font-mono font-semibold ${
                  comparison.unsafe.corrupted ? 'text-[#C45151]' : 'text-[#8F5E17]'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {comparison.unsafe.corrupted ? `Stock: ${comparison.unsafe.finalStock}` : 'Race exposed'}
              </span>
            ) : (
              <span className="text-[11px] font-mono text-[#94A3B8]">Awaiting run</span>
            )}
          </div>

          {!comparison ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              Click <span className="font-medium text-[#172B4D]">Run Unsafe vs. Atomic comparison</span> to observe how concurrent reads overwrite each other.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 bg-[#F7F8FA] rounded border border-[#E5E9EF]">
                  <div className="text-[10px] text-[#64748B]">Initial</div>
                  <div className="font-mono font-semibold tabular-nums text-[#172B4D]">{comparison.initialStock}</div>
                </div>
                <div className="p-2.5 bg-[#F7F8FA] rounded border border-[#E5E9EF]">
                  <div className="text-[10px] text-[#64748B]">Committed</div>
                  <div className="font-mono font-semibold tabular-nums text-[#C45151]">{comparison.unsafe.totalCommitted}</div>
                </div>
                <div className="p-2.5 bg-[#FBEEEE] rounded border border-[#C45151]/25">
                  <div className="text-[10px] text-[#C45151]">Final stock</div>
                  <div className="font-mono font-semibold tabular-nums text-[#C45151]">{comparison.unsafe.finalStock}</div>
                </div>
              </div>

              <SwimlaneBoard
                steps={comparison.unsafe.swimlanes}
                actors={comparison.requests.map((r) => r.actor)}
                tone="unsafe"
              />

              <p className="text-xs text-[#475569] leading-relaxed">{comparison.unsafe.summary}</p>
            </>
          )}
        </section>

        {/* RIGHT: Blanket Run Atomic Conditional Write */}
        <section className="bg-white border border-[#E5E9EF] rounded-md p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E9EF]">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Blanket Run Atomic Transaction</h3>
              <p className="text-xs text-[#64748B]">Serialized lock + conditional check + version key</p>
            </div>
            {comparison ? (
              <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#23845B]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Stock: {comparison.atomic.finalAvailable}
              </span>
            ) : (
              <span className="text-[11px] font-mono text-[#94A3B8]">Awaiting run</span>
            )}
          </div>

          {!comparison ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              Verifies <span className="font-mono text-[#172B4D]">available ≥ qty</span> inside a single atomic boundary — zero negative stock, zero duplicate claims.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 bg-[#F7F8FA] rounded border border-[#E5E9EF]">
                  <div className="text-[10px] text-[#64748B]">Initial</div>
                  <div className="font-mono font-semibold tabular-nums text-[#172B4D]">{comparison.initialStock}</div>
                </div>
                <div className="p-2.5 bg-[#F7F8FA] rounded border border-[#E5E9EF]">
                  <div className="text-[10px] text-[#64748B]">Committed</div>
                  <div className="font-mono font-semibold tabular-nums text-[#172B4D]">{comparison.atomic.totalCommitted}</div>
                </div>
                <div className="p-2.5 bg-[#EAF5F0] rounded border border-[#23845B]/25">
                  <div className="text-[10px] text-[#23845B]">Final stock</div>
                  <div className="font-mono font-semibold tabular-nums text-[#23845B]">{comparison.atomic.finalAvailable}</div>
                </div>
              </div>

              <SwimlaneBoard
                steps={comparison.atomic.swimlanes}
                actors={comparison.requests.map((r) => r.actor)}
                tone="atomic"
              />

              <p className="text-xs text-[#475569] leading-relaxed">{comparison.atomic.summary}</p>
            </>
          )}
        </section>
      </div>

      {/* DynamoDB Condition Expression Reference */}
      <section className="bg-white border border-[#E5E9EF] rounded-md p-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-[#172B4D]">
            AWS DynamoDB <span className="font-mono font-normal text-xs">TransactWriteItems</span> guard
          </h3>
          <span className="font-mono text-[11px] text-[#64748B]">aws-backend/src/handlers/reserve.py</span>
        </div>
        <pre className="bg-[#172B4D] text-white/90 text-[11px] font-mono rounded-md p-4 overflow-x-auto leading-relaxed">
{`UpdateExpression:    "SET available_quantity = available_quantity - :qty,
                          reserved_quantity  = reserved_quantity  + :qty,
                          #ver = #ver + :inc"
ConditionExpression: "available_quantity >= :qty AND #ver = :expected_ver"
IdempotencyGuard:    "attribute_not_exists(idempotency_key)"   # TTL 24h`}
        </pre>
      </section>

      {/* Automated Backend Concurrency Test Suite */}
      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#E5E9EF]">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">Automated concurrency test suite</h3>
            <p className="text-xs text-[#64748B]">
              Executes 5 backend verification tests matching <span className="font-mono">npm run test:concurrency</span> and{' '}
              <span className="font-mono">pytest aws-backend/tests/test_concurrency.py</span>
            </p>
          </div>
          {suiteResult && (
            <span
              className={`text-xs font-mono font-semibold tabular-nums ${
                suiteResult.allPassed ? 'text-[#23845B]' : 'text-[#C45151]'
              }`}
            >
              {suiteResult.passedCount}/{suiteResult.totalTests} passed
            </span>
          )}
        </div>

        {!suiteResult ? (
          <div className="p-8 text-center">
            <p className="text-xs text-[#64748B]">
              Click <span className="font-medium text-[#172B4D]">Run automated suite</span> above to verify all five invariants live.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E9EF]">
            {suiteResult.results.map((tc) => (
              <div key={tc.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {tc.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#23845B] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#C45151] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#172B4D]">
                      <span className="font-mono text-[#64748B] mr-2">{tc.id}</span>
                      {tc.name}
                    </div>
                    <p className="mt-0.5 text-xs text-[#475569]">{tc.description}</p>
                    <p className="mt-1 text-[11px] font-mono text-[#64748B]">{tc.detail}</p>
                  </div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B] whitespace-nowrap shrink-0">
                  {tc.durationMs} ms
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Historical Audit Log */}
      <section className="bg-white border border-[#E5E9EF] rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E9EF]">
          <h3 className="text-sm font-semibold text-[#172B4D]">Recent reservation audit log</h3>
          <p className="text-xs text-[#64748B]">Every committed, replayed, and rejected conditional write</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E5E9EF] text-[11px] font-medium text-[#475569]">
                <th className="px-5 py-2.5">Scenario</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5 text-right">Before → After</th>
                <th className="px-5 py-2.5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF]">
              {auditEvents.slice(0, 10).map((ev) => (
                <tr key={ev.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-5 py-2.5 text-[#172B4D] whitespace-nowrap">{ev.scenario}</td>
                  <td className="px-4 py-2.5 text-[#475569] whitespace-nowrap">{ev.actor}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{ev.requestedQuantity}</td>
                  <td
                    className={`px-4 py-2.5 font-mono font-medium whitespace-nowrap ${
                      ev.outcome === 'Committed'
                        ? 'text-[#23845B]'
                        : ev.outcome === 'Replayed'
                          ? 'text-[#8F5E17]'
                          : 'text-[#C45151]'
                    }`}
                  >
                    {ev.httpStatus} {ev.outcome}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                    {ev.availableBefore} → {ev.availableAfter}
                  </td>
                  <td className="px-5 py-2.5 text-right text-[#64748B] tabular-nums whitespace-nowrap">
                    {formatDateTime(ev.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
