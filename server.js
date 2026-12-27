import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'),
);
const seedData = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'data', 'seed-data.json'), 'utf8'),
);

const { commodities: COMMODITIES, towns: TOWNS, districts: DISTRICTS, facilities: FACILITY_SEED } = seedData;
const COMMODITY_MAP = Object.fromEntries(COMMODITIES.map((c) => [c.id, c]));
const TOWN_MAP = Object.fromEntries(TOWNS.map((t) => [t.id, t]));

// Initialize Firebase Admin (uses ADC / Cloud Run service identity)
const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const URGENCY_WEIGHTS = {
  normal: { temp_fit: 0.40, distance: 0.30, price: 0.20, reliability: 0.10 },
  high: { temp_fit: 0.50, distance: 0.25, price: 0.15, reliability: 0.10 },
  emergency: { temp_fit: 0.60, distance: 0.20, price: 0.10, reliability: 0.10 },
};
const EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER = 0.90;

const MALAYALAM_RE = /[\u0D00-\u0D7F]/;
const MANGLISH_MARKERS = new Set([
  'meen', 'meenu', 'chemmeen', 'vazha', 'manga', 'paal', 'pal', 'kozhi', 'thakkali',
  'pachakari', 'chakka', 'innu', 'inn', 'nale', 'naale', 'venam', 'aduthulla', 'evide',
  'adyantharam', 'pettannu', 'dwasam', 'divasam', 'thanne', 'alapy', 'karimeen', 'mathi',
  'ayala', 'nendran', 'ethapazham', 'mulla',
]);
const EMERGENCY_TERMS = [
  'emergency', 'urgent!', 'asap', 'immediately', 'critical', 'spoiling', 'rescue',
  'today itself', 'right now', 'അടിയന്തരം', 'അടിയന്തിര', 'ഇപ്പോൾ തന്നെ', 'ഉടനെ',
  'adyantharam', 'pettannu', 'udane', 'ippo thanne',
];
const HIGH_TERMS = ['urgent', 'high', 'soon', 'priority', 'fast', 'quick', 'today', 'വേഗം', 'ഇന്ന്', 'പ്രാധാന്യം', 'innu', 'inn', 'vegam'];
const TOMORROW_TERMS = ['tomorrow', 'next day', 'നാളെ', 'nale', 'naale'];
const DAY_AFTER_TERMS = ['day after tomorrow', 'മറ്റന്നാൾ', 'mattannal'];
const WORD_NUMBERS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, oru: 1, onnu: 1, randu: 2, moonnu: 3, naalu: 4, anju: 5,
  'ഒന്ന്': 1, 'രണ്ട്': 2, 'മൂന്ന്': 3, 'നാല്': 4, 'അഞ്ച്': 5, 'പത്ത്': 10,
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(baseIso, offset) {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function dateWindow(startStr, durationDays) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(startStr || '') ? startStr : todayIso();
  const n = Math.max(1, Math.min(30, Number(durationDays) || 2));
  return Array.from({ length: n }, (_, i) => addDaysIso(valid, i));
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAscii(s) {
  return /^[\x00-\x7F]*$/.test(s);
}

function maskName(_name, facilityCode) {
  return `Verified Operator · ${facilityCode}`;
}
function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  const suffix = digits.length >= 2 ? digits.slice(-2) : '••';
  return `+91 ••••• •••${suffix}`;
}
function maskEmail(email) {
  const raw = String(email || '').trim();
  if (!raw.includes('@')) return 'hidden@coolmatch.in';
  const [local, domain] = raw.split('@', 2);
  return `${(local || 'o').slice(0, 1)}***@${(domain.split('.')[0] || 'co').slice(0, 2)}***`;
}

function buildContactPayload({ facilityCode, operatorName, operatorPhone, operatorEmail, unlocked }) {
  if (unlocked) {
    return {
      contact_unlocked: true,
      operator_name: operatorName,
      operator_phone: operatorPhone,
      operator_email: operatorEmail,
      privacy_note: 'Booking accepted — direct operator contact unlocked.',
    };
  }
  return {
    contact_unlocked: false,
    operator_name: maskName(operatorName, facilityCode),
    operator_phone: maskPhone(operatorPhone),
    operator_email: maskEmail(operatorEmail),
    privacy_note: 'Operator contact stays masked until a booking is accepted.',
  };
}

function classifyCustomCommodity(text) {
  const raw = String(text || '').trim();
  const low = raw.toLowerCase();
  if (!low) {
    return {
      ...COMMODITY_MAP.vegetables,
      is_custom: true,
      confidence: 0.4,
      classification_reason: 'Defaulted to general chilled produce (2–6°C).',
    };
  }
  for (const prof of COMMODITIES) {
    if (low === prof.id || low === prof.name.toLowerCase() || low === prof.name_ml.toLowerCase()) {
      return { ...prof, is_custom: false, confidence: 0.99, classification_reason: `Exact catalog match for ${prof.name}.` };
    }
  }
  for (const prof of COMMODITIES) {
    const kws = [...prof.keywords].sort((a, b) => b.length - a.length);
    for (const kw of kws) {
      const matched = isAscii(kw)
        ? new RegExp(`(?<!\\w)${escapeRegex(kw.toLowerCase())}(?!\\w)`).test(low)
        : low.includes(kw.toLowerCase());
      if (matched) {
        return { ...prof, is_custom: false, confidence: 0.92, classification_reason: `Matched keyword '${kw}' to ${prof.name} profile.` };
      }
    }
  }
  if (['frozen', 'blast', 'ice', 'iqf', 'gelato', 'deep'].some((w) => low.includes(w))) {
    return { id: 'custom_frozen', name: raw, name_ml: raw, category: 'frozen', min_temp_c: -22, max_temp_c: -18, ideal_temp_c: -20, humidity_pct: 85, shelf_life_ambient_hours: 2, shelf_life_chilled_days: 180, perishability: 'high', storage_class: 'frozen', keywords: [], is_custom: true, confidence: 0.78, classification_reason: 'Heuristic classified as deep-frozen storage (-22°C to -18°C).' };
  }
  if (['sea', 'marine', 'catch', 'mussel', 'clam', 'octopus'].some((w) => low.includes(w))) {
    return { id: 'custom_seafood', name: raw, name_ml: raw, category: 'fisheries', min_temp_c: -1, max_temp_c: 2, ideal_temp_c: 0.5, humidity_pct: 95, shelf_life_ambient_hours: 6, shelf_life_chilled_days: 4, perishability: 'critical', storage_class: 'chilled_seafood', keywords: [], is_custom: true, confidence: 0.76, classification_reason: 'Heuristic classified as perishable seafood (-1°C to 2°C).' };
  }
  if (['fruit', 'berry', 'grape', 'apple', 'orange', 'papaya', 'rambutan', 'melon', 'pazham'].some((w) => low.includes(w))) {
    return { id: 'custom_fruit', name: raw, name_ml: raw, category: 'horticulture', min_temp_c: 6, max_temp_c: 12, ideal_temp_c: 9, humidity_pct: 88, shelf_life_ambient_hours: 48, shelf_life_chilled_days: 14, perishability: 'moderate', storage_class: 'cool_horticulture', keywords: [], is_custom: true, confidence: 0.72, classification_reason: 'Heuristic classified as fresh fruit (6°C to 12°C).' };
  }
  return { id: 'custom_produce', name: raw, name_ml: raw, category: 'horticulture', min_temp_c: 2, max_temp_c: 8, ideal_temp_c: 5, humidity_pct: 88, shelf_life_ambient_hours: 24, shelf_life_chilled_days: 10, perishability: 'high', storage_class: 'chilled_produce', keywords: [], is_custom: true, confidence: 0.55, classification_reason: `Unlisted commodity '${raw}' assigned safe chilled band (2°C to 8°C).` };
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const r = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dphi = toRad(lat2 - lat1);
  const dlam = toRad(lng2 - lng1);
  const a = Math.sin(dphi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlam / 2) ** 2;
  return Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.18 * 10) / 10;
}

