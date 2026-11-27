import { AdminSettings, CurrencyCode, GrantCategoryId } from "@/types/allocation";
import { formatMoney } from "@/lib/currency";

export interface LandZone {
  id: string;
  name: string;
  location: string;
  category: string;
  tagline: string;
  imageUrl: string;
  features: string[];
  priceHint: string;
}

export const LAND_ZONES: LandZone[] = [
  {
    id: "emerald-agro-valley",
    name: "Emerald Agro-Industrial Valley",
    location: "Epe-Ijebu Corridor • Sector A",
    category: "Agricultural & Agro-Allied",
    tagline: "Fertile loamy plains with year-round irrigation access and perimeter road network.",
    imageUrl:
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1000&q=80",
    features: ["Registered Survey", "Rich Loamy Soil", "Heavy-Duty Road Access"],
    priceHint: "Prime Farmland",
  },
  {
    id: "lekki-coastal-crest",
    name: "Atlantic Coastal Crest Estate",
    location: "Free Trade Zone Axis • Sector B",
    category: "Residential & Mixed-Use",
    tagline: "Cleared dry-land residential acreage adjacent to coastal highway infrastructure.",
    imageUrl:
      "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1000&q=80",
    features: ["C-of-O Verified", "Drainage & Power Grid", "Gated Perimeter"],
    priceHint: "High Appreciation",
  },
  {
    id: "greenfield-highlands",
    name: "Greenfield Highland Parcels",
    location: "Abuja-Keffi Belt • Sector C",
    category: "Commercial & Logistics Hub",
    tagline: "Elevated, well-drained expanse ideal for estates, warehousing, and institutional campuses.",
    imageUrl:
      "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=80",
    features: ["100% Dry Topography", "arterial Highway Frontage", "Instant Allocation"],
    priceHint: "Commercial Grade",
  },
  {
    id: "savannah-eco-reserve",
    name: "Savannah Eco-Ranch & Orchards",
    location: "Ibadan-Oyo Greenway • Sector D",
    category: "Ranching & Land Banking",
    tagline: "Expansive multi-acre tracts tailored for large-scale plantations and long-term land banking.",
    imageUrl:
      "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1000&q=80",
    features: ["Bulk Acreage Ready", "Natural Water Table", "Deed of Assignment"],
    priceHint: "Bulk Acreage",
  },
];

export const LAND_PURPOSES = [
  "Residential Estate Development",
  "Mechanized Agriculture & Farming",
  "Commercial / Logistics Facility",
  "Long-Term Land Banking & Investment",
];

export interface CountryMeta {
  name: string;
  dialCode: string;
  phonePlaceholder: string;
}

export const COUNTRY_OPTIONS: CountryMeta[] = [
  { name: "Nigeria", dialCode: "+234", phonePlaceholder: "+234 803 000 0000" },
  {
    name: "United States",
    dialCode: "+1",
    phonePlaceholder: "+1 (555) 234-5678",
  },
  {
    name: "United Kingdom",
    dialCode: "+44",
    phonePlaceholder: "+44 7700 900077",
  },
  {
    name: "United Arab Emirates",
    dialCode: "+971",
    phonePlaceholder: "+971 50 123 4567",
  },
  { name: "Germany", dialCode: "+49", phonePlaceholder: "+49 151 23456789" },
  { name: "France", dialCode: "+33", phonePlaceholder: "+33 6 12 34 56 78" },
  { name: "Canada", dialCode: "+1", phonePlaceholder: "+1 (416) 555-0199" },
  { name: "Ghana", dialCode: "+233", phonePlaceholder: "+233 24 123 4567" },
  { name: "Kenya", dialCode: "+254", phonePlaceholder: "+254 712 345678" },
  {
    name: "South Africa",
    dialCode: "+27",
    phonePlaceholder: "+27 82 123 4567",
  },
  {
    name: "Netherlands",
    dialCode: "+31",
    phonePlaceholder: "+31 6 12345678",
  },
  { name: "Australia", dialCode: "+61", phonePlaceholder: "+61 412 345 678" },
];

export const COUNTRIES = COUNTRY_OPTIONS.map((c) => c.name);

export function getCountryMeta(countryName?: string | null): CountryMeta {
  return (
    COUNTRY_OPTIONS.find((c) => c.name === countryName) || COUNTRY_OPTIONS[0]
  );
}

export function getLandZoneById(id?: string | null): LandZone {
  return LAND_ZONES.find((z) => z.id === id) || LAND_ZONES[0];
}

export const NIGERIA_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT - Abuja",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

/**
 * Complete list of CBN-licensed banks in Nigeria (Commercial, Merchant, Non-Interest & Digital/MFBs),
 * strictly excluding OPay and PalmPay.
 */
export const NIGERIAN_BANKS = [
  "Access Bank",
  "Alternative Bank",
  "Carbon Microfinance Bank",
  "Citibank Nigeria",
  "Coronation Merchant Bank",
  "Ecobank Nigeria",
  "FairMoney Microfinance Bank",
  "FBNQuest Merchant Bank",
  "FCMB (First City Monument Bank)",
  "Fidelity Bank",
  "First Bank of Nigeria",
  "FSDH Merchant Bank",
  "Globus Bank",
  "Greenwich Merchant Bank",
  "Guaranty Trust Bank (GTBank)",
  "Heritage Bank",
  "Jaiz Bank",
  "Keystone Bank",
  "Kuda Bank",
  "LAPO Microfinance Bank",
  "Lotus Bank",
  "Mint Finex MFB",
  "Moniepoint Microfinance Bank",
  "Nova Commercial Bank",
  "Optimus Bank",
  "Parallex Bank",
  "Polaris Bank",
  "PremiumTrust Bank",
  "Providus Bank",
  "Rand Merchant Bank",
  "Raven Bank",
  "Rubies Bank",
  "Signature Bank",
  "Sparkle Microfinance Bank",
  "Stanbic IBTC Bank",
  "Standard Chartered Bank Nigeria",
  "Sterling Bank",
  "SunTrust Bank Nigeria",
  "TAJBank",
  "Titan Trust Bank",
  "Union Bank of Nigeria",
  "United Bank for Africa (UBA)",
  "Unity Bank",
  "VFD Microfinance Bank",
  "Wema Bank (ALAT)",
  "Zenith Bank",
];

