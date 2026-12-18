import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  CheckCircle2,
  Circle,
  Info,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { api } from '../../services/api';
import { ArchitecturalFloorPlan } from '../ArchitecturalFloorPlan';
import { TemplateThumbnailSVG, VENUE_TEMPLATES } from '../VenueTemplateThumbnails';
import type { TableZone, VenueTable, VenueTemplateId } from '../../types';

interface VenueDesignerSectionProps {
  weddingId: string;
  tables: VenueTable[];
  decor: Record<string, any>;
  onSaved: () => Promise<void>;
}

export const VenueDesignerSection: React.FC<VenueDesignerSectionProps> = ({
  weddingId,
  tables: initialTables,
  decor: initialDecor,
  onSaved,
}) => {
  const [tables, setTables] = useState<VenueTable[]>(initialTables);
  const [decor, setDecor] = useState<Record<string, any>>(initialDecor || {});
  const [selectedId, setSelectedId] = useState<string | null>(initialTables[0]?.table_id || null);
  const [history, setHistory] = useState<VenueTable[][]>([]);
  const [redoStack, setRedoStack] = useState<VenueTable[][]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setTables(initialTables);
    setDecor(initialDecor || {});
    if (initialTables.length > 0 && !selectedId) {
      setSelectedId(initialTables[0].table_id);
    }
  }, [initialTables, initialDecor]);

  const commitHistory = (nextTables: VenueTable[]) => {
    setHistory((h) => [...h.slice(-14), tables]);
    setRedoStack([]);
    setTables(nextTables);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, tables]);
    setHistory((h) => h.slice(0, -1));
    setTables(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, tables]);
    setRedoStack((r) => r.slice(0, -1));
    setTables(next);
  };

  const handleApplyTemplate = async (templateId: VenueTemplateId) => {
    setSaving(true);
    setMsg('');
    try {
      const count = Math.max(12, tables.length || 42);
      const res = await api.applyVenueTemplate(weddingId, templateId, count, 10);
      commitHistory(res.tables);
      setDecor(res.decor);
      setSelectedId(res.tables[0]?.table_id || null);
      setMsg(`Applied "${VENUE_TEMPLATES.find((t) => t.id === templateId)?.name}" layout.`);
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  const updateTable = (tid: string, patch: Partial<VenueTable>, recordHistory = true) => {
    const next = tables.map((t) => {
      if (t.table_id !== tid) return t;
      const merged = { ...t, ...patch };
      if (patch.is_accessible === false) {
        merged.wheelchair_capacity = 0;
        merged.companion_capacity = 0;
      } else if (patch.is_accessible === true && merged.wheelchair_capacity === 0) {
        merged.wheelchair_capacity = 2;
        merged.companion_capacity = 2;
      }
      return merged;
    });
    if (recordHistory) commitHistory(next);
    else setTables(next);
  };

  const addTable = () => {
    const n = tables.length + 1;
    const tid = tables.some((t) => t.table_id === `T${String(n).padStart(2, '0')}`)
      ? `T${Date.now().toString().slice(-4)}`
      : `T${String(n).padStart(2, '0')}`;
    const newTb: VenueTable = {
      wedding_id: weddingId,
      table_id: tid,
      table_name: `Table ${n}`,
      capacity: 10,
      wheelchair_capacity: 0,
      companion_capacity: 0,
      zone: 'regular',
      is_accessible: false,
      position_x: 590,
      position_y: 430,
      shape: 'round',
      rotation: 0,
      width: 88,
      height: 44,
      is_vip: false,
    };
    commitHistory([...tables, newTb]);
    setSelectedId(tid);
  };

  const removeTable = (tid: string) => {
    commitHistory(tables.filter((t) => t.table_id !== tid));
    if (selectedId === tid) setSelectedId(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    try {
      await api.saveVenue(weddingId, tables, decor);
      setMsg(`Saved venue layout (${tables.length} tables).`);
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  const selected = tables.find((t) => t.table_id === selectedId) || null;
  const activeTemplate = decor?.template_id || 'classic_rounds';
  const minAisleCm = Number(decor?.min_aisle_width_cm ?? 150);
  const aisleValid = minAisleCm >= 120;

  return (
    <section id="venue" className="scroll-mt-28 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
            Interactive Venue Designer
          </h2>
          <p className="text-xs text-[#92868A]">
            Choose a layout template, drag tables on the floor plan, and configure accessibility
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            className="btn-ivory text-xs py-2 px-2.5"
            title="Undo layout change"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="btn-ivory text-xs py-2 px-2.5"
            title="Redo layout change"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button onClick={addTable} className="btn-ivory text-xs py-2 px-3">
            <Plus className="w-4 h-4" /> Table
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-sage text-xs py-2 px-4">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Venue'}
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-2xl bg-[#E5EEE3] border border-[#72977C]/40 px-4 py-2.5 text-xs">
          {msg}
        </div>
      )}

      {/* 6 Selectable Visual Layout Templates (Reference Image 2) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {VENUE_TEMPLATES.map((tpl) => {
          const isCurrent = activeTemplate === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleApplyTemplate(tpl.id)}
              disabled={saving}
              className={`pastel-card p-2.5 text-left transition hover:-translate-y-0.5 ${
                isCurrent ? 'ring-2 ring-[#72977C] bg-[#E5EEE3]/35' : 'bg-white/95'
              }`}
            >
              <TemplateThumbnailSVG id={tpl.id} />
              <div className="mt-2 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-[#F7E5E8] text-[10px] font-bold flex items-center justify-center text-[#51474A] shrink-0">
                  {tpl.number}
                </span>
                <p className="text-xs font-semibold text-[#51474A] truncate">{tpl.name}</p>
              </div>
              <p className="text-[10px] text-[#92868A] truncate mt-0.5">{tpl.subtitle}</p>
            </button>
          );
        })}
      </div>

      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Canvas */}
        <div className="xl:col-span-8 pastel-card p-3 sm:p-4 bg-white/95">
          <ArchitecturalFloorPlan
            tables={tables}
            decor={decor}
            selectedTableId={selectedId}
            onSelectTable={setSelectedId}
            mode="venue"
            editableTables
            onMoveTablePosition={(tid, x, y) =>
              updateTable(tid, { position_x: x, position_y: y }, false)
            }
          />
        </div>

        {/* Table & Architectural Controls */}
        <div className="xl:col-span-4 space-y-4">
          {/* Selected Table Controls */}
          <div className="pastel-card p-5 space-y-3.5 bg-white/95 text-xs">
            <div className="flex items-center justify-between border-b border-[#C7AE7B]/25 pb-2.5">
              <h3 className="font-serif text-lg font-bold text-[#51474A]">
                {selected ? selected.table_name : 'Select a Table'}
              </h3>
              {selected && (
                <button
                  onClick={() => removeTable(selected.table_id)}
                  className="text-[#C97878] hover:bg-[#FCEAEA] p-1.5 rounded-xl"
                  title="Remove table"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {selected ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Table Name</label>
                    <input
                      type="text"
                      value={selected.table_name}
                      onChange={(e) =>
                        updateTable(selected.table_id, { table_name: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Capacity</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={selected.capacity}
                      onChange={(e) =>
                        updateTable(selected.table_id, { capacity: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Shape</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateTable(selected.table_id, { shape: 'round' })}
                        className={`py-2 rounded-xl border flex items-center justify-center gap-1 ${
                          (selected.shape || 'round') === 'round'
                            ? 'bg-[#F7E5E8] border-[#C7AE7B] font-semibold'
                            : 'bg-white border-stone-200'
                        }`}
                      >
                        <Circle className="w-3.5 h-3.5" /> Round
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTable(selected.table_id, { shape: 'rect' })}
                        className={`py-2 rounded-xl border flex items-center justify-center gap-1 ${
                          selected.shape === 'rect'
                            ? 'bg-[#F7E5E8] border-[#C7AE7B] font-semibold'
                            : 'bg-white border-stone-200'
                        }`}
                      >
                        <Square className="w-3.5 h-3.5" /> Rect
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Thermal Zone</label>
                    <select
                      value={selected.zone}
                      onChange={(e) =>
                        updateTable(selected.table_id, { zone: e.target.value as TableZone })
                      }
                      className="w-full rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2 bg-white"
                    >
                      <option value="warm">Warm Zone</option>
                      <option value="regular">Regular</option>
                      <option value="cold">Cold Zone</option>
                    </select>
                  </div>
                </div>

                {selected.shape === 'rect' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1 flex items-center gap-1">
                        <RotateCw className="w-3 h-3" /> Rotate ({selected.rotation || 0}°)
                      </label>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={15}
                        value={selected.rotation || 0}
                        onChange={(e) =>
                          updateTable(selected.table_id, { rotation: Number(e.target.value) }, false)
                        }
                        className="w-full accent-[#C7AE7B]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Width ({selected.width || 88}px)</label>
                      <input
                        type="range"
                        min={64}
                        max={140}
                        value={selected.width || 88}
                        onChange={(e) =>
                          updateTable(selected.table_id, { width: Number(e.target.value) }, false)
                        }
                        className="w-full accent-[#C7AE7B]"
                      />
                    </div>
                  </div>
                )}

                {/* Accessibility Configuration */}
                <div className="rounded-2xl bg-[#E5EEE3]/70 border border-[#B8CBB7] p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-[#51474A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selected.is_accessible}
                      onChange={(e) =>
                        updateTable(selected.table_id, { is_accessible: e.target.checked })
                      }
                      className="accent-[#72977C] w-4 h-4"
                    />
                    <Accessibility className="w-4 h-4 text-[#72977C]" />
                    Wheelchair Accessible Table
                  </label>
                  {selected.is_accessible && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium mb-1">Wheelchair Spots</label>
                        <input
                          type="number"
                          min={1}
                          max={selected.capacity}
                          value={selected.wheelchair_capacity}
                          onChange={(e) =>
                            updateTable(selected.table_id, {
                              wheelchair_capacity: Number(e.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-[#72977C]/40 px-2.5 py-1.5 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium mb-1">Companion Seats</label>
                        <input
                          type="number"
                          min={0}
                          max={selected.capacity}
                          value={selected.companion_capacity ?? 2}
                          onChange={(e) =>
                            updateTable(selected.table_id, {
                              companion_capacity: Number(e.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-[#72977C]/40 px-2.5 py-1.5 bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[#92868A]">Tap any table on the canvas to customize it.</p>
            )}
          </div>

          {/* Architectural & Accessible Route Validation Card */}
          <div className="pastel-card p-4 space-y-2.5 bg-white/95 text-xs">
            <p className="font-semibold text-[#51474A] flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#72977C]" />
              Venue Route &amp; Decor Settings
            </p>
            <div className="flex items-center justify-between gap-2">
              <span>Min Accessible Aisle Width</span>
              <input
                type="number"
                min={60}
                max={300}
                value={minAisleCm}
                onChange={(e) =>
                  setDecor({ ...decor, min_aisle_width_cm: Number(e.target.value) })
                }
                className="w-20 rounded-xl border border-[#C7AE7B]/45 px-2 py-1 text-right"
              />
            </div>
            <p className={`text-[11px] flex items-center gap-1 ${aisleValid ? 'text-[#72977C]' : 'text-[#C97878]'}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {aisleValid
                ? `Aisle (${minAisleCm} cm) meets >= 120 cm wheelchair turning standard.`
                : `Aisle (${minAisleCm} cm) is below 120 cm minimum wheelchair clearance!`}
            </p>
            <label className="flex items-start gap-2 text-[11px] text-[#92868A] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={!!decor?.accessibility_verified_by_planner}
                onChange={(e) =>
                  setDecor({ ...decor, accessibility_verified_by_planner: e.target.checked })
                }
                className="mt-0.5 accent-[#72977C]"
              />
              <span>
                I confirm physical venue measurements match these planner-configured accessible routes.
              </span>
            </label>
          </div>
        </div>
      </div>
    </section>
  );
};