function resolveOrigin(location, lat, lng) {
  if (lat != null && lng != null) {
    return { id: 'custom', name: location || 'Selected Location', name_ml: location || 'തിരഞ്ഞെടുത്ത സ്ഥലം', district: 'Custom', lat: Number(lat), lng: Number(lng) };
  }
  const raw = String(location || 'alappuzha').trim().toLowerCase();
  if (TOWN_MAP[raw]) return TOWN_MAP[raw];
  for (const t of TOWNS) {
    if (raw === t.name.toLowerCase() || raw === t.name_ml.toLowerCase() || (t.aliases || []).some((a) => a.toLowerCase() === raw)) return t;
  }
  for (const t of TOWNS) {
    if (t.name.toLowerCase().includes(raw) || (t.aliases || []).some((a) => a.length >= 3 && raw.includes(a.toLowerCase()))) return t;
  }
  return TOWN_MAP.alappuzha;
}

function computeTempFitScore(prodMin, prodMax, zoneMin, zoneMax) {
  const overlapMin = Math.max(prodMin, zoneMin);
  const overlapMax = Math.min(prodMax, zoneMax);
  const prodSpan = Math.max(0.5, prodMax - prodMin);
  const midDiff = Math.abs((prodMin + prodMax) / 2 - (zoneMin + zoneMax) / 2);
  if (overlapMax >= overlapMin) {
    const overlapRatio = Math.min(1, (overlapMax - overlapMin) / prodSpan);
    const score = Math.max(60, Math.min(100, Math.round((72 + 28 * overlapRatio - Math.min(10, midDiff * 1.2)) * 10) / 10));
    const reason =
      zoneMin <= prodMin && zoneMax >= prodMax
        ? `Exact thermal envelope (${zoneMin.toFixed(1)}–${zoneMax.toFixed(1)}°C covers ${prodMin.toFixed(1)}–${prodMax.toFixed(1)}°C).`
        : `Strong overlap (${overlapMin.toFixed(1)}–${overlapMax.toFixed(1)}°C) with ideal produce band.`;
    return { tempScore: score, compatible: true, reason };
  }
  const gap = Math.max(prodMin - zoneMax, zoneMin - prodMax);
  if (gap <= 2.5) {
    return { tempScore: Math.max(35, Math.round((60 - gap * 10) * 10) / 10), compatible: true, reason: `Near-compatible chamber (gap of ${gap.toFixed(1)}°C).` };
  }
  return { tempScore: 0, compatible: false, reason: `Thermal mismatch (gap of ${gap.toFixed(1)}°C).` };
}

function computeScoreBreakdown({ urgency, tempScore, distanceKm, ratePerTonneDay, reliability, backupPower, sameDayReady, tempReason }) {
  const urg = URGENCY_WEIGHTS[urgency] ? urgency : 'normal';
  const weights = URGENCY_WEIGHTS[urg];
  const distanceScore = Math.round(Math.max(8, Math.min(100, 100 * Math.exp(-distanceKm / 105))) * 10) / 10;
  const priceScore = Math.round(Math.max(15, Math.min(100, 100 - Math.max(0, ratePerTonneDay - 220) * 0.16)) * 10) / 10;
  const relScore = Math.round(Math.max(20, Math.min(100, reliability * 92 + (backupPower ? 8 : 0))) * 10) / 10;
  const baseTotal = tempScore * weights.temp_fit + distanceScore * weights.distance + priceScore * weights.price + relScore * weights.reliability;
  let finalTotal = baseTotal;
  let bonusApplied = false;
  let mult = 1;
  if (urg === 'emergency' && sameDayReady) {
    finalTotal = 100 - Math.max(0, 100 - baseTotal) * EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER;
    bonusApplied = true;
    mult = EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER;
  }
  finalTotal = Math.round(Math.max(0, Math.min(100, finalTotal)) * 10) / 10;
  const reasonsEn = [
    tempReason,
    `Estimated road distance: ${distanceKm.toFixed(1)} km from origin.`,
    `Tariff ₹${Math.round(ratePerTonneDay)}/tonne/day.`,
    `Reliability ${Math.round(reliability * 100)}%${backupPower ? ' with backup power' : ''}.`,
  ];
  const reasonsMl = [
    `താപനില അനുയോജ്യത: ${Math.round(tempScore)}%`,
    `ദൂരം: ${distanceKm.toFixed(1)} കി.മീ.`,
    `നിരക്ക്: ₹${Math.round(ratePerTonneDay)}/ടൺ/ദിവസം`,
    `വിശ്വാസ്യത: ${Math.round(reliability * 100)}%`,
  ];
  if (bonusApplied) {
    reasonsEn.push('Emergency 0.9× penalty bonus applied for same-day intake readiness.');
    reasonsMl.push('അടിയന്തര 0.9× ബോണസ് (അതേ ദിവസം സംഭരണം ലഭ്യം) ബാധകമാക്കി.');
  }
  return {
    total_score: finalTotal,
    base_score: Math.round(baseTotal * 10) / 10,
    temp_score: tempScore,
    distance_score: distanceScore,
    price_score: priceScore,
    reliability_score: relScore,
    weights,
    urgency: urg,
    same_day_ready: Boolean(sameDayReady),
    same_day_penalty_multiplier: mult,
    same_day_bonus_applied: bonusApplied,
    weighted_contributions: {
      temp_fit: Math.round(tempScore * weights.temp_fit * 10) / 10,
      distance: Math.round(distanceScore * weights.distance * 10) / 10,
      price: Math.round(priceScore * weights.price * 10) / 10,
      reliability: Math.round(relScore * weights.reliability * 10) / 10,
    },
    reasons_en: reasonsEn,
    reasons_ml: reasonsMl,
  };
}

function parseQuery(text) {
  const raw = String(text || '').trim();
  const low = raw.toLowerCase();
  const lang = MALAYALAM_RE.test(raw)
    ? 'ml'
    : (low.match(/[a-z]+/g) || []).some((tok) => MANGLISH_MARKERS.has(tok))
      ? 'manglish'
      : 'en';

  let qty = 5;
  let qtyExplicit = false;
  const mTon = low.match(/(\d+(?:\.\d+)?)\s*(?:metric\s*)?(?:tonnes?|tons?|mt|t\b|ടൺ|ടണ്ണിന്|ടണ്‍)/);
  const mKg = low.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|kilogram|കിലോ)/);
  if (mTon) { qty = Math.round(Math.max(0.1, Number(mTon[1])) * 100) / 100; qtyExplicit = true; }
  else if (mKg) { qty = Math.round(Math.max(0.1, Number(mKg[1]) / 1000) * 100) / 100; qtyExplicit = true; }
  else {
    for (const [w, val] of Object.entries(WORD_NUMBERS)) {
      if (new RegExp(`${escapeRegex(w)}\\s*(?:tonnes?|tons?|t\\b|ടൺ)`).test(low)) {
        qty = val; qtyExplicit = true; break;
      }
    }
    if (!qtyExplicit) {
      const mNum = low.match(/\b(\d{1,3}(?:\.\d+)?)\b/);
      if (mNum && Number(mNum[1]) >= 0.1 && Number(mNum[1]) <= 200) {
        qty = Number(mNum[1]); qtyExplicit = true;
      }
    }
  }

  let duration = 2;
  let durExplicit = false;
  const mDay = low.match(/(\d+)\s*(?:days?|d\b|ദിവസം|ദിവസത്തേക്ക്|divasam|dwasam)/);
  const mWk = low.match(/(\d+)\s*(?:weeks?|ആഴ്ച|aazhcha)/);
  if (mDay) { duration = Math.max(1, Math.min(30, Number(mDay[1]))); durExplicit = true; }
  else if (mWk) { duration = Math.max(1, Math.min(30, Number(mWk[1]) * 7)); durExplicit = true; }

  let startDate = todayIso();
  let dateExplicit = false;
  const iso = low.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) { startDate = iso[1]; dateExplicit = true; }
  else if (DAY_AFTER_TERMS.some((t) => low.includes(t))) { startDate = addDaysIso(todayIso(), 2); dateExplicit = true; }
  else if (TOMORROW_TERMS.some((t) => low.includes(t))) { startDate = addDaysIso(todayIso(), 1); dateExplicit = true; }
  else if (['today', 'innu', 'ഇന്ന്'].some((t) => low.includes(t))) { startDate = todayIso(); dateExplicit = true; }

  let urgency = 'normal';
  let urgExplicit = false;
  if (EMERGENCY_TERMS.some((t) => low.includes(t))) { urgency = 'emergency'; urgExplicit = true; }
  else if (low.includes('urgent') && qty >= 30) { urgency = 'emergency'; urgExplicit = true; }
  else if (HIGH_TERMS.some((t) => low.includes(t))) { urgency = 'high'; urgExplicit = true; }

  let town = TOWN_MAP.alappuzha;
  let townExplicit = false;
  let bestLen = 0;
  for (const t of TOWNS) {
    const cands = [t.id, t.name.toLowerCase(), t.name_ml.toLowerCase(), ...(t.aliases || []).map((a) => a.toLowerCase())];
    for (const c of cands) {
      if (!c) continue;
      const hit = isAscii(c) ? new RegExp(`(?<!\\w)${escapeRegex(c)}(?!\\w)`).test(low) : low.includes(c);
      if (hit && c.length > bestLen) { town = t; bestLen = c.length; townExplicit = true; }
    }
  }

  let bestProf = null;
  let bestKwLen = 0;
  let bestKw = '';
  for (const prof of COMMODITIES) {
    for (const kw of prof.keywords) {
      const kwLow = kw.toLowerCase();
      const hit = isAscii(kwLow) ? new RegExp(`(?<!\\w)${escapeRegex(kwLow)}(?!\\w)`).test(low) : low.includes(kwLow);
      if (hit && kwLow.length > bestKwLen) { bestProf = prof; bestKwLen = kwLow.length; bestKw = kw; }
    }
  }
  const commodityProfile = bestProf
    ? { ...bestProf, is_custom: false, matched_keyword: bestKw, confidence: 0.94, classification_reason: `Matched '${bestKw}' to ${bestProf.name}.` }
    : classifyCustomCommodity(raw);

  const summary =
    lang === 'ml'
      ? `${town.name_ml} സമീപത്ത് ${qty} ടൺ ${commodityProfile.name_ml} (${commodityProfile.min_temp_c}–${commodityProfile.max_temp_c}°C) ${duration} ദിവസത്തേക്ക് · മുൻഗണന: ${urgency}.`
      : `Parsed ${qty}t of ${commodityProfile.name} (${commodityProfile.min_temp_c}–${commodityProfile.max_temp_c}°C) near ${town.name} for ${duration} day(s) · urgency: ${urgency}.`;

  return {
    raw_query: raw,
    detected_language: lang,
    commodity: commodityProfile.id,
    commodity_profile: commodityProfile,
    quantity_tonnes: qty,
    location: town.id,
    town,
    lat: town.lat,
    lng: town.lng,
    start_date: startDate,
    duration_days: duration,
    urgency,
    summary,
    chips: [
      { label: 'Commodity', value: commodityProfile.name, explicit: Boolean(bestProf) },
      { label: 'Load', value: `${qty} t`, explicit: qtyExplicit },
      { label: 'Location', value: town.name, explicit: townExplicit },
      { label: 'Urgency', value: urgency[0].toUpperCase() + urgency.slice(1), explicit: urgExplicit },
      { label: 'Duration', value: `${duration}d from ${startDate}`, explicit: durExplicit || dateExplicit },
    ],
  };
}

