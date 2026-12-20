import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { NetworkNode, NetworkTopology } from '../types';
import { StatusText } from '../components/ui/Primitives';

const DISTRICT_ZONES = [
  { name: 'Dwarka', x: 70, y: 170, w: 230, h: 255 },
  { name: 'Rohini', x: 340, y: 40, w: 350, h: 145 },
  { name: 'Connaught Place', x: 340, y: 200, w: 310, h: 135 },
  { name: 'Yamuna Bazaar', x: 270, y: 350, w: 460, h: 120 },
  { name: 'Noida Sec 18', x: 705, y: 110, w: 225, h: 255 },
];

export function NetworkMapPage() {
  const { dataVersion } = useAuth();
  const [topology, setTopology] = useState<NetworkTopology | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<NetworkNode | null>(null);
  const [routeFilter, setRouteFilter] = useState<'active' | 'all' | 'delivered'>('active');

  const load = () => {
    setLoading(true);
    apiRequest<NetworkTopology>('/api/network/topology')
      .then((res) => {
        setTopology(res);
        setSelectedNode((prev) => {
          if (prev) {
            const all = [...res.centres, ...res.shelters];
            return all.find((n) => n.id === prev.id) ?? res.centres[0] ?? null;
          }
          return res.shelters.find((s) => s.highestPriority === 'Critical') ?? res.centres[0] ?? null;
        });
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [dataVersion]);

  const visibleRoutes =
    topology?.routes.filter((r) => {
      if (routeFilter === 'all') return true;
      if (routeFilter === 'delivered') return r.status === 'Delivered';
      return r.status !== 'Delivered';
    }) ?? [];

  const routeColor = (status: string) => {
    if (status === 'In Transit') return '#D99A45';
    if (status === 'Delivered') return '#23845B';
    if (status === 'Reserved' || status === 'Picked Up') return '#172B4D';
    return '#94A3B8';
  };

  const selectedRoutes =
    selectedNode && topology
      ? topology.routes.filter((r) => r.fromId === selectedNode.id || r.toId === selectedNode.id)
      : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#172B4D]">Network Map</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Live vector topology of Delhi NCR hubs, Rain Basera shelters, shortfalls, and delivery corridors.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-0.5 bg-[#EDF1F7] border border-[#E5E9EF] rounded-md">
            {(
              [
                ['active', 'Active routes'],
                ['delivered', 'Completed'],
                ['all', 'All'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRouteFilter(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  routeFilter === key ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh topology"
            className="h-8 w-8 inline-flex items-center justify-center bg-white border border-[#E5E9EF] hover:bg-[#F2F4F7] rounded-md cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#475569]" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E9EF] rounded-md divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EF]">
        <div className="p-4">
          <div className="text-xs text-[#475569]">Hub available stock</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#172B4D]">
            {topology?.summary.totalHubStock ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#475569]">Active corridors</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#172B4D]">
            {topology?.summary.activeCorridors ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#475569]">Critical shelters</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#C45151]">
            {topology?.summary.criticalShelters ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#475569]">Open unit shortfall</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#8F5E17]">
            {topology?.summary.totalOpenShortfall ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Vector Topology Canvas */}
        <section className="lg:col-span-8 bg-white border border-[#E5E9EF] rounded-md p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3 px-1">
            <span className="text-xs font-semibold text-[#172B4D]">
              Delhi NCR schematic (sample coordinates)
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#172B4D]" aria-hidden="true" />
                Hub
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C45151]" aria-hidden="true" />
                Critical shelter
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-[#D99A45]" aria-hidden="true" />
                In transit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-[#23845B]" aria-hidden="true" />
                Delivered
              </span>
            </div>
          </div>

          <div className="bg-[#F7F8FA] border border-[#E5E9EF] rounded-md overflow-hidden">
            {loading || !topology ? (
              <div className="h-[420px] animate-pulse bg-[#EDF1F7]" />
            ) : (
              <svg
                viewBox="0 0 980 510"
                className="w-full h-auto block"
                role="img"
                aria-label="Interactive Delhi NCR collection centres and shelter delivery map"
              >
                {/* District zones */}
                {DISTRICT_ZONES.map((z) => (
                  <g key={z.name}>
                    <rect
                      x={z.x}
                      y={z.y}
                      width={z.w}
                      height={z.h}
                      rx="10"
                      fill="#FFFFFF"
                      stroke="#E5E9EF"
                      strokeWidth="1.2"
                    />
                    <text
                      x={z.x + 14}
                      y={z.y + 22}
                      fill="#94A3B8"
                      fontSize="11"
                      fontWeight="500"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {z.name}
                    </text>
                  </g>
                ))}

                {/* Subtle grid lines / river arc for spatial anchoring */}
                <path
                  d="M 40 345 Q 290 325, 480 355 T 940 330"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="8"
                  strokeLinecap="round"
                  opacity="0.55"
                />

                {/* Route arcs */}
                {visibleRoutes.map((rt) => {
                  const mx = (rt.x1 + rt.x2) / 2;
                  const my = (rt.y1 + rt.y2) / 2 - 22;
                  const color = routeColor(rt.status);
                  const isHighlighted =
                    selectedNode && (rt.fromId === selectedNode.id || rt.toId === selectedNode.id);
                  const dashed = rt.status === 'Available';
                  return (
                    <path
                      key={rt.id}
                      d={`M ${rt.x1} ${rt.y1} Q ${mx} ${my}, ${rt.x2} ${rt.y2}`}
                      fill="none"
                      stroke={color}
                      strokeWidth={isHighlighted ? 2.8 : 1.8}
                      strokeDasharray={dashed ? '5 4' : undefined}
                      opacity={selectedNode && !isHighlighted ? 0.28 : 0.9}
                    />
                  );
                })}

                {/* Collection Centre Nodes (Rounded squares) */}
                {topology.centres.map((node) => {
                  const isSelected = selectedNode?.id === node.id;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setSelectedNode(node)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <rect
                          x="-20"
                          y="-20"
                          width="40"
                          height="40"
                          rx="9"
                          fill="none"
                          stroke="#172B4D"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                      )}
                      <rect
                        x="-14"
                        y="-14"
                        width="28"
                        height="28"
                        rx="6"
                        fill="#172B4D"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        textAnchor="middle"
                        y="4"
                        fill="#FFFFFF"
                        fontSize="10"
                        fontWeight="600"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {node.availableUnits}
                      </text>
                      <text
                        textAnchor="middle"
                        y="30"
                        fill="#172B4D"
                        fontSize="11"
                        fontWeight="600"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {node.name}
                      </text>
                    </g>
                  );
                })}

                {/* Shelter Nodes (Circles) */}
                {topology.shelters.map((node) => {
                  const isSelected = selectedNode?.id === node.id;
                  const fill =
                    node.highestPriority === 'Critical'
                      ? '#C45151'
                      : node.highestPriority === 'High'
                        ? '#D99A45'
                        : '#475569';
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setSelectedNode(node)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          r="18"
                          fill="none"
                          stroke={fill}
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle r="11" fill={fill} stroke="#FFFFFF" strokeWidth="2" />
                      <text
                        textAnchor="middle"
                        y="3.5"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="600"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {node.openShortfall ?? 0}
                      </text>
                      <text
                        textAnchor="middle"
                        y="26"
                        fill="#334155"
                        fontSize="10.5"
                        fontWeight="500"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {node.name.replace(' Warming Shelter', '').replace(' Night Sanctuary', '')}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </section>

        {/* Inspector Panel */}
        <aside className="lg:col-span-4 bg-white border border-[#E5E9EF] rounded-md p-5 flex flex-col justify-between gap-5">
          {selectedNode ? (
            <>
              <div className="space-y-4">
                <div>
                  <div className="text-[11px] font-medium text-[#64748B]">
                    {selectedNode.kind === 'centre' ? 'Collection centre' : 'Partner shelter'} ·{' '}
                    {selectedNode.district}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-[#172B4D]">
                    {selectedNode.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                    {selectedNode.managerOrNote}
                  </p>
                </div>

                {selectedNode.kind === 'centre' ? (
                  <div className="grid grid-cols-3 gap-2 py-3.5 border-y border-[#E5E9EF] text-xs">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Available</div>
                      <div className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[#172B4D]">
                        {selectedNode.availableUnits}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Reserved</div>
                      <div className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[#8F5E17]">
                        {selectedNode.reservedUnits}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Capacity</div>
                      <div className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[#475569]">
                        {selectedNode.capacity}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 py-3.5 border-y border-[#E5E9EF] text-xs">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Open shortfall</div>
                      <div className="mt-0.5 text-base font-semibold font-mono tabular-nums text-[#172B4D]">
                        {selectedNode.openShortfall ?? 0} units
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Priority</div>
                      <div className="mt-1">
                        {selectedNode.highestPriority ? (
                          <StatusText value={selectedNode.highestPriority} />
                        ) : (
                          <span className="text-xs text-[#23845B] font-medium">Covered</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-semibold text-[#172B4D] mb-2.5">
                    Connected corridors ({selectedRoutes.length})
                  </h4>
                  {selectedRoutes.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No active routes linked to this node.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {selectedRoutes.map((rt) => (
                        <div
                          key={rt.id}
                          className="p-2.5 bg-[#F7F8FA] border border-[#E5E9EF] rounded text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-medium text-[#172B4D]">{rt.deliveryId}</span>
                            <StatusText value={rt.status} />
                          </div>
                          <div className="mt-1 text-[11px] text-[#475569]">
                            {rt.quantity} {rt.itemType} · {rt.volunteerName || 'Unassigned'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E9EF] flex items-center gap-2">
                <Link
                  to={selectedNode.kind === 'centre' ? '/inventory' : '/requests'}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-white bg-[#172B4D] hover:bg-[#10203A] rounded-md"
                >
                  {selectedNode.kind === 'centre' ? 'Manage hub stock' : 'Match supplies'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#64748B]">Select a hub or shelter node on the map.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
