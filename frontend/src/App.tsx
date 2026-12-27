import React, { useCallback, useEffect, useState } from 'react';
import type {
  ActiveTab,
  Booking,
  CommodityProfile,
  Lang,
  MapFacility,
  MatchResponse,
  MatchResult,
  OwnerInsightsResponse,
  ParseResponse,
  RescueLeg,
  Town,
  Urgency,
  User,
} from './types';
import { onAuthStateChanged } from 'firebase/auth';
import { ApiError, api } from './api';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { HeroSearch } from './components/HeroSearch';
import { ResultsPanel } from './components/ResultsPanel';
import { KeralaMap } from './components/KeralaMap';
import { BookingModal, type BookingDraft } from './components/BookingModal';
import { BookingsPanel } from './components/BookingsPanel';
import { OwnerConsole } from './components/OwnerConsole';
import { ChatAssistant } from './components/ChatAssistant';
import { AuthModal } from './components/AuthModal';
import { RankingModal } from './components/RankingModal';

function todayIso(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 10);
}

export function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');

  // Auth (Firebase Google Sign-In)
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);

  // Catalog & Map
  const [commodities, setCommodities] = useState<CommodityProfile[]>([]);
  const [towns, setTowns] = useState<Town[]>([]);
  const [mapFacilities, setMapFacilities] = useState<MapFacility[]>([]);

  // Search controls
  const [smartQuery, setSmartQuery] = useState('5t fish Alappuzha');
  const [commodity, setCommodity] = useState('fish');
  const [quantity, setQuantity] = useState(5);
  const [location, setLocation] = useState('alappuzha');
  const [startDate, setStartDate] = useState(todayIso);
  const [duration, setDuration] = useState(2);
  const [urgency, setUrgency] = useState<Urgency>('normal');

  // Match state
  const [parsedInfo, setParsedInfo] = useState<ParseResponse | null>(null);
  const [matchData, setMatchData] = useState<MatchResponse | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [selectedFacilityId, setSelectedFacilityId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Bookings state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingDraft, setBookingDraft] = useState<BookingDraft | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingModalError, setBookingModalError] = useState<string | null>(null);
  const [bookingActionError, setBookingActionError] = useState<string | null>(null);
  const [bookingActionSuccess, setBookingActionSuccess] = useState<string | null>(null);

  // Owner insights
  const [insights, setInsights] = useState<OwnerInsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4200);
  }, []);

  const refreshMap = useCallback(async (targetDate?: string) => {
    try {
      const res = await api.getAvailabilityMap(targetDate);
      setMapFacilities(res.facilities);
    } catch (err: any) {
      console.error('Map load error', err);
    }
  }, []);

  const runMatch = useCallback(
    async (params: {
      commodity: string;
      quantity_tonnes: number;
      location: string;
      start_date: string;
      duration_days: number;
      urgency: Urgency;
    }) => {
      setMatchLoading(true);
      try {
        const res = await api.match(params);
        setMatchData(res);
        setSelectedFacilityId(
          res.rescue_match?.legs?.[0]?.facility_id ?? res.matches?.[0]?.facility_id ?? null,
        );
        await refreshMap(params.start_date);
      } catch (err: any) {
        showToast('err', err?.message || 'Match failed.');
      } finally {
        setMatchLoading(false);
      }
    },
    [refreshMap, showToast],
  );

  const runSmartSearch = useCallback(
    async (overrideText?: string) => {
      const q = (overrideText ?? smartQuery).trim();
      if (!q) return;
      setMatchLoading(true);
      try {
        const parsed = await api.parseQuery(q);
        setParsedInfo(parsed);
        setCommodity(parsed.commodity);
        setQuantity(parsed.quantity_tonnes);
        setLocation(parsed.location);
        setStartDate(parsed.start_date);
        setDuration(parsed.duration_days);
        setUrgency(parsed.urgency);
        await runMatch({
          commodity: parsed.commodity,
          quantity_tonnes: parsed.quantity_tonnes,
          location: parsed.location,
          start_date: parsed.start_date,
          duration_days: parsed.duration_days,
          urgency: parsed.urgency,
        });
      } catch (err: any) {
        showToast('err', err?.message || 'Failed to parse query.');
        setMatchLoading(false);
      }
    },
    [smartQuery, runMatch, showToast],
  );

  const loadBookings = useCallback(async () => {
    if (!auth.currentUser) {
      setBookings([]);
      return;
    }
    setBookingsLoading(true);
    try {
      const res = await api.listBookings();
      setBookings(res.bookings);
    } catch {
      setBookings([]);
    } finally {
      setBookingsLoading(false);
    }
  }, []);

  const loadInsights = useCallback(async () => {
    if (!auth.currentUser) {
      setInsights(null);
      return;
    }
    setInsightsLoading(true);
    try {
      const res = await api.getOwnerInsights();
      setInsights(res);
    } catch {
      setInsights(null);
    } finally {
      setInsightsLoading(false);
    }
  }, []);

  // Track Firebase Google Sign-In state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setBookings([]);
        setInsights(null);
        return;
      }
      try {
        const me = await api.me();
        setUser(me.user);
      } catch {
        setUser({
          id: fbUser.uid,
          uid: fbUser.uid,
          email: fbUser.email || '',
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
          phone: '',
          role: 'dual',
          district: 'Alappuzha',
          created_at: new Date().toISOString(),
        });
      }
    });
    return () => unsub();
  }, []);

  // Bootstrap public catalog & initial match immediately (no login wall)
  useEffect(() => {
    const init = async () => {
      try {
        const cat = await api.getCatalog();
        setCommodities(cat.commodities);
        setTowns(cat.towns);
      } catch (err) {
        console.error('Catalog error', err);
      }
      await runMatch({
        commodity: 'fish',
        quantity_tonnes: 5,
        location: 'alappuzha',
        start_date: todayIso(),
        duration_days: 2,
        urgency: 'normal',
      });
    };
    init();
  }, [runMatch]);

  useEffect(() => {
    if (user) {
      loadBookings();
      loadInsights();
    } else {
      setBookings([]);
      setInsights(null);
    }
  }, [user, loadBookings, loadInsights]);

  const ensureSignedIn = async (): Promise<boolean> => {
    if (auth.currentUser) return true;
    try {
      await signInWithGoogle();
      return true;
    } catch {
      setAuthOpen(true);
      return false;
    }
  };

  const handleUrgencyChange = (nextUrgency: Urgency) => {
    setUrgency(nextUrgency);
    runMatch({
      commodity,
      quantity_tonnes: quantity,
      location,
      start_date: startDate,
      duration_days: duration,
      urgency: nextUrgency,
    });
  };

  const handleBookMatch = async (m: MatchResult) => {
    if (!(await ensureSignedIn())) return;
    setBookingModalError(null);
    setBookingDraft({
      facility_id: m.facility_id,
      facility_name: m.facility_name,
      zone_id: m.zone_id,
      zone_name: m.zone_name,
      district: m.district,
      min_temp_c: m.min_temp_c,
      max_temp_c: m.max_temp_c,
      rate_per_tonne_day_inr: m.rate_per_tonne_day_inr,
      available_tonnes: m.available_tonnes,
      commodity: matchData?.query.commodity || commodity,
      commodity_label: matchData?.query.commodity_profile.name || commodity,
      quantity_tonnes: matchData?.query.quantity_tonnes || quantity,
      start_date: matchData?.query.start_date || startDate,
      duration_days: matchData?.query.duration_days || duration,
      urgency: matchData?.query.urgency || urgency,
      match_score: m.score,
    });
  };

  const handleBookRescueLeg = async (leg: RescueLeg) => {
    if (!(await ensureSignedIn())) return;
    setBookingModalError(null);
    setBookingDraft({
      facility_id: leg.facility_id,
      facility_name: leg.facility_name,
      zone_id: leg.zone_id,
      zone_name: leg.zone_name,
      district: leg.district,
      min_temp_c: leg.min_temp_c,
      max_temp_c: leg.max_temp_c,
      rate_per_tonne_day_inr: leg.rate_per_tonne_day_inr,
      available_tonnes: leg.available_tonnes,
      commodity: matchData?.query.commodity || commodity,
      commodity_label: matchData?.query.commodity_profile.name || commodity,
      quantity_tonnes: leg.allocated_tonnes,
      start_date: matchData?.query.start_date || startDate,
      duration_days: matchData?.query.duration_days || duration,
      urgency: matchData?.query.urgency || urgency,
      match_score: leg.score,
    });
  };

  const handleBookAllRescue = async () => {
    if (!matchData?.rescue_match) return;
    if (!(await ensureSignedIn())) return;
    setBookingBusy(true);
    try {
      const res = await api.createRescueBatch({
        commodity: matchData.query.commodity,
        start_date: matchData.query.start_date,
        duration_days: matchData.query.duration_days,
        urgency: matchData.query.urgency,
        legs: matchData.rescue_match.legs,
      });
      showToast('ok', `Created ${res.count} pending Rescue Match bookings (${res.rescue_group_id}).`);
      await loadBookings();
      setActiveTab('bookings');
    } catch (err: any) {
      showToast('err', err?.message || 'Failed to create Rescue Match batch.');
    } finally {
      setBookingBusy(false);
    }
  };

  const submitBookingDraft = async (payload: {
    quantity_tonnes: number;
    start_date: string;
    duration_days: number;
    notes: string;
  }) => {
    if (!bookingDraft) return;
    setBookingBusy(true);
    setBookingModalError(null);
    try {
      const res = await api.createBooking({
        facility_id: bookingDraft.facility_id,
        zone_id: bookingDraft.zone_id,
        commodity: bookingDraft.commodity,
        quantity_tonnes: payload.quantity_tonnes,
        start_date: payload.start_date,
        duration_days: payload.duration_days,
        urgency: bookingDraft.urgency,
        match_score: bookingDraft.match_score,
        notes: payload.notes,
      });
      setBookingDraft(null);
      showToast('ok', `Pending request ${res.booking.booking_ref} submitted (capacity not locked yet).`);
      await loadBookings();
      setActiveTab('bookings');
    } catch (err: any) {
      setBookingModalError(err?.message || 'Booking submission failed.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleAcceptBooking = async (id: string | number) => {
    setBookingActionError(null);
    setBookingActionSuccess(null);
    try {
      const res = await api.acceptBooking(id);
      setBookingActionSuccess(res.message);
      await Promise.all([loadBookings(), loadInsights(), refreshMap(startDate)]);
    } catch (err: any) {
      setBookingActionError(err instanceof ApiError ? `HTTP ${err.status}: ${err.message}` : String(err?.message));
    }
  };

  const handleRejectBooking = async (id: string | number) => {
    setBookingActionError(null);
    setBookingActionSuccess(null);
    try {
      await api.rejectBooking(id);
      setBookingActionSuccess('Pending booking rejected.');
      await Promise.all([loadBookings(), loadInsights()]);
    } catch (err: any) {
      setBookingActionError(err?.message || 'Failed to reject booking.');
    }
  };

  const handleCancelBooking = async (id: string | number) => {
    setBookingActionError(null);
    setBookingActionSuccess(null);
    try {
      const res = await api.cancelBooking(id);
      setBookingActionSuccess(res.message);
      await Promise.all([loadBookings(), loadInsights(), refreshMap(startDate)]);
    } catch (err: any) {
      setBookingActionError(err?.message || 'Failed to cancel booking.');
    }
  };

  const handleBulkCapacity = async (payload: {
    zone_id: number;
    start_date: string;
    end_date: string;
    available_tonnes: number;
    total_tonnes?: number;
  }) => {
    await api.bulkUpdateCapacity(payload);
    await Promise.all([loadInsights(), refreshMap(startDate)]);
  };

  const pendingCount = bookings.filter((b) => b.status === 'pending').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f8fa]">
      <Header
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'ml' : 'en'))}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        pendingCount={pendingCount}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={async () => {
          await signOutUser();
          setUser(null);
          setActiveTab('search');
          showToast('ok', 'Signed out.');
        }}
        onOpenRanking={() => setRankingOpen(true)}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-lg ${
            toast.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {toast.text}
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'home' && (
          <HomePage
            lang={lang}
            onOpenSearch={(preset) => {
              setActiveTab('search');
              window.scrollTo({ top: 0, behavior: 'smooth' });
              if (preset) {
                setSmartQuery(preset);
                runSmartSearch(preset);
              }
            }}
            onOpenOwner={() => {
              setActiveTab('owner');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenRanking={() => setRankingOpen(true)}
          />
        )}

        {activeTab === 'search' && (
          <>
            <HeroSearch
              lang={lang}
              commodities={commodities}
              towns={towns}
              smartQuery={smartQuery}
              onSmartQueryChange={setSmartQuery}
              commodity={commodity}
              onCommodityChange={setCommodity}
              quantity={quantity}
              onQuantityChange={setQuantity}
              location={location}
              onLocationChange={setLocation}
              startDate={startDate}
              onStartDateChange={setStartDate}
              duration={duration}
              onDurationChange={setDuration}
              urgency={urgency}
              onUrgencyChange={handleUrgencyChange}
              parsedInfo={parsedInfo}
              loading={matchLoading}
              onRunSmartSearch={runSmartSearch}
              onRunStructuredSearch={() =>
                runMatch({
                  commodity,
                  quantity_tonnes: quantity,
                  location,
                  start_date: startDate,
                  duration_days: duration,
                  urgency,
                })
              }
            />

            <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
              <div className="order-2 lg:order-1 lg:col-span-7">
                <ResultsPanel
                  lang={lang}
                  matchData={matchData}
                  loading={matchLoading}
                  selectedFacilityId={selectedFacilityId}
                  onSelectFacility={setSelectedFacilityId}
                  onBookMatch={handleBookMatch}
                  onBookRescueLeg={handleBookRescueLeg}
                  onBookAllRescue={handleBookAllRescue}
                  bookingBusy={bookingBusy}
                />
              </div>
              <div className="order-1 lg:order-2 lg:col-span-5">
                <div className="lg:sticky lg:top-20">
                  <KeralaMap
                    facilities={mapFacilities}
                    matchData={matchData}
                    selectedFacilityId={selectedFacilityId}
                    onSelectFacility={setSelectedFacilityId}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'bookings' && (
          <BookingsPanel
            lang={lang}
            user={user}
            bookings={bookings}
            loading={bookingsLoading}
            actionError={bookingActionError}
            actionSuccess={bookingActionSuccess}
            onRefresh={loadBookings}
            onAccept={handleAcceptBooking}
            onReject={handleRejectBooking}
            onCancel={handleCancelBooking}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {activeTab === 'owner' && (
          <OwnerConsole
            lang={lang}
            user={user}
            insights={insights}
            loading={insightsLoading}
            onRefresh={loadInsights}
            onBulkUpdate={handleBulkCapacity}
            onOpenAuth={() => setAuthOpen(true)}
            onJumpToBookings={() => setActiveTab('bookings')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white px-4 py-4 text-center text-[11px] text-slate-500">
        CoolMatch Kerala · Explainable cold-storage matching for Kerala fisheries & horticulture · Operator contacts masked until booking acceptance.
      </footer>

      <BookingModal
        draft={bookingDraft}
        busy={bookingBusy}
        error={bookingModalError}
        onClose={() => setBookingDraft(null)}
        onSubmit={submitBookingDraft}
      />
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSignedIn={() => {
          showToast('ok', 'Signed in with Google.');
        }}
      />
      <RankingModal open={rankingOpen} onClose={() => setRankingOpen(false)} />
      <ChatAssistant
        lang={lang}
        onApplyParsedQuery={(q) => {
          setSmartQuery(q);
          runSmartSearch(q);
        }}
      />
    </div>
  );
}

export default App;