// ---------- Idempotent Firestore Seeding ----------
let seedPromise = null;

async function ensureSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const markerRef = db.collection('facilities').doc('fac-CM-ALP-01');
    const marker = await markerRef.get();
    const today = todayIso();

    if (marker.exists) {
      // Ensure rolling today..+29 capacity exists? Keep lightweight: already seeded.
      return;
    }

    const nowIso = new Date().toISOString();
    let batch = db.batch();
    let ops = 0;
    const flush = async () => {
      if (ops > 0) {
        await batch.commit();
        batch = db.batch();
        ops = 0;
      }
    };

    let facId = 0;
    let zoneId = 0;
    for (let fIdx = 0; fIdx < FACILITY_SEED.length; fIdx++) {
      const fac = FACILITY_SEED[fIdx];
      facId += 1;
      const isPrimaryDemo = fac.owner_email === 'owner@coolmatch.in';
      const facRef = db.collection('facilities').doc(`fac-${fac.code}`);
      batch.set(facRef, {
        id: facId,
        code: fac.code,
        ownerId: isPrimaryDemo ? 'demo-owner-pool' : 'demo-dual-pool',
        demoOwnerPool: true,
        name: fac.name,
        district: fac.district,
        town: fac.town,
        address: fac.address,
        lat: Number(fac.lat),
        lng: Number(fac.lng),
        operatorName: fac.operator_name,
        operatorPhone: fac.operator_phone,
        operatorEmail: fac.operator_email,
        reliabilityScore: Number(fac.reliability_score),
        rating: Number(fac.rating),
        backupPower: Boolean(fac.backup_power),
        hasDockLeveler: Boolean(fac.has_dock_leveler),
        certifications: String(fac.certifications || 'FSSAI'),
        operatingHours: '24x7',
        createdAt: nowIso,
      });
      ops++;
      if (ops >= 400) await flush();

      for (let zIdx = 0; zIdx < fac.zones.length; zIdx++) {
        const z = fac.zones[zIdx];
        zoneId += 1;
        const zoneRef = db.collection('zones').doc(`zone-${z.code}`);
        batch.set(zoneRef, {
          id: zoneId,
          facilityId: facId,
          facilityCode: fac.code,
          code: z.code,
          name: z.name,
          storageClass: z.storage_class,
          minTempC: Number(z.min_temp_c),
          maxTempC: Number(z.max_temp_c),
          humidityPct: Number(z.humidity_pct),
          totalCapacityTonnes: Number(z.cap),
          ratePerTonneDayInr: Number(z.rate),
          sameDayReady: Boolean(z.same_day),
        });
        ops++;
        if (ops >= 400) await flush();

        for (let dOff = 0; dOff < 30; dOff++) {
          const dayStr = addDaysIso(today, dOff);
          const total = Number(z.cap);
          const wave = ((fIdx * 7 + zIdx * 13 + dOff * 3) % 7) * 0.045;
          const avail = Math.round(Math.max(total * 0.55, total * (0.94 - wave)) * 100) / 100;
          const capRef = db.collection('dailyCapacity').doc(`cap-${z.code}-${dayStr}`);
          batch.set(capRef, {
            zoneId,
            zoneCode: z.code,
            date: dayStr,
            totalTonnes: total,
            availableTonnes: avail,
          });
          ops++;
          if (ops >= 400) await flush();
        }
      }
    }
    await flush();
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

// ---------- Data Load Helpers ----------
async function loadCatalogDocs() {
  await ensureSeeded();
  const [facSnap, zoneSnap] = await Promise.all([
    db.collection('facilities').get(),
    db.collection('zones').get(),
  ]);
  const facilities = facSnap.docs.map((d) => ({ docId: d.id, ...d.data() })).sort((a, b) => a.id - b.id);
  const zones = zoneSnap.docs.map((d) => ({ docId: d.id, ...d.data() })).sort((a, b) => a.id - b.id);
  return { facilities, zones };
}

async function loadCapacitiesForDates(zones, dates) {
  if (!zones.length || !dates.length) return new Map();
  const refs = [];
  for (const z of zones) {
    for (const d of dates) {
      refs.push(db.collection('dailyCapacity').doc(`cap-${z.code}-${d}`));
    }
  }
  const map = new Map();
  const chunkSize = 250;
  for (let i = 0; i < refs.length; i += chunkSize) {
    const snaps = await db.getAll(...refs.slice(i, i + chunkSize));
    for (const snap of snaps) {
      if (snap.exists) {
        const data = snap.data();
        map.set(`${data.zoneId}:${data.date}`, data);
      }
    }
  }
  return map;
}

