"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  CreditCard,
  FileCheck2,
  FileText,
  Globe,
  Hash,
  Landmark,
  LandPlot,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Wallet,
  X,
} from "lucide-react";
import {
  ActiveTemplateMode,
  AdminSettings,
  CurrencyCode,
  GrantCategoryId,
} from "@/types/allocation";
import {
  formatMoney,
  getCurrencySymbol,
  normalizeCurrency,
} from "@/lib/currency";
import {
  calculateGrantAward,
  COUNTRIES,
  generateAutoAllocationNumber,
  getCountryMeta,
  getGrantCategoryAmount,
  getGrantCategoryMeta,
  getLandZoneById,
  GRANT_CATEGORIES,
  LAND_PURPOSES,
  LAND_ZONES,
  NIGERIA_STATES,
  NIGERIAN_BANKS,
  TRUSTED_AGENCIES,
} from "@/lib/land-zones";

const ACRE_PRESETS = [1, 2, 5, 10, 25, 50];

const STAGES = [
  { id: 1, title: "Applicant Profile", subtitle: "Identity, Age & Country" },
  { id: 2, title: "Land Parcel & Zone", subtitle: "Estate Imagery & Acreage" },
  { id: 3, title: "Dossier Review", subtitle: "Confirm & Proceed to Stripe" },
];

/**
 * Reusable Trusted Agencies Scrolling Section (from CAC template design)
 * Used on both the CAC Grant Application template and the Land Allocation template.
 */
