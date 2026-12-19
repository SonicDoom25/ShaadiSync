import React, { useRef, useState } from 'react';
import { Accessibility, Flame, RotateCcw, Snowflake, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type { Guest, VenueTable } from '../types';

export type CanvasMode = 'seating' | 'venue' | 'guest_readonly';

interface ArchitecturalFloorPlanProps {
  tables: VenueTable[];
  decor?: Record<string, any>;
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  occupantsByTable?: Record<string, Guest[]>;
  highlightedTableIds?: Set<string>;
  changedTableIds?: Set<string>;
  mode?: CanvasMode;
  // Venue designer drag-to-move table
  editableTables?: boolean;
  onMoveTablePosition?: (tableId: string, x: number, y: number) => void;
  // Seating canvas drop target support
  activeDragGuestLabel?: string | null;
  hoveredDropTableId?: string | null;
  onDropGuestOnTable?: (tableId: string) => void;
  onHoverDropTable?: (tableId: string | null) => void;
  // Guest readonly highlight
  guestAssignedTableId?: string | null;
  showZones?: boolean;
  dimNonHighlighted?: boolean;
}

export const ArchitecturalFloorPlan: React.FC<ArchitecturalFloorPlanProps> = ({
  tables,
  decor = {},
  selectedTableId,
  onSelectTable,
  occupantsByTable = {},
  highlightedTableIds = new Set(),
  changedTableIds = new Set(),
  mode = 'seating',
  editableTables = false,
  onMoveTablePosition,
  activeDragGuestLabel = null,
  hoveredDropTableId = null,
  onDropGuestOnTable,
  onHoverDropTable,
  guestAssignedTableId = null,
  showZones = true,
  dimNonHighlighted = false,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingTableId, setDraggingTableId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const viewWidth = 1180;
  const viewHeight = 820;

  const clientToSvgCoords = (clientX: number, clientY: number) => {
    if (!svgRef.current) return { x: 590, y: 400 };
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * viewWidth;
    const y = ((clientY - rect.top) / rect.height) * viewHeight;
    return {
      x: Math.max(85, Math.min(viewWidth - 85, Math.round(x))),
      y: Math.max(135, Math.min(viewHeight - 95, Math.round(y))),
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchDistRef.current !== null) {
        const delta = (dist - pinchDistRef.current) / 220;
        setZoom((z) => Math.max(0.65, Math.min(2.0, +(z + delta).toFixed(2))));
      }
      pinchDistRef.current = dist;
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editableTables && draggingTableId && onMoveTablePosition) {
      const { x, y } = clientToSvgCoords(e.clientX, e.clientY);
      onMoveTablePosition(draggingTableId, x, y);
      return;
    }
    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
    }
  };

  const handlePointerUp = () => {
    setDraggingTableId(null);
    setIsPanning(false);
    panStartRef.current = null;
  };

  const medallion = decor?.central_medallion || { enabled: true, x: 590, y: 415, radius: 44 };
  const gardens: any[] = decor?.gardens || [
    { id: 'G1', x: 100, y: 145 },
    { id: 'G2', x: 1080, y: 145 },
    { id: 'G3', x: 100, y: 655 },
    { id: 'G4', x: 1080, y: 655 },
  ];
  const fountains: any[] = decor?.water_features || [
    { id: 'W1', x: 195, y: 90, radius: 22 },
    { id: 'W2', x: 985, y: 90, radius: 22 },
  ];
  const routes: any[] = decor?.accessible_routes || [
    { x1: 310, y1: 125, x2: 310, y2: 745 },
    { x1: 870, y1: 125, x2: 870, y2: 745 },
  ];

  const getTableStyle = (t: VenueTable, occ: number) => {
    if (mode === 'guest_readonly') {
      if (t.table_id === guestAssignedTableId) {
        return { fill: '#EBC5CC', stroke: '#C7AE7B', text: '#51474A' };
      }
      return { fill: '#FFFFFF', stroke: '#C7AE7B', text: '#92868A' };
    }
    if (hoveredDropTableId === t.table_id) {
      return { fill: '#E5EEE3', stroke: '#72977C', text: '#51474A' };
    }
    if (changedTableIds.has(t.table_id)) {
      return { fill: '#F7E5E8', stroke: '#D6A65C', text: '#51474A' };
    }
    if (occ > t.capacity) {
      return { fill: '#FCEAEA', stroke: '#C97878', text: '#51474A' };
    }
    if (t.zone === 'warm') {
      return { fill: '#F7E5E8', stroke: '#C7AE7B', text: '#51474A' };
    }
    if (t.zone === 'cold') {
      return { fill: '#EFF3F6', stroke: '#92868A', text: '#51474A' };
    }
    return { fill: '#FFFFFF', stroke: '#C7AE7B', text: '#51474A' };
  };

  return (
    <div className="space-y-3">
      {/* Compact Legend & Touch-Friendly Zoom Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FBF8F1] border border-[#C7AE7B]/35 rounded-2xl px-3.5 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[#51474A]">
          {mode === 'guest_readonly' ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium" title="Your assigned table">
                <span className="w-3 h-3 rounded-full bg-[#EBC5CC] border-2 border-[#51474A]" />
                Your Table
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#72977C] font-medium" title="Wheelchair accessible seats">
                <span className="w-3 h-3 rounded-full bg-[#E5EEE3] border-2 border-[#72977C]" />
                <Accessibility className="w-3.5 h-3.5" /> Accessible Seats
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5" title="Warm zone near stage">
                <span className="w-3 h-3 rounded-full bg-[#F7E5E8] border border-[#C7AE7B]" />
                <Flame className="w-3.5 h-3.5 text-[#D6A65C]" /> Warm
              </span>
              <span className="inline-flex items-center gap-1.5" title="Regular seating area">
                <span className="w-3 h-3 rounded-full bg-white border border-[#C7AE7B]" />
                Regular
              </span>
              <span className="inline-flex items-center gap-1.5" title="Cold draught-prone entrance area">
                <span className="w-3 h-3 rounded-full bg-[#EFF3F6] border border-[#92868A]" />
                <Snowflake className="w-3.5 h-3.5 text-[#92868A]" /> Cold
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#72977C] font-medium" title="Wheelchair accessible table">
                <span className="w-3 h-3 rounded-full bg-[#E5EEE3] border-2 border-[#72977C]" />
                <Accessibility className="w-3.5 h-3.5" /> Accessible
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {activeDragGuestLabel && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#E5EEE3] border border-[#72977C]/50 px-2.5 py-0.5 text-[11px] font-semibold text-[#51474A] mr-2">
              <Sparkles className="w-3 h-3 text-[#72977C]" />
              Drop {activeDragGuestLabel} on a table
            </span>
          )}
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.15).toFixed(2)))}
            className="p-2 rounded-xl bg-white border border-[#C7AE7B]/40 hover:bg-[#F7E5E8]/40"
          >
            <ZoomOut className="w-4 h-4 text-[#51474A]" />
          </button>
          <span className="w-11 text-center font-semibold text-[#51474A]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
            className="p-2 rounded-xl bg-white border border-[#C7AE7B]/40 hover:bg-[#F7E5E8]/40"
          >
            <ZoomIn className="w-4 h-4 text-[#51474A]" />
          </button>
          <button
            type="button"
            aria-label="Reset view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-2 rounded-xl bg-white border border-[#C7AE7B]/40 hover:bg-[#F7E5E8]/40"
          >
            <RotateCcw className="w-4 h-4 text-[#51474A]" />
          </button>
        </div>
      </div>

      {/* Architectural SVG Venue Canvas */}
      <div
        className="overflow-auto rounded-3xl border border-[#C7AE7B]/40 bg-[#FBF8F1] p-2 touch-pan-x touch-pan-y"
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          style={{
            width: `${zoom * 100}%`,
            minWidth: '640px',
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            className="w-full h-auto select-none"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onPointerDown={(e) => {
              if (e.target === svgRef.current && !editableTables) {
                setIsPanning(true);
                panStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
              }
            }}
          >
            {/* Outer Architectural Frame (Reference Image 1) */}
            <rect
              x="16"
              y="16"
              width={viewWidth - 32}
              height={viewHeight - 32}
              rx="28"
              fill="#FFFFFF"
              stroke="#C7AE7B"
              strokeWidth="2.5"
            />
            <rect
              x="26"
              y="26"
              width={viewWidth - 52}
              height={viewHeight - 52}
              rx="22"
              fill="#FBF8F1"
              stroke="#C7AE7B"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {/* Thermal & Seating Zones */}
            {showZones && (
              <>
                <rect
                  x="72"
                  y="128"
                  width="1036"
                  height="205"
                  rx="18"
                  fill="#F7E5E8"
                  fillOpacity="0.38"
                  stroke="#EBC5CC"
                  strokeDasharray="6 4"
                />
                <text x="92" y="148" fontSize="11" fontWeight="600" fill="#92868A">
                  WARM PAVILION ZONE • ELDERS &amp; FAMILY
                </text>

                <rect
                  x="72"
                  y="344"
                  width="1036"
                  height="262"
                  rx="18"
                  fill="#FFFFFF"
                  fillOpacity="0.65"
                  stroke="#C7AE7B"
                  strokeOpacity="0.25"
                  strokeDasharray="6 4"
                />

                <rect
                  x="72"
                  y="618"
                  width="1036"
                  height="118"
                  rx="18"
                  fill="#EFF3F6"
                  fillOpacity="0.6"
                  stroke="#92868A"
                  strokeOpacity="0.35"
                  strokeDasharray="6 4"
                />
                <text x="92" y="638" fontSize="11" fontWeight="600" fill="#92868A">
                  GARDEN BREEZE / ENTRANCE ZONE (COOL)
                </text>
              </>
            )}

            {/* Central Walking Promenade & Accessible Aisles */}
            <rect x="556" y="120" width="68" height="630" rx="14" fill="#FBF8F1" stroke="#C7AE7B" strokeOpacity="0.3" />
            {routes.map((r: any, i: number) => (
              <g key={i}>
                <line
                  x1={r.x1}
                  y1={r.y1}
                  x2={r.x2}
                  y2={r.y2}
                  stroke="#72977C"
                  strokeOpacity="0.35"
                  strokeWidth="4"
                  strokeDasharray="9 6"
                />
              </g>
            ))}

            {/* Central Architectural Circular Medallion (Reference Image 1) */}
            {medallion?.enabled && (
              <g transform={`translate(${medallion.x}, ${medallion.y})`} opacity="0.72">
                <circle r={medallion.radius} fill="#F7E5E8" fillOpacity="0.45" stroke="#C7AE7B" strokeWidth="1.5" />
                <circle r={medallion.radius - 10} fill="none" stroke="#B8CBB7" strokeWidth="1.5" strokeDasharray="4 3" />
                <circle r={medallion.radius - 22} fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1" />
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <line
                    key={deg}
                    x1="0"
                    y1="0"
                    x2={Math.cos((deg * Math.PI) / 180) * (medallion.radius - 10)}
                    y2={Math.sin((deg * Math.PI) / 180) * (medallion.radius - 10)}
                    stroke="#C7AE7B"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />
                ))}
              </g>
            )}

            {/* Lotus Water Features */}
            {fountains.map((w: any) => (
              <g key={w.id} transform={`translate(${w.x}, ${w.y})`}>
                <circle r={w.radius || 22} fill="#E5EEE3" stroke="#72977C" strokeWidth="1.5" />
                <circle r={(w.radius || 22) - 7} fill="#FFFFFF" fillOpacity="0.7" stroke="#B8CBB7" />
                <circle r="4" fill="#EBC5CC" />
              </g>
            ))}

            {/* Botanical Garden Nodes */}
            {gardens.map((g: any) => (
              <g key={g.id} transform={`translate(${g.x}, ${g.y})`} opacity="0.85">
                <circle r="18" fill="#E5EEE3" stroke="#72977C" strokeOpacity="0.6" strokeWidth="1.5" />
                <circle cx="-5" cy="-4" r="5" fill="#B8CBB7" />
                <circle cx="5" cy="4" r="5" fill="#B8CBB7" />
                <circle cx="4" cy="-5" r="4" fill="#EBC5CC" />
              </g>
            ))}

            {/* Ambient Lighting Perimeter Nodes */}
            {(decor?.lighting_nodes || []).map((ln: any, idx: number) => (
              <circle key={idx} cx={ln.x} cy={ln.y} r="4" fill="#C7AE7B" fillOpacity="0.6" />
            ))}

            {/* Sweetheart & Mandap Stage Pavilion */}
            <rect x="355" y="34" width="470" height="72" rx="20" fill="#F7E5E8" stroke="#C7AE7B" strokeWidth="2.2" />
            <rect x="370" y="42" width="440" height="56" rx="14" fill="#FFFFFF" fillOpacity="0.65" stroke="#EBC5CC" />
            <text
              x="590"
              y="68"
              textAnchor="middle"
              fontSize="18"
              fontWeight="700"
              fill="#51474A"
              fontFamily="Playfair Display, Georgia, serif"
            >
              MANDAP &amp; SWEETHEART STAGE
            </text>
            <text x="590" y="87" textAnchor="middle" fontSize="11" fill="#92868A">
              Couple Seating • Floral Pavilion
            </text>

            {/* Grand Entrance Gateway */}
            <rect x="465" y="756" width="250" height="36" rx="14" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.8" />
            <text x="590" y="779" textAnchor="middle" fontSize="12" fontWeight="600" fill="#51474A">
              GRAND ENTRANCE GATEWAY
            </text>

            {/* Tables */}
            {tables.map((table) => {
              const guests = mode === 'guest_readonly' ? [] : occupantsByTable[table.table_id] || [];
              const occ = guests.length;
              const isSelected = selectedTableId === table.table_id || guestAssignedTableId === table.table_id;
              const isHighlighted = highlightedTableIds.has(table.table_id);
              const isDimmed = dimNonHighlighted && highlightedTableIds.size > 0 && !isHighlighted && !isSelected;
              const isDropHover = hoveredDropTableId === table.table_id;
              const style = getTableStyle(table, occ);
              const isRect = table.shape === 'rect';
              const w = table.width || 88;
              const h = table.height || 44;
              const rot = table.rotation || 0;

              // Seat dot positions around table perimeter (in guest_readonly mode, mark only accessible seats)
              const wcSpots = table.is_accessible
                ? Math.min(table.capacity, Math.max(0, table.wheelchair_capacity || 0))
                : 0;
              const dotCount =
                mode === 'guest_readonly'
                  ? wcSpots
                  : Math.min(table.capacity, Math.max(occ, table.capacity));
              const layoutSlots =
                mode === 'guest_readonly' ? Math.max(1, table.capacity) : Math.max(1, dotCount);
              const seatDots = Array.from({ length: dotCount }).map((_, idx) => {
                const filled = mode === 'guest_readonly' ? true : idx < occ;
                const guestHere = guests[idx];
                const isWc = mode === 'guest_readonly' ? true : guestHere?.wheelchair_required;
                if (isRect) {
                  const perSide = Math.ceil(layoutSlots / 2);
                  const isTop = idx < perSide;
                  const colIdx = isTop ? idx : idx - perSide;
                  const step = (w - 14) / Math.max(1, perSide - 1);
                  const dx = -w / 2 + 7 + (perSide === 1 ? (w - 14) / 2 : colIdx * step);
                  const dy = isTop ? -h / 2 - 7 : h / 2 + 7;
                  return { dx, dy, filled, isWc };
                }
                const angle = (idx / layoutSlots) * Math.PI * 2;
                return {
                  dx: Math.cos(angle) * 35,
                  dy: Math.sin(angle) * 35,
                  filled,
                  isWc,
                };
              });

              const shortNum = table.table_id.replace(/^T0*/i, '') || table.table_id;

              return (
                <g
                  key={table.table_id}
                  data-table-id={table.table_id}
                  transform={`translate(${table.position_x}, ${table.position_y}) rotate(${rot})`}
                  opacity={isDimmed ? 0.28 : 1}
                  onClick={() => onSelectTable(table.table_id)}
                  onPointerDown={(e) => {
                    if (editableTables) {
                      e.stopPropagation();
                      setDraggingTableId(table.table_id);
                    }
                  }}
                  onDragOver={(e) => {
                    if (onDropGuestOnTable) {
                      e.preventDefault();
                      onHoverDropTable?.(table.table_id);
                    }
                  }}
                  onDragLeave={() => {
                    if (hoveredDropTableId === table.table_id) {
                      onHoverDropTable?.(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (onDropGuestOnTable) {
                      e.preventDefault();
                      onHoverDropTable?.(null);
                      onDropGuestOnTable(table.table_id);
                    }
                  }}
                  className={
                    editableTables
                      ? 'cursor-grab active:cursor-grabbing'
                      : 'cursor-pointer'
                  }
                >
                  {/* Selection / Search / Drop Halo */}
                  {(isSelected || isHighlighted || isDropHover) && (
                    isRect ? (
                      <rect
                        x={-w / 2 - 9}
                        y={-h / 2 - 9}
                        width={w + 18}
                        height={h + 18}
                        rx="14"
                        fill="none"
                        stroke={isDropHover ? '#72977C' : isHighlighted ? '#D6A65C' : '#51474A'}
                        strokeWidth="2.8"
                        strokeDasharray={isHighlighted && !isSelected ? '5 3' : undefined}
                      />
                    ) : (
                      <circle
                        r="42"
                        fill="none"
                        stroke={isDropHover ? '#72977C' : isHighlighted ? '#D6A65C' : '#51474A'}
                        strokeWidth="2.8"
                        strokeDasharray={isHighlighted && !isSelected ? '5 3' : undefined}
                      />
                    )
                  )}

                  {/* Accessible sage outline */}
                  {table.is_accessible && (
                    isRect ? (
                      <rect
                        x={-w / 2 - 4}
                        y={-h / 2 - 4}
                        width={w + 8}
                        height={h + 8}
                        rx="11"
                        fill="none"
                        stroke="#72977C"
                        strokeWidth="2.4"
                      />
                    ) : (
                      <circle r="31" fill="none" stroke="#72977C" strokeWidth="2.5" />
                    )
                  )}

                  {/* Table Body */}
                  {isRect ? (
                    <rect
                      x={-w / 2}
                      y={-h / 2}
                      width={w}
                      height={h}
                      rx="8"
                      fill={style.fill}
                      stroke={style.stroke}
                      strokeWidth="2"
                    />
                  ) : (
                    <circle
                      r="26"
                      fill={style.fill}
                      stroke={style.stroke}
                      strokeWidth="2"
                    />
                  )}

                  {/* Perimeter Seat Markers (Reference Image 2 & 3 aesthetic) */}
                  {seatDots.map((dot, idx) => (
                    <circle
                      key={idx}
                      cx={dot.dx}
                      cy={dot.dy}
                      r={dot.filled ? 4 : 3}
                      fill={dot.isWc ? '#72977C' : dot.filled ? '#EBC5CC' : '#FFFFFF'}
                      stroke={dot.isWc ? '#51474A' : dot.filled ? '#51474A' : '#C7AE7B'}
                      strokeWidth="0.9"
                    />
                  ))}

                  {/* Minimal Label: Table Number & Occupancy (e.g., 12 / 8/10) */}
                  <text
                    y={mode === 'guest_readonly' ? 4 : -2}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={style.text}
                  >
                    {shortNum}
                  </text>
                  {mode !== 'guest_readonly' && (
                    <text
                      y="11"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill={occ > table.capacity ? '#C97878' : '#92868A'}
                    >
                      {occ}/{table.capacity}
                    </text>
                  )}

                  {/* Small Wheelchair Accessibility Badge */}
                  {table.is_accessible && (
                    <g transform={`translate(${isRect ? -w / 2 + 2 : -18}, ${isRect ? -h / 2 - 2 : -19})`}>
                      <circle r="7.5" fill="#72977C" />
                      <text y="3" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF">
                        ♿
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