export interface TrustedAgency {
  name: string;
  logoUrl: string;
  scaleClass?: string;
}

export const TRUSTED_AGENCIES: TrustedAgency[] = [
  {
    name: "Nigerian National Petroleum Corporation",
    logoUrl: "/cac/nnpc.svg",
  },
  {
    name: "Economic and Financial Crimes Commission",
    logoUrl: "/cac/efcc.svg",
  },
  {
    name: "Central Bank of Nigeria",
    logoUrl: "/cac/cbn.svg",
  },
  {
    name: "National Agency for Food and Drug Administration and Control",
    logoUrl: "/cac/nafdac.svg",
  },
  {
    name: "Nigeria Police Force",
    logoUrl: "/cac/npf.webp",
    scaleClass: "scale-[1.35]",
  },
];

export interface GrantCategoryOption {
  id: GrantCategoryId;
  name: string;
  shortLabel: string;
  description: string;
  settingsField:
    | "agro_grant_amount"
    | "tech_grant_amount"
    | "fashion_grant_amount"
    | "creatives_grant_amount";
  defaultAmountNgn: number;
}

export const GRANT_CATEGORIES: GrantCategoryOption[] = [
  {
    id: "agro",
    name: "Agro Grants",
    shortLabel: "Agro Grants",
    description:
      "Agribusiness, food processing, livestock, mechanized farming & agricultural supply chains.",
    settingsField: "agro_grant_amount",
    defaultAmountNgn: 15000,
  },
  {
    id: "tech",
    name: "Tech Grants",
    shortLabel: "Tech Grants",
    description:
      "Software startups, digital infrastructure, fintech, ICT hardware & technical innovation.",
    settingsField: "tech_grant_amount",
    defaultAmountNgn: 20000,
  },
  {
    id: "fashion",
    name: "Fashion Grants",
    shortLabel: "Fashion Grants",
    description:
      "Apparel manufacturing, textile production, footwear, accessories & retail fashion brands.",
    settingsField: "fashion_grant_amount",
    defaultAmountNgn: 10000,
  },
  {
    id: "creatives",
    name: "Creatives Grants",
    shortLabel: "Creatives Grants",
    description:
      "Media production, design studios, entertainment, photography, arts & creative enterprises.",
    settingsField: "creatives_grant_amount",
    defaultAmountNgn: 12000,
  },
];

export function normalizeGrantCategory(
  raw?: string | null
): GrantCategoryId {
  if (
    raw === "agro" ||
    raw === "tech" ||
    raw === "fashion" ||
    raw === "creatives"
  ) {
    return raw;
  }
  return "agro";
}

export function getGrantCategoryMeta(
  id?: string | null
): GrantCategoryOption {
  return (
    GRANT_CATEGORIES.find((c) => c.id === id) || GRANT_CATEGORIES[0]
  );
}

export function getGrantCategoryAmount(
  categoryId: GrantCategoryId | string | null | undefined,
  settings?: Partial<AdminSettings> | null
): number {
  const cat = getGrantCategoryMeta(categoryId);
  const configured = settings?.[cat.settingsField];
  if (typeof configured === "number" && Number.isFinite(configured) && configured >= 1) {
    return Math.round(configured);
  }
  if (
    typeof settings?.processing_amount_ngn === "number" &&
    settings.processing_amount_ngn >= 1
  ) {
    return Math.round(settings.processing_amount_ngn);
  }
  return cat.defaultAmountNgn;
}

export interface GrantAwardCalculation {
  baseAmount: number;
  minAward: number;
  maxAward: number;
  randomAward: number;
  formattedRange: string;
}

/**
 * Calculates the dynamic grant award allocation range and randomized award:
 * Range: 30% below to 20% above the admin configured grant amount (random, not fixed).
 */
export function calculateGrantAward(
  baseAmount: number,
  currency: CurrencyCode = "NGN"
): GrantAwardCalculation {
  const safeBase = Math.max(1, Math.round(baseAmount));
  const minAward = Math.round(safeBase * 0.7); // 30% below admin set amount
  const maxAward = Math.round(safeBase * 1.2); // 20% above admin set amount

  // Random factor between 0.70 and 1.20 (random, not fixed)
  const randomFactor = 0.7 + Math.random() * 0.5;
  let randomAward = Math.round(safeBase * randomFactor);

  if (safeBase >= 10000) {
    // Round to nearest 100 for clean currency denominations
    randomAward = Math.round(randomAward / 100) * 100;
  }
  if (randomAward < minAward) randomAward = minAward;
  if (randomAward > maxAward) randomAward = maxAward;

  return {
    baseAmount: safeBase,
    minAward,
    maxAward,
    randomAward,
    formattedRange: `${formatMoney(minAward, currency)} – ${formatMoney(maxAward, currency)}`,
  };
}

/**
 * Automatically assigns an official CAC Grant Allocation Number
 * Format: ALC-YYYY-XXXX (e.g. ALC-2026-7842)
 */
export function generateAutoAllocationNumber(
  year: number = new Date().getFullYear()
): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ALC-${year}-${rand}`;
}