function TrustedAgenciesSection() {
  const repeatedAgencies = [
    ...TRUSTED_AGENCIES,
    ...TRUSTED_AGENCIES,
    ...TRUSTED_AGENCIES,
    ...TRUSTED_AGENCIES,
  ];

  return (
    <section className="py-10 sm:py-14 bg-gray-100 border-t border-gray-200/80 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2
          className="text-2xl md:text-3xl font-bold mb-6 md:mb-8"
          style={{ color: "#2C2C2C" }}
        >
          Trusted Agencies:
        </h2>
      </div>
      <div className="w-full overflow-hidden">
        <div className="animate-agencies-scroll gap-12 md:gap-16 lg:gap-20 items-center px-6">
          {repeatedAgencies.map((agency, index) => (
            <div
              key={`${agency.name}-${index}`}
              className="flex-shrink-0 flex items-center justify-center"
            >
              <div className="relative w-20 h-20 md:w-24 md:h-24 lg:w-28 lg:h-28 flex items-center justify-center transition-transform duration-300 hover:scale-110">
                <img
                  src={agency.logoUrl}
                  alt={agency.name}
                  title={agency.name}
                  className={`max-h-full max-w-full object-contain ${agency.scaleClass || ""
                    }`}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * TEMPLATE 2: CAC GRANT APPLICATION TEMPLATE
 * Styled directly after the Corporate Affairs Commission design in "template design"
 * Features an Alchemer-style progressive form where each completed response opens up the next question.
 * Submitting shows "Application Received" (no direct checkout until admin selects & generates user link).
 */
function CacGrantApplicationTemplate({
  currency,
  settings,
}: {
  currency: CurrencyCode;
  settings?: AdminSettings | null;
}) {
  const currencySymbol = getCurrencySymbol(currency).trim();

  // Automatically assigned official Allocation Number upon form initialization
  const [allocationNumber] = useState<string>(() =>
    generateAutoAllocationNumber()
  );

  // Dynamic grant award amount calculated randomly within 30% below to 20% above admin set amount
  const [allocatedAwardAmount, setAllocatedAwardAmount] = useState<number>(0);

  // Alchemer single-question card index (0..7)
  // Only ONE question card is rendered at a time; answering transitions the current question away and brings up the next one.
  // 0: Grant Allocation Category (Agro, Tech, Fashion, Creatives) - shows randomized award range
  // 1: Applicant Full Legal Name
  // 2: Bank Name
  // 3: Account Number
  // 4: Phone Number (SMS reachability for selection alert)
  // 5: State of Residence
  // 6: Monthly Income (with currency symbol)
  // 7: Verification Disclaimer & Submit (Allocation number is auto-assigned)
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [transitioning, setTransitioning] = useState<boolean>(false);

  const [grantCategory, setGrantCategory] = useState<GrantCategoryId | "">("");
  const [applicantFullName, setApplicantFullName] = useState("");
  const [bnName, setBnName] = useState("");
  const [bankSearch, setBankSearch] = useState("");
  const [bankDropdownOpen, setBankDropdownOpen] = useState(false);
  const bankDropdownRef = useRef<HTMLDivElement | null>(null);
  const [bnNumber, setBnNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [stateOfResidence, setStateOfResidence] = useState("");
  const [monthlyIncome, setMonthlyIncome] = useState("");
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        bankDropdownRef.current &&
        !bankDropdownRef.current.contains(event.target as Node)
      ) {
        setBankDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredBanks = NIGERIAN_BANKS.filter((bank) =>
    bank.toLowerCase().includes(bankSearch.trim().toLowerCase())
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<{
    id: string;
    grant_category: GrantCategoryId;
    full_name: string;
    bn_name: string;
    bn_number: string;
    allocation_number: string;
    potential_grant_amount: number;
    phone: string;
    state_of_residence: string;
    monthly_income: number;
  } | null>(null);

  function goToStep(targetStep: number) {
    setError(null);
    setTransitioning(true);
    setTimeout(() => {
      setCurrentStep(targetStep);
      setTransitioning(false);
    }, 180);
  }

  function handleNextQuestion() {
    setError(null);

    if (currentStep === 0) {
      if (!grantCategory) {
        setError("Please select your Grant Allocation category to continue.");
        return;
      }
      goToStep(1);
      return;
    }

    if (currentStep === 1) {
      if (!applicantFullName.trim() || applicantFullName.trim().length < 2) {
        setError("Please enter the applicant's full name.");
        return;
      }
      goToStep(2);
      return;
    }

    if (currentStep === 2) {
      if (!bnName.trim() || bnName.trim().length < 2) {
        setError("Please enter your Bank Name.");
        return;
      }
      goToStep(3);
      return;
    }

    if (currentStep === 3) {
      if (!bnNumber.trim() || bnNumber.trim().length < 2) {
        setError("Please enter your Account Number.");
        return;
      }
      goToStep(4);
      return;
    }

    if (currentStep === 4) {
      if (!phone.trim() || phone.replace(/\D/g, "").length < 7) {
        setError(
          "Please enter a valid phone number where you will be reached by SMS."
        );
        return;
      }
      goToStep(5);
      return;
    }

    if (currentStep === 5) {
      if (!stateOfResidence.trim() || stateOfResidence.trim().length < 2) {
        setError("Please enter or select your state of residence.");
        return;
      }
      goToStep(6);
      return;
    }

    if (currentStep === 6) {
      const parsedIncome = Number(monthlyIncome.replace(/,/g, ""));
      if (!Number.isFinite(parsedIncome) || parsedIncome <= 0) {
        setError("Please enter a valid monthly income amount.");
        return;
      }
      goToStep(7);
    }
  }

  async function handleGrantSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (currentStep < 7) {
      handleNextQuestion();
      return;
    }

    if (!grantCategory) {
      setError("Please select your Grant Allocation category.");
      return;
    }
    if (!applicantFullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!bnName.trim()) {
      setError("Please enter your Bank Name.");
      return;
    }
    if (!bnNumber.trim()) {
      setError("Please enter your Account Number.");
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, "").length < 7) {
      setError(
        "Please enter a valid phone number where you can be reached by SMS."
      );
      return;
    }
    if (!stateOfResidence.trim()) {
      setError("Please enter or select your state of residence.");
      return;
    }
    const parsedIncome = Number(monthlyIncome.replace(/,/g, ""));
    if (!Number.isFinite(parsedIncome) || parsedIncome <= 0) {
      setError("Please enter a valid monthly income amount.");
      return;
    }
    if (!disclaimerAccepted) {
      setError(
        "You must acknowledge the verification disclaimer before submitting."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_type: "grant_application",
          grant_category: grantCategory,
          full_name: applicantFullName.trim(),
          bn_name: bnName.trim(),
          bn_number: bnNumber.trim(),
          allocation_number: allocationNumber.trim(),
          potential_grant_amount: allocatedAwardAmount,
          phone: phone.trim(),
          state_of_residence: stateOfResidence.trim(),
          monthly_income: parsedIncome,
          currency,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit grant application");
      }

      setSubmittedRecord({
        id: data.allocation.id,
        grant_category: grantCategory,
        full_name: applicantFullName.trim(),
        bn_name: bnName.trim(),
        bn_number: bnNumber.trim(),
        allocation_number: allocationNumber.trim(),
        potential_grant_amount:
          Number(data.allocation.potential_grant_amount) ||
          allocatedAwardAmount,
        phone: phone.trim(),
        state_of_residence: stateOfResidence.trim(),
        monthly_income: parsedIncome,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const totalQuestions = 7;
  const progressPercent = Math.min(
    100,
    Math.round(((currentStep + 1) / (totalQuestions + 1)) * 100)
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-gray-900">
      {/* CAC Official Header from template design */}
      <header className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16 sm:h-20">
            <div className="flex items-center gap-3 flex-shrink-0">
              <Link
                href="/"
                className="flex items-center gap-3 hover:opacity-90 transition-opacity"
              >
                <img
                  src="/cac/logo.webp"
                  alt="Corporate Affairs Commission Logo"
                  className="object-contain w-28 h-14 sm:w-36 sm:h-16"
                />
              </Link>
            </div>

            <nav className="hidden lg:flex items-center space-x-6">
              <a
                href="#grant-application-form"
                className="px-3 py-2 text-sm font-semibold text-[#1B7339]"
              >
                Grant Application
              </a>
              <a
                href="#about-cac-grant"
                className="px-3 py-2 text-sm font-medium text-gray-700 hover:text-[#1B7339] transition-colors"
              >
                Verification Mandate
              </a>
              <a
                href="#why-register-cac"
                className="px-3 py-2 text-sm font-medium text-gray-700 hover:text-[#1B7339] transition-colors"
              >
                Eligibility
              </a>
              <a
                href="#cac-footer"
                className="px-3 py-2 text-sm font-medium text-gray-700 hover:text-[#1B7339] transition-colors"
              >
                Contact Support
              </a>
            </nav>

            <div className="flex items-center gap-3">
              <a
                href="#grant-application-form"
                className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#1B7339] bg-transparent px-4 py-2 text-xs sm:text-sm font-semibold text-[#1B7339] hover:bg-[#1B7339] hover:text-white transition-all"
              >
                Apply for Grant
              </a>
              <a
                href="https://www.pebec.gov.ng/reportgov-ng"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#E31837] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#C40000] transition-all"
              >
                reportgov.ng
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* CAC Official Green Hero Section from template design */}
      <section className="relative w-full overflow-hidden bg-[#1B7339] text-white py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-10">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(circle, rgba(34,197,94,0.45) 1px, transparent 1px)",
            backgroundSize: "30px 30px",
          }}
        />
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 text-left">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#E2FF8C] ring-1 ring-white/20 mb-4">
                <img
                  src="/cac/coat-of-arms.webp"
                  alt="Coat of Arms"
                  className="h-4 w-4 object-contain"
                />
                <span>
                  Corporate Affairs Commission &bull; Federal MSME &amp; BN
                  Grant Portal
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-tight mb-4">
                <span className="text-[#E2FF8C]">Official Nigerian </span>
                <span className="text-white">
                  Corporate Registry Enterprise &amp; Business Name Grant
                </span>
              </h1>
              <p className="text-sm sm:text-base lg:text-lg leading-relaxed text-white/90 mb-6 max-w-2xl">
                Submit your registered <strong>Bank Name</strong>,{" "}
                <strong>Account Number</strong>, and{" "}
                <strong>Allocation Number</strong> below for official grant
                verification. Selected applicants will be contacted directly via{" "}
                <strong>SMS</strong> with their personalized grant processing
                access link.
              </p>

              <div className="flex flex-wrap gap-3 sm:gap-4">
                <a
                  href="#grant-application-form"
                  className="inline-flex items-center justify-center gap-2 bg-[#00B25D] hover:bg-[#00994d] text-white px-6 py-3.5 rounded-lg font-semibold text-sm sm:text-base transition-all shadow-md hover:shadow-lg"
                >
                  <span>Start Grant Verification Form</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#about-cac-grant"
                  className="inline-flex items-center justify-center gap-2 bg-transparent border-2 border-white text-white hover:bg-white/10 px-5 py-3.5 rounded-lg font-semibold text-sm sm:text-base transition-all"
                >
                  <span>Verification Guidelines</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 flex items-center justify-center">
              <div className="relative w-full max-w-md">
                <img
                  src="/cac/topbanner.svg"
                  alt="Nigeria Map & CAC Registry"
                  className="w-full h-auto object-contain drop-shadow-2xl"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ALCHEMER-STYLE PROGRESSIVE GRANT APPLICATION SECTION */}
      <section
        id="grant-application-form"
        className="py-12 sm:py-16 bg-[#F5F8FA] border-b border-gray-200"
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {/* Mandatory Dishonest Claim Verification Disclaimer Banner */}
          <div className="mb-6 rounded-2xl border-2 border-amber-400/80 bg-amber-50 p-4 sm:p-5 shadow-2xs">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-amber-950">
                  Mandatory Verification &amp; Anti-Fraud Disclaimer
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-amber-900 leading-relaxed">
                  <strong>All entries are strictly verified</strong> against the
                  Corporate Affairs Commission (CAC) registry and partner
                  financial databases. Any dishonest claims, falsified BN
                  numbers, or inflated income declarations{" "}
                  <strong>will automatically be disqualified</strong>.
                </p>
              </div>
            </div>
          </div>

          {submittedRecord ? (
            /* APPLICATION RECEIVED CONFIRMATION CARD */
            <div className="rounded-3xl border-2 border-[#1B7339] bg-white p-7 sm:p-10 shadow-xl text-center space-y-6">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#F1FFF8] border-2 border-[#1B7339]/30 text-[#1B7339]">
                <CheckCircle2 className="h-11 w-11" />
              </div>

              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B7339]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                  {/* <Sparkles className="h-3.5 w-3.5" /> */}
                  Official CAC Grant Portal
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900">
                  Application Received
                </h2>
                <p className="max-w-xl mx-auto text-sm sm:text-base text-gray-600 leading-relaxed">
                  Thank you,{" "}
                  <strong className="text-gray-900">
                    {submittedRecord.full_name}
                  </strong>{" "}
                  (<strong>{submittedRecord.bn_name}</strong>). Your grant
                  application dossier has been logged for verification. If you
                  are selected for this grant, you will be reached via{" "}
                  <strong>SMS</strong> on{" "}
                  <strong className="text-[#1B7339]">
                    {submittedRecord.phone}
                  </strong>{" "}
                  {/* with your unique payment access link. */}
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 text-left max-w-lg mx-auto space-y-2.5 text-xs sm:text-sm">
                <div className="font-bold uppercase tracking-wider text-xs text-gray-500 border-b border-gray-200 pb-2">
                  Submitted Verification Dossier
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Grant Allocation:</span>
                  <span className="font-bold text-[#1B7339]">
                    {getGrantCategoryMeta(submittedRecord.grant_category).name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Potential Award Allocation:</span>
                  <span className="font-extrabold text-[#1B7339]">
                    {formatMoney(
                      submittedRecord.potential_grant_amount,
                      currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Applicant Full Name:</span>
                  <span className="font-bold text-gray-900">
                    {submittedRecord.full_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Bank Name:</span>
                  <span className="font-bold text-gray-900">
                    {submittedRecord.bn_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Account Number:</span>
                  <span className="font-mono font-bold text-[#1B7339]">
                    {submittedRecord.bn_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Assigned Allocation No.:</span>
                  <span className="font-mono font-bold text-gray-900">
                    {submittedRecord.allocation_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">SMS Phone Number:</span>
                  <span className="font-semibold text-gray-900">
                    {submittedRecord.phone}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">State of Residence:</span>
                  <span className="font-semibold text-gray-900">
                    {submittedRecord.state_of_residence}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Monthly Income:</span>
                  <span className="font-bold text-gray-900">
                    {formatMoney(submittedRecord.monthly_income, currency)} (
                    {currency})
                  </span>
                </div>
                <div className="flex justify-between border-t border-gray-200 pt-2">
                  <span className="text-gray-500">Verification Status:</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    Under Review &bull;
                    {/* Awaiting SMS Selection Link */}
                  </span>
                </div>
              </div>

              <p className="text-xs text-gray-500 max-w-md mx-auto font-bold">
                No payment is collected until your application is verified and
                selected. Keep your phone active to receive your personal selection
                link via an SMS from your bank.
              </p>
            </div>
          ) : (
            /* ALCHEMER-STYLE PROGRESSIVE DISCLOSURE FORM */
            <div className="rounded-3xl border border-gray-200 bg-white shadow-lg overflow-hidden">
              {/* Top Alchemer Survey Progress Header */}
              <div className="bg-[#06220F] text-white px-6 py-5 sm:px-8">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white p-1.5">
                      <img
                        src="/cac/coat-of-arms.webp"
                        alt="Coat of Arms"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-[#E2FF8C]">
                        CAC Grant Verification Questionnaire
                      </span>
                      <h2 className="text-lg sm:text-xl font-bold text-white">
                        Interactive Application Form
                      </h2>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-300">Completion</div>
                    <div className="text-base font-extrabold text-[#E2FF8C]">
                      {progressPercent}%
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4 h-2 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#22C55E] transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(8, progressPercent)}%` }}
                  />
                </div>
              </div>

              <form
                onSubmit={handleGrantSubmit}
                className="p-6 sm:p-10 min-h-[340px] flex flex-col justify-between"
              >
                {error && (
                  <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div
                  className={`transition-all duration-200 ease-out ${transitioning
                    ? "opacity-0 translate-x-4 pointer-events-none"
                    : "opacity-100 translate-x-0"
                    }`}
                >
                  {/* STEP 0: GRANT ALLOCATION CATEGORY (Agro, Tech, Fashion, Creatives) */}
                  {currentStep === 0 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            1
                          </span>
                          Question 1 of 7
                        </span>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-mono font-semibold text-slate-700">
                          Auto-Assigned: {allocationNumber}
                        </span>
                      </div>

                      <div>
                        <label className="block text-xl sm:text-2xl font-bold text-gray-900">
                          Select Grant Allocation Category{" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Choose your business category. Your possible grant award allocation is based on official federal grant funding.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                        {GRANT_CATEGORIES.map((cat) => {
                          const isSelected = grantCategory === cat.id;
                          const baseAmount = getGrantCategoryAmount(
                            cat.id,
                            settings
                          );
                          const awardCalc = calculateGrantAward(
                            baseAmount,
                            currency
                          );

                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                const award = calculateGrantAward(
                                  baseAmount,
                                  currency
                                );
                                setAllocatedAwardAmount(award.randomAward);
                                setGrantCategory(cat.id);
                                goToStep(1);
                              }}
                              className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition cursor-pointer ${isSelected
                                ? "border-[#1B7339] bg-[#F1FFF8] ring-2 ring-[#1B7339]/20"
                                : "border-gray-200 bg-white hover:border-[#1B7339]/50 hover:bg-[#F1FFF8]/30"
                                }`}
                            >
                              <div className="flex w-full items-center justify-between">
                                <span className="text-base font-bold text-gray-900">
                                  {cat.name}
                                </span>
                                <span
                                  className={`flex h-6 w-6 items-center justify-center rounded-full ${isSelected
                                    ? "bg-[#1B7339] text-white"
                                    : "bg-gray-100 text-gray-400"
                                    }`}
                                >
                                  <ChevronRight className="h-4 w-4" />
                                </span>
                              </div>
                              <span className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                                {cat.description}
                              </span>

                              {/* Dynamic Award Allocation Display */}
                              <div className="mt-3 w-full rounded-xl border border-[#1B7339]/20 bg-emerald-50/70 p-2.5">
                                <div className="text-[11px] font-semibold text-[#1B7339] flex items-center justify-between">
                                  <span>Possible Award Allocation:</span>
                                  {/* <span className="rounded bg-[#1B7339]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#1B7339]">
                                    -30% to +20% Band
                                  </span> */}
                                </div>
                                <div className="text-sm font-extrabold text-[#1B7339] mt-0.5">
                                  {awardCalc.formattedRange}
                                </div>
                                {/* <div className="text-[10px] text-gray-500 mt-0.5">
                                  Based on {formatMoney(baseAmount, currency)} baseline grant funding
                                </div> */}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* STEP 1: APPLICANT FULL NAME */}
                  {currentStep === 1 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            2
                          </span>
                          Question 2 of 7
                        </span>
                        {/* <span className="rounded-full bg-[#F1FFF8] px-3 py-1 text-xs font-bold text-[#1B7339]">
                          {getGrantCategoryMeta(grantCategory).name} • Award:{" "}
                          {formatMoney(allocatedAwardAmount, currency)}
                        </span> */}
                      </div>

                      <div>
                        <label
                          htmlFor="applicantFullName"
                          className="block text-xl sm:text-2xl font-bold text-gray-900"
                        >
                          Enter Your Full Legal Name{" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Provide the full name of the business proprietor /
                          grant applicant.
                        </p>
                      </div>

                      <div className="relative pt-2">
                        <div className="pointer-events-none absolute inset-y-0 left-0 top-2 flex items-center pl-4 text-gray-400">
                          <User className="h-5 w-5" />
                        </div>
                        <input
                          id="applicantFullName"
                          type="text"
                          autoFocus
                          required
                          placeholder="e.g. Adewale Ogunleye"
                          value={applicantFullName}
                          onChange={(e) => setApplicantFullName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleNextQuestion();
                            }
                          }}
                          className="block w-full rounded-2xl border-2 border-gray-300 bg-white py-4 pl-12 pr-4 text-base font-medium text-gray-900 placeholder:text-gray-400 focus:border-[#1B7339] focus:outline-hidden focus:ring-4 focus:ring-[#1B7339]/15"
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Bank NAME (Searchable Dropdown of Nigerian Banks excluding OPay & PalmPay) */}
                  {currentStep === 2 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            3
                          </span>
                          Question 3 of 7
                        </span>
                        <span className="text-xs font-semibold text-gray-500">
                          Applicant: {applicantFullName}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="bnNameSearch"
                          className="block text-xl sm:text-2xl font-bold text-gray-900"
                        >
                          Select Your Bank Name{" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Search and select your Nigerian bank for grant
                          verification and disbursement.
                        </p>
                      </div>

                      <div className="relative pt-2" ref={bankDropdownRef}>
                        <button
                          type="button"
                          onClick={() => setBankDropdownOpen((prev) => !prev)}
                          className={`flex w-full items-center justify-between rounded-2xl border-2 bg-white py-4 pl-4 pr-4 text-left text-base font-medium transition cursor-pointer ${
                            bankDropdownOpen || bnName
                              ? "border-[#1B7339] ring-4 ring-[#1B7339]/15"
                              : "border-gray-300 hover:border-gray-400"
                          }`}
                        >
                          <span className="flex items-center gap-3 truncate">
                            <Building2 className="h-5 w-5 shrink-0 text-[#1B7339]" />
                            {bnName ? (
                              <span className="font-bold text-gray-900">
                                {bnName}
                              </span>
                            ) : (
                              <span className="text-gray-400">
                                Select or search your bank...
                              </span>
                            )}
                          </span>
                          <ChevronDown
                            className={`h-5 w-5 shrink-0 text-gray-500 transition-transform duration-200 ${
                              bankDropdownOpen ? "rotate-180 text-[#1B7339]" : ""
                            }`}
                          />
                        </button>

                        {bankDropdownOpen && (
                          <div className="mt-2 rounded-2xl border-2 border-[#1B7339]/30 bg-white shadow-xl overflow-hidden z-30">
                            <div className="relative border-b border-gray-200 bg-gray-50/80 p-3">
                              <Search className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                              <input
                                id="bnNameSearch"
                                type="text"
                                autoFocus
                                placeholder="Type to search Nigerian banks (e.g. GTBank, Access, UBA, Zenith)..."
                                value={bankSearch}
                                onChange={(e) => setBankSearch(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (filteredBanks.length > 0) {
                                      setBnName(filteredBanks[0]);
                                      setBankDropdownOpen(false);
                                      setError(null);
                                    }
                                  }
                                }}
                                className="block w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-9 pr-9 text-sm font-medium text-gray-900 placeholder:text-gray-400 focus:border-[#1B7339] focus:outline-hidden"
                              />
                              {bankSearch && (
                                <button
                                  type="button"
                                  onClick={() => setBankSearch("")}
                                  className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              )}
                            </div>

                            <div className="max-h-60 overflow-y-auto divide-y divide-gray-100">
                              {filteredBanks.length === 0 ? (
                                <div className="px-4 py-6 text-center text-sm text-gray-500">
                                  No matching Nigerian bank found for &ldquo;
                                  {bankSearch}&rdquo;.
                                </div>
                              ) : (
                                filteredBanks.map((bank) => {
                                  const isSelected = bnName === bank;
                                  return (
                                    <button
                                      key={bank}
                                      type="button"
                                      onClick={() => {
                                        setBnName(bank);
                                        setBankDropdownOpen(false);
                                        setError(null);
                                      }}
                                      className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold transition cursor-pointer ${
                                        isSelected
                                          ? "bg-[#F1FFF8] text-[#1B7339]"
                                          : "text-gray-800 hover:bg-gray-50"
                                      }`}
                                    >
                                      <span className="flex items-center gap-2.5">
                                        <Landmark
                                          className={`h-4 w-4 ${
                                            isSelected
                                              ? "text-[#1B7339]"
                                              : "text-gray-400"
                                          }`}
                                        />
                                        <span>{bank}</span>
                                      </span>
                                      {isSelected && (
                                        <Check className="h-4 w-4 text-[#1B7339]" />
                                      )}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* STEP 3: Account Number */}
                  {currentStep === 3 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            4
                          </span>
                          Question 4 of 7
                        </span>
                        <span className="text-xs font-semibold text-gray-500">
                          Bank Name: {bnName}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="bnNumber"
                          className="block text-xl sm:text-2xl font-bold text-gray-900"
                        >
                          Enter Account Number{" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Enter your official Account Number for verification.
                        </p>
                      </div>

                      <div className="relative pt-2">
                        <div className="pointer-events-none absolute inset-y-0 left-0 top-2 flex items-center pl-4 text-gray-400">
                          <Hash className="h-5 w-5" />
                        </div>
                        <input
                          id="bnNumber"
                          type="text"
                          autoFocus
                          required
                          placeholder="e.g. Bank 3849201"
                          value={bnNumber}
                          onChange={(e) => setBnNumber(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleNextQuestion();
                            }
                          }}
                          className="block w-full rounded-2xl border-2 border-gray-300 bg-white py-4 pl-12 pr-4 text-base font-medium text-gray-900 placeholder:text-gray-400 focus:border-[#1B7339] focus:outline-hidden focus:ring-4 focus:ring-[#1B7339]/15"
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 4: PHONE NUMBER FOR SMS NOTIFICATION */}
                  {currentStep === 4 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            5
                          </span>
                          Question 5 of 7
                        </span>
                        <span className="text-xs font-mono text-gray-500">
                          Alloc: {allocationNumber}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="grantPhone"
                          className="block text-xl sm:text-2xl font-bold text-gray-900"
                        >
                          Enter Phone Number (For SMS Selection Alert){" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Enter the active mobile number where you will be
                          reached by <strong>SMS</strong> if you are selected
                          for this {formatMoney(allocatedAwardAmount, currency)} grant.
                        </p>
                      </div>

                      <div className="relative pt-2">
                        <div className="pointer-events-none absolute inset-y-0 left-0 top-2 flex items-center pl-4 text-gray-400">
                          <Phone className="h-5 w-5" />
                        </div>
                        <input
                          id="grantPhone"
                          type="tel"
                          autoFocus
                          required
                          placeholder="e.g. +234 803 000 0000"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleNextQuestion();
                            }
                          }}
                          className="block w-full rounded-2xl border-2 border-gray-300 bg-white py-4 pl-12 pr-4 text-base font-medium text-gray-900 placeholder:text-gray-400 focus:border-[#1B7339] focus:outline-hidden focus:ring-4 focus:ring-[#1B7339]/15"
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 5: STATE OF RESIDENCE */}
                  {currentStep === 5 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            6
                          </span>
                          Question 6 of 7
                        </span>
                        <span className="text-xs text-gray-500">
                          SMS: {phone}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="stateOfResidence"
                          className="block text-xl sm:text-2xl font-bold text-gray-900"
                        >
                          Enter State of Residence{" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Select or type your current state of residence /
                          business operations.
                        </p>
                      </div>

                      <div className="relative pt-2">
                        <div className="pointer-events-none absolute inset-y-0 left-0 top-2 flex items-center pl-4 text-gray-400">
                          <MapPin className="h-5 w-5" />
                        </div>
                        <input
                          id="stateOfResidence"
                          list="nigeria-states-list"
                          type="text"
                          autoFocus
                          required
                          placeholder="Select or type State of Residence (e.g. Lagos, FCT - Abuja)"
                          value={stateOfResidence}
                          onChange={(e) => setStateOfResidence(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleNextQuestion();
                            }
                          }}
                          className="block w-full rounded-2xl border-2 border-gray-300 bg-white py-4 pl-12 pr-4 text-base font-medium text-gray-900 placeholder:text-gray-400 focus:border-[#1B7339] focus:outline-hidden focus:ring-4 focus:ring-[#1B7339]/15"
                        />
                        <datalist id="nigeria-states-list">
                          {NIGERIA_STATES.map((st) => (
                            <option key={st} value={st} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  )}

                  {/* STEP 6: MONTHLY INCOME WITH ACTIVE CURRENCY SYMBOL */}
                  {currentStep === 6 && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1B7339] text-white text-xs">
                            7
                          </span>
                          Question 7 of 7
                        </span>
                        <span className="text-xs text-gray-500">
                          State: {stateOfResidence}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="monthlyIncome"
                          className="block text-xl sm:text-2xl font-bold text-gray-900"
                        >
                          Enter Monthly Income ({currencySymbol}){" "}
                          <span className="text-red-600">*</span>
                        </label>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          State your verifiable average monthly turnover /
                          income in{" "}
                          <strong>
                            {currency} ({currencySymbol})
                          </strong>
                          .
                        </p>
                      </div>

                      <div className="relative pt-2">
                        <div className="pointer-events-none absolute inset-y-0 left-0 top-2 flex items-center pl-4 text-base font-extrabold text-[#1B7339]">
                          {currencySymbol}
                        </div>
                        <input
                          id="monthlyIncome"
                          type="number"
                          min={1}
                          step="any"
                          autoFocus
                          required
                          placeholder="e.g. 250000"
                          value={monthlyIncome}
                          onChange={(e) => setMonthlyIncome(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleNextQuestion();
                            }
                          }}
                          className="block w-full rounded-2xl border-2 border-gray-300 bg-white py-4 pl-12 pr-24 text-base font-bold text-gray-900 placeholder:text-gray-400 focus:border-[#1B7339] focus:outline-hidden focus:ring-4 focus:ring-[#1B7339]/15"
                        />
                        <div className="pointer-events-none absolute inset-y-0 right-0 top-2 flex items-center pr-4 text-xs font-bold text-gray-400">
                          {currency} / MONTH
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 7: FINAL REVIEW & VERIFICATION DISCLAIMER ACKNOWLEDGEMENT */}
                  {currentStep === 7 && (
                    <div className="space-y-5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B7339]">
                          <CheckCircle2 className="h-4 w-4" />
                          Final Step &bull; Verification &amp; Submission
                        </span>
                        <span className="rounded-full bg-[#F1FFF8] px-3 py-1 text-xs font-bold text-[#1B7339]">
                          {getGrantCategoryMeta(grantCategory).name} •{" "}
                          {formatMoney(allocatedAwardAmount, currency)}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl sm:text-2xl font-bold text-gray-900">
                          Review Your Answers &amp; Confirm Disclaimer
                        </h3>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Click any item below if you need to edit an answer
                          before submitting.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-xs">
                        <button
                          type="button"
                          onClick={() => goToStep(0)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">Grant Category:</span>
                          <span className="font-bold text-[#1B7339]">
                            {getGrantCategoryMeta(grantCategory).name}
                          </span>
                        </button>
                        <div className="flex justify-between rounded-lg bg-emerald-50 p-2.5 border border-[#1B7339]/30 text-left">
                          <span className="text-gray-600 font-medium">
                            Potential Grant Award:
                          </span>
                          <span className="font-extrabold text-[#1B7339]">
                            {formatMoney(allocatedAwardAmount, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 text-left">
                          <span className="text-gray-500">
                            Assigned Allocation No.:
                          </span>
                          <span className="font-mono font-bold text-gray-900">
                            {allocationNumber}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(1)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">Full Name:</span>
                          <span className="font-bold text-gray-900">
                            {applicantFullName}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">Bank Name:</span>
                          <span className="font-bold text-gray-900">
                            {bnName}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goToStep(3)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">Account Number:</span>
                          <span className="font-mono font-bold text-[#1B7339]">
                            {bnNumber}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goToStep(4)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">SMS Phone:</span>
                          <span className="font-semibold text-gray-900">
                            {phone}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goToStep(5)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">State:</span>
                          <span className="font-semibold text-gray-900">
                            {stateOfResidence}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goToStep(6)}
                          className="flex justify-between rounded-lg bg-white p-2.5 border border-gray-200/80 hover:border-[#1B7339] text-left cursor-pointer"
                        >
                          <span className="text-gray-500">Monthly Income:</span>
                          <span className="font-bold text-gray-900">
                            {currencySymbol}
                            {Number(monthlyIncome || 0).toLocaleString()}
                          </span>
                        </button>
                      </div>

                      <label className="flex items-start gap-3 rounded-xl border-2 border-[#1B7339]/40 bg-[#F1FFF8] p-4 text-xs sm:text-sm text-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={disclaimerAccepted}
                          onChange={(e) =>
                            setDisclaimerAccepted(e.target.checked)
                          }
                          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#1B7339] focus:ring-[#1B7339]"
                        />
                        <span>
                          I, <strong>{applicantFullName}</strong>, hereby
                          declare that my application for{" "}
                          <strong>
                            {getGrantCategoryMeta(grantCategory).name}
                          </strong>{" "}
                          with Potential Award Allocation of{" "}
                          <strong className="text-[#1B7339]">
                            {formatMoney(allocatedAwardAmount, currency)}
                          </strong>{" "}
                          under <strong>Bank Name</strong> ({bnName}),{" "}
                          <strong>Account Number</strong> ({bnNumber}),{" "}
                          <strong>Assigned Allocation Number</strong> (
                          {allocationNumber}), and <strong>Monthly Income</strong> (
                          {currencySymbol}
                          {Number(monthlyIncome || 0).toLocaleString()}) is true
                          and accurate. I understand that{" "}
                          <strong>
                            all entries are verified and any dishonest claims
                            will automatically be disqualified
                          </strong>
                          .
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Alchemer Bottom Navigation Footer (Previous / Next Question / Submit) */}
                <div className="mt-8 pt-5 border-t border-gray-100 flex items-center justify-between gap-3">
                  {currentStep > 0 ? (
                    <button
                      type="button"
                      onClick={() => goToStep(currentStep - 1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-3 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  {currentStep < 7 ? (
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B7339] px-6 py-3.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#14592c] transition cursor-pointer"
                    >
                      <span>Next Question</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B7339] px-7 py-3.5 text-sm sm:text-base font-bold text-white shadow-md hover:bg-[#14592c] disabled:opacity-60 transition cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span>Submitting Application...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-5 w-5" />
                          <span>Submit Grant Application</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      </section>

      {/* CAC Mission, Vision & Mandate Cards Section from template design */}
      <section id="about-cac-grant" className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto text-left md:text-center mb-12">
            <h2
              className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4"
              style={{ color: "#1B7339" }}
            >
              Empowering Nigeria&apos;s Businesses with Trusted Registration
              &amp; Corporate Compliance.
            </h2>
            <p className="text-sm sm:text-base md:text-lg text-gray-700 leading-relaxed">
              The CAC was established under the Companies and Allied Matters Act
              (CAMA), 1990 and re-enacted in the year 2020 to serve as
              Nigeria&apos;s corporate registry, handling incorporation,
              regulation, and supervision of companies, business names, and
              incorporated trustees.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3 md:items-end">
            {/* Vision Card */}
            <div className="bg-[#FF8901] relative rounded-[28px] p-8 text-white min-h-[260px] flex flex-col justify-between shadow-sm">
              <div className="w-14 h-14 rounded-full bg-white/15 border border-white/40 flex items-center justify-center mb-6">
                <img
                  src="/cac/lightbulb-icon.svg"
                  alt="Vision"
                  className="w-7 h-7"
                />
              </div>
              <div className="space-y-3">
                <h3 className="text-2xl font-bold text-white">Vision</h3>
                <p className="text-sm sm:text-base leading-relaxed text-white/95">
                  To be a world-class company&apos;s registry providing
                  excellent registration, verification, and regulatory services.
                </p>
              </div>
            </div>

            {/* Mission Card */}
            <div className="bg-[#00942A] relative rounded-[28px] p-8 text-white min-h-[340px] flex flex-col justify-between shadow-sm">
              <div className="w-14 h-14 rounded-full bg-white/15 border border-white/40 flex items-center justify-center mb-6">
                <ShieldCheck className="w-7 h-7 text-white" />
              </div>
              <div className="space-y-3">
                <h3 className="text-2xl font-bold text-white">Mission</h3>
                <p className="text-sm sm:text-base leading-relaxed text-white/95">
                  We are committed to providing registration, business grant
                  verification, and regulatory services that meet the
                  expectations of stakeholders for the benefit of the economy.
                </p>
              </div>
            </div>

            {/* Mandate Card */}
            <div className="bg-[#06220F] overflow-hidden relative rounded-[28px] p-8 text-white min-h-[420px] flex flex-col justify-between shadow-sm">
              <div className="relative z-10">
                <div className="w-14 h-14 rounded-full bg-white/15 border border-white/40 flex items-center justify-center mb-6">
                  <img
                    src="/cac/users-icon.svg"
                    alt="Mandate"
                    className="w-7 h-7"
                  />
                </div>
                <h3 className="text-xl lg:text-2xl font-bold text-white mb-4">
                  Courtesy, Integrity, Dedication, Efficiency
                </h3>
                <ul className="space-y-2.5 text-sm text-white/90">
                  <li className="flex items-start gap-2">
                    <span>&bull;</span>
                    <span>
                      Verify registered Business Names (BN) &amp; allocation
                      records
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span>&bull;</span>
                    <span>
                      Maintain a public registry of all registered entities
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span>&bull;</span>
                    <span>
                      Oversee compliance, annual returns, and grant eligibility
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span>&bull;</span>
                    <span>
                      Notify verified grant beneficiaries directly via SMS
                    </span>
                  </li>
                </ul>
              </div>
              <img
                src="/cac/mandate-functions-bg.webp"
                alt=""
                className="absolute bottom-0 left-0 w-full h-32 object-cover opacity-25 pointer-events-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Why Register with CAC Section from template design */}
      <section id="why-register-cac" className="py-10 sm:py-14 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center gap-10 lg:gap-16">
          <div className="w-full lg:w-1/2">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#1B7339] mb-4">
              Why Register &amp; Verify with CAC
            </h2>
            <p className="text-sm sm:text-base text-gray-700 leading-relaxed mb-6">
              Registering your business with the CAC gives you full legal
              recognition under Nigerian law, enables you to open corporate bank
              accounts, sign official contracts, and access government grants or
              financial services. It also builds public trust by making your
              Bank Name and Account Number verifiable to partners, agencies, and
              investors.
            </p>
            <a
              href="#grant-application-form"
              className="inline-flex items-center justify-center rounded-lg bg-[#272727] text-white hover:bg-[#1d1d1d] px-7 py-3.5 text-sm sm:text-base font-semibold transition-all shadow-sm"
            >
              Submit BankGrant Verification
            </a>
          </div>

          <div className="w-full lg:w-1/2 flex justify-center">
            <div className="relative max-w-md w-full">
              <img
                src="/cac/why-register.webp"
                alt="Why Register with CAC"
                className="w-full h-auto rounded-2xl object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Trusted Agencies Marquee Section */}
      <TrustedAgenciesSection />

      {/* CAC Official Dark Green Footer from template design */}
      <footer id="cac-footer" className="bg-[#06220F] text-white pt-12 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center mb-10 pb-8 border-b border-white/10 gap-6">
            <img
              src="/cac/logo.svg"
              alt="Corporate Affairs Commission Logo"
              className="h-16 w-auto object-contain"
            />
            <div className="flex flex-wrap gap-3">
              <a
                href="#grant-application-form"
                className="px-5 py-2 border-2 border-[#1B7339] text-white rounded hover:bg-[#1B7339] transition-colors text-sm font-medium"
              >
                Grant Portal
              </a>
              <a
                href="https://www.pebec.gov.ng/reportgov-ng"
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2 bg-[#E31837] text-white rounded hover:bg-[#C40000] transition-colors text-sm font-medium"
              >
                reportgov.ng
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-10 text-sm">
            <div className="sm:col-span-2 space-y-3">
              <p className="text-white/90 flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-[#22C55E] shrink-0 mt-1" />
                <span>
                  Plot 420, Tigris Crescent, Off Aguiyi Ironsi Street, Maitama,
                  Abuja. Nigeria.
                </span>
              </p>
              <p className="text-white/90 flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-[#22C55E] shrink-0" />
                <span>+234-708-062-9000</span>
              </p>
              <p className="text-white/90 flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#22C55E] shrink-0" />
                <span>helpdesk@cac.gov.ng &bull; cservice@cac.gov.ng</span>
              </p>
            </div>

            <div>
              <h3 className="text-[#22C55E] font-semibold mb-3">Services</h3>
              <ul className="space-y-2 text-white/80 text-xs sm:text-sm">
                <li>Business Name (BN) Grant Verification</li>
                <li>Company Registration</li>
                <li>Incorporated Trustees</li>
                <li>Allocation Dossier Clearance</li>
              </ul>
            </div>

            <div>
              <h3 className="text-[#22C55E] font-semibold mb-3">
                Verification Notice
              </h3>
              <p className="text-xs text-white/75 leading-relaxed">
                All grant applications are verified against official CAC BN
                records. Selected applicants receive an SMS notification
                containing their unique form fee payment link.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-[#1B7339] py-4 text-center text-xs sm:text-sm text-white">
          &copy; {new Date().getFullYear()} Powered by CAC Corporate Affairs
          Commission Nigeria
        </div>
      </footer>
    </div>
  );
}

/**
 * TEMPLATE 1: ORIGINAL 3-STAGE LAND ALLOCATION WIZARD (kept intact + Trusted Agencies section added)
 */
export default function DynamicPreCheckoutLandingPage() {
  const router = useRouter();
  const [templateReady, setTemplateReady] = useState(false);
  const [activeTemplate, setActiveTemplate] =
    useState<ActiveTemplateMode>("grant_application");

  const [stage, setStage] = useState<1 | 2 | 3>(1);

  // Stage 1: Applicant Profile
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState<string>("30");
  const [country, setCountry] = useState<string>("Nigeria");
  const [occupation, setOccupation] = useState<string>(
    "Private Investor / Landowner"
  );

  // Stage 2: Land Zone & Acreage
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    LAND_ZONES[0].id
  );
  const [landPurpose, setLandPurpose] = useState<string>(LAND_PURPOSES[0]);
  const [acres, setAcres] = useState<string>("2");

  // Active Admin Currency & Fees
  const [adminSettings, setAdminSettings] = useState<AdminSettings | null>(
    null
  );
  const [currency, setCurrency] = useState<CurrencyCode>("NGN");
  const [verificationFee, setVerificationFee] = useState<number>(1600);
  const [processingFee, setProcessingFee] = useState<number>(5000);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data?.settings) {
          setAdminSettings(data.settings);
          if (
            data.settings.active_template === "land_allocation" ||
            data.settings.active_template === "grant_application"
          ) {
            setActiveTemplate(data.settings.active_template);
          }
          setCurrency(normalizeCurrency(data.settings.currency));
          if (data.settings.verification_amount_ngn) {
            setVerificationFee(data.settings.verification_amount_ngn);
          }
          if (data.settings.processing_amount_ngn) {
            setProcessingFee(data.settings.processing_amount_ngn);
          }
        }
      })
      .catch(() => { })
      .finally(() => setTemplateReady(true));
  }, []);

  if (!templateReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-[#1B7339]" />
      </div>
    );
  }

  if (activeTemplate === "grant_application") {
    return (
      <CacGrantApplicationTemplate
        currency={currency}
        settings={adminSettings}
      />
    );
  }

  const selectedZone = getLandZoneById(selectedZoneId);
  const selectedCountryMeta = getCountryMeta(country);
  const parsedAcres = Math.max(0.5, Number(acres) || 0);
  const totalPlots = Math.round(parsedAcres * 6);
  const totalSqm = Math.round(parsedAcres * 4046.86);

  function handleNextStage(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (stage === 1) {
      if (!fullName.trim()) {
        setError("Please enter your full legal name.");
        return;
      }
      if (!email.trim() || !email.includes("@")) {
        setError("Please enter a valid email address.");
        return;
      }
      const numAge = Number(age);
      if (!Number.isFinite(numAge) || numAge < 18 || numAge > 120) {
        setError("Applicant must be at least 18 years old.");
        return;
      }
      setStage(2);
      return;
    }

    if (stage === 2) {
      const numAcres = Number(acres);
      if (!Number.isFinite(numAcres) || numAcres <= 0 || numAcres > 10000) {
        setError("Please enter a valid acreage between 0.5 and 10,000 acres.");
        return;
      }
      setStage(3);
    }
  }

  async function handleFinalSubmit() {
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_type: "land_allocation",
          full_name: fullName,
          email,
          phone,
          age: Number(age),
          country,
          occupation,
          acres: Number(acres),
          land_zone: selectedZoneId,
          land_purpose: landPurpose,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit application");
      }

      router.push(`/alloc/${data.allocation.id}`);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please retry."
      );
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Emerald Acres Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm group-hover:bg-emerald-700 transition">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                Emerald Acres
              </span>
              <span className="block text-xs text-slate-500">
                Land Allocation Registry
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Allocation Portal</span>
            </Link>
          </nav>
        </div>
      </header>

      <div className="pb-16 flex-1">
        {/* Scenic Land Hero Banner */}
        <div className="relative overflow-hidden bg-slate-900 text-white">
          <img
            src={selectedZone.imageUrl}
            alt={selectedZone.name}
            className="absolute inset-0 h-full w-full object-cover opacity-35 transition-all duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-emerald-950/60" />

          <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-12">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30 backdrop-blur-xs">
                {/* <Sparkles className="h-3.5 w-3.5" /> */}
                Official Land Allocation Registry
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                <Globe className="h-3.5 w-3.5 text-emerald-400" />
                Checkout Currency: {currency}
              </span>
            </div>

            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Acquire Surveyed Land &amp; Estate Acreage
            </h1>
            {/* <p className="mt-2.5 max-w-2xl text-sm sm:text-base text-slate-200 leading-relaxed">
              Complete your 3-stage land allocation dossier below. Your card is
              validated on checkout via Stripe <code>SetupIntent</code> with a{" "}
              <strong>{formatMoney(verificationFee, currency)}</strong>{" "}
              validation charge and prepared for the{" "}
              <strong>
                {formatMoney(processingFee, currency)} ({currency})
              </strong>{" "}
              allocation processing charge.
            </p> */}
          </div>
        </div>

        {/* Multi-Stage Stepper Bar */}
        <div className="border-b border-slate-200 bg-white shadow-2xs">
          <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {STAGES.map((s) => {
                const isCurrent = stage === s.id;
                const isCompleted = stage > s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (s.id < stage) setStage(s.id as 1 | 2 | 3);
                    }}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${isCurrent
                      ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/15"
                      : isCompleted
                        ? "border-emerald-200 bg-white hover:bg-emerald-50/30 cursor-pointer"
                        : "border-slate-200 bg-slate-50/60 opacity-75"
                      }`}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isCompleted
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-600"
                        }`}
                    >
                      {isCompleted ? <Check className="h-4 w-4" /> : s.id}
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-900">
                        Stage {s.id}: {s.title}
                      </div>
                      <div className="text-xs text-slate-500">{s.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left 7 Columns: Active Wizard Stage */}
            <div className="lg:col-span-7">
              {error && (
                <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* STAGE 1: APPLICANT PROFILE & COUNTRY */}
              {stage === 1 && (
                <form
                  onSubmit={handleNextStage}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-6"
                >
                  <div className="border-b border-slate-100 pb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Stage 1 of 3
                    </span>
                    <h2 className="mt-1 text-2xl font-bold text-slate-900">
                      Applicant Profile &amp; Country Details
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Provide the legal identity, age, and country of residence
                      for the land allocation deed.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="fullName"
                      className="block text-sm font-semibold text-slate-800"
                    >
                      Applicant Full Legal Name
                    </label>
                    <div className="relative mt-1.5">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                        <User className="h-4 w-4" />
                      </div>
                      <input
                        id="fullName"
                        type="text"
                        required
                        placeholder="e.g. Adewale Ogunleye"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="email"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Email Address
                      </label>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <Mail className="h-4 w-4" />
                        </div>
                        <input
                          id="email"
                          type="email"
                          required
                          placeholder="applicant@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="phone"
                          className="block text-sm font-semibold text-slate-800"
                        >
                          Phone / WhatsApp Number
                        </label>
                        <span className="text-[11px] font-semibold text-emerald-700">
                          {selectedCountryMeta.name} (
                          {selectedCountryMeta.dialCode})
                        </span>
                      </div>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <Phone className="h-4 w-4" />
                        </div>
                        <input
                          id="phone"
                          type="tel"
                          required
                          placeholder={selectedCountryMeta.phonePlaceholder}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="age"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Age (Years)
                      </label>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <Calendar className="h-4 w-4" />
                        </div>
                        <input
                          id="age"
                          type="number"
                          min={18}
                          max={120}
                          required
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Minimum age: 18 yrs
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="country"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Country of Residence
                      </label>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <Globe className="h-4 w-4" />
                        </div>
                        <select
                          id="country"
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
                        >
                          {COUNTRIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="occupation"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Applicant Category
                      </label>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <Briefcase className="h-4 w-4" />
                        </div>
                        <select
                          id="occupation"
                          value={occupation}
                          onChange={(e) => setOccupation(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
                        >
                          <option value="Private Investor / Landowner">
                            Private Investor
                          </option>
                          <option value="Diaspora Property Buyer">
                            Diaspora Buyer
                          </option>
                          <option value="Agribusiness / Commercial Entity">
                            Agribusiness / Corporate
                          </option>
                          <option value="Real Estate Developer">
                            Estate Developer
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer"
                    >
                      <span>
                        Continue to Stage 2: Select Land Zone &amp; Acreage
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STAGE 2: VISUAL LAND ZONES & ACREAGE SELECTION */}
              {stage === 2 && (
                <form
                  onSubmit={handleNextStage}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-6"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                        Stage 2 of 3
                      </span>
                      <h2 className="mt-1 text-2xl font-bold text-slate-900">
                        Choose Land Zone &amp; Desired Acreage
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Select an allocation zone below and specify the number
                        of acres you want allocated.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStage(1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-3">
                      Select Surveyed Land Allocation Zone
                    </label>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {LAND_ZONES.map((zone) => {
                        const active = selectedZoneId === zone.id;
                        return (
                          <div
                            key={zone.id}
                            onClick={() => setSelectedZoneId(zone.id)}
                            className={`group relative flex flex-col overflow-hidden rounded-2xl border text-left transition cursor-pointer ${active
                              ? "border-emerald-600 ring-2 ring-emerald-600/20 bg-emerald-50/20"
                              : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                          >
                            <div className="relative h-36 w-full overflow-hidden bg-slate-200">
                              <img
                                src={zone.imageUrl}
                                alt={zone.name}
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                              <span className="absolute top-2.5 left-2.5 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-xs">
                                {zone.category}
                              </span>
                              {active && (
                                <span className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                                  <Check className="h-3.5 w-3.5" />
                                </span>
                              )}
                              <div className="absolute bottom-2.5 left-3 right-3 text-white">
                                <div className="text-sm font-bold leading-snug">
                                  {zone.name}
                                </div>
                                <div className="flex items-center gap-1 text-[11px] text-slate-200">
                                  <MapPin className="h-3 w-3 text-emerald-400 shrink-0" />
                                  <span>{zone.location}</span>
                                </div>
                              </div>
                            </div>

                            <div className="p-3.5 flex-1 flex flex-col justify-between">
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {zone.tagline}
                              </p>
                              <div className="mt-3 flex flex-wrap gap-1">
                                {zone.features.map((feat) => (
                                  <span
                                    key={feat}
                                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                                  >
                                    {feat}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 pt-2">
                    <div>
                      <label
                        htmlFor="acres"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Acres of Land Wanted
                      </label>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <LandPlot className="h-4 w-4" />
                        </div>
                        <input
                          id="acres"
                          type="number"
                          step="0.5"
                          min={0.5}
                          max={10000}
                          required
                          value={acres}
                          onChange={(e) => setAcres(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-16 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                        />
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-xs font-bold text-slate-400">
                          ACRES
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {ACRE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAcres(String(preset))}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${Number(acres) === preset
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                          >
                            {preset} {preset === 1 ? "Acre" : "Acres"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="landPurpose"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Intended Land Use Purpose
                      </label>
                      <div className="relative mt-1.5">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                          <Compass className="h-4 w-4" />
                        </div>
                        <select
                          id="landPurpose"
                          value={landPurpose}
                          onChange={(e) => setLandPurpose(e.target.value)}
                          className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                        >
                          {LAND_PURPOSES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        Equivalent to <strong>{totalPlots} standard plots</strong>{" "}
                        ({totalSqm.toLocaleString()} m² surveyed area).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStage(1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Previous Step</span>
                    </button>

                    <button
                      type="submit"
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer"
                    >
                      <span>Continue to Stage 3: Review Allocation Dossier</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STAGE 3: DOSSIER REVIEW & STRIPE CHECKOUT CONFIRMATION */}
              {stage === 3 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                        Stage 3 of 3
                      </span>
                      <h2 className="mt-1 text-2xl font-bold text-slate-900">
                        Review Land Allocation Dossier
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Verify your personal profile, selected land zone
                        {/* Stripe card validation terms before checkout. */}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStage(2)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Edit Parcel
                    </button>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white">
                    <div className="relative h-44 w-full">
                      <img
                        src={selectedZone.imageUrl}
                        alt={selectedZone.name}
                        className="h-full w-full object-cover opacity-80"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
                      <div className="absolute bottom-3.5 left-4 right-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                        <div>
                          <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                            {selectedZone.category}
                          </span>
                          <h3 className="mt-1 text-lg font-bold">
                            {selectedZone.name}
                          </h3>
                          <p className="text-xs text-slate-300 flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                            {selectedZone.location}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-950/80 px-3.5 py-2 text-right backdrop-blur-xs border border-white/10">
                          <div className="text-xs text-slate-300">
                            Allocated Area
                          </div>
                          <div className="text-base font-bold text-emerald-400">
                            {acres} Acres ({totalPlots} Plots)
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                      <div className="font-bold uppercase tracking-wider text-slate-500">
                        Applicant Details
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Full Name:</span>
                        <span className="font-semibold text-slate-900">
                          {fullName}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Age / Country:</span>
                        <span className="font-semibold text-slate-900">
                          {age} yrs &bull; {country}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Email:</span>
                        <span className="font-semibold text-slate-900">
                          {email}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Phone:</span>
                        <span className="font-semibold text-slate-900">
                          {phone || "Not provided"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Category:</span>
                        <span className="font-semibold text-slate-900">
                          {occupation}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                      <div className="font-bold uppercase tracking-wider text-slate-500">
                        Land &amp; Billing Schedule ({currency})
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Surveyed Area:</span>
                        <span className="font-semibold text-slate-900">
                          {totalSqm.toLocaleString()} m²
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Land Use:</span>
                        <span className="font-semibold text-slate-900">
                          {landPurpose}
                        </span>
                      </div>
                      {/* <div className="flex justify-between">
                        <span className="text-slate-500">
                          1. Card Validation Charge:
                        </span>
                        <span className="font-bold text-emerald-700">
                          {formatMoney(verificationFee, currency)}.00 (
                          {currency})
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-1.5">
                        <span className="font-semibold text-slate-900">
                          2. Processing Charge:
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatMoney(processingFee, currency)}.00 ({currency})
                        </span>
                      </div> */}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStage(2)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleFinalSubmit}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
                    >
                      {loading ? (
                        <span>
                          Creating Allocation &amp; Opening Checkout...
                        </span>
                      ) : (
                        <>
                          <FileCheck2 className="h-4 w-4" />
                          <span>
                            Confirm &amp; Proceed to{" "}
                            {formatMoney(processingFee, currency)} ({currency})
                            Checkout
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right 5 Columns: Live Visual Land Preview & Stripe Workflow Sidebar */}
            <div className="lg:col-span-5 space-y-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="relative h-48 w-full bg-slate-900">
                  <img
                    src={selectedZone.imageUrl}
                    alt={selectedZone.name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                      {selectedZone.priceHint}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-xs font-medium text-emerald-300">
                      {selectedZone.location}
                    </p>
                    <h3 className="text-lg font-bold">{selectedZone.name}</h3>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 border border-slate-200/70 text-center">
                    <div>
                      <div className="text-[11px] text-slate-500">Acreage</div>
                      <div className="text-sm font-bold text-slate-900">
                        {parsedAcres} Acres
                      </div>
                    </div>
                    <div className="border-x border-slate-200">
                      <div className="text-[11px] text-slate-500">
                        Plot Count
                      </div>
                      <div className="text-sm font-bold text-emerald-700">
                        {totalPlots} Plots
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Country</div>
                      <div className="text-sm font-bold text-slate-900 truncate px-1">
                        {country}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Initial Card Validation (SetupIntent)</span>
                      <span className="font-semibold text-emerald-700">
                        {formatMoney(verificationFee, currency)}.00 ({currency})
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-sm">
                      <span className="font-semibold text-slate-900">
                        Allocation Processing Charge
                      </span>
                      <span className="text-base font-bold text-slate-900">
                        {formatMoney(processingFee, currency)}.00 ({currency})
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-emerald-600" />
                  Allocation Verification &amp; Processing
                </h3>
                <ul className="mt-3.5 space-y-2.5 text-xs text-slate-600">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>1. Card Mandate Setup:</strong> Authorizes and
                      validates your payment method on our encrypted Stripe
                      gateway.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>
                        2. {formatMoney(verificationFee, currency)} Validation:
                      </strong>{" "}
                      Confirms card eligibility with an immediate{" "}
                      {formatMoney(verificationFee, currency)} ({currency})
                      verification charge.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>
                        3. {formatMoney(processingFee, currency)} Allocation
                        Processing:
                      </strong>{" "}
                      Completes your statutory land allocation processing fee in{" "}
                      {currency}.
                    </span>
                  </li>
                </ul>

                <div className="mt-4 border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 text-slate-500">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    256-Bit SSL Encrypted Registry
                  </span>
                  <span className="font-semibold text-emerald-700">
                    Verified Surveyed Parcels
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trusted Agencies Marquee reused on Land Allocation template as well */}
      <TrustedAgenciesSection />

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            &copy; {new Date().getFullYear()} Emerald Acres Land Allocation
            Registry. All rights reserved.
          </p>
          <p className="text-slate-400">
            Verified Surveyed Parcels &bull; Secure Stripe Checkout
          </p>
        </div>
      </footer>
    </div>
  );
}
