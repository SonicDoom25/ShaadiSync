import type {
  CurrentSeating,
  DashboardData,
  Guest,
  GuestPortalProfile,
  GuestPortalSeating,
  OptimizationJob,
  SeatingConstraint,
  SeatingPlan,
  TokenResponse,
  UserProfile,
  VenueTable,
  VenueTemplateId,
  Wedding,
  WeddingPreferences,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

function getToken(overrideToken?: string | null): string | null {
  if (overrideToken !== undefined) return overrideToken;
  return localStorage.getItem('shaadisync_token');
}

export class ApiError extends Error {
  status: number;
  detail: any;

  constructor(message: string, status: number, detail?: any) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null
): Promise<T> {
  const token = getToken(tokenOverride);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (resp.status === 204) {
    return undefined as T;
  }

  const text = await resp.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!resp.ok) {
    const msg =
      (data && typeof data.detail === 'string' && data.detail) ||
      (data && data.detail?.message) ||
      `Request failed (${resp.status})`;
    throw new ApiError(msg, resp.status, data?.detail);
  }

  return data as T;
}

export const api = {
  // Planner Auth
  login: (email: string, password: string) =>
    request<TokenResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (full_name: string, email: string, password: string, organization = '') =>
    request<TokenResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, email, password, organization }),
    }),

  demoLogin: () =>
    request<TokenResponse>('/api/v1/auth/demo', { method: 'POST' }, null),

  me: () => request<UserProfile>('/api/v1/auth/me'),

  // Weddings
  listWeddings: () => request<Wedding[]>('/api/v1/weddings'),

  getWedding: (wid: string) => request<Wedding>(`/api/v1/weddings/${wid}`),

  createWedding: (payload: {
    wedding_name: string;
    bride_name: string;
    groom_name: string;
    event_date: string;
    venue_name: string;
    expected_guests: number;
    table_count: number;
    seats_per_table: number;
    notes?: string;
  }) =>
    request<Wedding>('/api/v1/weddings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loadDemoWedding: () =>
    request<Wedding>('/api/v1/weddings/demo', { method: 'POST' }),

  updateWedding: (wid: string, payload: Partial<Wedding> & { preferences?: WeddingPreferences }) =>
    request<Wedding>(`/api/v1/weddings/${wid}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Dashboard & Reports
  getDashboard: (wid: string) => request<DashboardData>(`/api/v1/weddings/${wid}/dashboard`),

  getReports: (wid: string) => request<any>(`/api/v1/weddings/${wid}/reports`),

  downloadReportsCsv: async (wid: string) => {
    const token = getToken();
    const resp = await fetch(`${API_BASE}/api/v1/weddings/${wid}/reports/csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) throw new ApiError('Failed to download CSV', resp.status);
    return resp.text();
  },

  // Guests
  listGuests: (wid: string) => request<Guest[]>(`/api/v1/weddings/${wid}/guests`),

  createGuest: (wid: string, guest: Partial<Guest>) =>
    request<Guest>(`/api/v1/weddings/${wid}/guests`, {
      method: 'POST',
      body: JSON.stringify(guest),
    }),

  bulkImportGuests: (wid: string, guests: Partial<Guest>[], replaceExisting = false) =>
    request<Guest[]>(`/api/v1/weddings/${wid}/guests/bulk`, {
      method: 'POST',
      body: JSON.stringify({ guests, replace_existing: replaceExisting }),
    }),

  bulkUpdateGuests: (
    wid: string,
    payload: { guest_ids: string[]; rsvp_status?: string; family_id?: string; family_name?: string }
  ) =>
    request<{ updated: number }>(`/api/v1/weddings/${wid}/guests/bulk`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateGuest: (wid: string, gid: string, updates: Partial<Guest>) =>
    request<Guest>(`/api/v1/weddings/${wid}/guests/${gid}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  deleteGuest: (wid: string, gid: string) =>
    request<void>(`/api/v1/weddings/${wid}/guests/${gid}`, { method: 'DELETE' }),

  // Venue
  getVenue: (wid: string) =>
    request<{ wedding_id: string; tables: VenueTable[]; decor: Record<string, any> }>(
      `/api/v1/weddings/${wid}/venue`
    ),

  listTables: (wid: string) => request<VenueTable[]>(`/api/v1/weddings/${wid}/tables`),

  createTable: (wid: string, table: Partial<VenueTable>) =>
    request<VenueTable>(`/api/v1/weddings/${wid}/tables`, {
      method: 'POST',
      body: JSON.stringify(table),
    }),

  updateTable: (wid: string, tid: string, updates: Partial<VenueTable>) =>
    request<VenueTable>(`/api/v1/weddings/${wid}/tables/${tid}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  deleteTable: (wid: string, tid: string) =>
    request<void>(`/api/v1/weddings/${wid}/tables/${tid}`, { method: 'DELETE' }),

  saveVenue: (wid: string, tables: Partial<VenueTable>[], decor?: Record<string, any>) =>
    request<VenueTable[]>(`/api/v1/weddings/${wid}/venue`, {
      method: 'PUT',
      body: JSON.stringify({ tables, decor }),
    }),

  applyVenueTemplate: (
    wid: string,
    template_id: VenueTemplateId,
    table_count = 42,
    seats_per_table = 10
  ) =>
    request<{ template_id: VenueTemplateId; tables: VenueTable[]; decor: Record<string, any> }>(
      `/api/v1/weddings/${wid}/venue/apply-template`,
      {
        method: 'POST',
        body: JSON.stringify({ template_id, table_count, seats_per_table }),
      }
    ),

  resetVenue: (wid: string) =>
    request<VenueTable[]>(`/api/v1/weddings/${wid}/venue/reset`, { method: 'POST' }),

  // Constraints
  listConstraints: (wid: string) =>
    request<SeatingConstraint[]>(`/api/v1/weddings/${wid}/constraints`),

  createConstraint: (wid: string, rule: Partial<SeatingConstraint>) =>
    request<SeatingConstraint>(`/api/v1/weddings/${wid}/constraints`, {
      method: 'POST',
      body: JSON.stringify(rule),
    }),

  updateConstraint: (wid: string, rid: string, updates: Partial<SeatingConstraint>) =>
    request<SeatingConstraint>(`/api/v1/weddings/${wid}/constraints/${rid}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  deleteConstraint: (wid: string, rid: string) =>
    request<void>(`/api/v1/weddings/${wid}/constraints/${rid}`, { method: 'DELETE' }),

  parseNlpRules: (wid: string, instruction: string) =>
    request<{ enabled: boolean; message: string; proposals: any[] }>(
      `/api/v1/weddings/${wid}/constraints/parse-nlp`,
      {
        method: 'POST',
        body: JSON.stringify({ instruction }),
      }
    ),

  // Optimization & Seating
  generateSeating: (wid: string, options: Record<string, any> = {}) =>
    request<OptimizationJob>(`/api/v1/weddings/${wid}/seating/generate`, {
      method: 'POST',
      body: JSON.stringify(options),
    }),

  reoptimizeSeating: (wid: string, options: Record<string, any> = {}) =>
    request<OptimizationJob>(`/api/v1/weddings/${wid}/seating/reoptimize`, {
      method: 'POST',
      body: JSON.stringify(options),
    }),

  getJob: (wid: string, jobId: string) =>
    request<OptimizationJob>(`/api/v1/weddings/${wid}/jobs/${jobId}`),

  pollJobUntilDone: async (wid: string, jobId: string): Promise<OptimizationJob> => {
    for (let i = 0; i < 120; i += 1) {
      const job = await api.getJob(wid, jobId);
      if (job.status === 'completed' || job.status === 'failed') {
        return job;
      }
      await new Promise((r) => setTimeout(r, 450));
    }
    throw new Error('Optimization polling timed out.');
  },

  getCurrentSeating: (wid: string) =>
    request<CurrentSeating>(`/api/v1/weddings/${wid}/seating/current`),

  listPlans: (wid: string) => request<SeatingPlan[]>(`/api/v1/weddings/${wid}/seating/plans`),

  publishPlan: (wid: string, pid: string) =>
    request<SeatingPlan>(`/api/v1/weddings/${wid}/seating/plans/${pid}/publish`, {
      method: 'POST',
    }),

  restorePlan: (wid: string, pid: string) =>
    request<SeatingPlan>(`/api/v1/weddings/${wid}/seating/plans/${pid}/restore`, {
      method: 'POST',
    }),

  validateMove: (
    wid: string,
    updates: { guest_id: string; table_id: string; is_locked: boolean }[],
    planId?: string
  ) =>
    request<{ valid: boolean; errors: string[]; warnings: string[] }>(
      `/api/v1/weddings/${wid}/seating/validate-move`,
      {
        method: 'POST',
        body: JSON.stringify({ plan_id: planId, updates }),
      }
    ),

  updateManualAssignments: (
    wid: string,
    updates: { guest_id: string; table_id: string; is_locked: boolean }[],
    planId?: string
  ) =>
    request<SeatingPlan>(`/api/v1/weddings/${wid}/seating/assignments`, {
      method: 'PATCH',
      body: JSON.stringify({ plan_id: planId, updates }),
    }),

  // ---- Separate Guest Website APIs (role='guest' token) ----
  guestInvitationPreview: (weddingId?: string) =>
    request<any>(
      weddingId
        ? `/api/v1/guest/invitation-preview?wedding_id=${encodeURIComponent(weddingId)}`
        : '/api/v1/guest/invitation-preview',
      {},
      null
    ),

  guestVerify: (payload: {
    wedding_id: string;
    guest_name?: string;
    phone_number?: string;
    invitation_code?: string;
  }) =>
    request<{ access_token: string; token_type: string; profile: GuestPortalProfile }>(
      '/api/v1/guest/verify',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      null
    ),

  guestMe: (guestToken: string) =>
    request<GuestPortalProfile>('/api/v1/guest/me', {}, guestToken),

  guestSubmitRsvp: (
    guestToken: string,
    rsvp_status: 'confirmed' | 'declined',
    attending_guest_ids?: string[]
  ) =>
    request<GuestPortalProfile>(
      '/api/v1/guest/me/rsvp',
      {
        method: 'POST',
        body: JSON.stringify({ rsvp_status, attending_guest_ids }),
      },
      guestToken
    ),

  guestSeating: (guestToken: string) =>
    request<GuestPortalSeating>('/api/v1/guest/me/seating', {}, guestToken),
};
