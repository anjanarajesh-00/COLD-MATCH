import type {
  Booking,
  CommodityProfile,
  MapFacility,
  MatchResponse,
  OwnerInsightsResponse,
  ParseResponse,
  RescueLeg,
  Town,
  Urgency,
  User,
} from './types';
import { getFreshIdToken } from './firebase';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getFreshIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(path, { ...options, headers });
  const isJson = resp.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await resp.json() : null;
  if (!resp.ok) {
    const detail = data?.detail || resp.statusText || 'Request failed';
    throw new ApiError(String(detail), resp.status);
  }
  return data as T;
}

export const api = {
  health: () => apiFetch<{ status: string; counts: Record<string, number> }>('/api/health'),

  getCatalog: () =>
    apiFetch<{ commodities: CommodityProfile[]; towns: Town[]; districts: string[] }>('/api/catalog'),

  getAvailabilityMap: (targetDate?: string) =>
    apiFetch<{ date: string; facility_count: number; zone_count: number; facilities: MapFacility[] }>(
      targetDate ? `/api/availability-map?target_date=${encodeURIComponent(targetDate)}` : '/api/availability-map',
    ),

  parseQuery: (query: string) =>
    apiFetch<ParseResponse>('/api/parse', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  match: (payload: {
    commodity: string;
    quantity_tonnes: number;
    location: string;
    start_date: string;
    duration_days: number;
    urgency: Urgency;
  }) =>
    apiFetch<MatchResponse>('/api/match', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  chat: (message: string) =>
    apiFetch<{
      reply: string;
      language: string;
      intent: string;
      suggestions?: string[];
      parsed?: ParseResponse;
    }>('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  me: () => apiFetch<{ user: User }>('/api/auth/me'),

  listBookings: (statusFilter?: string) =>
    apiFetch<{ count: number; bookings: Booking[] }>(
      statusFilter ? `/api/bookings?status_filter=${encodeURIComponent(statusFilter)}` : '/api/bookings',
    ),

  createBooking: (payload: {
    facility_id: number;
    zone_id: number;
    commodity: string;
    quantity_tonnes: number;
    start_date: string;
    duration_days: number;
    urgency: Urgency;
    match_score?: number;
    notes?: string;
  }) =>
    apiFetch<{ booking: Booking; capacity_locked: boolean; message: string }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createRescueBatch: (payload: {
    commodity: string;
    start_date: string;
    duration_days: number;
    urgency: Urgency;
    notes?: string;
    legs: RescueLeg[];
  }) =>
    apiFetch<{ rescue_group_id: string; count: number; bookings: Booking[] }>('/api/bookings/rescue-batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  acceptBooking: (id: string | number) =>
    apiFetch<{ booking: Booking; capacity_locked: boolean; message: string }>(`/api/bookings/${id}/accept`, {
      method: 'POST',
    }),

  rejectBooking: (id: string | number) =>
    apiFetch<{ booking: Booking }>(`/api/bookings/${id}/reject`, {
      method: 'POST',
    }),

  cancelBooking: (id: string | number) =>
    apiFetch<{ booking: Booking; capacity_restored: boolean; message: string }>(`/api/bookings/${id}/cancel`, {
      method: 'POST',
    }),

  getOwnerInsights: () => apiFetch<OwnerInsightsResponse>('/api/owner/insights'),

  bulkUpdateCapacity: (payload: {
    zone_id: number;
    start_date: string;
    end_date: string;
    available_tonnes: number;
    total_tonnes?: number;
  }) =>
    apiFetch<{
      zone_id: number;
      zone_name: string;
      facility_name: string;
      updated_days: number;
      start_date: string;
      end_date: string;
      total_tonnes: number;
      available_tonnes: number;
    }>('/api/owner/capacity/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
