import React, { useEffect, useState } from 'react';
import { Lock, Plus, Save, ShieldAlert, Sliders, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import type { Guest, RuleType, SeatingConstraint, WeddingPreferences } from '../types';

export const RulesPage: React.FC = () => {
  const { activeWedding, refreshWeddings } = useApp();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [rules, setRules] = useState<SeatingConstraint[]>([]);
  const [prefs, setPrefs] = useState<WeddingPreferences>({
    family_grouping_weight: 80,
    warm_seating_weight: 75,
    minimize_changes_weight: 85,
    prefer_warm_for_seniors: true,
    solver_time_limit_seconds: 30,
  });

  // New rule builder
  const [ruleType, setRuleType] = useState<RuleType>('keep_apart');
  const [guestA, setGuestA] = useState('');
  const [guestB, setGuestB] = useState('');
  const [familyId, setFamilyId] = useState('');
  const [isMandatory, setIsMandatory] = useState(true);
  const [priority, setPriority] = useState(90);
  const [description, setDescription] = useState('');

  // Optional NLP Assistant
  const [nlpText, setNlpText] = useState('');
  const [nlpMessage, setNlpMessage] = useState('');
  const [nlpProposals, setNlpProposals] = useState<any[]>([]);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    if (!activeWedding) return;
    setPrefs(activeWedding.preferences);
    const [gList, cList] = await Promise.all([
      api.listGuests(activeWedding.wedding_id),
      api.listConstraints(activeWedding.wedding_id),
    ]);
    setGuests(gList);
    setRules(cList);
    if (gList.length >= 2 && !guestA) {
      setGuestA(gList[0].guest_id);
      setGuestB(gList[1].guest_id);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeWedding?.wedding_id]);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  const families = Array.from(
    new Map(guests.map((g) => [g.family_id, g.family_name])).entries()
  );

  const guestNameMap = new Map(guests.map((g) => [g.guest_id, g.full_name]));

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      let guestIds: string[] = [];
      let desc = description.trim();
      if (ruleType === 'keep_apart') {
        if (!guestA || !guestB || guestA === guestB) {
          setError('Select two different guests for a keep-apart conflict rule.');
          return;
        }
        guestIds = [guestA, guestB];
        if (!desc) {
          desc = `Keep ${guestNameMap.get(guestA)} and ${guestNameMap.get(guestB)} at separate tables`;
        }
      } else if (ruleType === 'keep_together' || ruleType === 'prefer_near_stage') {
        if (!familyId && (!guestA || !guestB)) {
          setError('Select a family or guest pair.');
          return;
        }
        if (!familyId) guestIds = [guestA, guestB];
        if (!desc) {
          const famName = families.find(([id]) => id === familyId)?.[1] || 'Selected group';
          desc =
            ruleType === 'prefer_near_stage'
              ? `Prefer seats near the stage for ${famName}`
              : `Keep ${famName} together`;
        }
      }

      await api.createConstraint(activeWedding.wedding_id, {
        rule_type: ruleType,
        guest_ids: guestIds,
        family_id: familyId || null,
        target_zone: ruleType === 'prefer_near_stage' ? 'near_stage' : null,
        is_mandatory: isMandatory,
        priority,
        description: desc,
      });
      setDescription('');
      setMessage('Added seating rule.');
      await loadData();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message || 'Could not create rule.');
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await api.deleteConstraint(activeWedding.wedding_id, ruleId);
      setRules((prev) => prev.filter((r) => r.rule_id !== ruleId));
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveSliders = async () => {
    setError('');
    setMessage('');
    try {
      await api.updateWedding(activeWedding.wedding_id, { preferences: prefs });
      setMessage('Saved optimization priority weights. They will directly guide the CP-SAT objective.');
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleParseNlp = async () => {
    if (!nlpText.trim()) return;
    setNlpMessage('');
    try {
      const res = await api.parseNlpRules(activeWedding.wedding_id, nlpText);
      setNlpMessage(res.message);
      setNlpProposals(res.proposals || []);
    } catch (err: any) {
      setNlpMessage(err.message || 'NLP assistant unavailable.');
    }
  };

  const acceptNlpProposal = async (p: any, idx: number) => {
    await api.createConstraint(activeWedding.wedding_id, {
      rule_type: p.rule_type,
      guest_ids: p.guest_ids || [],
      family_id: p.family_id || null,
      target_zone: p.target_zone || null,
      is_mandatory: p.is_mandatory,
      priority: p.priority ?? 80,
      description: p.description,
    });
    setNlpProposals((prev) => prev.filter((_, i) => i !== idx));
    await loadData();
    await refreshWeddings(activeWedding.wedding_id);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#681E32]">Rules &amp; Preferences</h2>
        <p className="text-xs text-[#78716C]">
          Mandatory constraints are strictly enforced by CP-SAT. Priority sliders tune optional preferences.
        </p>
      </div>

      {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">{error}</div>}
      {message && <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524]">{message}</div>}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Mandatory vs Optional Overview + Priority Sliders */}
        <div className="lg:col-span-5 space-y-6">
          <div className="shaadi-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#681E32]">
              <Lock className="w-4 h-4" />
              <h3 className="font-serif text-lg font-bold">Hard Mandatory Constraints</h3>
            </div>
            <p className="text-xs text-[#78716C]">
              Never violated regardless of preference sliders:
            </p>
            <ul className="text-xs space-y-1.5 text-[#292524] list-disc pl-4">
              <li>Every confirmed guest receives exactly 1 seat (declined/pending excluded).</li>
              <li>Table seating capacity &amp; wheelchair capacity are never exceeded.</li>
              <li>Wheelchair users sit only at confirmed accessible tables.</li>
              <li>Mandatory warm-seating guests sit only in Warm zones.</li>
              <li>Mandatory keep-apart conflict pairs never share a table.</li>
              <li>Locked seating assignments remain pinned.</li>
            </ul>
          </div>

          <div className="shaadi-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-[#681E32]">
              <Sliders className="w-4 h-4" />
              <h3 className="font-serif text-lg font-bold">Optimization Priority Sliders</h3>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="flex justify-between font-medium mb-1">
                  <span>Keep Families Together</span>
                  <span className="text-[#681E32] font-bold">{prefs.family_grouping_weight} / 100</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={prefs.family_grouping_weight}
                  onChange={(e) =>
                    setPrefs({ ...prefs, family_grouping_weight: Number(e.target.value) })
                  }
                  className="w-full accent-[#681E32]"
                />
              </div>

              <div>
                <div className="flex justify-between font-medium mb-1">
                  <span>Preferred Warm Seating (Seniors)</span>
                  <span className="text-[#681E32] font-bold">{prefs.warm_seating_weight} / 100</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={prefs.warm_seating_weight}
                  onChange={(e) =>
                    setPrefs({ ...prefs, warm_seating_weight: Number(e.target.value) })
                  }
                  className="w-full accent-[#681E32]"
                />
              </div>

              <div>
                <div className="flex justify-between font-medium mb-1">
                  <span>Minimize Existing Seating Changes</span>
                  <span className="text-[#681E32] font-bold">{prefs.minimize_changes_weight} / 100</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={prefs.minimize_changes_weight}
                  onChange={(e) =>
                    setPrefs({ ...prefs, minimize_changes_weight: Number(e.target.value) })
                  }
                  className="w-full accent-[#681E32]"
                />
              </div>

              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.prefer_warm_for_seniors}
                  onChange={(e) =>
                    setPrefs({ ...prefs, prefer_warm_for_seniors: e.target.checked })
                  }
                />
                Automatically prefer warm tables for all senior guests
              </label>

              <button onClick={handleSaveSliders} className="btn-primary w-full text-xs">
                <Save className="w-3.5 h-3.5" /> Save Optimization Weights
              </button>
            </div>
          </div>

          {/* Optional Bedrock Assistant */}
          <div className="shaadi-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#681E32]">
              <Sparkles className="w-4 h-4 text-[#C6A15B]" />
              <h3 className="font-serif text-base font-bold">Optional AI Rule Assistant (Bedrock)</h3>
            </div>
            <p className="text-[11px] text-[#78716C]">
              Converts plain-English notes into structured rule proposals for your confirmation (disabled by default if AWS Bedrock is unconfigured).
            </p>
            <textarea
              rows={2}
              value={nlpText}
              onChange={(e) => setNlpText(e.target.value)}
              placeholder="e.g., Make sure Rajesh Malhotra and Suresh Kapoor sit separately"
              className="w-full rounded-xl border border-[#C6A15B]/45 p-2.5 text-xs"
            />
            <button onClick={handleParseNlp} className="btn-secondary w-full text-xs">
              Parse Natural-Language Rule
            </button>
            {nlpMessage && <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg">{nlpMessage}</p>}
            {nlpProposals.map((p, idx) => (
              <div key={idx} className="p-2.5 rounded-lg bg-[#FAF6ED] border border-[#C6A15B]/40 text-xs space-y-1.5">
                <p className="font-semibold">{p.description}</p>
                <p className="text-[11px] text-[#78716C]">
                  Type: {p.rule_type} • {p.is_mandatory ? 'Mandatory' : 'Optional'}
                </p>
                <button onClick={() => acceptNlpProposal(p, idx)} className="btn-sage text-[11px] py-1 px-2.5">
                  Confirm &amp; Add Rule
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Rule Builder + Active Rules Table */}
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleAddRule} className="shaadi-card p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-[#681E32]">
              <ShieldAlert className="w-4 h-4" />
              <h3 className="font-serif text-lg font-bold">Add Conflict or Grouping Rule</h3>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Rule Type</label>
                <select
                  value={ruleType}
                  onChange={(e) => {
                    const rt = e.target.value as RuleType;
                    setRuleType(rt);
                    setIsMandatory(rt === 'keep_apart');
                  }}
                  className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
                >
                  <option value="keep_apart">Keep Apart (Conflict Pair)</option>
                  <option value="keep_together">Keep Group / Family Together</option>
                  <option value="prefer_near_stage">Prefer Near Stage</option>
                </select>
              </div>

              <div className="flex items-end gap-4 pb-2">
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isMandatory}
                    onChange={(e) => setIsMandatory(e.target.checked)}
                  />
                  Mandatory Constraint
                </label>
              </div>
            </div>

            {ruleType === 'keep_apart' ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Guest 1</label>
                  <select
                    value={guestA}
                    onChange={(e) => setGuestA(e.target.value)}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
                  >
                    {guests.map((g) => (
                      <option key={g.guest_id} value={g.guest_id}>
                        {g.full_name} ({g.family_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Guest 2</label>
                  <select
                    value={guestB}
                    onChange={(e) => setGuestB(e.target.value)}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
                  >
                    {guests.map((g) => (
                      <option key={g.guest_id} value={g.guest_id}>
                        {g.full_name} ({g.family_name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div>
                <label className="block font-medium mb-1">Target Family</label>
                <select
                  value={familyId}
                  onChange={(e) => setFamilyId(e.target.value)}
                  className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
                >
                  <option value="">Select family...</option>
                  {families.map(([fid, fname]) => (
                    <option key={fid} value={fid}>
                      {fname} ({fid})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Description (Optional)</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Reason or planner note..."
                  className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Priority (0–100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                />
              </div>
            </div>

            <button type="submit" className="btn-primary text-xs">
              <Plus className="w-4 h-4" /> Add Rule
            </button>
          </form>

          {/* Active Rules List */}
          <div className="shaadi-card p-5 space-y-3">
            <h3 className="font-serif text-lg font-bold text-[#681E32]">
              Active Rules ({rules.length})
            </h3>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {rules.length === 0 ? (
                <p className="text-xs text-[#78716C]">No custom rules defined yet.</p>
              ) : (
                rules.map((r) => (
                  <div
                    key={r.rule_id}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#FAF6ED]/80 border border-[#C6A15B]/30 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] text-[#78716C]">{r.rule_id}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            r.is_mandatory
                              ? 'bg-[#681E32] text-[#F4E2B8]'
                              : 'bg-[#F4E2B8] text-[#4A1222]'
                          }`}
                        >
                          {r.is_mandatory ? 'MANDATORY' : `OPTIONAL (${r.priority})`}
                        </span>
                        <span className="uppercase text-[10px] font-semibold text-[#548D85]">
                          {r.rule_type.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="font-medium text-[#292524] mt-1">
                        {r.description ||
                          r.guest_ids.map((id) => guestNameMap.get(id) || id).join(' ↔ ')}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteRule(r.rule_id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg shrink-0"
                      title="Delete rule"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