async function findMatches({ commodity, quantity_tonnes, location, lat, lng, start_date, duration_days, urgency, max_distance_km }) {
  const urg = URGENCY_WEIGHTS[urgency] ? urgency : 'normal';
  const qty = Math.round(Math.max(0.1, Number(quantity_tonnes) || 5) * 100) / 100;
  const duration = Math.max(1, Math.min(30, Number(duration_days) || 2));
  const dates = dateWindow(start_date, duration);
  const profile = classifyCustomCommodity(commodity);
  const origin = resolveOrigin(location, lat, lng);

  const { facilities, zones } = await loadCatalogDocs();
  const facById = new Map(facilities.map((f) => [f.id, f]));
  const capMap = await loadCapacitiesForDates(zones, dates);

  const compatible = [];
  const singleMatches = [];

  for (const z of zones) {
    const f = facById.get(z.facilityId);
    if (!f) continue;
    const distanceKm = haversineKm(origin.lat, origin.lng, f.lat, f.lng);
    if (max_distance_km != null && distanceKm > Number(max_distance_km)) continue;

    const { tempScore, compatible: isCompat, reason: tempReason } = computeTempFitScore(
      profile.min_temp_c,
      profile.max_temp_c,
      z.minTempC,
      z.maxTempC,
    );
    if (!isCompat) continue;

    let minAvail = Infinity;
    let covered = 0;
    for (const d of dates) {
      const entry = capMap.get(`${z.id}:${d}`);
      const availVal = entry ? Number(entry.availableTonnes) : Number(z.totalCapacityTonnes);
      if (entry) covered++;
      minAvail = Math.min(minAvail, availVal);
    }
    const avail = Math.round((Number.isFinite(minAvail) ? minAvail : z.totalCapacityTonnes) * 100) / 100;
    if (avail <= 0) continue;

    const rate = Number(z.ratePerTonneDayInr);
    const breakdown = computeScoreBreakdown({
      urgency: urg,
      tempScore,
      distanceKm,
      ratePerTonneDay: rate,
      reliability: f.reliabilityScore,
      backupPower: f.backupPower,
      sameDayReady: z.sameDayReady,
      tempReason,
    });
    const contact = buildContactPayload({
      facilityCode: f.code,
      operatorName: f.operatorName,
      operatorPhone: f.operatorPhone,
      operatorEmail: f.operatorEmail,
      unlocked: false,
    });
    const cand = {
      facility_id: f.id,
      facility_code: f.code,
      facility_name: f.name,
      zone_id: z.id,
      zone_code: z.code,
      zone_name: z.name,
      storage_class: z.storageClass,
      district: f.district,
      town: f.town,
      address: f.address,
      lat: f.lat,
      lng: f.lng,
      min_temp_c: z.minTempC,
      max_temp_c: z.maxTempC,
      humidity_pct: z.humidityPct,
      total_capacity_tonnes: z.totalCapacityTonnes,
      available_tonnes: avail,
      rate_per_tonne_day_inr: rate,
      estimated_cost_inr: Math.round(qty * duration * rate * 100) / 100,
      distance_km: distanceKm,
      reliability_score: f.reliabilityScore,
      rating: f.rating,
      backup_power: f.backupPower,
      has_dock_leveler: f.hasDockLeveler,
      same_day_ready: z.sameDayReady,
      certifications: String(f.certifications || '').split(',').filter(Boolean),
      operating_hours: f.operatingHours || '24x7',
      score: breakdown.total_score,
      breakdown,
      ...contact,
    };
    compatible.push(cand);
    if (avail >= qty) singleMatches.push(cand);
  }

  const sorter = (a, b) => (b.score - a.score) || (a.distance_km - b.distance_km) || (a.estimated_cost_inr - b.estimated_cost_inr);
  compatible.sort(sorter);
  singleMatches.sort(sorter);

  let rescueMatch = null;
  if (singleMatches.length === 0 && compatible.length > 0) {
    let remaining = qty;
    const legs = [];
    let totalCost = 0;
    let weightedSum = 0;
    const usedFacs = new Set();

    for (const cand of compatible) {
      if (remaining <= 0.001) break;
      const alloc = Math.round(Math.min(remaining, cand.available_tonnes) * 100) / 100;
      if (alloc <= 0) continue;
      const legCost = Math.round(alloc * duration * cand.rate_per_tonne_day_inr * 100) / 100;
      legs.push({
        leg_number: legs.length + 1,
        facility_id: cand.facility_id,
        facility_code: cand.facility_code,
        facility_name: cand.facility_name,
        zone_id: cand.zone_id,
        zone_code: cand.zone_code,
        zone_name: cand.zone_name,
        district: cand.district,
        town: cand.town,
        lat: cand.lat,
        lng: cand.lng,
        origin_lat: origin.lat,
        origin_lng: origin.lng,
        allocated_tonnes: alloc,
        available_tonnes: cand.available_tonnes,
        distance_km: cand.distance_km,
        min_temp_c: cand.min_temp_c,
        max_temp_c: cand.max_temp_c,
        rate_per_tonne_day_inr: cand.rate_per_tonne_day_inr,
        estimated_cost_inr: legCost,
        score: cand.score,
        breakdown: cand.breakdown,
        same_day_ready: cand.same_day_ready,
        contact_unlocked: false,
        operator_name: cand.operator_name,
        operator_phone: cand.operator_phone,
        operator_email: cand.operator_email,
      });
      usedFacs.add(cand.facility_id);
      totalCost += legCost;
      weightedSum += cand.score * alloc;
      remaining = Math.round(Math.max(0, remaining - alloc) * 100) / 100;
    }

    const allocated = Math.round((qty - remaining) * 100) / 100;
    rescueMatch = {
      triggered: true,
      reason: `No single compatible chamber can hold ${qty}t of ${profile.name}. Rescue Match split the load across ${legs.length} chambers (${usedFacs.size} facilities).`,
      requested_tonnes: qty,
      allocated_tonnes: allocated,
      shortfall_tonnes: remaining,
      coverage_pct: Math.round(Math.min(100, (allocated / qty) * 100) * 10) / 10,
      total_estimated_cost_inr: Math.round(totalCost * 100) / 100,
      combined_score: allocated > 0 ? Math.round((weightedSum / allocated) * 10) / 10 : 0,
      facility_count: usedFacs.size,
      max_distance_km: legs.reduce((m, l) => Math.max(m, l.distance_km), 0),
      legs,
    };
  }

  return {
    query: {
      commodity: profile.id,
      commodity_profile: profile,
      quantity_tonnes: qty,
      origin,
      start_date: dates[0],
      end_date: dates[dates.length - 1],
      duration_days: duration,
      urgency: urg,
      weights: URGENCY_WEIGHTS[urg],
      emergency_same_day_penalty_multiplier: urg === 'emergency' ? EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER : 1.0,
    },
    total_compatible_chambers: compatible.length,
    single_match_count: singleMatches.length,
    matches: singleMatches.slice(0, 12),
    partial_options: singleMatches.length ? [] : compatible.slice(0, 8),
    rescue_match: rescueMatch,
  };
}

// ---------- Auth Middleware (Firebase ID Token Verification) ----------
async function getOptionalUser(req) {
  const hdr = req.headers.authorization || '';
  if (!hdr.toLowerCase().startsWith('bearer ')) return null;
  const idToken = hdr.slice(7).trim();
  if (!idToken) return null;
  const decoded = await adminAuth.verifyIdToken(idToken);
  const userRef = db.collection('users').doc(decoded.uid);
  const snap = await userRef.get();
  if (!snap.exists) {
    const profile = {
      uid: decoded.uid,
      email: decoded.email || '',
      name: decoded.name || (decoded.email ? decoded.email.split('@')[0] : 'Google User'),
      phone: '',
      role: 'dual',
      district: 'Alappuzha',
      createdAt: new Date().toISOString(),
    };
    await userRef.set(profile);
    return profile;
  }
  return snap.data();
}

async function requireAuth(req, res, next) {
  try {
    const user = await getOptionalUser(req);
    if (!user) return res.status(401).json({ detail: 'Authentication required. Please sign in with Google.' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ detail: 'Invalid or expired authentication token.' });
  }
}

function serializeBooking(docId, b, fac, zone, viewerUid) {
  const isOwnerOfFac = fac && (fac.ownerId === viewerUid || b.ownerId === viewerUid || b.demoOwnerView === true);
  const isFarmer = b.farmerId === viewerUid;
  const unlocked = b.status === 'accepted' || (fac && fac.ownerId === viewerUid);
  const contact = buildContactPayload({
    facilityCode: fac?.code || b.facilityCode || 'CM',
    operatorName: fac?.operatorName || 'Operator',
    operatorPhone: fac?.operatorPhone || '+91 98470 00000',
    operatorEmail: fac?.operatorEmail || 'ops@coolmatch.in',
    unlocked,
  });
  return {
    id: docId,
    booking_ref: b.bookingRef,
    farmer_id: b.farmerId,
    farmer_name: b.farmerName,
    farmer_email: b.farmerEmail,
    farmer_phone: isOwnerOfFac ? b.farmerPhone || '' : '',
    facility_id: b.facilityId,
    facility_code: fac?.code || b.facilityCode || '',
    facility_name: fac?.name || b.facilityName || '',
    district: fac?.district || b.district || '',
    town: fac?.town || b.town || '',
    address: unlocked ? (fac?.address || b.town) : `${fac?.town || ''}, ${fac?.district || ''}`,
    zone_id: b.zoneId,
    zone_name: zone?.name || b.zoneName || '',
    min_temp_c: zone?.minTempC ?? 0,
    max_temp_c: zone?.maxTempC ?? 4,
    rate_per_tonne_day_inr: zone?.ratePerTonneDayInr ?? 0,
    commodity: b.commodity,
    commodity_label: b.commodityLabel,
    quantity_tonnes: b.quantityTonnes,
    start_date: b.startDate,
    duration_days: b.durationDays,
    urgency: b.urgency,
    status: b.status,
    estimated_cost_inr: b.estimatedCostInr,
    match_score: b.matchScore ?? null,
    rescue_group_id: b.rescueGroupId ?? null,
    notes: b.notes || '',
    is_owner_view: Boolean(isOwnerOfFac),
    is_farmer_view: Boolean(isFarmer),
    created_at: b.createdAt,
    updated_at: b.updatedAt,
    accepted_at: b.acceptedAt ?? null,
    cancelled_at: b.cancelledAt ?? null,
    ...contact,
  };
}

