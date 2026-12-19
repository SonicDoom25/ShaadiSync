import React, { useMemo, useState } from 'react';
import Papa from 'papaparse';
import {
  Accessibility,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit2,
  Flame,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import type { AgeCategory, Guest, RSVPStatus, WeddingSide } from '../../types';

interface GuestCardsSectionProps {
  weddingId: string;
  guests: Guest[];
  onRefresh: () => Promise<void>;
  onRunReoptimize?: () => Promise<void>;
  externalAddOpen?: boolean;
  onCloseExternalAdd?: () => void;
  csvInputRef?: React.RefObject<HTMLInputElement>;
}

const PAGE_SIZE = 6;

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
  phone_number: '',
  notes: '',
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const GuestCardsSection: React.FC<GuestCardsSectionProps> = ({
  weddingId,
  guests,
  onRefresh,
  onRunReoptimize,
  externalAddOpen,
  onCloseExternalAdd,
  csvInputRef,
}) => {
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState('all');
  const [rsvpFilter, setRsvpFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRsvp, setBulkRsvp] = useState<RSVPStatus>('confirmed');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_GUEST);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // CSV preview
  const [csvRows, setCsvRows] = useState<any[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [reoptimizing, setReoptimizing] = useState(false);

  const isAddOpen = modalOpen || !!externalAddOpen;

  const pendingFamilies = useMemo(() => {
    const map = new Map<string, { family_id: string; family_name: string; ids: string[] }>();
    guests
      .filter((g) => g.rsvp_status === 'pending')
      .forEach((g) => {
        const entry = map.get(g.family_id) || {
          family_id: g.family_id,
          family_name: g.family_name,
          ids: [],
        };
        entry.ids.push(g.guest_id);
        map.set(g.family_id, entry);
      });
    return Array.from(map.values());
  }, [guests]);

  const handleConfirmPendingFamily = async (ids: string[], familyName: string) => {
    setReoptimizing(true);
    try {
      await api.bulkUpdateGuests(weddingId, { guest_ids: ids, rsvp_status: 'confirmed' });
      setMessage(`Confirmed ${familyName} (${ids.length} guests).`);
      await onRefresh();
    } finally {
      setReoptimizing(false);
    }
  };

  const handleReoptimizeClick = async () => {
    if (!onRunReoptimize) return;
    setReoptimizing(true);
    try {
      await onRunReoptimize();
    } finally {
      setReoptimizing(false);
    }
  };

  const families = useMemo(() => {
    const map = new Map<string, string>();
    guests.forEach((g) => map.set(g.family_id, g.family_name));
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [guests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      if (
        q &&
        !g.full_name.toLowerCase().includes(q) &&
        !g.family_name.toLowerCase().includes(q) &&
        !g.guest_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (familyFilter !== 'all' && g.family_id !== familyFilter) return false;
      if (rsvpFilter !== 'all' && g.rsvp_status !== rsvpFilter) return false;
      return true;
    });
  }, [guests, search, familyFilter, rsvpFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(safePage * PAGE_SIZE, filtered.length);
  const coveragePct = filtered.length === 0 ? 0 : Math.round((endIdx / filtered.length) * 100);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openEdit = (g: Guest) => {
    setEditingId(g.guest_id);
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
      phone_number: g.phone_number || '',
      notes: g.notes || '',
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setForm(EMPTY_GUEST);
    onCloseExternalAdd?.();
  };

  const handleSaveGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        guest_id: form.guest_id.trim() || undefined,
        phone_number: form.phone_number.trim() || null,
        preferred_zone: form.preferred_zone || null,
      };
      if (editingId) {
        await api.updateGuest(weddingId, editingId, payload);
        setMessage(`Updated ${form.full_name}.`);
      } else {
        await api.createGuest(weddingId, payload);
        setMessage(`Added ${form.full_name}.`);
      }
      closeModal();
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not save guest.');
    }
  };

  const handleDelete = async (g: Guest) => {
    await api.deleteGuest(weddingId, g.guest_id);
    setMessage(`Removed ${g.full_name}.`);
    await onRefresh();
  };

  const handleBulkRsvp = async () => {
    if (selectedIds.size === 0) return;
    await api.bulkUpdateGuests(weddingId, {
      guest_ids: Array.from(selectedIds),
      rsvp_status: bulkRsvp,
    });
    setMessage(`Updated ${selectedIds.size} guests to ${bulkRsvp}.`);
    setSelectedIds(new Set());
    await onRefresh();
  };

  const parseBool = (val: any) =>
    ['true', 'yes', '1', 'y'].includes(String(val ?? '').trim().toLowerCase());

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
          if (!gid) errs.push(`Row ${rowNum}: Missing guest_id`);
          else if (seen.has(gid)) errs.push(`Row ${rowNum}: Duplicate guest_id '${gid}'`);
          else seen.add(gid);
          if (!name) errs.push(`Row ${rowNum}: Missing full_name`);
          if (!famId || !famName) errs.push(`Row ${rowNum}: Missing family_id or family_name`);
          parsed.push({
            guest_id: gid,
            full_name: name,
            family_id: famId,
            family_name: famName,
            wedding_side: ['bride', 'groom', 'both'].includes(side) ? side : 'bride',
            age_category: ['child', 'adult', 'senior'].includes(age) ? age : 'adult',
            rsvp_status: ['confirmed', 'pending', 'declined'].includes(rsvp) ? rsvp : 'confirmed',
            wheelchair_required: parseBool(row.wheelchair_required),
            warm_seating_required: parseBool(row.warm_seating_required),
            warm_seating_preferred: parseBool(row.warm_seating_preferred),
            preferred_zone: row.preferred_zone ? String(row.preferred_zone).trim() : null,
            phone_number: row.phone_number ? String(row.phone_number).trim() : null,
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

  const confirmCsv = async () => {
    if (csvErrors.length > 0 || csvRows.length === 0) return;
    await api.bulkImportGuests(weddingId, csvRows, replaceExisting);
    setMessage(`Imported ${csvRows.length} guests.`);
    setCsvModalOpen(false);
    await onRefresh();
  };

  const rsvpBadge = (status: RSVPStatus) => {
    if (status === 'confirmed') {
      return <CheckCircle2 className="w-4 h-4 text-[#72977C]" aria-label="Confirmed RSVP" />;
    }
    if (status === 'pending') {
      return <Clock className="w-4 h-4 text-[#D6A65C]" aria-label="Pending RSVP" />;
    }
    return <XCircle className="w-4 h-4 text-[#C97878]" aria-label="Declined RSVP" />;
  };

  return (
    <section id="guests" className="scroll-mt-28 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
            Guests &amp; RSVPs
          </h2>
          <p className="text-xs text-[#92868A]">
            {guests.length} total • {guests.filter((g) => g.rsvp_status === 'confirmed').length} confirmed •{' '}
            {guests.filter((g) => g.rsvp_status === 'pending').length} pending
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRunReoptimize && (
            <button
              onClick={handleReoptimizeClick}
              disabled={reoptimizing}
              className="btn-sage text-xs py-2 px-3"
              title="Re-run solver for RSVP changes"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reoptimizing ? 'animate-spin' : ''}`} />
              Reoptimize
            </button>
          )}
          <div className="inline-flex rounded-2xl bg-white border border-[#C7AE7B]/35 p-1">
            <button
              onClick={() => setViewMode('cards')}
              title="Card view"
              className={`p-1.5 rounded-xl ${viewMode === 'cards' ? 'bg-[#F7E5E8] text-[#51474A]' : 'text-[#92868A]'}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              title="Compact list view"
              className={`p-1.5 rounded-xl ${viewMode === 'list' ? 'bg-[#F7E5E8] text-[#51474A]' : 'text-[#92868A]'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <label className="btn-ivory text-xs py-2 px-3 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> CSV
            <input ref={csvInputRef} type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>
          <button
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_GUEST);
              setModalOpen(true);
            }}
            className="btn-blush text-xs py-2 px-3.5"
          >
            <Plus className="w-4 h-4" /> Add Guest
          </button>
        </div>
      </div>

      {error && <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878]/50 px-4 py-2.5 text-xs">{error}</div>}
      {message && <div className="rounded-2xl bg-[#E5EEE3] border border-[#72977C]/40 px-4 py-2.5 text-xs">{message}</div>}

      {/* Pending Family RSVPs Quick Confirm Bar */}
      {pendingFamilies.length > 0 && (
        <div className="pastel-card px-3 py-2 bg-[#FEF6E8]/80 border-[#D6A65C]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#51474A] flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#D6A65C]" />
            Pending RSVPs ({pendingFamilies.length} {pendingFamilies.length === 1 ? 'family' : 'families'}):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {pendingFamilies.slice(0, 4).map((pf) => (
              <button
                key={pf.family_id}
                type="button"
                disabled={reoptimizing}
                onClick={() => handleConfirmPendingFamily(pf.ids, pf.family_name)}
                className="px-2.5 py-1 rounded-xl bg-white border border-[#C7AE7B]/45 hover:bg-[#E5EEE3] font-medium inline-flex items-center gap-1 transition"
              >
                <UserCheck className="w-3 h-3 text-[#72977C]" />
                Confirm {pf.family_name} ({pf.ids.length})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="pastel-card p-2.5 flex flex-wrap items-center gap-2 bg-white/95">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#92868A] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search guest or family..."
            className="w-full rounded-2xl border border-[#C7AE7B]/40 bg-[#FBF8F1] pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#EBC5CC]"
          />
        </div>

        <select
          value={familyFilter}
          onChange={(e) => {
            setFamilyFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-2xl border border-[#C7AE7B]/40 bg-white px-3 py-2 text-xs"
        >
          <option value="all">All Families ({families.length})</option>
          {families.map(([fid, fname]) => (
            <option key={fid} value={fid}>
              {fname}
            </option>
          ))}
        </select>

        <div className="flex gap-1.5">
          {(['all', 'confirmed', 'pending', 'declined'] as const).map((r) => (
            <button
              key={r}
              onClick={() => {
                setRsvpFilter(r);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-2xl text-xs font-medium capitalize transition ${
                rsvpFilter === r
                  ? 'bg-[#EBC5CC] text-[#51474A] font-semibold'
                  : 'bg-[#FBF8F1] text-[#92868A]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Bar */}
      {selectedIds.size > 0 && (
        <div className="pastel-card p-3 bg-[#F7E5E8]/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold">{selectedIds.size} guests selected</span>
          <div className="flex items-center gap-2">
            <select
              value={bulkRsvp}
              onChange={(e) => setBulkRsvp(e.target.value as RSVPStatus)}
              className="rounded-xl border border-[#C7AE7B]/50 px-2.5 py-1.5 bg-white"
            >
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </select>
            <button onClick={handleBulkRsvp} className="btn-sage text-xs py-1.5 px-3">
              <UserCheck className="w-3.5 h-3.5" /> Apply RSVP
            </button>
            <button onClick={() => setSelectedIds(new Set())} className="text-[#92868A] px-2">
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Visual Guest Cards OR Optional Compact List */}
      {viewMode === 'cards' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {paginated.map((g) => {
            const isOpen = expandedId === g.guest_id;
            const checked = selectedIds.has(g.guest_id);
            return (
              <div
                key={g.guest_id}
                className={`pastel-card p-3.5 transition bg-white/95 ${
                  checked ? 'ring-2 ring-[#EBC5CC]' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    aria-label={`Select ${g.full_name}`}
                    onChange={() => {
                      const next = new Set(selectedIds);
                      checked ? next.delete(g.guest_id) : next.add(g.guest_id);
                      setSelectedIds(next);
                    }}
                    className="accent-[#72977C] w-4 h-4 shrink-0"
                  />

                  <div className="w-10 h-10 rounded-full bg-[#F7E5E8] border border-[#C7AE7B]/40 flex items-center justify-center font-serif font-bold text-xs text-[#51474A] shrink-0">
                    {initials(g.full_name)}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : g.guest_id)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <p className="font-semibold text-sm text-[#51474A] truncate">{g.full_name}</p>
                    <p className="text-xs text-[#92868A] truncate">{g.family_name}</p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {g.age_category === 'senior' && (
                      <span title="Senior Guest" className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FBF8F1] border border-[#C7AE7B]/40 text-[#92868A]">
                        Sr
                      </span>
                    )}
                    {g.wheelchair_required && (
                      <span title="Wheelchair accessibility required">
                        <Accessibility className="w-4 h-4 text-[#72977C]" />
                      </span>
                    )}
                    {(g.warm_seating_required || g.warm_seating_preferred) && (
                      <span title={g.warm_seating_required ? 'Mandatory warm seating' : 'Warm seating preferred'}>
                        <Flame className="w-4 h-4 text-[#D6A65C]" />
                      </span>
                    )}
                    <span title={`RSVP: ${g.rsvp_status}`}>{rsvpBadge(g.rsvp_status)}</span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : g.guest_id)}
                      className="p-1 text-[#92868A]"
                      aria-label="Expand guest details"
                    >
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Quick Table Pill */}
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FBF8F1] border border-[#C7AE7B]/30 text-[#51474A] font-medium">
                    {g.assigned_table_name || 'Unassigned'}
                  </span>
                  <span className="text-[#92868A] capitalize">
                    {g.rsvp_status}
                  </span>
                </div>

                {/* Expandable Progressive Disclosure Detail */}
                {isOpen && (
                  <div className="mt-3 pt-3 border-t border-[#C7AE7B]/25 text-xs space-y-2">
                    <div className="flex flex-wrap gap-2 text-[#92868A] capitalize">
                      <span>{g.wedding_side} side</span> • <span>{g.age_category}</span>
                      {g.phone_number && (
                        <span className="font-mono normal-case">• Phone: {g.phone_number}</span>
                      )}
                      {g.notes && <span>• {g.notes}</span>}
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(g)} className="btn-ivory text-xs py-1.5 px-3 flex-1">
                        <Edit2 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => handleDelete(g)}
                        className="btn-ivory text-xs py-1.5 px-3 text-[#C97878]"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="pastel-card overflow-x-auto bg-white/95">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FBF8F1] border-b border-[#C7AE7B]/30 text-[#92868A]">
              <tr>
                <th className="px-3 py-2">Guest</th>
                <th className="px-3 py-2">Family</th>
                <th className="px-3 py-2">RSVP</th>
                <th className="px-3 py-2">Needs</th>
                <th className="px-3 py-2">Table</th>
                <th className="px-3 py-2 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C7AE7B]/15">
              {paginated.map((g) => (
                <tr key={g.guest_id}>
                  <td className="px-3 py-2 font-medium">{g.full_name}</td>
                  <td className="px-3 py-2 text-[#92868A]">{g.family_name}</td>
                  <td className="px-3 py-2">{rsvpBadge(g.rsvp_status)}</td>
                  <td className="px-3 py-2 flex items-center gap-1.5">
                    {g.wheelchair_required && <Accessibility className="w-3.5 h-3.5 text-[#72977C]" />}
                    {g.warm_seating_required && <Flame className="w-3.5 h-3.5 text-[#D6A65C]" />}
                  </td>
                  <td className="px-3 py-2 font-medium">{g.assigned_table_name || '—'}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => openEdit(g)} className="p-1 text-[#51474A]">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination & Coverage Bar (fits without scrolling) */}
      {filtered.length > 0 && (
        <div className="pastel-card px-3.5 py-2.5 bg-white/95 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-semibold text-[#51474A]">
              Showing {startIdx}–{endIdx}
            </span>
            <span className="text-[#92868A]">
              {filtered.length === guests.length
                ? `${endIdx} of ${guests.length} guests covered (${coveragePct}%)`
                : `${endIdx} of ${filtered.length} matching covered (${guests.length} total)`}
            </span>
            <div className="hidden sm:block w-28 h-1.5 rounded-full bg-[#FBF8F1] border border-[#C7AE7B]/30 overflow-hidden">
              <div
                className="h-full bg-[#72977C] transition-all duration-200"
                style={{ width: `${coveragePct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#92868A]">
              Page {safePage} of {totalPages}
            </span>
            <button
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-ivory text-xs py-1.5 px-3"
            >
              Prev
            </button>
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn-ivory text-xs py-1.5 px-3"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Add/Edit Guest Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="pastel-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#51474A]">
                {editingId ? 'Edit Guest' : 'Add Guest'}
              </h3>
              <button onClick={closeModal} className="p-1 text-[#92868A]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGuest} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Family Name *</label>
                  <input
                    type="text"
                    required
                    value={form.family_name}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        family_name: e.target.value,
                        family_id: form.family_id || e.target.value.slice(0, 6).toUpperCase(),
                      })
                    }
                    placeholder="Sharma Family"
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 px-3 py-2.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Family ID *</label>
                  <input
                    type="text"
                    required
                    value={form.family_id}
                    onChange={(e) => setForm({ ...form, family_id: e.target.value })}
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Age</label>
                  <select
                    value={form.age_category}
                    onChange={(e) => setForm({ ...form, age_category: e.target.value as AgeCategory })}
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 px-2.5 py-2.5 bg-white"
                  >
                    <option value="adult">Adult</option>
                    <option value="senior">Senior</option>
                    <option value="child">Child</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">RSVP</label>
                  <select
                    value={form.rsvp_status}
                    onChange={(e) => setForm({ ...form, rsvp_status: e.target.value as RSVPStatus })}
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 px-2.5 py-2.5 bg-white"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending</option>
                    <option value="declined">Declined</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Phone Number (for Guest Login)</label>
                <input
                  type="tel"
                  value={form.phone_number}
                  onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                  placeholder="9800000001"
                  className="w-full rounded-2xl border border-[#C7AE7B]/50 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={form.wheelchair_required}
                    onChange={(e) => setForm({ ...form, wheelchair_required: e.target.checked })}
                    className="accent-[#72977C] w-4 h-4"
                  />
                  Wheelchair Accessible
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={form.warm_seating_required}
                    onChange={(e) => setForm({ ...form, warm_seating_required: e.target.checked })}
                    className="accent-[#D6A65C] w-4 h-4"
                  />
                  Warm Seating Required
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={closeModal} className="btn-ivory text-xs">
                  Cancel
                </button>
                <button type="submit" className="btn-blush text-xs">
                  Save Guest
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Preview Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="pastel-card max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold">CSV Import ({csvRows.length} guests)</h3>
              <button onClick={() => setCsvModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {csvErrors.length > 0 && (
              <div className="rounded-2xl bg-[#FCEAEA] p-3 text-xs max-h-32 overflow-y-auto">
                {csvErrors.map((er, i) => (
                  <p key={i}>{er}</p>
                ))}
              </div>
            )}
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
              />
              Replace existing guest list
            </label>
            <div className="overflow-auto border rounded-2xl max-h-64 text-xs">
              <table className="w-full text-left">
                <thead className="bg-[#FBF8F1]">
                  <tr>
                    <th className="p-2">ID</th>
                    <th className="p-2">Name</th>
                    <th className="p-2">Family</th>
                    <th className="p-2">RSVP</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {csvRows.slice(0, 40).map((r, i) => (
                    <tr key={i}>
                      <td className="p-2 font-mono">{r.guest_id}</td>
                      <td className="p-2">{r.full_name}</td>
                      <td className="p-2">{r.family_name}</td>
                      <td className="p-2">{r.rsvp_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCsvModalOpen(false)} className="btn-ivory text-xs">
                Cancel
              </button>
              <button
                onClick={confirmCsv}
                disabled={csvErrors.length > 0 || csvRows.length === 0}
                className="btn-sage text-xs"
              >
                Import {csvRows.length} Guests
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
