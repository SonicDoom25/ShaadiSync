import React, { useMemo, useRef, useState } from 'react';
import { Accessibility, Flame, Snowflake, Star, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { Guest, VenueTable } from '../types';

export type FloorPlanMode =
  | 'occupancy'
  | 'warm'
  | 'accessibility'
  | 'families'
  | 'changes'
  | 'conflicts';

interface FloorPlanSVGProps {
  tables: VenueTable[];
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  occupantsByTable?: Record<string, Guest[]>;
  highlightedTableIds?: Set<string>;
  movedTableIds?: Set<string>;
  conflictTableIds?: Set<string>;
  mode?: FloorPlanMode;
  editablePositions?: boolean;
  onMoveTable?: (tableId: string, x: number, y: number) => void;
}

const FAMILY_PALETTE = [
  '#681E32', '#548D85', '#B45309', '#1D4ED8', '#7C3AED',
  '#0F766E', '#BE185D', '#4338CA', '#047857', '#9A3412',
];

export const FloorPlanSVG: React.FC<FloorPlanSVGProps> = ({
  tables,
  selectedTableId,
  onSelectTable,
  occupantsByTable = {},
  highlightedTableIds = new Set(),
  movedTableIds = new Set(),
  conflictTableIds = new Set(),
  mode = 'occupancy',
  editablePositions = false,
  onMoveTable,
}) => {
  const [zoom, setZoom] = useState(1);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const viewWidth = 1180;
  const viewHeight = 820;

  const getTableColor = (t: VenueTable, guests: Guest[]) => {
    const occ = guests.length;
    if (mode === 'warm') {
      if (t.zone === 'warm') return { fill: '#F4E2B8', stroke: '#C6A15B' };
      if (t.zone === 'cold') return { fill: '#E2E8F0', stroke: '#64748B' };
      return { fill: '#FFFFFF', stroke: '#D6D3D1' };
    }
    if (mode === 'accessibility') {
      if (t.is_accessible) return { fill: '#EAF3F1', stroke: '#548D85' };
      return { fill: '#F5F5F4', stroke: '#D6D3D1' };
    }
    if (mode === 'changes') {
      if (movedTableIds.has(t.table_id)) return { fill: '#FEF3C7', stroke: '#D97706' };
      return { fill: '#FFFFFF', stroke: '#C6A15B' };
    }
    if (mode === 'conflicts') {
      if (conflictTableIds.has(t.table_id)) return { fill: '#FEE2E2', stroke: '#DC2626' };
      return { fill: '#F0FDF4', stroke: '#548D85' };
    }
    if (mode === 'families') {
      if (guests.length > 0) {
        const famHash = guests[0].family_id
          .split('')
          .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        const col = FAMILY_PALETTE[famHash % FAMILY_PALETTE.length];
        return { fill: `${col}18`, stroke: col };
      }
      return { fill: '#FFFFFF', stroke: '#D6D3D1' };
    }
    // Default occupancy + zone fill
    if (occ > t.capacity) return { fill: '#FEE2E2', stroke: '#DC2626' };
    if (t.zone === 'warm') return { fill: '#F4E2B8', stroke: '#C6A15B' };
    if (t.zone === 'cold') return { fill: '#E2E8F0', stroke: '#94A3B8' };
    return { fill: '#FFFFFF', stroke: '#C6A15B' };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editablePositions || !draggingId || !onMoveTable || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = Math.max(80, Math.min(viewWidth - 80, ((e.clientX - rect.left) / rect.width) * viewWidth));
    const y = Math.max(130, Math.min(viewHeight - 90, ((e.clientY - rect.top) / rect.height) * viewHeight));
    onMoveTable(draggingId, Math.round(x), Math.round(y));
  };

  const zoneSummary = useMemo(() => {
    const warm = tables.filter((t) => t.zone === 'warm').length;
    const regular = tables.filter((t) => t.zone === 'regular').length;
    const cold = tables.filter((t) => t.zone === 'cold').length;
    const acc = tables.filter((t) => t.is_accessible).length;
    return { warm, regular, cold, acc };
  }, [tables]);

  return (
    <div className="space-y-3">
      {/* Legend & Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF6ED] border border-[#C6A15B]/30 rounded-xl px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-3.5 h-3.5 rounded-full bg-[#F4E2B8] border border-[#C6A15B]" />
            <Flame className="w-3.5 h-3.5 text-amber-700" />
            Warm Zone ({zoneSummary.warm})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-3.5 h-3.5 rounded-full bg-white border border-[#C6A15B]" />
            Regular ({zoneSummary.regular})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-3.5 h-3.5 rounded-full bg-[#E2E8F0] border border-slate-400" />
            <Snowflake className="w-3.5 h-3.5 text-slate-600" />
            Cold / Entrance ({zoneSummary.cold})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#548D85]">
            <span className="w-3.5 h-3.5 rounded-full bg-[#EAF3F1] border-2 border-[#548D85]" />
            <Accessibility className="w-3.5 h-3.5" />
            Wheelchair Accessible ({zoneSummary.acc})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#681E32]">
            <Star className="w-3.5 h-3.5 fill-[#C6A15B] text-[#C6A15B]" />
            VIP
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
            className="p-1.5 rounded-lg bg-white border border-[#C6A15B]/40 hover:bg-[#FBF5E6]"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4 text-[#681E32]" />
          </button>
          <span className="w-12 text-center font-medium text-[#292524]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
            className="p-1.5 rounded-lg bg-white border border-[#C6A15B]/40 hover:bg-[#FBF5E6]"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4 text-[#681E32]" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="p-1.5 rounded-lg bg-white border border-[#C6A15B]/40 hover:bg-[#FBF5E6]"
            title="Reset zoom"
          >
            <RotateCcw className="w-4 h-4 text-[#681E32]" />
          </button>
        </div>
      </div>

      {/* Scrollable SVG Canvas */}
      <div className="overflow-auto rounded-2xl border border-[#C6A15B]/35 bg-[#FAF6ED] p-2">
        <div style={{ width: `${zoom * 100}%`, minWidth: '720px' }}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            className="w-full h-auto select-none"
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingId(null)}
            onPointerLeave={() => setDraggingId(null)}
          >
            {/* Venue Floor Background */}
            <rect x="12" y="12" width={viewWidth - 24} height={viewHeight - 24} rx="20" fill="#FFFDF9" stroke="#C6A15B" strokeOpacity="0.45" strokeWidth="2" />

            {/* Zone Backdrops */}
            <rect x="90" y="135" width="1000" height="200" rx="14" fill="#F4E2B8" fillOpacity="0.22" stroke="#C6A15B" strokeOpacity="0.3" strokeDasharray="6 4" />
            <text x="108" y="156" fontSize="12" fontWeight="600" fill="#8A6421">
              WARM HEATED ZONE (Stage Proximity • Recommended for Senior Elders)
            </text>

            <rect x="90" y="348" width="1000" height="275" rx="14" fill="#FAF6ED" fillOpacity="0.45" stroke="#D6D3D1" strokeDasharray="6 4" />
            <text x="108" y="368" fontSize="12" fontWeight="600" fill="#78716C">
              MAIN BANQUET HALL (Regular Zone)
            </text>

            <rect x="90" y="636" width="1000" height="108" rx="14" fill="#E2E8F0" fillOpacity="0.35" stroke="#94A3B8" strokeDasharray="6 4" />
            <text x="108" y="656" fontSize="12" fontWeight="600" fill="#475569">
              COLD / DRAUGHT-PRONE ENTRANCE ZONE (Not suitable for mandatory warm seating)
            </text>

            {/* Accessible Passages */}
            <line x1="305" y1="135" x2="305" y2="755" stroke="#548D85" strokeWidth="3" strokeOpacity="0.35" strokeDasharray="8 6" />
            <line x1="885" y1="135" x2="885" y2="755" stroke="#548D85" strokeWidth="3" strokeOpacity="0.35" strokeDasharray="8 6" />
            <text x="312" y="752" fontSize="10" fontWeight="600" fill="#548D85">ACCESSIBLE AISLE</text>
            <text x="892" y="752" fontSize="10" fontWeight="600" fill="#548D85">ACCESSIBLE AISLE</text>

            {/* Wedding Stage */}
            <rect x="340" y="28" width="500" height="72" rx="16" fill="#681E32" stroke="#C6A15B" strokeWidth="2.5" />
            <text x="590" y="62" textAnchor="middle" fontSize="18" fontWeight="700" fill="#F4E2B8" fontFamily="Playfair Display, Georgia, serif">
              MANDAP &amp; WEDDING STAGE
            </text>
            <text x="590" y="83" textAnchor="middle" fontSize="11" fill="#F4E2B8" fillOpacity="0.85">
              Bride &amp; Groom Seating • Floral Backdrop
            </text>

            {/* Buffet Area */}
            <rect x="26" y="260" width="46" height="290" rx="10" fill="#F8EDF0" stroke="#681E32" strokeOpacity="0.4" />
            <text x="49" y="405" textAnchor="middle" transform="rotate(-90 49 405)" fontSize="12" fontWeight="600" fill="#681E32">
              WINTER CHAAT &amp; DINNER BUFFET
            </text>

            {/* Entrances */}
            <rect x="470" y="762" width="240" height="34" rx="8" fill="#4A1222" />
            <text x="590" y="784" textAnchor="middle" fontSize="12" fontWeight="600" fill="#F4E2B8">
              MAIN ENTRANCE (Winter Draught)
            </text>

            <rect x="920" y="762" width="170" height="34" rx="8" fill="#475569" />
            <text x="1005" y="784" textAnchor="middle" fontSize="11" fontWeight="600" fill="#FFFFFF">
              SECONDARY ENTRANCE
            </text>

            {/* Banquet Tables */}
            {tables.map((table) => {
              const guests = occupantsByTable[table.table_id] || [];
              const occ = guests.length;
              const isSelected = selectedTableId === table.table_id;
              const isHighlighted = highlightedTableIds.has(table.table_id);
              const { fill, stroke } = getTableColor(table, guests);
              const wcCount = guests.filter((g) => g.wheelchair_required).length;

              return (
                <g
                  key={table.table_id}
                  transform={`translate(${table.position_x}, ${table.position_y})`}
                  onClick={() => onSelectTable(table.table_id)}
                  onPointerDown={() => {
                    if (editablePositions) setDraggingId(table.table_id);
                  }}
                  className={editablePositions ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}
                >
                  {/* Selection / Search Highlight Halo */}
                  {(isSelected || isHighlighted) && (
                    <circle
                      r="40"
                      fill="none"
                      stroke={isHighlighted ? '#D97706' : '#681E32'}
                      strokeWidth="3"
                      strokeDasharray={isHighlighted && !isSelected ? '5 3' : undefined}
                    />
                  )}

                  {/* Accessible outer ring */}
                  {table.is_accessible && (
                    <circle r="34" fill="none" stroke="#548D85" strokeWidth="2.5" />
                  )}

                  {/* Main Table Circle */}
                  <circle
                    r="29"
                    fill={fill}
                    stroke={isSelected ? '#681E32' : stroke}
                    strokeWidth={isSelected ? 3 : 2}
                  />

                  {/* Table Label */}
                  <text
                    y="-4"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#292524"
                  >
                    {table.table_id}
                  </text>

                  {/* Occupancy / Capacity */}
                  <text
                    y="12"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill={occ > table.capacity ? '#DC2626' : '#78716C'}
                  >
                    {occ > 0 ? `${occ}/${table.capacity}` : `${table.capacity} seats`}
                  </text>

                  {/* VIP star badge */}
                  {table.is_vip && (
                    <g transform="translate(20, -22)">
                      <circle r="9" fill="#681E32" stroke="#C6A15B" strokeWidth="1" />
                      <text y="3.5" textAnchor="middle" fontSize="10" fill="#F4E2B8">★</text>
                    </g>
                  )}

                  {/* Wheelchair badge */}
                  {table.is_accessible && (
                    <g transform="translate(-20, -22)">
                      <circle r="9" fill="#548D85" />
                      <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF">
                        W{wcCount > 0 ? wcCount : table.wheelchair_capacity}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
