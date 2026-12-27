export type Lang = 'en' | 'ml';
export type Urgency = 'normal' | 'high' | 'emergency';
export type UserRole = 'farmer' | 'owner' | 'dual';
export type ActiveTab = 'home' | 'search' | 'bookings' | 'owner';

export interface User {
  id: string | number;
  uid?: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  district: string;
  created_at: string;
}

export interface CommodityProfile {
  id: string;
  name: string;
  name_ml: string;
  category: string;
  min_temp_c: number;
  max_temp_c: number;
  ideal_temp_c: number;
  humidity_pct: number;
  shelf_life_ambient_hours: number;
  shelf_life_chilled_days: number;
  perishability: string;
  storage_class: string;
  is_custom?: boolean;
  confidence?: number;
  classification_reason?: string;
}

export interface Town {
  id: string;
  name: string;
  name_ml: string;
  district: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export interface ScoreBreakdown {
  total_score: number;
  base_score: number;
  temp_score: number;
  distance_score: number;
  price_score: number;
  reliability_score: number;
  weights: {
    temp_fit: number;
    distance: number;
    price: number;
    reliability: number;
  };
  urgency: Urgency;
  same_day_ready: boolean;
  same_day_penalty_multiplier: number;
  same_day_bonus_applied: boolean;
  weighted_contributions: {
    temp_fit: number;
    distance: number;
    price: number;
    reliability: number;
  };
  reasons_en: string[];
  reasons_ml: string[];
}

export interface MatchResult {
  facility_id: number;
  facility_code: string;
  facility_name: string;
  zone_id: number;
  zone_code: string;
  zone_name: string;
  storage_class: string;
  district: string;
  town: string;
  address: string;
  lat: number;
  lng: number;
  min_temp_c: number;
  max_temp_c: number;
  humidity_pct: number;
  total_capacity_tonnes: number;
  available_tonnes: number;
  rate_per_tonne_day_inr: number;
  estimated_cost_inr: number;
  distance_km: number;
  reliability_score: number;
  rating: number;
  backup_power: boolean;
  has_dock_leveler: boolean;
  same_day_ready: boolean;
  certifications: string[];
  operating_hours: string;
  score: number;
  breakdown: ScoreBreakdown;
  contact_unlocked: boolean;
  operator_name: string;
  operator_phone: string;
  operator_email: string;
  privacy_note: string;
}

export interface RescueLeg {
  leg_number: number;
  facility_id: number;
  facility_code: string;
  facility_name: string;
  zone_id: number;
  zone_code: string;
  zone_name: string;
  district: string;
  town: string;
  lat: number;
  lng: number;
  origin_lat: number;
  origin_lng: number;
  allocated_tonnes: number;
  available_tonnes: number;
  distance_km: number;
  min_temp_c: number;
  max_temp_c: number;
  rate_per_tonne_day_inr: number;
  estimated_cost_inr: number;
  score: number;
  breakdown: ScoreBreakdown;
  same_day_ready: boolean;
  contact_unlocked: boolean;
  operator_name: string;
  operator_phone: string;
  operator_email: string;
}

export interface RescueMatch {
  triggered: boolean;
  reason: string;
  requested_tonnes: number;
  allocated_tonnes: number;
  shortfall_tonnes: number;
  coverage_pct: number;
  total_estimated_cost_inr: number;
  combined_score: number;
  facility_count: number;
  max_distance_km: number;
  legs: RescueLeg[];
}

export interface MatchResponse {
  query: {
    commodity: string;
    commodity_profile: CommodityProfile;
    quantity_tonnes: number;
    origin: Town;
    start_date: string;
    end_date: string;
    duration_days: number;
    urgency: Urgency;
    weights: {
      temp_fit: number;
      distance: number;
      price: number;
      reliability: number;
    };
    emergency_same_day_penalty_multiplier: number;
  };
  total_compatible_chambers: number;
  single_match_count: number;
  matches: MatchResult[];
  partial_options: MatchResult[];
  rescue_match: RescueMatch | null;
}

export interface ParseResponse {
  raw_query: string;
  detected_language: 'en' | 'ml' | 'manglish';
  commodity: string;
  commodity_profile: CommodityProfile;
  quantity_tonnes: number;
  location: string;
  town: Town;
  lat: number;
  lng: number;
  start_date: string;
  duration_days: number;
  urgency: Urgency;
  summary: string;
  chips: { label: string; value: string; explicit: boolean }[];
}

export interface MapZone {
  id: number;
  code: string;
  name: string;
  storage_class: string;
  min_temp_c: number;
  max_temp_c: number;
  humidity_pct: number;
  total_tonnes: number;
  available_tonnes: number;
  rate_per_tonne_day_inr: number;
  same_day_ready: boolean;
}

export interface MapFacility {
  id: number;
  code: string;
  name: string;
  district: string;
  town: string;
  address: string;
  lat: number;
  lng: number;
  reliability_score: number;
  rating: number;
  backup_power: boolean;
  has_dock_leveler: boolean;
  certifications: string[];
  operating_hours: string;
  total_capacity_tonnes: number;
  available_tonnes: number;
  utilization_pct: number;
  zones: MapZone[];
  contact_unlocked: boolean;
  operator_name: string;
  operator_phone: string;
  operator_email: string;
}

export interface Booking {
  id: string | number;
  booking_ref: string;
  farmer_id: string | number;
  farmer_name: string;
  farmer_email: string;
  farmer_phone: string;
  facility_id: number;
  facility_code: string;
  facility_name: string;
  district: string;
  town: string;
  address: string;
  zone_id: number;
  zone_name: string;
  min_temp_c: number;
  max_temp_c: number;
  rate_per_tonne_day_inr: number;
  commodity: string;
  commodity_label: string;
  quantity_tonnes: number;
  start_date: string;
  duration_days: number;
  urgency: Urgency;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  estimated_cost_inr: number;
  match_score: number | null;
  rescue_group_id: string | null;
  notes: string;
  is_owner_view: boolean;
  is_farmer_view: boolean;
  created_at: string;
  updated_at: string;
  accepted_at: string | null;
  cancelled_at: string | null;
  contact_unlocked: boolean;
  operator_name: string;
  operator_phone: string;
  operator_email: string;
  privacy_note: string;
}

export interface HeatstripDay {
  date: string;
  label: string;
  total_tonnes: number;
  available_tonnes: number;
  used_tonnes: number;
  utilization_pct: number;
  idle_pct: number;
}

export interface OwnerZoneInsight {
  id: number;
  code: string;
  name: string;
  storage_class: string;
  min_temp_c: number;
  max_temp_c: number;
  total_capacity_tonnes: number;
  rate_per_tonne_day_inr: number;
  avg_utilization_pct: number;
  idle_tonnes_14d: number;
  heatstrip: HeatstripDay[];
}

export interface OwnerInsightsResponse {
  days: string[];
  kpis: {
    facility_count: number;
    zone_count: number;
    avg_utilization_pct: number;
    total_idle_tonnes_14d: number;
    pending_bookings: number;
    accepted_bookings: number;
    projected_revenue_inr: number;
  };
  facilities: {
    id: number;
    code: string;
    name: string;
    district: string;
    town: string;
    rating: number;
    zones: OwnerZoneInsight[];
  }[];
}
