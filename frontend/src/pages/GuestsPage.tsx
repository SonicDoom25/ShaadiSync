import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import {
  CheckSquare,
  Download,
  Edit2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import type { AgeCategory, Guest, RSVPStatus, WeddingSide } from '../types';

const PAGE_SIZE = 20;

const SAMPLE_CSV = `guest_id,full_name,family_id,family_name,wedding_side,age_category,rsvp_status,wheelchair_required,warm_seating_required,warm_seating_preferred,preferred_zone,notes
G001,Kamla Sharma (Dadi),F01,Sharma Family,bride,senior,confirmed,true,true,false,warm,Needs step-free aisle
G002,Rajesh Malhotra,F02,Malhotra Family,groom,adult,confirmed,false,false,false,near_stage,
G003,Suresh Kapoor,F03,Kapoor Family,bride,adult,confirmed,false,false,false,,
G004,Aarav Verma,F04,Verma Family,groom,child,pending,false,false,false,,Confirming by Friday
`;

const EMPTY_GUEST = {
  guest_id: '',
  full_name: '',
  family_id: '',
  family_name: '',
  wedding_side: 'bride' as WeddingSide,
  age_category: 'adult' as AgeCategory,
  rsvp_status: 'confirmed' as RSVPStatus,
  wheelchair_required: false,
  warm_seating_required: false,
  warm_seating_preferred: false,
  preferred_zone: '',
  notes: '',
};

export const GuestsPage: React.FC = () => {
  const { activeWedding, refreshWeddings } = useApp();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState('all');
  const [ageFilter, setAgeFilter] = useState('all');
  const [wheelchairOnly, setWheelchairOnly] = useState(false);
  const [warmOnly, setWarmOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Selection & bulk
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRsvp, setBulkRsvp] = useState<RSVPStatus>('confirmed');
  const [bulkFamilyId, setBulkFamilyId] = useState('');
  const [bulkFamilyName, setBulkFamilyName] = useState('');

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGuestId, setEditingGuestId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_GUEST);

  // Delete Confirmation
  const [confirmDeleteGuest, setConfirmDeleteGuest] = useState<Guest | null>(null);

  // CSV Import Preview Modal
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<any[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const loadGuests = async () => {
    if (!activeWedding) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.listGuests(activeWedding.wedding_id);
      setGuests(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load guests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGuests();
    setSelectedIds(new Set());
    setPage(1);
  }, [activeWedding?.wedding_id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      if (q && !g.full_name.toLowerCase().includes(q) && !g.family_name.toLowerCase().includes(q) && !g.guest_id.toLowerCase().includes(q)) {
        return false;
      }
      if (rsvpFilter !== 'all' && g.rsvp_status !== rsvpFilter) return false;
      if (ageFilter !== 'all' && g.age_category !== ageFilter) return false;
      if (wheelchairOnly && !g.wheelchair_required) return false;
      if (warmOnly && !g.warm_seating_required && !g.warm_seating_preferred) return false;
      return true;
    });
  }, [guests, search, rsvpFilter, ageFilter, wheelchairOnly, warmOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  const openAdd = () => {
    setEditingGuestId(null);
    setForm(EMPTY_GUEST);
    setModalOpen(true);
  };

  const openEdit = (g: Guest) => {
    setEditingGuestId(g.guest_id);
    setForm({
      guest_id: g.guest_id,
      full_name: g.full_name,
      family_id: g.family_id,
      family_name: g.family_name,
      wedding_side: g.wedding_side,
      age_category: g.age_category,
      rsvp_status: g.rsvp_status,
      wheelchair_required: g.wheelchair_required,
      warm_seating_required: g.warm_seating_required,
      warm_seating_preferred: g.warm_seating_preferred,
      preferred_zone: g.preferred_zone || '',
      notes: g.notes || '',
    });
    setModalOpen(true);
  };

  const handleSaveGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        guest_id: form.guest_id.trim() || undefined,
        preferred_zone: form.preferred_zone || null,
      };
      if (editingGuestId) {
        await api.updateGuest(activeWedding.wedding_id, editingGuestId, payload);
        setMessage(`Updated guest ${form.full_name}.`);
      } else {
        await api.createGuest(activeWedding.wedding_id, payload);
        setMessage(`Added guest ${form.full_name}.`);
      }
      setModalOpen(false);
      await loadGuests();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message || 'Could not save guest.');
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteGuest) return;
    try {
      await api.deleteGuest(activeWedding.wedding_id, confirmDeleteGuest.guest_id);
      setMessage(`Deleted ${confirmDeleteGuest.full_name}.`);
      setConfirmDeleteGuest(null);
      await loadGuests();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message || 'Failed to delete guest.');
    }
  };

  const handleBulkRsvp = async () => {
    if (selectedIds.size === 0) return;
    try {
      await api.bulkUpdateGuests(activeWedding.wedding_id, {
        guest_ids: Array.from(selectedIds),
        rsvp_status: bulkRsvp,
      });
      setMessage(`Updated RSVP status to '${bulkRsvp}' for ${selectedIds.size} guests.`);
      setSelectedIds(new Set());
      await loadGuests();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleBulkFamily = async () => {
    if (selectedIds.size === 0 || !bulkFamilyId.trim() || !bulkFamilyName.trim()) return;
    try {
      await api.bulkUpdateGuests(activeWedding.wedding_id, {
        guest_ids: Array.from(selectedIds),
        family_id: bulkFamilyId.trim(),
        family_name: bulkFamilyName.trim(),
      });
      setMessage(`Assigned ${selectedIds.size} guests to ${bulkFamilyName}.`);
      setSelectedIds(new Set());
      setBulkFamilyId('');
      setBulkFamilyName('');
      await loadGuests();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const parseBool = (val: any) => ['true', 'yes', '1', 'y'].includes(String(val ?? '').trim().toLowerCase());

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const errs: string[] = [];
        const seen = new Set<string>();
        const parsed: any[] = [];
        (res.data as any[]).forEach((row, idx) => {
          const rowNum = idx + 2;
          const gid = String(row.guest_id || '').trim();
          const name = String(row.full_name || '').trim();
          const famId = String(row.family_id || '').trim();
          const famName = String(row.family_name || '').trim();
          const side = String(row.wedding_side || 'bride').trim().toLowerCase();
          const age = String(row.age_category || 'adult').trim().toLowerCase();
          const rsvp = String(row.rsvp_status || 'confirmed').trim().toLowerCase();

          if (!gid) errs.push(`Row ${rowNum}: Missing guest_id.`);
          else if (seen.has(gid)) errs.push(`Row ${rowNum}: Duplicate guest_id '${gid}'.`);
          else seen.add(gid);

          if (!name) errs.push(`Row ${rowNum}: Missing full_name.`);
          if (!famId || !famName) errs.push(`Row ${rowNum}: Missing family_id or family_name.`);
          if (!['bride', 'groom', 'both'].includes(side)) {
            errs.push(`Row ${rowNum}: Invalid wedding_side '${side}' (use bride/groom/both).`);
          }
          if (!['child', 'adult', 'senior'].includes(age)) {
            errs.push(`Row ${rowNum}: Invalid age_category '${age}' (use child/adult/senior).`);
          }
          if (!['confirmed', 'pending', 'declined'].includes(rsvp)) {
            errs.push(`Row ${rowNum}: Invalid rsvp_status '${rsvp}' (use confirmed/pending/declined).`);
          }

          parsed.push({
            guest_id: gid,
            full_name: name,
            family_id: famId,
            family_name: famName,
            wedding_side: side,
            age_category: age,
            rsvp_status: rsvp,
            wheelchair_required: parseBool(row.wheelchair_required),
            warm_seating_required: parseBool(row.warm_seating_required),
            warm_seating_preferred: parseBool(row.warm_seating_preferred),
            preferred_zone: row.preferred_zone ? String(row.preferred_zone).trim() : null,
            notes: String(row.notes || '').trim(),
          });
        });

        setCsvRows(parsed);
        setCsvErrors(errs);
        setCsvModalOpen(true);
      },
    });
    e.target.value = '';
  };

  const confirmCsvImport = async () => {
    if (csvErrors.length > 0 || csvRows.length === 0) return;
    try {
      await api.bulkImportGuests(activeWedding.wedding_id, csvRows, replaceExisting);
      setMessage(`Imported ${csvRows.length} guests successfully.`);
      setCsvModalOpen(false);
      await loadGuests();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setCsvErrors([err.message || 'Import failed.']);
    }
  };

  const exportCsv = () => {
    const csv = Papa.unparse(
      guests.map((g) => ({
        guest_id: g.guest_id,
        full_name: g.full_name,
        family_id: g.family_id,
        family_name: g.family_name,
        wedding_side: g.wedding_side,
        age_category: g.age_category,
        rsvp_status: g.rsvp_status,
        wheelchair_required: g.wheelchair_required,
        warm_seating_required: g.warm_seating_required,
        warm_seating_preferred: g.warm_seating_preferred,
        preferred_zone: g.preferred_zone || '',
        assigned_table: g.assigned_table_name || '',
        notes: g.notes,
      }))
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeWedding.wedding_id}-guests.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shaadisync-sample-guests.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleAllVisible = () => {
    const next = new Set(selectedIds);
    const allSelected = paginated.every((g) => next.has(g.guest_id));
    paginated.forEach((g) => (allSelected ? next.delete(g.guest_id) : next.add(g.guest_id)));
    setSelectedIds(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#681E32]">Guest Management</h2>
          <p className="text-xs text-[#78716C]">
            {guests.length} total guests • {filtered.length} matching filters
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={downloadSample} className="btn-secondary text-xs py-2 px-3">
            <Download className="w-3.5 h-3.5" /> Sample CSV
          </button>
          <label className="btn-secondary text-xs py-2 px-3 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import CSV
            <input type="file" accept=".csv" onChange={handleCsvFile} className="hidden" />
          </label>
          <button onClick={exportCsv} className="btn-secondary text-xs py-2 px-3">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button onClick={openAdd} className="btn-primary text-xs py-2 px-3.5">
            <Plus className="w-4 h-4" /> Add Guest
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">{error}</div>}
      {message && <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524]">{message}</div>}

      {/* Search & Filters */}
      <div className="shaadi-card p-4 grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-center">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, family, or ID..."
            className="w-full rounded-xl border border-[#C6A15B]/45 pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#681E32]/25"
          />
        </div>

        <select
          value={rsvpFilter}
          onChange={(e) => {
            setRsvpFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#C6A15B]/45 px-3 py-2 text-xs bg-white"
        >
          <option value="all">All RSVPs</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending">Pending</option>
          <option value="declined">Declined</option>
        </select>

        <select
          value={ageFilter}
          onChange={(e) => {
            setAgeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#C6A15B]/45 px-3 py-2 text-xs bg-white"
        >
          <option value="all">All Ages</option>
          <option value="senior">Senior</option>
          <option value="adult">Adult</option>
          <option value="child">Child</option>
        </select>

        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={wheelchairOnly}
            onChange={(e) => {
              setWheelchairOnly(e.target.checked);
              setPage(1);
            }}
          />
          Wheelchair Only
        </label>

        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={warmOnly}
            onChange={(e) => {
              setWarmOnly(e.target.checked);
              setPage(1);
            }}
          />
          Warm Seating Only
        </label>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="shaadi-card p-3.5 bg-[#FBF5E6] flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-[#681E32] inline-flex items-center gap-1.5">
            <CheckSquare className="w-4 h-4" /> {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-2">
            <select
              value={bulkRsvp}
              onChange={(e) => setBulkRsvp(e.target.value as RSVPStatus)}
              className="rounded-lg border border-[#C6A15B]/50 px-2.5 py-1.5 bg-white"
            >
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </select>
            <button onClick={handleBulkRsvp} className="btn-primary text-xs py-1.5 px-3">
              Update RSVP
            </button>
          </div>

          <div className="flex items-center gap-2 border-l border-[#C6A15B]/40 pl-3">
            <input
              type="text"
              placeholder="Family ID (e.g. F05)"
              value={bulkFamilyId}
              onChange={(e) => setBulkFamilyId(e.target.value)}
              className="rounded-lg border border-[#C6A15B]/50 px-2.5 py-1.5 w-32 bg-white"
            />
            <input
              type="text"
              placeholder="Family Name"
              value={bulkFamilyName}
              onChange={(e) => setBulkFamilyName(e.target.value)}
              className="rounded-lg border border-[#C6A15B]/50 px-2.5 py-1.5 w-36 bg-white"
            />
            <button onClick={handleBulkFamily} className="btn-secondary text-xs py-1.5 px-3">
              Assign Family
            </button>
          </div>
        </div>
      )}

      {/* Guests Table */}
      <div className="shaadi-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF6ED] border-b border-[#C6A15B]/30 text-[#78716C] uppercase text-[11px]">
                <th className="py-3 px-3">
                  <input
                    type="checkbox"
                    checked={paginated.length > 0 && paginated.every((g) => selectedIds.has(g.guest_id))}
                    onChange={toggleAllVisible}
                  />
                </th>
                <th className="py-3 px-3">ID</th>
                <th className="py-3 px-3">Guest Name</th>
                <th className="py-3 px-3">Family</th>
                <th className="py-3 px-3">Side / Age</th>
                <th className="py-3 px-3">RSVP</th>
                <th className="py-3 px-3">Needs</th>
                <th className="py-3 px-3">Assigned Table</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#78716C]">
                    Loading guests...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#78716C]">
                    No guests found. Add guests or import a CSV file.
                  </td>
                </tr>
              ) : (
                paginated.map((g) => (
                  <tr key={g.guest_id} className="hover:bg-[#FAF6ED]/60">
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(g.guest_id)}
                        onChange={() => {
                          const next = new Set(selectedIds);
                          next.has(g.guest_id) ? next.delete(g.guest_id) : next.add(g.guest_id);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#78716C]">{g.guest_id}</td>
                    <td className="py-2.5 px-3 font-medium text-[#292524]">
                      {g.full_name}
                      {g.notes && <p className="text-[11px] text-[#78716C] truncate max-w-[200px]">{g.notes}</p>}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium">{g.family_name}</span>
                      <span className="text-[#78716C] ml-1">({g.family_id})</span>
                    </td>
                    <td className="py-2.5 px-3 capitalize">
                      {g.wedding_side} • {g.age_category}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          g.rsvp_status === 'confirmed'
                            ? 'bg-[#EAF3F1] text-[#548D85]'
                            : g.rsvp_status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {g.rsvp_status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 space-x-1">
                      {g.wheelchair_required && (
                        <span className="inline-block rounded bg-[#EAF3F1] border border-[#548D85]/40 px-1.5 py-0.5 text-[10px] font-semibold text-[#548D85]">
                          Wheelchair
                        </span>
                      )}
                      {g.warm_seating_required && (
                        <span className="inline-block rounded bg-[#F4E2B8] px-1.5 py-0.5 text-[10px] font-semibold text-[#4A1222]">
                          Warm Req
                        </span>
                      )}
                      {!g.warm_seating_required && g.warm_seating_preferred && (
                        <span className="inline-block rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] text-amber-800">
                          Warm Pref
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#681E32]">
                      {g.assigned_table_name || <span className="text-[#78716C] font-normal">Unassigned</span>}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-1">
                      <button
                        onClick={() => openEdit(g)}
                        className="p-1.5 rounded-lg hover:bg-[#FBF5E6] text-[#681E32]"
                        title="Edit guest"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmDeleteGuest(g)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-600"
                        title="Delete guest"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#C6A15B]/25 text-xs text-[#78716C]">
          <span>
            Page {page} of {totalPages} ({filtered.length} guests)
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn-secondary text-xs py-1 px-3"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="btn-secondary text-xs py-1 px-3"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Guest Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="shaadi-card max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-xl font-bold text-[#681E32]">
                {editingGuestId ? 'Edit Guest' : 'Add New Guest'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-[#78716C]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGuest} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Guest ID (optional)</label>
                  <input
                    type="text"
                    disabled={!!editingGuestId}
                    value={form.guest_id}
                    onChange={(e) => setForm({ ...form, guest_id: e.target.value })}
                    placeholder="Auto-generated"
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 disabled:bg-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Family ID *</label>
                  <input
                    type="text"
                    required
                    value={form.family_id}
                    onChange={(e) => setForm({ ...form, family_id: e.target.value })}
                    placeholder="F01"
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Family Name *</label>
                  <input
                    type="text"
                    required
                    value={form.family_name}
                    onChange={(e) => setForm({ ...form, family_name: e.target.value })}
                    placeholder="Sharma Family"
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Side</label>
                  <select
                    value={form.wedding_side}
                    onChange={(e) => setForm({ ...form, wedding_side: e.target.value as WeddingSide })}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-2.5 py-2 bg-white"
                  >
                    <option value="bride">Bride</option>
                    <option value="groom">Groom</option>
                    <option value="both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Age Category</label>
                  <select
                    value={form.age_category}
                    onChange={(e) => setForm({ ...form, age_category: e.target.value as AgeCategory })}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-2.5 py-2 bg-white"
                  >
                    <option value="adult">Adult</option>
                    <option value="senior">Senior</option>
                    <option value="child">Child</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">RSVP Status</label>
                  <select
                    value={form.rsvp_status}
                    onChange={(e) => setForm({ ...form, rsvp_status: e.target.value as RSVPStatus })}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-2.5 py-2 bg-white"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending</option>
                    <option value="declined">Declined</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.wheelchair_required}
                    onChange={(e) => setForm({ ...form, wheelchair_required: e.target.checked })}
                  />
                  Wheelchair Accessible Required
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.warm_seating_required}
                    onChange={(e) => setForm({ ...form, warm_seating_required: e.target.checked })}
                  />
                  Warm Seating Mandatory
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.warm_seating_preferred}
                    onChange={(e) => setForm({ ...form, warm_seating_preferred: e.target.checked })}
                  />
                  Warm Seating Preferred
                </label>
                <div>
                  <select
                    value={form.preferred_zone}
                    onChange={(e) => setForm({ ...form, preferred_zone: e.target.value })}
                    className="w-full rounded-xl border border-[#C6A15B]/45 px-2.5 py-1.5 bg-white"
                  >
                    <option value="">No Preferred Zone</option>
                    <option value="warm">Warm Zone</option>
                    <option value="near_stage">Near Stage</option>
                    <option value="vip">VIP Tables</option>
                    <option value="regular">Regular Hall</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Notes</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="btn-primary text-xs">
                  Save Guest
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteGuest && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="shaadi-card max-w-sm w-full p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-[#681E32]">Confirm Removal</h3>
            <p className="text-xs text-[#78716C]">
              Are you sure you want to delete <strong>{confirmDeleteGuest.full_name}</strong> ({confirmDeleteGuest.guest_id})?
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDeleteGuest(null)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button onClick={handleDelete} className="btn-primary bg-red-600 hover:bg-red-700 text-xs">
                Delete Guest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Preview Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="shaadi-card max-w-3xl w-full p-6 max-h-[90vh] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#681E32]">
                CSV Import Preview ({csvRows.length} rows)
              </h3>
              <button onClick={() => setCsvModalOpen(false)}>
                <X className="w-5 h-5 text-[#78716C]" />
              </button>
            </div>

            {csvErrors.length > 0 && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 max-h-36 overflow-y-auto">
                <p className="font-semibold mb-1">Please fix these validation errors before importing:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {csvErrors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
              />
              Replace existing guest list (leave unchecked to merge/update by Guest ID)
            </label>

            <div className="overflow-auto border border-[#C6A15B]/30 rounded-xl max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF6ED]">
                  <tr>
                    <th className="p-2">ID</th>
                    <th className="p-2">Name</th>
                    <th className="p-2">Family</th>
                    <th className="p-2">Age</th>
                    <th className="p-2">RSVP</th>
                    <th className="p-2">WC / Warm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {csvRows.slice(0, 50).map((r, i) => (
                    <tr key={i}>
                      <td className="p-2 font-mono">{r.guest_id}</td>
                      <td className="p-2">{r.full_name}</td>
                      <td className="p-2">{r.family_name} ({r.family_id})</td>
                      <td className="p-2">{r.age_category}</td>
                      <td className="p-2">{r.rsvp_status}</td>
                      <td className="p-2">
                        {r.wheelchair_required ? 'WC ' : ''}
                        {r.warm_seating_required ? 'WarmReq' : r.warm_seating_preferred ? 'WarmPref' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setCsvModalOpen(false)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                onClick={confirmCsvImport}
                disabled={csvErrors.length > 0 || csvRows.length === 0}
                className="btn-primary text-xs"
              >
                Import {csvRows.length} Guests
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
