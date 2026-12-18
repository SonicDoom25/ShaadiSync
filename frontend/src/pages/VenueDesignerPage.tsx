import React, { useEffect, useState } from 'react';
import { Accessibility, Info, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import { FloorPlanSVG } from '../components/FloorPlanSVG';
import type { TableZone, VenueTable } from '../types';

export const VenueDesignerPage: React.FC = () => {
  const { activeWedding, refreshWeddings } = useApp();
  const [tables, setTables] = useState<VenueTable[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadTables = async () => {
    if (!activeWedding) return;
    setLoading(true);
    try {
      const data = await api.listTables(activeWedding.wedding_id);
      setTables(data);
      if (data.length > 0 && !selectedId) {
        setSelectedId(data[0].table_id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load venue tables.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTables();
  }, [activeWedding?.wedding_id]);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  const selectedTable = tables.find((t) => t.table_id === selectedId) || null;

  const updateLocalTable = (tableId: string, patch: Partial<VenueTable>) => {
    setTables((prev) =>
      prev.map((t) => {
        if (t.table_id !== tableId) return t;
        const next = { ...t, ...patch };
        if (patch.is_accessible === false) {
          next.wheelchair_capacity = 0;
        } else if (patch.is_accessible === true && next.wheelchair_capacity === 0) {
          next.wheelchair_capacity = 2;
        }
        return next;
      })
    );
  };

  const addTable = () => {
    const nextNum = tables.length + 1;
    const tid = `T${String(nextNum).padStart(2, '0')}`;
    const uniqueId = tables.some((t) => t.table_id === tid)
      ? `T${Date.now().toString().slice(-4)}`
      : tid;
    const newTable: VenueTable = {
      wedding_id: activeWedding.wedding_id,
      table_id: uniqueId,
      table_name: `Table ${nextNum}`,
      capacity: 10,
      wheelchair_capacity: 0,
      zone: 'regular',
      is_accessible: false,
      position_x: 590,
      position_y: 450,
      is_vip: false,
    };
    setTables((prev) => [...prev, newTable]);
    setSelectedId(uniqueId);
  };

  const removeTable = (tableId: string) => {
    setTables((prev) => prev.filter((t) => t.table_id !== tableId));
    if (selectedId === tableId) setSelectedId(null);
  };

  const handleSaveVenue = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const saved = await api.saveVenue(activeWedding.wedding_id, tables);
      setTables(saved);
      setMessage(`Saved ${saved.length} tables (${saved.reduce((s, t) => s + t.capacity, 0)} total seats).`);
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message || 'Failed to save venue layout.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setSaving(true);
    setError('');
    try {
      const reset = await api.resetVenue(activeWedding.wedding_id);
      setTables(reset);
      setSelectedId(reset[0]?.table_id || null);
      setMessage('Reset venue to default 42-table winter hall layout (420 seats).');
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message || 'Failed to reset venue.');
    } finally {
      setSaving(false);
    }
  };

  const totalCapacity = tables.reduce((sum, t) => sum + t.capacity, 0);
  const totalWheelchairCap = tables.reduce(
    (sum, t) => sum + (t.is_accessible ? Math.min(t.capacity, t.wheelchair_capacity) : 0),
    0
  );
  const totalWarmCap = tables
    .filter((t) => t.zone === 'warm')
    .reduce((sum, t) => sum + t.capacity, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#681E32]">Venue Designer</h2>
          <p className="text-xs text-[#78716C]">
            {tables.length} tables • {totalCapacity} seats • {totalWarmCap} warm seats •{' '}
            {totalWheelchairCap} wheelchair spots (drag tables to reposition)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={addTable} className="btn-secondary text-xs py-2 px-3">
            <Plus className="w-3.5 h-3.5" /> Add Table
          </button>
          <button onClick={handleResetDefault} disabled={saving} className="btn-secondary text-xs py-2 px-3">
            <RotateCcw className="w-3.5 h-3.5" /> Reset 42-Table Default
          </button>
          <button onClick={handleSaveVenue} disabled={saving} className="btn-primary text-xs py-2 px-4">
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Venue Layout'}
          </button>
        </div>
      </div>

      {/* Accessibility Planner Note */}
      <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524] flex items-center gap-2">
        <Info className="w-4 h-4 text-[#548D85] shrink-0" />
        <span>
          <strong>Planner Accessibility Verification:</strong> Wheelchair accessibility and capacities
          must be physically verified at the venue and explicitly enabled on each table below.
        </span>
      </div>

      {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">{error}</div>}
      {message && <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524]">{message}</div>}

      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Interactive SVG Floor Plan */}
        <div className="xl:col-span-8 shaadi-card p-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#78716C]">Loading venue floor plan...</div>
          ) : (
            <FloorPlanSVG
              tables={tables}
              selectedTableId={selectedId}
              onSelectTable={setSelectedId}
              editablePositions
              onMoveTable={(tid, x, y) => updateLocalTable(tid, { position_x: x, position_y: y })}
            />
          )}
        </div>

        {/* Selected Table Inspector */}
        <div className="xl:col-span-4 shaadi-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#C6A15B]/25 pb-3">
            <h3 className="font-serif text-lg font-bold text-[#681E32]">
              {selectedTable ? `Edit ${selectedTable.table_name}` : 'Select a Table'}
            </h3>
            {selectedTable && (
              <button
                onClick={() => removeTable(selectedTable.table_id)}
                className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg text-xs inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>

          {selectedTable ? (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Table Display Name</label>
                <input
                  type="text"
                  value={selectedTable.table_name}
                  onChange={(e) => updateLocalTable(selectedTable.table_id, { table_name: e.target.value })}
                  className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Seating Capacity</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={selectedTable.capacity}
                    onChange={(e) =>
                      updateLocalTable(selectedTable.table_id, { capacity: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-medium mb-1">Thermal Zone</label>
                  <select
                    value={selectedTable.zone}
                    onChange={(e) =>
                      updateLocalTable(selectedTable.table_id, { zone: e.target.value as TableZone })
                    }
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
                  >
                    <option value="warm">Warm (Heated)</option>
                    <option value="regular">Regular</option>
                    <option value="cold">Cold (Entrance)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/30 p-3 space-y-2.5">
                <label className="flex items-center gap-2 font-medium text-[#548D85] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedTable.is_accessible}
                    onChange={(e) =>
                      updateLocalTable(selectedTable.table_id, { is_accessible: e.target.checked })
                    }
                  />
                  <Accessibility className="w-4 h-4" />
                  Confirmed Wheelchair-Accessible Table
                </label>

                {selectedTable.is_accessible && (
                  <div>
                    <label className="block font-medium mb-1">Wheelchair Seating Capacity</label>
                    <input
                      type="number"
                      min={1}
                      max={selectedTable.capacity}
                      value={selectedTable.wheelchair_capacity}
                      onChange={(e) =>
                        updateLocalTable(selectedTable.table_id, {
                          wheelchair_capacity: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-[#548D85]/50 px-3 py-1.5 bg-white"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={selectedTable.is_vip}
                  onChange={(e) =>
                    updateLocalTable(selectedTable.table_id, { is_vip: e.target.checked })
                  }
                />
                VIP Stage-Front Designation
              </label>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-medium mb-1">X Coordinate</label>
                  <input
                    type="number"
                    value={Math.round(selectedTable.position_x)}
                    onChange={(e) =>
                      updateLocalTable(selectedTable.table_id, { position_x: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Y Coordinate</label>
                  <input
                    type="number"
                    value={Math.round(selectedTable.position_y)}
                    onChange={(e) =>
                      updateLocalTable(selectedTable.table_id, { position_y: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-1.5"
                  />
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#78716C]">Click any table on the floor plan to inspect or edit it.</p>
          )}
        </div>
      </div>
    </div>
  );
};