// ---------- Express App ----------
const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    const { facilities, zones } = await loadCatalogDocs();
    res.json({
      status: 'ok',
      service: 'CoolMatch Kerala v2',
      version: '2.0.0',
      database_mode: 'firestore-enterprise',
      counts: { facilities: facilities.length, zones: zones.length },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ status: 'error', detail: err.message });
  }
});

app.get('/api/catalog', (_req, res) => {
  res.json({
    commodities: COMMODITIES,
    towns: TOWNS,
    districts: DISTRICTS,
    counts: { commodities: COMMODITIES.length, towns: TOWNS.length, districts: DISTRICTS.length },
  });
});
app.get('/api/catalog/commodities', (_req, res) => res.json(COMMODITIES));
app.get('/api/catalog/towns', (_req, res) => res.json(TOWNS));
app.post('/api/catalog/classify', (req, res) => {
  const q = String(req.body?.query || '').trim();
  if (!q) return res.status(400).json({ detail: 'query is required' });
  res.json(classifyCustomCommodity(q));
});

app.get('/api/availability-map', async (req, res) => {
  try {
    const dayStr = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.target_date || ''))
      ? String(req.query.target_date)
      : todayIso();
    const { facilities, zones } = await loadCatalogDocs();
    const capMap = await loadCapacitiesForDates(zones, [dayStr]);

    const zonesByFac = new Map();
    for (const z of zones) {
      const cap = capMap.get(`${z.id}:${dayStr}`);
      const item = {
        id: z.id,
        code: z.code,
        name: z.name,
        storage_class: z.storageClass,
        min_temp_c: z.minTempC,
        max_temp_c: z.maxTempC,
        humidity_pct: z.humidityPct,
        total_tonnes: cap ? cap.totalTonnes : z.totalCapacityTonnes,
        available_tonnes: Math.round((cap ? cap.availableTonnes : z.totalCapacityTonnes) * 100) / 100,
        rate_per_tonne_day_inr: z.ratePerTonneDayInr,
        same_day_ready: z.sameDayReady,
      };
      if (!zonesByFac.has(z.facilityId)) zonesByFac.set(z.facilityId, []);
      zonesByFac.get(z.facilityId).push(item);
    }

    const out = facilities.map((f) => {
      const fZones = zonesByFac.get(f.id) || [];
      const totalCap = Math.round(fZones.reduce((s, z) => s + z.total_tonnes, 0) * 100) / 100;
      const availCap = Math.round(fZones.reduce((s, z) => s + z.available_tonnes, 0) * 100) / 100;
      const utilPct = totalCap > 0 ? Math.round(((totalCap - availCap) / totalCap) * 1000) / 10 : 0;
      return {
        id: f.id,
        code: f.code,
        name: f.name,
        district: f.district,
        town: f.town,
        address: f.address,
        lat: f.lat,
        lng: f.lng,
        reliability_score: f.reliabilityScore,
        rating: f.rating,
        backup_power: f.backupPower,
        has_dock_leveler: f.hasDockLeveler,
        certifications: String(f.certifications || '').split(',').filter(Boolean),
        operating_hours: f.operatingHours || '24x7',
        total_capacity_tonnes: totalCap,
        available_tonnes: availCap,
        utilization_pct: utilPct,
        zones: fZones,
        ...buildContactPayload({
          facilityCode: f.code,
          operatorName: f.operatorName,
          operatorPhone: f.operatorPhone,
          operatorEmail: f.operatorEmail,
          unlocked: false,
        }),
      };
    });

    res.json({
      date: dayStr,
      window_end: addDaysIso(dayStr, 29),
      facility_count: out.length,
      zone_count: zones.length,
      facilities: out,
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.post('/api/match', async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.commodity || !body.quantity_tonnes) {
      return res.status(400).json({ detail: 'commodity and quantity_tonnes are required.' });
    }
    const result = await findMatches(body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get('/api/ranking-model', (_req, res) => {
  res.json({
    name: 'ColdMatch Score v2',
    range: [0, 100],
    weights_by_urgency: URGENCY_WEIGHTS,
    emergency_same_day_penalty_multiplier: EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER,
  });
});

app.post('/api/parse', (req, res) => {
  const q = String(req.body?.query || '').trim();
  if (!q) return res.status(400).json({ detail: 'query is required' });
  res.json(parseQuery(q));
});

app.post('/api/assistant/chat', async (req, res) => {
  try {
    const raw = String(req.body?.message || '').trim();
    const low = raw.toLowerCase();
    const ml = MALAYALAM_RE.test(raw);
    let user = null;
    try {
      user = await getOptionalUser(req);
    } catch {
      user = null;
    }

    if (['phone', 'number', 'email', 'contact', 'call', 'owner name', 'operator name', 'ഫോൺ', 'നമ്പർ', 'ഇമെയിൽ', 'കോൺടാക്ട്'].some((t) => low.includes(t))) {
      return res.json({
        reply: ml
          ? 'സ്വകാര്യതാ നയം: ഒരു ബുക്കിംഗ് ഓപ്പറേറ്റർ അംഗീകരിച്ചാൽ മാത്രമേ ഓപ്പറേറ്ററുടെ പേരും ഫോൺ നമ്പറും ഇമെയിലും ലഭ്യമാകൂ. Bookings ടാബ് തുറക്കുക.'
          : 'Privacy rule: Operator name, phone, and email are masked across search, map, and chat. Contacts are unlocked only after a booking is accepted by the facility operator.',
        language: ml ? 'ml' : 'en',
        intent: 'privacy_policy',
        suggestions: ['Show my bookings', 'Explain ColdMatch Score', '5t fish Alappuzha'],
      });
    }

    if (['booking', 'my bookings', 'status', 'reservation', 'cm-', 'ബുക്കിംഗ്', 'സ്റ്റാറ്റസ്'].some((t) => low.includes(t))) {
      if (!user) {
        return res.json({
          reply: ml
            ? 'നിങ്ങളുടെ ബുക്കിംഗുകൾ പരിശോധിക്കാൻ Google ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യുക.'
            : 'Please sign in with Google to view your bookings.',
          language: ml ? 'ml' : 'en',
          intent: 'booking_auth_required',
          bookings: [],
          suggestions: ['5t fish Alappuzha', 'Explain ColdMatch Score'],
        });
      }
      const snap = await db.collection('bookings').where('farmerId', '==', user.uid).get();
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 6);
      const reply = list.length
        ? (ml ? 'നിങ്ങളുടെ ഏറ്റവും പുതിയ ബുക്കിംഗുകൾ:\n' : `Here are your latest ${list.length} booking(s):\n`) +
          list.map((b) => `- ${b.bookingRef}: ${b.quantityTonnes}t ${b.commodityLabel} at ${b.facilityName} (${b.startDate}, ${b.durationDays}d) — ${b.status.toUpperCase()}`).join('\n')
        : (ml ? 'നിങ്ങൾക്ക് നിലവിൽ ബുക്കിംഗുകളൊന്നുമില്ല.' : 'You do not have any bookings yet. Run a search and submit a request.');
      return res.json({
        reply,
        language: ml ? 'ml' : 'en',
        intent: 'booking_lookup',
        bookings: list.map((b) => ({
          booking_ref: b.bookingRef,
          facility_name: b.facilityName,
          commodity_label: b.commodityLabel,
          quantity_tonnes: b.quantityTonnes,
          start_date: b.startDate,
          duration_days: b.durationDays,
          status: b.status,
        })),
        suggestions: ['Explain ColdMatch Score', '50t fish Alappuzha urgent'],
      });
    }

    if (['score', 'weight', 'ranking', 'formula', 'സ്കോർ', 'ഭാരം', 'റാങ്ക്'].some((t) => low.includes(t))) {
      return res.json({
        reply: ml
          ? 'CoolMatch സ്കോർ (0–100):\n- സാധാരണ: താപനില 40% · ദൂരം 30% · വില 20% · വിശ്വാസ്യത 10%\n- ഉയർന്ന: 50% / 25% / 15% / 10%\n- അടിയന്തരം: 60% / 20% / 10% / 10% + 0.9× പെനാൽറ്റി ബോണസ്.'
          : 'ColdMatch Score (0–100) adapts weights by urgency:\n- Normal: Thermal Fit 40% · Distance 30% · Price 20% · Reliability 10%\n- High: 50% / 25% / 15% / 10%\n- Emergency: 60% / 20% / 10% / 10% + 0.9× penalty bonus for same-day-ready chambers.',
        language: ml ? 'ml' : 'en',
        intent: 'score_explanation',
        weights: URGENCY_WEIGHTS,
        suggestions: ['50t fish Alappuzha urgent', 'Best temp for prawns?'],
      });
    }

    if (['rescue', 'split', 'multi-facility', 'റെസ്ക്യൂ'].some((t) => low.includes(t))) {
      return res.json({
        reply: ml
          ? 'ഒരു ഒറ്റ ചേമ്പറിൽ മുഴുവൻ ചരക്കും കൊള്ളില്ലെങ്കിൽ Rescue Match സ്വയമേവ ഒന്നിലധികം കേന്ദ്രങ്ങളിലായി ലോഡ് വിഭജിക്കും.'
          : 'Rescue Match triggers automatically whenever no single compatible chamber holds the requested load, splitting tonnage across top-scoring chambers with dashed map routes.',
        language: ml ? 'ml' : 'en',
        intent: 'rescue_explanation',
        suggestions: ['50t fish Alappuzha urgent', '5t banana Kochi'],
      });
    }

    if (['temp', 'temperature', 'celsius', 'shelf life', 'how cold', 'താപനില', 'എത്ര ഡിഗ്രി'].some((t) => low.includes(t))) {
      const parsed = parseQuery(raw);
      const prof = parsed.commodity_profile;
      return res.json({
        reply: ml
          ? `${prof.name_ml} (${prof.name}) സംഭരണ താപനില: ${prof.min_temp_c}°C മുതൽ ${prof.max_temp_c}°C വരെ (ആർദ്രത ~${prof.humidity_pct}%).`
          : `${prof.name} (${prof.name_ml}) stores best at ${prof.min_temp_c}°C to ${prof.max_temp_c}°C (humidity ~${prof.humidity_pct}%). Ambient shelf life: ~${prof.shelf_life_ambient_hours}h, chilled: ~${prof.shelf_life_chilled_days} days.`,
        language: ml ? 'ml' : 'en',
        intent: 'temp_guidance',
        suggestions: [`5t ${prof.id} Alappuzha`, 'Explain ColdMatch Score'],
      });
    }

    const hasSearch = /\d+\s*(?:t|ton|tons|tonne|tonnes|kg|ടൺ)/.test(low) ||
      ['find', 'search', 'need', 'meen', 'fish', 'prawn', 'chemmeen', 'milk', 'banana', 'alappuzha', 'kochi', 'ആലപ്പുഴ', 'കൊച്ചി', 'മീൻ'].some((t) => low.includes(t));
    if (hasSearch) {
      const parsed = parseQuery(raw);
      const result = await findMatches(parsed);
      if (result.rescue_match) {
        const rm = result.rescue_match;
        return res.json({
          reply: ml
            ? `Rescue Match പ്രവർത്തനക്ഷമമാക്കി! ${parsed.quantity_tonnes}t ${parsed.commodity_profile.name_ml} ${rm.facility_count} കേന്ദ്രങ്ങളിലായി വിഭജിച്ചു (${rm.coverage_pct}% കവറേജ്).`
            : `Rescue Match triggered! Split ${parsed.quantity_tonnes}t of ${parsed.commodity_profile.name} across ${rm.facility_count} facilities (${rm.coverage_pct}% coverage):\n` +
              rm.legs.slice(0, 4).map((l) => `- Leg ${l.leg_number}: ${l.facility_name} (${l.district}) — ${l.allocated_tonnes}t · ${l.operator_name}`).join('\n') +
              '\n\nOperator contacts remain masked until booking acceptance.',
          language: ml ? 'ml' : 'en',
          intent: 'search_rescue',
          parsed,
          suggestions: ['How does Rescue Match work?', 'Show my bookings'],
        });
      }
      const top = result.matches.slice(0, 3);
      return res.json({
        reply: ml
          ? `${parsed.town.name_ml} സമീപത്ത് മികച്ച ${top.length} ചേമ്പറുകൾ:\n` + top.map((m) => `- ${m.facility_name}: സ്കോർ ${m.score}/100 · ${m.available_tonnes}t`).join('\n')
          : `Top ${top.length} match(es) for ${parsed.quantity_tonnes}t ${parsed.commodity_profile.name} near ${parsed.town.name}:\n` +
            top.map((m) => `- ${m.facility_name} (${m.distance_km} km) — Score ${m.score}/100 · ${m.available_tonnes}t free · ${m.operator_name}`).join('\n') +
            '\n\nOperator contacts are masked until a booking is accepted.',
        language: ml ? 'ml' : 'en',
        intent: 'search_match',
        parsed,
        suggestions: ['Explain ColdMatch Score', 'Show my bookings'],
      });
    }

    res.json({
      reply: ml
        ? 'നമസ്കാരം! ഇംഗ്ലീഷ്, മലയാളം, മംഗ്ലീഷ് എന്നിവയിൽ ചോദ്യങ്ങൾ ചോദിക്കാം (ഉദാ: "5 ടൺ മീൻ ആലപ്പുഴ നാളെ").'
        : 'Hi! Ask me in English, Malayalam, or Manglish:\n- "5t fish Alappuzha"\n- "50t fish Alappuzha urgent"\n- "What temperature for prawns?"\n- "Explain ColdMatch Score" or "Show my bookings"',
      language: ml ? 'ml' : 'en',
      intent: 'help',
      suggestions: ['5t fish Alappuzha', '50t fish Alappuzha urgent', 'Explain ColdMatch Score', 'What temperature for banana?'],
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// ---------- Auth Profile Endpoint ----------
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.user.uid,
      uid: req.user.uid,
      email: req.user.email,
      name: req.user.name,
      phone: req.user.phone || '',
      role: req.user.role || 'dual',
      district: req.user.district || 'Alappuzha',
      created_at: req.user.createdAt,
    },
  });
});

// ---------- Bookings (Atomic Firestore Transactions) ----------
app.get('/api/bookings', requireAuth, async (req, res) => {
  try {
    const { facilities, zones } = await loadCatalogDocs();
    const facById = new Map(facilities.map((f) => [f.id, f]));
    const zoneById = new Map(zones.map((z) => [z.id, z]));
    const statusFilter = String(req.query.status_filter || '');

    const [farmerSnap, ownerSnap] = await Promise.all([
      db.collection('bookings').where('farmerId', '==', req.user.uid).get(),
      db.collection('bookings').where('ownerId', '==', req.user.uid).get(),
    ]);
    const merged = new Map();
    for (const d of [...farmerSnap.docs, ...ownerSnap.docs]) {
      merged.set(d.id, d.data());
    }
    let out = Array.from(merged.entries())
      .map(([id, data]) => serializeBooking(id, data, facById.get(data.facilityId), zoneById.get(data.zoneId), req.user.uid))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    if (['pending', 'accepted', 'rejected', 'cancelled'].includes(statusFilter)) {
      out = out.filter((b) => b.status === statusFilter);
    }
    res.json({ count: out.length, bookings: out });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get('/api/bookings/:bookingId', requireAuth, async (req, res) => {
  try {
    const snap = await db.collection('bookings').doc(req.params.bookingId).get();
    if (!snap.exists) return res.status(404).json({ detail: 'Booking not found.' });
    const b = snap.data();
    if (b.farmerId !== req.user.uid && b.ownerId !== req.user.uid) {
      return res.status(403).json({ detail: 'Not authorized to view this booking.' });
    }
    const { facilities, zones } = await loadCatalogDocs();
    const fac = facilities.find((f) => f.id === b.facilityId);
    const zone = zones.find((z) => z.id === b.zoneId);
    res.json({ booking: serializeBooking(snap.id, b, fac, zone, req.user.uid) });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

async function createSingleBookingDoc({ body, user, rescueGroupId = null }) {
  const { facilities, zones } = await loadCatalogDocs();
  const fac = facilities.find((f) => f.id === Number(body.facility_id));
  const zone = zones.find((z) => z.id === Number(body.zone_id) && z.facilityId === Number(body.facility_id));
  if (!fac || !zone) throw Object.assign(new Error('Facility or chamber zone not found.'), { status: 404 });

  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(body.start_date || '') ? body.start_date : todayIso();
  const duration = Math.max(1, Math.min(30, Number(body.duration_days) || 2));
  const qty = Math.round(Math.max(0.1, Number(body.quantity_tonnes)) * 100) / 100;
  const urgency = ['normal', 'high', 'emergency'].includes(body.urgency) ? body.urgency : 'normal';
  const profile = classifyCustomCommodity(body.commodity);
  const nowIso = new Date().toISOString();
  const refCode = `CM-${todayIso().slice(5).replace('-', '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const estCost = Math.round(qty * duration * zone.ratePerTonneDayInr * 100) / 100;

  // Pending bookings do NOT lock capacity. Assign ownerId to authenticated user on demo pools so they can test full accept/reject/cancel lifecycle safely.
  const ownerId = fac.demoOwnerPool ? user.uid : fac.ownerId;
  const docData = {
    bookingRef: refCode,
    farmerId: user.uid,
    ownerId,
    demoOwnerView: Boolean(fac.demoOwnerPool),
    farmerName: user.name,
    farmerEmail: user.email,
    farmerPhone: user.phone || '',
    facilityId: fac.id,
    facilityCode: fac.code,
    facilityName: fac.name,
    district: fac.district,
    town: fac.town,
    zoneId: zone.id,
    zoneCode: zone.code,
    zoneName: zone.name,
    commodity: profile.id,
    commodityLabel: profile.name,
    quantityTonnes: qty,
    startDate,
    durationDays: duration,
    urgency,
    status: 'pending',
    estimatedCostInr: estCost,
    matchScore: body.match_score != null ? Number(body.match_score) : null,
    rescueGroupId: rescueGroupId || body.rescue_group_id || null,
    notes: String(body.notes || '').slice(0, 400).trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
    acceptedAt: null,
    cancelledAt: null,
  };
  const docRef = await db.collection('bookings').add(docData);
  return serializeBooking(docRef.id, docData, fac, zone, user.uid);
}

app.post('/api/bookings', requireAuth, async (req, res) => {
  try {
    const booking = await createSingleBookingDoc({ body: req.body || {}, user: req.user });
    res.status(201).json({
      booking,
      capacity_locked: false,
      message: 'Booking request submitted as pending. Capacity is reserved only once accepted.',
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err.message });
  }
});

app.post('/api/bookings/rescue-batch', requireAuth, async (req, res) => {
  try {
    const legs = Array.isArray(req.body?.legs) ? req.body.legs : [];
    if (!legs.length) return res.status(400).json({ detail: 'legs are required' });
    const groupId = `RM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const created = [];
    for (const leg of legs.slice(0, 12)) {
      created.push(
        await createSingleBookingDoc({
          user: req.user,
          rescueGroupId: groupId,
          body: {
            facility_id: leg.facility_id,
            zone_id: leg.zone_id,
            commodity: req.body.commodity,
            quantity_tonnes: leg.allocated_tonnes,
            start_date: req.body.start_date,
            duration_days: req.body.duration_days,
            urgency: req.body.urgency || 'emergency',
            match_score: leg.score,
            notes: req.body.notes || `Rescue Match split group ${groupId}`,
          },
        }),
      );
    }
    res.status(201).json({ rescue_group_id: groupId, count: created.length, bookings: created, capacity_locked: false });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err.message });
  }
});

app.post('/api/bookings/:bookingId/accept', requireAuth, async (req, res) => {
  const bookingRef = db.collection('bookings').doc(req.params.bookingId);
  try {
    const updatedData = await db.runTransaction(async (tx) => {
      const bSnap = await tx.get(bookingRef);
      if (!bSnap.exists) throw Object.assign(new Error('Booking not found.'), { status: 404 });
      const b = bSnap.data();
      if (b.ownerId !== req.user.uid) {
        throw Object.assign(new Error('Only the facility operator can accept this booking.'), { status: 403 });
      }
      if (b.status !== 'pending') {
        throw Object.assign(new Error(`Cannot accept booking in '${b.status}' state. Only pending bookings can be accepted.`), { status: 409 });
      }

      const dates = dateWindow(b.startDate, b.durationDays);
      const capRefs = dates.map((d) => db.collection('dailyCapacity').doc(`cap-${b.zoneCode}-${d}`));
      const capSnaps = await tx.getAll(...capRefs);
      for (let i = 0; i < capSnaps.length; i++) {
        const snap = capSnaps[i];
        if (!snap.exists) {
          throw Object.assign(new Error(`Missing capacity calendar entry for ${dates[i]}.`), { status: 409 });
        }
        const avail = Number(snap.data().availableTonnes);
        if (avail + 1e-6 < Number(b.quantityTonnes)) {
          throw Object.assign(
            new Error(`Insufficient capacity for ${b.quantityTonnes}t on ${dates[i]} (only ${avail}t available).`),
            { status: 409 },
          );
        }
      }

      for (let i = 0; i < capSnaps.length; i++) {
        const snap = capSnaps[i];
        const nextAvail = Math.round(Math.max(0, Number(snap.data().availableTonnes) - Number(b.quantityTonnes)) * 100) / 100;
        tx.update(snap.ref, { availableTonnes: nextAvail });
      }
      const nowIso = new Date().toISOString();
      const next = { ...b, status: 'accepted', acceptedAt: nowIso, updatedAt: nowIso };
      tx.update(bookingRef, { status: 'accepted', acceptedAt: nowIso, updatedAt: nowIso });
      return next;
    });

    const { facilities, zones } = await loadCatalogDocs();
    const fac = facilities.find((f) => f.id === updatedData.facilityId);
    const zone = zones.find((z) => z.id === updatedData.zoneId);
    res.json({
      booking: serializeBooking(req.params.bookingId, updatedData, fac, zone, req.user.uid),
      capacity_locked: true,
      message: 'Booking accepted atomically. Capacity reserved and operator contact unlocked.',
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err.message });
  }
});

app.post('/api/bookings/:bookingId/reject', requireAuth, async (req, res) => {
  const bookingRef = db.collection('bookings').doc(req.params.bookingId);
  try {
    const updatedData = await db.runTransaction(async (tx) => {
      const bSnap = await tx.get(bookingRef);
      if (!bSnap.exists) throw Object.assign(new Error('Booking not found.'), { status: 404 });
      const b = bSnap.data();
      if (b.ownerId !== req.user.uid) throw Object.assign(new Error('Only the facility operator can reject.'), { status: 403 });
      if (b.status !== 'pending') throw Object.assign(new Error(`Cannot reject booking in '${b.status}' state.`), { status: 409 });
      const nowIso = new Date().toISOString();
      tx.update(bookingRef, { status: 'rejected', updatedAt: nowIso });
      return { ...b, status: 'rejected', updatedAt: nowIso };
    });
    const { facilities, zones } = await loadCatalogDocs();
    res.json({
      booking: serializeBooking(
        req.params.bookingId,
        updatedData,
        facilities.find((f) => f.id === updatedData.facilityId),
        zones.find((z) => z.id === updatedData.zoneId),
        req.user.uid,
      ),
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err.message });
  }
});

app.post('/api/bookings/:bookingId/cancel', requireAuth, async (req, res) => {
  const bookingRef = db.collection('bookings').doc(req.params.bookingId);
  try {
    let restored = false;
    const updatedData = await db.runTransaction(async (tx) => {
      const bSnap = await tx.get(bookingRef);
      if (!bSnap.exists) throw Object.assign(new Error('Booking not found.'), { status: 404 });
      const b = bSnap.data();
      if (b.farmerId !== req.user.uid && b.ownerId !== req.user.uid) {
        throw Object.assign(new Error('Not authorized to cancel this booking.'), { status: 403 });
      }
      if (['cancelled', 'rejected'].includes(b.status)) {
        throw Object.assign(new Error(`Booking is already '${b.status}'.`), { status: 409 });
      }
      if (b.status === 'accepted') {
        const dates = dateWindow(b.startDate, b.durationDays);
        const capRefs = dates.map((d) => db.collection('dailyCapacity').doc(`cap-${b.zoneCode}-${d}`));
        const capSnaps = await tx.getAll(...capRefs);
        for (const snap of capSnaps) {
          if (snap.exists) {
            const d = snap.data();
            const nextAvail = Math.round(Math.min(Number(d.totalTonnes), Number(d.availableTonnes) + Number(b.quantityTonnes)) * 100) / 100;
            tx.update(snap.ref, { availableTonnes: nextAvail });
          }
        }
        restored = true;
      }
      const nowIso = new Date().toISOString();
      tx.update(bookingRef, { status: 'cancelled', cancelledAt: nowIso, updatedAt: nowIso });
      return { ...b, status: 'cancelled', cancelledAt: nowIso, updatedAt: nowIso };
    });
    const { facilities, zones } = await loadCatalogDocs();
    res.json({
      booking: serializeBooking(
        req.params.bookingId,
        updatedData,
        facilities.find((f) => f.id === updatedData.facilityId),
        zones.find((z) => z.id === updatedData.zoneId),
        req.user.uid,
      ),
      capacity_restored: restored,
      message: restored ? 'Accepted booking cancelled and chamber capacity restored.' : 'Pending booking cancelled.',
    });
  } catch (err) {
    res.status(err.status || 500).json({ detail: err.message });
  }
});

// ---------- Facilities & Operator Console ----------
app.get('/api/facilities', async (_req, res) => {
  try {
    const { facilities } = await loadCatalogDocs();
    res.json({
      count: facilities.length,
      facilities: facilities.map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        district: f.district,
        town: f.town,
        lat: f.lat,
        lng: f.lng,
        reliability_score: f.reliabilityScore,
        rating: f.rating,
        backup_power: f.backupPower,
        certifications: String(f.certifications || '').split(',').filter(Boolean),
        ...buildContactPayload({
          facilityCode: f.code,
          operatorName: f.operatorName,
          operatorPhone: f.operatorPhone,
          operatorEmail: f.operatorEmail,
          unlocked: false,
        }),
      })),
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get('/api/owner/insights', requireAuth, async (req, res) => {
  try {
    const days = dateWindow(todayIso(), 14);
    const { facilities, zones } = await loadCatalogDocs();
    // Show facilities owned by caller or the Kerala showcase pool for authenticated operator demo review
    const ownedFacs = facilities.filter((f) => f.ownerId === req.user.uid || f.ownerId === 'demo-owner-pool');
    const facIds = new Set(ownedFacs.map((f) => f.id));
    const ownedZones = zones.filter((z) => facIds.has(z.facilityId));
    const capMap = await loadCapacitiesForDates(ownedZones, days);

    const bookSnap = await db.collection('bookings').where('ownerId', '==', req.user.uid).get();
    let pendingCnt = 0;
    let acceptedCnt = 0;
    let revenue = 0;
    for (const d of bookSnap.docs) {
      const b = d.data();
      if (b.status === 'pending') pendingCnt++;
      if (b.status === 'accepted') { acceptedCnt++; revenue += Number(b.estimatedCostInr || 0); }
    }

    let totalCapSum = 0;
    let totalAvailSum = 0;
    const zonesByFac = new Map();
    for (const z of ownedZones) {
      let zTot = 0;
      let zAvail = 0;
      const heatstrip = days.map((d) => {
        const c = capMap.get(`${z.id}:${d}`);
        const tot = c ? Number(c.totalTonnes) : Number(z.totalCapacityTonnes);
        const avail = c ? Number(c.availableTonnes) : Number(z.totalCapacityTonnes);
        const used = Math.max(0, tot - avail);
        const utilPct = tot > 0 ? Math.round((used / tot) * 1000) / 10 : 0;
        zTot += tot; zAvail += avail; totalCapSum += tot; totalAvailSum += avail;
        return { date: d, label: d.slice(5), total_tonnes: tot, available_tonnes: Math.round(avail * 100) / 100, used_tonnes: Math.round(used * 100) / 100, utilization_pct: utilPct, idle_pct: Math.round((100 - utilPct) * 10) / 10 };
      });
      if (!zonesByFac.has(z.facilityId)) zonesByFac.set(z.facilityId, []);
      zonesByFac.get(z.facilityId).push({
        id: z.id,
        code: z.code,
        name: z.name,
        storage_class: z.storageClass,
        min_temp_c: z.minTempC,
        max_temp_c: z.maxTempC,
        total_capacity_tonnes: z.totalCapacityTonnes,
        rate_per_tonne_day_inr: z.ratePerTonneDayInr,
        avg_utilization_pct: zTot > 0 ? Math.round(((zTot - zAvail) / zTot) * 1000) / 10 : 0,
        idle_tonnes_14d: Math.round(zAvail * 10) / 10,
        heatstrip,
      });
    }

    res.json({
      days,
      kpis: {
        facility_count: ownedFacs.length,
        zone_count: ownedZones.length,
        avg_utilization_pct: totalCapSum > 0 ? Math.round(((totalCapSum - totalAvailSum) / totalCapSum) * 1000) / 10 : 0,
        total_idle_tonnes_14d: Math.round(totalAvailSum * 10) / 10,
        pending_bookings: pendingCnt,
        accepted_bookings: acceptedCnt,
        projected_revenue_inr: Math.round(revenue * 100) / 100,
      },
      facilities: ownedFacs.map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        district: f.district,
        town: f.town,
        rating: f.rating,
        zones: zonesByFac.get(f.id) || [],
      })),
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.post('/api/owner/capacity/bulk', requireAuth, async (req, res) => {
  try {
    const { zone_id, start_date, end_date, available_tonnes, total_tonnes } = req.body || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start_date || '') || !/^\d{4}-\d{2}-\d{2}$/.test(end_date || '')) {
      return res.status(400).json({ detail: 'Invalid date format (expected YYYY-MM-DD).' });
    }
    if (end_date < start_date) return res.status(400).json({ detail: 'end_date must be on or after start_date.' });
    const days = [];
    for (let i = 0; i < 31; i++) {
      const d = addDaysIso(start_date, i);
      if (d > end_date) break;
      days.push(d);
    }
    if (days.length > 30) return res.status(400).json({ detail: 'Bulk update range cannot exceed 30 days.' });

    const { facilities, zones } = await loadCatalogDocs();
    const zone = zones.find((z) => z.id === Number(zone_id));
    if (!zone) return res.status(404).json({ detail: 'Zone not found.' });
    const fac = facilities.find((f) => f.id === zone.facilityId);
    if (!fac || (fac.ownerId !== req.user.uid && !fac.demoOwnerPool)) {
      return res.status(403).json({ detail: 'Not authorized to update capacity for this zone.' });
    }
    const availNum = Math.max(0, Number(available_tonnes));
    const newTotal = total_tonnes != null ? Math.max(availNum, Number(total_tonnes)) : Math.max(availNum, Number(zone.totalCapacityTonnes));

    const batch = db.batch();
    if (total_tonnes != null) {
      batch.update(db.collection('zones').doc(zone.docId), { totalCapacityTonnes: newTotal });
    }
    for (const d of days) {
      batch.set(db.collection('dailyCapacity').doc(`cap-${zone.code}-${d}`), {
        zoneId: zone.id,
        zoneCode: zone.code,
        date: d,
        totalTonnes: newTotal,
        availableTonnes: availNum,
      });
    }
    await batch.commit();

    res.json({
      zone_id: zone.id,
      zone_name: zone.name,
      facility_name: fac?.name || '',
      updated_days: days.length,
      start_date: days[0],
      end_date: days[days.length - 1],
      total_tonnes: newTotal,
      available_tonnes: availNum,
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// Serve built React app from ./dist
const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ detail: 'API endpoint not found.' });
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`CoolMatch Kerala listening at http://localhost:${port}`);
});
