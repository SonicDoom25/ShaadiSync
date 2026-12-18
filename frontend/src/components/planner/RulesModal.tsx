import React, { useState } from 'react';
import { Plus, Save, ShieldAlert, Sliders, Trash2, X } from 'lucide-react';
import { api } from '../../services/api';
import type { Guest, SeatingConstraint, Wedding, WeddingPreferences } from '../../types';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  wedding: Wedding;
  guests: Guest[];
  constraints: SeatingConstraint[];
  onRefresh: () => Promise<void>;
}

export const RulesModal: React.FC<RulesModalProps> = ({
  open,
  onClose,
  wedding,
  guests,
  constraints,
  onRefresh,
}) => {
  const [prefs, setPrefs] = useState<WeddingPreferences>(wedding.preferences);
  const [guestA, setGuestA] = useState(guests[0]?.guest_id || '');
  const [guestB, setGuestB] = useState(guests[1]?.guest_id || '');
  const [msg, setMsg] = useState('');

  if (!open) return null;

  const guestMap = new Map(guests.map((g) => [g.guest_id, g.full_name]));

  const handleAddConflict = async () => {
    if (!guestA || !guestB || guestA === guestB) return;
    await api.createConstraint(wedding.wedding_id, {
      rule_type: 'keep_apart',
      guest_ids: [guestA, guestB],
      is_mandatory: true,
      description: `Keep ${guestMap.get(guestA)} and ${guestMap.get(guestB)} apart`,
    });
    setMsg('Added mandatory keep-apart rule.');
    await onRefresh();
  };

  const handleDeleteRule = async (rid: string) => {
    await api.deleteConstraint(wedding.wedding_id, rid);
    await onRefresh();
  };

  const handleSavePrefs = async () => {
    await api.updateWedding(wedding.wedding_id, { preferences: prefs });
    setMsg('Saved solver preference weights.');
    await onRefresh();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="pastel-card w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl p-6 max-h-[88vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between border-b border-[#C7AE7B]/25 pb-3">
          <h3 className="font-serif text-xl font-bold text-[#51474A]">
            Seating Rules &amp; Optimization Weights
          </h3>
          <button onClick={onClose} className="p-1 text-[#92868A]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {msg && (
          <div className="rounded-2xl bg-[#E5EEE3] px-4 py-2 text-xs text-[#51474A]">{msg}</div>
        )}

        {/* Priority Sliders */}
        <div className="space-y-3 text-xs">
          <p className="font-semibold text-[#51474A] flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[#C7AE7B]" /> Optimization Sliders
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-2xl bg-[#FBF8F1]">
              <div className="flex justify-between font-medium mb-1">
                <span>Family Together</span>
                <span>{prefs.family_grouping_weight}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={prefs.family_grouping_weight}
                onChange={(e) =>
                  setPrefs({ ...prefs, family_grouping_weight: Number(e.target.value) })
                }
                className="w-full accent-[#72977C]"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#FBF8F1]">
              <div className="flex justify-between font-medium mb-1">
                <span>Warm Elders</span>
                <span>{prefs.warm_seating_weight}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={prefs.warm_seating_weight}
                onChange={(e) =>
                  setPrefs({ ...prefs, warm_seating_weight: Number(e.target.value) })
                }
                className="w-full accent-[#D6A65C]"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#FBF8F1]">
              <div className="flex justify-between font-medium mb-1">
                <span>Min Moves</span>
                <span>{prefs.minimize_changes_weight}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={prefs.minimize_changes_weight}
                onChange={(e) =>
                  setPrefs({ ...prefs, minimize_changes_weight: Number(e.target.value) })
                }
                className="w-full accent-[#EBC5CC]"
              />
            </div>
          </div>
          <button onClick={handleSavePrefs} className="btn-sage text-xs py-2 px-4">
            <Save className="w-3.5 h-3.5" /> Save Weights
          </button>
        </div>

        {/* Keep-Apart Conflict Builder */}
        <div className="space-y-3 text-xs pt-2 border-t border-[#C7AE7B]/25">
          <p className="font-semibold text-[#51474A] flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-[#C97878]" /> Add Keep-Apart Conflict
          </p>
          <div className="grid sm:grid-cols-3 gap-2">
            <select
              value={guestA}
              onChange={(e) => setGuestA(e.target.value)}
              className="rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2 bg-white"
            >
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.full_name}
                </option>
              ))}
            </select>
            <select
              value={guestB}
              onChange={(e) => setGuestB(e.target.value)}
              className="rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2 bg-white"
            >
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.full_name}
                </option>
              ))}
            </select>
            <button onClick={handleAddConflict} className="btn-blush text-xs py-2 px-3">
              <Plus className="w-3.5 h-3.5" /> Keep Apart
            </button>
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1.5">
            {constraints.map((c) => (
              <div
                key={c.rule_id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#FBF8F1]"
              >
                <span className="truncate pr-2">
                  <strong className="uppercase text-[10px] text-[#92868A] mr-1.5">
                    {c.is_mandatory ? 'Mandatory' : 'Optional'}
                  </strong>
                  {c.description || c.guest_ids.map((id) => guestMap.get(id) || id).join(' ↔ ')}
                </span>
                <button
                  onClick={() => handleDeleteRule(c.rule_id)}
                  className="text-[#C97878] p-1"
                  aria-label="Delete rule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
