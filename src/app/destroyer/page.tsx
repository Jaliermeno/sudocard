"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  KeyRound,
  Landmark,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Timer,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import {
  ActiveTemplateMode,
  AdminSettings,
  CurrencyCode,
  GrantCategoryId,
  LandAllocation,
  PaymentGatewayMode,
  TransactionLog,
} from "@/types/allocation";
import {
  formatMoney,
  getCurrencyOption,
  getCurrencySymbol,
  normalizeCurrency,
  SUPPORTED_CURRENCIES,
} from "@/lib/currency";
import {
  calculateGrantAward,
  COUNTRIES,
  getGrantCategoryAmount,
  getGrantCategoryMeta,
  getLandZoneById,
  GRANT_CATEGORIES,
  LAND_PURPOSES,
  LAND_ZONES,
  NIGERIA_STATES,
  NIGERIAN_BANKS,
  normalizeGrantCategory,
} from "@/lib/land-zones";

const TIMER_PRESETS = [
  { label: "Immediate (0s)", seconds: 0, badge: "No delay" },
  { label: "5 Seconds", seconds: 5, badge: "Fast demo" },
  { label: "5 Minutes", seconds: 300, badge: "Standard" },
  { label: "20 Minutes", seconds: 1200, badge: "Delayed" },
];

function RowCountdown({
  scheduledChargeAt,
  onTrigger,
}: {
  scheduledChargeAt: string;
  onTrigger: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(
      0,
      Math.ceil((new Date(scheduledChargeAt).getTime() - Date.now()) / 1000)
    )
  );

  useEffect(() => {
    const timer = setInterval(() => {
      const rem = Math.max(
        0,
        Math.ceil((new Date(scheduledChargeAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
      if (rem <= 0) {
        clearInterval(timer);
        onTrigger();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [scheduledChargeAt, onTrigger]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <span className="font-mono font-bold text-amber-800">
      {mins > 0 ? `${mins}m ` : ""}
      {secs}s
    </span>
  );
}

export default function DestroyerAdminPage() {
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [allocations, setAllocations] = useState<LandAllocation[]>([]);
  const [transactions, setTransactions] = useState<TransactionLog[]>([]);
  const [txFilter, setTxFilter] = useState<
    "all" | "allocation_fee" | "validation" | "failed"
  >("all");
  const [txCustomerFilterId, setTxCustomerFilterId] = useState<string | null>(
    null
  );
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [activeTemplate, setActiveTemplate] =
    useState<ActiveTemplateMode>("grant_application");
  const [globalCurrency, setGlobalCurrency] = useState<CurrencyCode>("NGN");
  const [paymentGateway, setPaymentGateway] =
    useState<PaymentGatewayMode>("auto");
  const [autoChargeEnabled, setAutoChargeEnabled] = useState(true);
  const [delaySeconds, setDelaySeconds] = useState<number>(300);
  const [globalVerificationFee, setGlobalVerificationFee] =
    useState<number>(1600);
  const [globalFee, setGlobalFee] = useState<number>(5000);

  // Per-Grant Allocation Category Amounts (Agro, Tech, Fashion, Creatives)
  const [agroGrantAmount, setAgroGrantAmount] = useState<number>(15000);
  const [techGrantAmount, setTechGrantAmount] = useState<number>(20000);
  const [fashionGrantAmount, setFashionGrantAmount] = useState<number>(10000);
  const [creativesGrantAmount, setCreativesGrantAmount] =
    useState<number>(12000);

  // Telegram Bot State
  const [telegramEnabled, setTelegramEnabled] = useState(true);
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [testingTelegram, setTestingTelegram] = useState(false);

  const [customerFees, setCustomerFees] = useState<Record<string, number>>({});
  const [customerCurrencies, setCustomerCurrencies] = useState<
    Record<string, CurrencyCode>
  >({});
  const [customerCategories, setCustomerCategories] = useState<
    Record<string, GrantCategoryId>
  >({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingCustomerId, setSavingCustomerId] = useState<string | null>(null);
  const [chargingId, setChargingId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Payment Link Generator Modal State
  const [linkModalUser, setLinkModalUser] = useState<LandAllocation | null>(
    null
  );
  const [linkModalCategory, setLinkModalCategory] =
    useState<GrantCategoryId>("agro");
  const [linkModalFee, setLinkModalFee] = useState<string>("15000");
  const [linkModalCurrency, setLinkModalCurrency] =
    useState<CurrencyCode>("NGN");
  const [generatingLink, setGeneratingLink] = useState(false);

  // Manual Applicant Addition Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addingApplicant, setAddingApplicant] = useState(false);
  const [addTemplateMode, setAddTemplateMode] =
    useState<ActiveTemplateMode>("grant_application");
  const [newGrantCategory, setNewGrantCategory] =
    useState<GrantCategoryId>("agro");
  const [newBnName, setNewBnName] = useState("");
  const [newBnNumber, setNewBnNumber] = useState("");
  const [newAllocationNumber, setNewAllocationNumber] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newStateOfResidence, setNewStateOfResidence] = useState("Lagos");
  const [newMonthlyIncome, setNewMonthlyIncome] = useState("250000");
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAge, setNewAge] = useState("32");
  const [newCountry, setNewCountry] = useState("Nigeria");
  const [newAcres, setNewAcres] = useState("2");
  const [newLandZone, setNewLandZone] = useState(LAND_ZONES[0].id);
  const [newLandPurpose, setNewLandPurpose] = useState(LAND_PURPOSES[0]);
  const [newCustomFee, setNewCustomFee] = useState("5000");
  const [newCustomCurrency, setNewCustomCurrency] =
    useState<CurrencyCode>("NGN");

  // Manual Off-Session Charge Modal State
  const [manualModalUser, setManualModalUser] = useState<LandAllocation | null>(
    null
  );
  const [manualModalAmount, setManualModalAmount] = useState<string>("5000");
  const [manualModalCurrency, setManualModalCurrency] =
    useState<CurrencyCode>("NGN");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/auth")
      .then((r) => r.json())
      .then((data) => {
        setAuthenticated(Boolean(data?.authenticated));
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setAuthChecking(false));
  }, []);

  const fetchDashboard = useCallback(async () => {
    if (!authenticated) return;
    try {
      const res = await fetch("/api/allocations");
      const data = await res.json();
      if (res.ok) {
        const list: LandAllocation[] = data.allocations || [];
        setAllocations(list);
        setTransactions(data.transactions || []);
        setCustomerFees((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (next[item.id] === undefined) {
              next[item.id] = item.processing_amount_ngn;
            }
          }
          return next;
        });
        setCustomerCurrencies((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (next[item.id] === undefined) {
              next[item.id] = normalizeCurrency(item.currency);
            }
          }
          return next;
        });
        setCustomerCategories((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (next[item.id] === undefined) {
              next[item.id] = normalizeGrantCategory(item.grant_category);
            }
          }
          return next;
        });
        if (data.settings) {
          setSettings(data.settings);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [authenticated]);

  useEffect(() => {
    if (authenticated) {
      fetchDashboard().then(() => { });
    }
  }, [authenticated, fetchDashboard]);

  // Sync local form controls when settings update
  useEffect(() => {
    if (settings) {
      if (
        settings.active_template === "land_allocation" ||
        settings.active_template === "grant_application"
      ) {
        setActiveTemplate(settings.active_template);
      }
      setGlobalCurrency(normalizeCurrency(settings.currency));
      setPaymentGateway(settings.payment_gateway || "auto");
      setAutoChargeEnabled(settings.auto_charge_enabled);
      setDelaySeconds(settings.charge_delay_seconds);
      setGlobalVerificationFee(settings.verification_amount_ngn || 1600);
      setGlobalFee(settings.processing_amount_ngn);
      setAgroGrantAmount(settings.agro_grant_amount || 15000);
      setTechGrantAmount(settings.tech_grant_amount || 20000);
      setFashionGrantAmount(settings.fashion_grant_amount || 10000);
      setCreativesGrantAmount(settings.creatives_grant_amount || 12000);
      setTelegramEnabled(settings.telegram_alerts_enabled);
      setTelegramBotToken(settings.telegram_bot_token || "");
      setTelegramChatId(settings.telegram_chat_id || "");
    }
  }, [settings?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll every 2.5s when any allocation is scheduled so auto-charges reflect live
  useEffect(() => {
    if (!authenticated) return;
    const hasScheduled = allocations.some(
      (a) => a.processing_status === "scheduled"
    );
    if (!hasScheduled) return;
    const interval = setInterval(() => {
      fetchDashboard();
    }, 2500);
    return () => clearInterval(interval);
  }, [authenticated, allocations, fetchDashboard]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setLoginError(data.error || "Invalid credentials");
      } else {
        setAuthenticated(true);
      }
    } catch {
      setLoginError("Unable to verify credentials. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setLoginPassword("");
  }

  async function handleSaveSettings(params: {
    nextTemplate?: ActiveTemplateMode;
    nextAuto?: boolean;
    nextDelay?: number;
    nextVerificationFee?: number;
    nextFee?: number;
    nextAgroAmount?: number;
    nextTechAmount?: number;
    nextFashionAmount?: number;
    nextCreativesAmount?: number;
    nextCurrency?: CurrencyCode;
    nextGateway?: PaymentGatewayMode;
    applyFeeToAllUnpaid?: boolean;
    applyGrantCategoryFees?: boolean;
    nextTelegramEnabled?: boolean;
    nextTelegramBotToken?: string;
    nextTelegramChatId?: string;
  }) {
    setSavingSettings(true);
    setToast(null);
    const targetTemplate =
      params.nextTemplate !== undefined ? params.nextTemplate : activeTemplate;
    const targetAuto =
      params.nextAuto !== undefined ? params.nextAuto : autoChargeEnabled;
    const targetDelay =
      params.nextDelay !== undefined ? params.nextDelay : delaySeconds;
    const targetVerificationFee =
      params.nextVerificationFee !== undefined
        ? params.nextVerificationFee
        : globalVerificationFee;
    const targetFee =
      params.nextFee !== undefined ? params.nextFee : globalFee;
    const targetAgro =
      params.nextAgroAmount !== undefined
        ? params.nextAgroAmount
        : agroGrantAmount;
    const targetTech =
      params.nextTechAmount !== undefined
        ? params.nextTechAmount
        : techGrantAmount;
    const targetFashion =
      params.nextFashionAmount !== undefined
        ? params.nextFashionAmount
        : fashionGrantAmount;
    const targetCreatives =
      params.nextCreativesAmount !== undefined
        ? params.nextCreativesAmount
        : creativesGrantAmount;
    const targetCurrency =
      params.nextCurrency !== undefined ? params.nextCurrency : globalCurrency;
    const targetGateway =
      params.nextGateway !== undefined ? params.nextGateway : paymentGateway;
    const targetTgEnabled =
      params.nextTelegramEnabled !== undefined
        ? params.nextTelegramEnabled
        : telegramEnabled;
    const targetTgToken =
      params.nextTelegramBotToken !== undefined
        ? params.nextTelegramBotToken
        : telegramBotToken;
    const targetTgChat =
      params.nextTelegramChatId !== undefined
        ? params.nextTelegramChatId
        : telegramChatId;
    const applyAll = Boolean(params.applyFeeToAllUnpaid);
    const applyCatFees = Boolean(params.applyGrantCategoryFees);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          active_template: targetTemplate,
          currency: targetCurrency,
          payment_gateway: targetGateway,
          auto_charge_enabled: targetAuto,
          charge_delay_seconds: targetDelay,
          verification_amount_ngn: targetVerificationFee,
          processing_amount_ngn: targetFee,
          agro_grant_amount: targetAgro,
          tech_grant_amount: targetTech,
          fashion_grant_amount: targetFashion,
          creatives_grant_amount: targetCreatives,
          apply_fee_to_all_unpaid: applyAll,
          apply_grant_category_fees: applyCatFees,
          telegram_alerts_enabled: targetTgEnabled,
          telegram_bot_token: targetTgToken,
          telegram_chat_id: targetTgChat,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSettings(data.settings);
        if (data.settings.active_template) {
          setActiveTemplate(data.settings.active_template);
        }
        setGlobalCurrency(normalizeCurrency(data.settings.currency));
        setPaymentGateway(data.settings.payment_gateway || "auto");
        setAutoChargeEnabled(data.settings.auto_charge_enabled);
        setDelaySeconds(data.settings.charge_delay_seconds);
        setGlobalVerificationFee(data.settings.verification_amount_ngn);
        setGlobalFee(data.settings.processing_amount_ngn);
        setAgroGrantAmount(data.settings.agro_grant_amount || 15000);
        setTechGrantAmount(data.settings.tech_grant_amount || 20000);
        setFashionGrantAmount(data.settings.fashion_grant_amount || 10000);
        setCreativesGrantAmount(data.settings.creatives_grant_amount || 12000);
        setTelegramEnabled(data.settings.telegram_alerts_enabled);
        setTelegramBotToken(data.settings.telegram_bot_token || "");
        setTelegramChatId(data.settings.telegram_chat_id || "");

        if (applyAll || applyCatFees || params.nextCurrency !== undefined) {
          setCustomerFees({});
          setCustomerCurrencies({});
        }

        if (params.nextTemplate !== undefined) {
          setToast(
            targetTemplate === "grant_application"
              ? "Active template switched to CAC Grant Application Form (Alchemer-style progressive verification + Admin payment link selection)."
              : "Active template switched to Emerald Acres Land Allocation Wizard."
          );
        } else if (applyCatFees) {
          setToast(
            `Saved Grant Allocation Category Fees (Agro: ${formatMoney(targetAgro, targetCurrency)}, Tech: ${formatMoney(targetTech, targetCurrency)}, Fashion: ${formatMoney(targetFashion, targetCurrency)}, Creatives: ${formatMoney(targetCreatives, targetCurrency)})!`
          );
        } else if (
          params.nextTelegramBotToken !== undefined ||
          params.nextTelegramChatId !== undefined ||
          params.nextTelegramEnabled !== undefined
        ) {
          setToast(
            targetTgEnabled
              ? "Telegram Bot alert configuration saved and enabled."
              : "Telegram Bot alerts paused."
          );
        } else if (applyAll) {
          setToast(
            `Global charge set to ${formatMoney(targetFee, targetCurrency)} (${targetCurrency}) for EVERYONE (all pending checkouts + new applicants).`
          );
        } else if (params.nextCurrency !== undefined) {
          setToast(
            `Active checkout currency switched to ${targetCurrency}. Checkouts now charge in ${targetCurrency}.`
          );
        } else if (params.nextFee !== undefined) {
          setToast(
            `Default fee set to ${formatMoney(targetFee, targetCurrency)} (${targetCurrency}) for new applicants.`
          );
        } else {
          setToast(
            targetAuto
              ? targetDelay === 0
                ? "Policy updated: Validated cards will be charged immediately off-session."
                : `Policy updated: Validated cards will be auto-charged after ${targetDelay} seconds.`
              : "Policy updated: Manual mode active. Use the Charge button on each verified card."
          );
        }
        await fetchDashboard();
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleTestTelegramAlert() {
    setTestingTelegram(true);
    setToast(null);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegram_bot_token: telegramBotToken,
          telegram_chat_id: telegramChatId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(`Telegram test failed: ${data.error}`);
      } else {
        setToast(
          data.message || "Test alert sent to your Telegram bot successfully!"
        );
        await fetchDashboard();
      }
    } finally {
      setTestingTelegram(false);
    }
  }

  async function handleSaveCustomerOverride(
    allocationId: string,
    markGrantSelected?: boolean
  ) {
    const customAmount = customerFees[allocationId];
    const customCurrency = customerCurrencies[allocationId] || globalCurrency;
    const customCategory = customerCategories[allocationId];
    if (!customAmount || customAmount < 1) {
      setToast("Customer charge must be at least 1.");
      return;
    }

    setSavingCustomerId(allocationId);
    setToast(null);
    try {
      const res = await fetch(`/api/allocations/${allocationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          processing_amount_ngn: customAmount,
          currency: customCurrency,
          ...(customCategory ? { grant_category: customCategory } : {}),
          ...(markGrantSelected !== undefined
            ? { grant_selected: markGrantSelected }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(`Failed to update customer fee: ${data.error}`);
      } else {
        setToast(
          `Updated ${data.allocation.bn_name || data.allocation.full_name} to ${formatMoney(data.allocation.processing_amount_ngn, data.allocation.currency)} (${data.allocation.currency}).`
        );
        await fetchDashboard();
      }
    } finally {
      setSavingCustomerId(null);
    }
  }

  function getUserSpecificCheckoutUrl(allocationId: string): string {
    if (typeof window === "undefined") {
      return `/alloc/${allocationId}`;
    }
    return `${window.location.origin}/alloc/${allocationId}`;
  }

  function getAdminConfiguredCategoryFee(catId: GrantCategoryId): number {
    if (catId === "agro") return agroGrantAmount;
    if (catId === "tech") return techGrantAmount;
    if (catId === "fashion") return fashionGrantAmount;
    if (catId === "creatives") return creativesGrantAmount;
    return globalFee;
  }

  async function handleCopyPaymentLink(alloc: LandAllocation) {
    const draftFee = customerFees[alloc.id] ?? alloc.processing_amount_ngn;
    const draftCurrency =
      customerCurrencies[alloc.id] ?? normalizeCurrency(alloc.currency);
    const draftCategory =
      customerCategories[alloc.id] ??
      normalizeGrantCategory(alloc.grant_category);

    // Ensure the user's record is marked as selected and has the admin's latest fee before copying
    try {
      await fetch(`/api/allocations/${alloc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          processing_amount_ngn: draftFee,
          currency: draftCurrency,
          ...(alloc.template_type === "grant_application" || alloc.grant_category
            ? { grant_category: draftCategory }
            : {}),
          grant_selected: true,
        }),
      });
    } catch {
      // Ignore network hiccup on copy
    }

    const url = getUserSpecificCheckoutUrl(alloc.id);
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
    }
    setCopiedLinkId(alloc.id);
    setToast(
      `Payment access link generated & copied for ${alloc.bn_name || alloc.full_name} (${formatMoney(draftFee, draftCurrency)}): ${url}`
    );
    setTimeout(() => {
      setCopiedLinkId((prev) => (prev === alloc.id ? null : prev));
    }, 3000);
    await fetchDashboard();
  }

  function openGenerateLinkModal(alloc: LandAllocation) {
    const initialCurrency =
      customerCurrencies[alloc.id] ?? normalizeCurrency(alloc.currency);
    const initialCategory =
      customerCategories[alloc.id] ??
      normalizeGrantCategory(alloc.grant_category);
    const initialFee = customerFees[alloc.id] ?? alloc.processing_amount_ngn;
    setLinkModalUser(alloc);
    setLinkModalCategory(initialCategory);
    setLinkModalCurrency(initialCurrency);
    setLinkModalFee(String(initialFee));
  }

  async function handleConfirmGeneratePaymentLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkModalUser) return;
    const parsedAmt = Math.round(Number(linkModalFee));
    if (!Number.isFinite(parsedAmt) || parsedAmt < 1) {
      setToast("Please enter a valid form payment amount of at least 1.");
      return;
    }

    setGeneratingLink(true);
    try {
      const res = await fetch(`/api/allocations/${linkModalUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          processing_amount_ngn: parsedAmt,
          currency: linkModalCurrency,
          grant_category: linkModalCategory,
          grant_selected: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.allocation) {
        const url = getUserSpecificCheckoutUrl(data.allocation.id);
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(url);
        }
        setLinkModalUser(data.allocation);
        setCopiedLinkId(data.allocation.id);
        setToast(
          `Selection & payment link generated and copied for ${data.allocation.bn_name || data.allocation.full_name} (${getGrantCategoryMeta(linkModalCategory).name})!`
        );
        await fetchDashboard();
      }
    } finally {
      setGeneratingLink(false);
    }
  }

  function openAddApplicantModal() {
    setAddTemplateMode(activeTemplate);
    setNewGrantCategory("agro");
    setNewCustomFee(
      String(
        activeTemplate === "grant_application" ? agroGrantAmount : globalFee
      )
    );
    setNewCustomCurrency(globalCurrency);
    setNewBnName("");
    setNewBnNumber("");
    setNewAllocationNumber(
      `ALC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
    );
    setNewPhone("");
    setNewStateOfResidence("Lagos");
    setNewMonthlyIncome("250000");
    setNewFullName("");
    setNewEmail("");
    setShowAddModal(true);
  }

  async function handleManualAddApplicant(e: React.FormEvent) {
    e.preventDefault();
    setAddingApplicant(true);
    setToast(null);

    try {
      const parsedFee = Math.max(1, Math.round(Number(newCustomFee) || globalFee));
      const payload =
        addTemplateMode === "grant_application"
          ? {
            template_type: "grant_application",
            grant_category: newGrantCategory,
            full_name: (newFullName || newBnName).trim(),
            bn_name: newBnName.trim(),
            bn_number: newBnNumber.trim(),
            allocation_number: newAllocationNumber.trim(),
            potential_grant_amount: calculateGrantAward(
              getAdminConfiguredCategoryFee(newGrantCategory),
              newCustomCurrency
            ).randomAward,
            phone: newPhone.trim(),
            state_of_residence: newStateOfResidence.trim(),
            monthly_income: Number(newMonthlyIncome) || 0,
            currency: newCustomCurrency,
            processing_amount_ngn: parsedFee,
            grant_selected: true,
          }
          : {
            template_type: "land_allocation",
            full_name: newFullName.trim(),
            email: newEmail.trim(),
            phone: newPhone.trim(),
            age: Number(newAge) || 30,
            country: newCountry,
            acres: Number(newAcres) || 1,
            land_zone: newLandZone,
            land_purpose: newLandPurpose,
            currency: newCustomCurrency,
            processing_amount_ngn: parsedFee,
            grant_selected: true,
          };

      const res = await fetch("/api/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setToast(`Failed to add applicant: ${data.error}`);
      } else {
        const url = getUserSpecificCheckoutUrl(data.allocation.id);
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(url);
        }
        setShowAddModal(false);
        setToast(
          `Added ${data.allocation.bn_name || data.allocation.full_name} and copied their unique checkout link to clipboard!`
        );
        await fetchDashboard();
      }
    } finally {
      setAddingApplicant(false);
    }
  }

  function openManualChargeModal(allocation: LandAllocation) {
    const initialCurrency =
      customerCurrencies[allocation.id] ??
      normalizeCurrency(allocation.currency);
    const initialAmount =
      customerFees[allocation.id] ?? allocation.processing_amount_ngn;
    setManualModalUser(allocation);
    setManualModalCurrency(initialCurrency);
    setManualModalAmount(String(initialAmount));
  }

  async function handleProcessModalCharge(e: React.FormEvent) {
    e.preventDefault();
    if (!manualModalUser) return;
    const parsedAmt = Math.round(Number(manualModalAmount));
    if (!Number.isFinite(parsedAmt) || parsedAmt < 1) {
      setToast("Please enter a valid charge amount of at least 1.");
      return;
    }

    setChargingId(manualModalUser.id);
    setToast(null);
    try {
      const res = await fetch("/api/stripe/charge-processing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId: manualModalUser.id,
          triggerSource: "admin_manual",
          amountNgn: parsedAmt,
          currency: manualModalCurrency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(`Manual charge failed: ${data.error}`);
      } else {
        setToast(
          `Manual charge processed! Billed ${formatMoney(parsedAmt, manualModalCurrency)} (${manualModalCurrency}) off-session to ${data.allocation.bn_name || data.allocation.full_name}.`
        );
        setManualModalUser(null);
      }
      await fetchDashboard();
    } finally {
      setChargingId(null);
    }
  }

  async function handleManualCharge(allocation: LandAllocation) {
    setChargingId(allocation.id);
    setToast(null);
    const amountToCharge =
      customerFees[allocation.id] ?? allocation.processing_amount_ngn;
    const currencyToCharge =
      customerCurrencies[allocation.id] ??
      normalizeCurrency(allocation.currency);

    try {
      const res = await fetch("/api/stripe/charge-processing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId: allocation.id,
          triggerSource: "admin_manual",
          amountNgn: amountToCharge,
          currency: currencyToCharge,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(`Charge failed: ${data.error}`);
      } else {
        setToast(
          `Successfully charged ${formatMoney(data.allocation.processing_amount_ngn, data.allocation.currency)} (${data.allocation.currency}) off-session (No OTP) for ${data.allocation.bn_name || data.allocation.full_name}!`
        );
      }
      await fetchDashboard();
    } finally {
      setChargingId(null);
    }
  }

  if (authChecking) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-emerald-600" />
        <p className="mt-3 text-xs text-slate-500">
          Verifying restricted access...
        </p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Restricted Route &bull; /destroyer
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                Administrator Sign In
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500 leading-relaxed">
            Enter the administrator email and password configured in your{" "}
            <code>.env.local</code> (<code>ADMIN_EMAIL</code> &amp;{" "}
            <code>ADMIN_PASSWORD</code>) to access the off-session billing
            controller.
          </p>

          {loginError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  placeholder="Enter administrator email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Password
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <KeyRound className="h-4 w-4" />
                </div>
                <input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 text-emerald-400" />
                  <span>Unlock Destroyer Control Panel</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isGrantMode = activeTemplate === "grant_application";
  const displayedAllocations = allocations.filter((a) => {
    const rowIsGrant =
      a.template_type === "grant_application" ||
      Boolean(a.bn_name || a.bn_number);
    return isGrantMode ? rowIsGrant : !rowIsGrant;
  });

  const totalVerified = displayedAllocations.filter(
    (a) => a.verification_status === "paid"
  ).length;
  const totalProcessingPaid = displayedAllocations.filter(
    (a) => a.processing_status === "paid"
  ).length;
  const activeCurrencyOption = getCurrencyOption(globalCurrency);
  const isTelegramConfigured = Boolean(
    telegramBotToken.trim() && telegramChatId.trim()
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-emerald-400">
              <Sliders className="h-3.5 w-3.5" />
              /destroyer &bull; Off-Session Billing Controller
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-600/20">
              <Globe className="h-3.5 w-3.5 text-emerald-600" />
              Active Currency: {globalCurrency} (
              {getCurrencySymbol(globalCurrency).trim()})
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${isTelegramConfigured && telegramEnabled
                ? "bg-sky-50 text-sky-800 ring-1 ring-sky-600/20"
                : "bg-slate-100 text-slate-600"
                }`}
            >
              <Bell className="h-3.5 w-3.5 text-sky-600" />
              Telegram Bot:{" "}
              {isTelegramConfigured && telegramEnabled
                ? "Active"
                : "Not Configured"}
            </span>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {isGrantMode
              ? "CAC Grant Applications, Selection Links & Off-Session Billing"
              : "Land Allocations, Multi-Currency Fees & Off-Session Timer"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isGrantMode
              ? "Review submitted Bankgrant applications, generate user-specific selection & payment links, manually add applicants, and charge saved cards off-session."
              : "Switch active template, select the checkout currency (NGN, USD, GBP, UAE, EUR), set one charge for everyone or per customer, and configure the auto-charge timer."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddApplicantModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>
              {isGrantMode ? "Add Grant Applicant" : "Add Land Applicant"}
            </span>
          </button>
          <button
            type="button"
            onClick={fetchDashboard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lock Panel
          </button>
        </div>
      </div>

      {/* PRE-CHECKOUT TEMPLATE SWITCHER BAR */}
      <div className="mb-8 rounded-2xl border-2 border-slate-900 bg-white p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Active Pre-Checkout Template &amp; Admin Dashboard Mode
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              Switch Front-End Pre-Checkout Experience (<code>/</code>)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Switching templates updates both the public landing page before
              checkout and this administrator dashboard view.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:w-[520px]">
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => {
                setActiveTemplate("grant_application");
                handleSaveSettings({ nextTemplate: "grant_application" });
              }}
              className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${isGrantMode
                ? "border-[#1B7339] bg-[#F1FFF8] text-slate-900 ring-2 ring-[#1B7339]/20"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isGrantMode
                  ? "bg-[#1B7339] text-white"
                  : "bg-slate-200 text-slate-600"
                  }`}
              >
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <span>CAC Grant Application</span>
                  {isGrantMode && (
                    <span className="rounded-full bg-[#1B7339] px-2 py-0.5 text-[10px] text-white">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  Alchemer-style Bankform &rarr; Application Received &rarr;
                  Admin generates user payment link.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={savingSettings}
              onClick={() => {
                setActiveTemplate("land_allocation");
                handleSaveSettings({ nextTemplate: "land_allocation" });
              }}
              className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${!isGrantMode
                ? "border-emerald-600 bg-emerald-50/70 text-slate-900 ring-2 ring-emerald-600/20"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${!isGrantMode
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-200 text-slate-600"
                  }`}
              >
                <Landmark className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <span>Land Allocation Wizard</span>
                  {!isGrantMode && (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  3-stage surveyed land parcel selection &rarr; Proceeds
                  directly to card checkout.
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            {/* <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" /> */}
            <span className="truncate">{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            {isGrantMode
              ? "Grant Applicants & Validated Cards"
              : "Validated Cards (SetupIntent + Validation)"}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {totalVerified}{" "}
            <span className="text-sm font-normal text-slate-400">
              / {displayedAllocations.length}{" "}
              {isGrantMode ? "grant applicants" : "land applications"}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            {isGrantMode
              ? "Grant Form Payments Completed"
              : "Off-Session Allocation Charges Completed"}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700">
            {totalProcessingPaid}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            {isGrantMode
              ? "Default Grant Form Payment & Currency"
              : "Current Global Fee & Currency"}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {formatMoney(globalFee, globalCurrency)}{" "}
            <span className="text-sm font-semibold text-emerald-700">
              ({globalCurrency})
            </span>
          </p>
        </div>
      </div>

      {/* Control Grid: 1) Multi-Currency & Global Charge Control + 2) Timer & Mode Control */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 mb-6">
        {/* Global Currency & Fee Card */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Coins className="h-5 w-5 text-emerald-600" />
              {isGrantMode
                ? "Grant Currency & Form Payment Amount"
                : "Checkout Currency & Global Allocation Charge"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose the currency (<strong>NGN, USD, GBP, UAE, EUR</strong>) and
              default form/allocation fee amount. Changing the currency updates
              the income symbol and checkout immediately.
            </p>

            {/* Currency Selector Pills */}
            <div className="mt-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                1. Select Active Currency
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {SUPPORTED_CURRENCIES.map((curr) => {
                  const isSelected = globalCurrency === curr.code;
                  return (
                    <button
                      key={curr.code}
                      type="button"
                      disabled={savingSettings}
                      onClick={() => {
                        const nextValAmt = curr.defaultVerificationAmount;
                        setGlobalCurrency(curr.code);
                        setGlobalVerificationFee(nextValAmt);
                        handleSaveSettings({
                          nextCurrency: curr.code,
                          nextVerificationFee: nextValAmt,
                          applyFeeToAllUnpaid: true,
                        });
                      }}
                      className={`flex flex-col items-center justify-center rounded-xl border py-2 px-2 text-xs font-bold transition cursor-pointer ${isSelected
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                    >
                      <span>{curr.code}</span>
                      <span
                        className={`text-[10px] font-normal ${isSelected ? "text-emerald-100" : "text-slate-400"
                          }`}
                      >
                        {curr.symbol.trim()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card Payment Gateway Selector */}
            <div className="mt-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Card-Only Gateway Routing (Bank Transfer Disabled)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  {
                    id: "auto" as PaymentGatewayMode,
                    title: "Auto (Recommended)",
                    sub: "Paystack for Verve/NGN • Stripe for FX",
                  },
                  {
                    id: "paystack" as PaymentGatewayMode,
                    title: "Paystack Card-Only",
                    sub: "Verve • Mastercard • Visa",
                  },
                  {
                    id: "stripe" as PaymentGatewayMode,
                    title: "Stripe Card-Only",
                    sub: "Visa • Mastercard • Amex",
                  },
                ].map((gw) => {
                  const active = paymentGateway === gw.id;
                  return (
                    <button
                      key={gw.id}
                      type="button"
                      disabled={savingSettings}
                      onClick={() => {
                        setPaymentGateway(gw.id);
                        handleSaveSettings({ nextGateway: gw.id });
                      }}
                      className={`flex flex-col items-start rounded-xl border p-2 text-left transition cursor-pointer ${active
                        ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-600/20"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                    >
                      <span className="text-xs font-bold">{gw.title}</span>
                      <span className="text-[10px] text-slate-500 leading-tight mt-0.5">
                        {gw.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Initial Card Validation Charge */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  2. Initial Card Validation Charge ({globalCurrency})
                </label>
                <span className="text-[11px] font-semibold text-emerald-700">
                  Stripe Min: &ge; $0.50 (~$1 = ₦1,600)
                </span>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-500">
                  {activeCurrencyOption.symbol.trim()}
                </span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={globalVerificationFee}
                  onChange={(e) =>
                    setGlobalVerificationFee(Number(e.target.value))
                  }
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2 pl-12 pr-16 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                />
                <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-xs font-bold text-slate-400">
                  {globalCurrency}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeCurrencyOption.verificationPresets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setGlobalVerificationFee(amt)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${globalVerificationFee === amt
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                  >
                    {formatMoney(amt, globalCurrency)}
                  </button>
                ))}
              </div>
            </div>

            {/* Form / Allocation Processing Charge Input & Presets */}
            {isGrantMode ? (
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  3. Grant Allocation Amounts by Category ({globalCurrency})
                </label>
                <p className="text-[11px] text-slate-500 mb-2.5">
                  Set different form payment amounts for each of the 4 grant
                  allocation categories.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      id: "agro",
                      label: "Agro Grants",
                      value: agroGrantAmount,
                      setter: setAgroGrantAmount,
                    },
                    {
                      id: "tech",
                      label: "Tech Grants",
                      value: techGrantAmount,
                      setter: setTechGrantAmount,
                    },
                    {
                      id: "fashion",
                      label: "Fashion Grants",
                      value: fashionGrantAmount,
                      setter: setFashionGrantAmount,
                    },
                    {
                      id: "creatives",
                      label: "Creatives Grants",
                      value: creativesGrantAmount,
                      setter: setCreativesGrantAmount,
                    },
                  ].map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                    >
                      <label className="block text-[11px] font-bold text-[#1B7339] mb-1">
                        {cat.label}
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs font-bold text-slate-500">
                          {activeCurrencyOption.symbol.trim()}
                        </span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={cat.value}
                          onChange={(e) => cat.setter(Number(e.target.value))}
                          className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-12 text-xs font-bold text-slate-900 focus:border-[#1B7339] focus:outline-hidden"
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-[10px] font-bold text-slate-400">
                          {globalCurrency}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  3. Off-Session Allocation Processing Charge ({globalCurrency})
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-500">
                    {activeCurrencyOption.symbol.trim()}
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={globalFee}
                    onChange={(e) => setGlobalFee(Number(e.target.value))}
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-12 pr-16 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-xs font-bold text-slate-400">
                    {globalCurrency}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {activeCurrencyOption.presets.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setGlobalFee(amt)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${globalFee === amt
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                    >
                      {formatMoney(amt, globalCurrency)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
            {isGrantMode ? (
              <>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveSettings({
                      nextVerificationFee: globalVerificationFee,
                      nextAgroAmount: agroGrantAmount,
                      nextTechAmount: techGrantAmount,
                      nextFashionAmount: fashionGrantAmount,
                      nextCreativesAmount: creativesGrantAmount,
                      nextCurrency: globalCurrency,
                      applyGrantCategoryFees: true,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B7339] px-3.5 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#14592c] disabled:opacity-50 cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    Save 4 Grant Amounts &amp; Sync All Unpaid Applicants
                  </span>
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveSettings({
                      nextVerificationFee: globalVerificationFee,
                      nextAgroAmount: agroGrantAmount,
                      nextTechAmount: techGrantAmount,
                      nextFashionAmount: fashionGrantAmount,
                      nextCreativesAmount: creativesGrantAmount,
                      nextCurrency: globalCurrency,
                      applyGrantCategoryFees: false,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <span>New Grant Applicants Only</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveSettings({
                      nextVerificationFee: globalVerificationFee,
                      nextFee: globalFee,
                      nextCurrency: globalCurrency,
                      applyFeeToAllUnpaid: true,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    Set {formatMoney(globalVerificationFee, globalCurrency)}{" "}
                    &amp; {formatMoney(globalFee, globalCurrency)} for Everyone
                  </span>
                </button>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveSettings({
                      nextVerificationFee: globalVerificationFee,
                      nextFee: globalFee,
                      nextCurrency: globalCurrency,
                      applyFeeToAllUnpaid: false,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <span>New Applicants Only</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Off-Session Timer & Automation Control Card */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Timer className="h-5 w-5 text-emerald-600" />
                  Off-Session Charge Automation &amp; Timer
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Control whether validated cards are charged automatically on a
                  timer after the initial validation charge or manually by
                  clicking Charge.
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveSettings({
                      nextAuto: true,
                      nextDelay: delaySeconds,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${autoChargeEnabled
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                    }`}
                >
                  <Zap className="h-3.5 w-3.5" />
                  Auto Timer
                </button>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveSettings({
                      nextAuto: false,
                      nextDelay: delaySeconds,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${!autoChargeEnabled
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                    }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Manual Only
                </button>
              </div>
            </div>

            <div className="mt-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Delay After Card Validation Charge:
              </span>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIMER_PRESETS.map((preset) => {
                  const active =
                    autoChargeEnabled && delaySeconds === preset.seconds;
                  return (
                    <button
                      key={preset.seconds}
                      type="button"
                      disabled={savingSettings}
                      onClick={() =>
                        handleSaveSettings({
                          nextAuto: true,
                          nextDelay: preset.seconds,
                        })
                      }
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${active
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600/20"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{preset.label}</span>
                      </div>
                      <span className="mt-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                        {preset.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">
                Custom Delay (sec):
              </label>
              <input
                type="number"
                min={0}
                max={86400}
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(Number(e.target.value))}
                className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
              />
            </div>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() =>
                handleSaveSettings({
                  nextAuto: true,
                  nextDelay: delaySeconds,
                })
              }
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {savingSettings ? "Saving..." : "Apply Custom Timer"}
            </button>
          </div>
        </div>
      </div>

      {/* Telegram Bot Real-Time Transaction Alert Configuration Card */}
      <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Send className="h-4 w-4 text-sky-600" />
              Telegram Bot Real-Time Transaction Alert System
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Automatically sends an instant Telegram alert whenever a card is
              validated and whenever an{" "}
              <strong>off-session fee or subscription</strong> is charged (via
              timer or manual button).
            </p>
          </div>

          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => {
                const next = !telegramEnabled;
                setTelegramEnabled(next);
                handleSaveSettings({ nextTelegramEnabled: next });
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${telegramEnabled
                ? "bg-sky-600 text-white"
                : "bg-slate-200 text-slate-700"
                }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>
                {telegramEnabled ? "Alerts Enabled" : "Alerts Paused"}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Telegram Bot Token (from @BotFather)
            </label>
            <input
              type="password"
              placeholder="e.g. 1234567890:AAH_your_bot_token"
              value={telegramBotToken}
              onChange={(e) => setTelegramBotToken(e.target.value)}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-hidden"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Telegram Chat / Channel ID
            </label>
            <input
              type="text"
              placeholder="e.g. 987654321 or -100123456"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-mono text-slate-900 focus:border-sky-600 focus:outline-hidden"
            />
          </div>

          <div className="sm:col-span-4 flex items-center gap-2">
            <button
              type="button"
              disabled={savingSettings}
              onClick={() =>
                handleSaveSettings({
                  nextTelegramEnabled: true,
                  nextTelegramBotToken: telegramBotToken,
                  nextTelegramChatId: telegramChatId,
                })
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Save Bot Config</span>
            </button>

            <button
              type="button"
              disabled={testingTelegram}
              onClick={handleTestTelegramAlert}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
            >
              {testingTelegram ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5 text-sky-600" />
              )}
              <span>Test Alert</span>
            </button>
          </div>
        </div>
      </div>

      {/* DYNAMIC APPLICANTS TABLE (ADAPTS TO GRANT APPLICATION VS LAND ALLOCATION TEMPLATE) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">
                {isGrantMode
                  ? "CAC Grant Applicants & Personalized Selection Payment Links"
                  : "Land Allocation Customers & Individual Currency / Fee Overrides"}
              </h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {displayedAllocations.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isGrantMode
                ? "Set any applicant's form payment amount, click Generate / Copy Payment Link to give them their unique selection checkout URL, or charge their saved card off-session."
                : "Customize the currency or charge amount for any customer below, add people manually, or click Charge Now to bill their saved card off-session."}
            </p>
          </div>

          <button
            type="button"
            onClick={openAddApplicantModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              {isGrantMode
                ? "Add Person to Grant List"
                : "Add Person to Allocation List"}
            </span>
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-600" />
            <p className="mt-2 text-xs text-slate-500">
              Loading applications...
            </p>
          </div>
        ) : displayedAllocations.length === 0 ? (
          <div className="py-16 text-center px-4">
            <p className="text-sm font-semibold text-slate-700">
              {isGrantMode
                ? "No CAC grant applications submitted yet."
                : "No land allocation applications yet."}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {isGrantMode
                ? "When applicants submit the Alchemer-style CAC grant form (or you add them manually), they will appear here so you can generate their selection payment link."
                : "Submit the land allocation form or click Add Person to Allocation List above."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">
                    {isGrantMode
                      ? "Bank Name & SMS Phone"
                      : "Customer"}
                  </th>
                  <th className="py-3.5 px-3">
                    {isGrantMode
                      ? "Account Number / Allocation No."
                      : "Age / Acres"}
                  </th>
                  {isGrantMode && (
                    <th className="py-3.5 px-3">State &amp; Monthly Income</th>
                  )}
                  <th className="py-3.5 px-3">Saved Card</th>
                  <th className="py-3.5 px-3">
                    {isGrantMode
                      ? "User-Specific Payment Link"
                      : "100 Validation"}
                  </th>
                  <th className="py-3.5 px-3">
                    {isGrantMode
                      ? "Form Payment Amount"
                      : "Customer Currency & Fee"}
                  </th>
                  <th className="py-3.5 px-3">Off-Session Status</th>
                  <th className="py-3.5 px-5 text-right">Admin Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {displayedAllocations.map((alloc) => {
                  const isVerified = alloc.verification_status === "paid";
                  const isPaid = alloc.processing_status === "paid";
                  const isScheduled =
                    alloc.processing_status === "scheduled" &&
                    Boolean(alloc.scheduled_charge_at);
                  const rowSavedCurrency = normalizeCurrency(alloc.currency);
                  const rowSavedCategory = normalizeGrantCategory(
                    alloc.grant_category
                  );
                  const draftFee =
                    customerFees[alloc.id] ?? alloc.processing_amount_ngn;
                  const draftCurrency =
                    customerCurrencies[alloc.id] ?? rowSavedCurrency;
                  const draftCategory =
                    customerCategories[alloc.id] ?? rowSavedCategory;
                  const isDirty =
                    draftFee !== alloc.processing_amount_ngn ||
                    draftCurrency !== rowSavedCurrency ||
                    (isGrantMode && draftCategory !== rowSavedCategory);
                  const displayName = alloc.bn_name || alloc.full_name;

                  return (
                    <tr
                      key={alloc.id}
                      className="hover:bg-slate-50/70 transition"
                    >
                      <td className="py-4 px-5">
                        <div className="font-semibold text-slate-900">
                          {alloc.full_name || displayName}
                        </div>
                        {isGrantMode && alloc.bn_name && (
                          <div className="text-xs font-semibold text-[#1B7339]">
                            Bank Name: {alloc.bn_name}
                          </div>
                        )}
                        <div className="text-xs text-slate-500">
                          {isGrantMode ? (
                            <span className="font-medium text-emerald-800">
                              SMS: {alloc.phone || "No phone"}
                            </span>
                          ) : (
                            <>
                              {alloc.email}
                              {alloc.phone ? ` • ${alloc.phone}` : ""}
                            </>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-600/20">
                            IP: {alloc.ip_country || "Detecting..."}
                            {alloc.ip_address ? ` (${alloc.ip_address})` : ""}
                          </span>
                        </div>
                        {!isGrantMode && (
                          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                            {getLandZoneById(alloc.land_zone).name}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-3">
                        {isGrantMode ? (
                          <div>
                            <div className="mb-1">
                              <select
                                value={draftCategory}
                                onChange={(e) => {
                                  const nextCat = normalizeGrantCategory(
                                    e.target.value
                                  );
                                  setCustomerCategories((prev) => ({
                                    ...prev,
                                    [alloc.id]: nextCat,
                                  }));
                                  setCustomerFees((prev) => ({
                                    ...prev,
                                    [alloc.id]:
                                      getAdminConfiguredCategoryFee(nextCat),
                                  }));
                                }}
                                className="rounded-md border border-[#1B7339]/30 bg-[#F1FFF8] px-2 py-0.5 text-[11px] font-bold text-[#1B7339] focus:border-[#1B7339] focus:outline-hidden"
                              >
                                {GRANT_CATEGORIES.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="font-mono text-xs font-bold text-[#1B7339]">
                              BN: {alloc.bn_number || "N/A"}
                            </div>
                            <div className="font-mono text-xs text-slate-600 mt-0.5">
                              Alloc: {alloc.allocation_number || "N/A"}
                            </div>
                            {alloc.potential_grant_amount !== null &&
                              alloc.potential_grant_amount !== undefined && (
                                <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                                  Award:{" "}
                                  {formatMoney(
                                    alloc.potential_grant_amount,
                                    rowSavedCurrency
                                  )}
                                </div>
                              )}
                          </div>
                        ) : (
                          <div>
                            <div className="font-medium text-slate-800">
                              {alloc.acres} Acres
                            </div>
                            <div className="text-xs text-slate-500">
                              Age: {alloc.age} yrs
                            </div>
                          </div>
                        )}
                      </td>

                      {isGrantMode && (
                        <td className="py-4 px-3">
                          <div className="text-xs font-semibold text-slate-900">
                            {alloc.state_of_residence || "Nigeria"}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            Income:{" "}
                            <strong>
                              {alloc.monthly_income !== null &&
                                alloc.monthly_income !== undefined
                                ? formatMoney(
                                  alloc.monthly_income,
                                  rowSavedCurrency
                                )
                                : "N/A"}
                            </strong>
                          </div>
                        </td>
                      )}

                      <td className="py-4 px-3">
                        {alloc.stripe_payment_method_id ? (
                          <div>
                            <div className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                              <CreditCard className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="uppercase text-xs font-bold">
                                {alloc.card_brand}
                              </span>
                              <span className="font-mono text-xs">
                                •••• {alloc.card_last4}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 truncate max-w-[130px]">
                              {alloc.stripe_payment_method_id}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Not setup yet
                          </span>
                        )}
                      </td>

                      {/* Payment Access Link / Card Validation Column */}
                      <td className="py-4 px-3">
                        {isVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {formatMoney(
                              alloc.verification_amount_ngn,
                              rowSavedCurrency
                            )}{" "}
                            Paid
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleCopyPaymentLink(alloc)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1B7339] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#14592c] transition cursor-pointer"
                              >
                                {copiedLinkId === alloc.id ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    <span>Link Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy Payment Link</span>
                                  </>
                                )}
                              </button>

                              <Link
                                href={`/alloc/${alloc.id}`}
                                target="_blank"
                                title="Preview user's personalized selection checkout page"
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                            <span className="text-[10px] text-slate-500">
                              {alloc.grant_selected
                                ? "Selection Link Active"
                                : "Click to activate & copy URL"}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Per-Customer Editable Currency & Fee Column */}
                      <td className="py-4 px-3">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={draftCurrency}
                            onChange={(e) =>
                              setCustomerCurrencies((prev) => ({
                                ...prev,
                                [alloc.id]: normalizeCurrency(e.target.value),
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-slate-50 py-1.5 px-2 text-xs font-bold text-slate-800 focus:border-emerald-600 focus:outline-hidden"
                          >
                            {SUPPORTED_CURRENCIES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code}
                              </option>
                            ))}
                          </select>

                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={draftFee}
                            onChange={(e) =>
                              setCustomerFees((prev) => ({
                                ...prev,
                                [alloc.id]: Number(e.target.value),
                              }))
                            }
                            placeholder="Enter amount"
                            className="w-24 rounded-lg border border-slate-300 bg-white py-1.5 px-2.5 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                          />

                          {isDirty && (
                            <button
                              type="button"
                              disabled={savingCustomerId === alloc.id}
                              onClick={() =>
                                handleSaveCustomerOverride(alloc.id, true)
                              }
                              title="Save custom currency & fee for this customer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {savingCustomerId === alloc.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Check className="h-3 w-3" />
                              )}
                              <span>Save</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-3">
                        {isPaid ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {formatMoney(
                                alloc.processing_amount_ngn,
                                rowSavedCurrency
                              )}{" "}
                              ({rowSavedCurrency}) Charged
                            </span>
                            {alloc.processing_payment_intent_id && (
                              <div className="mt-0.5 text-[11px] font-mono text-slate-400">
                                {alloc.processing_payment_intent_id}
                              </div>
                            )}
                          </div>
                        ) : isScheduled && alloc.scheduled_charge_at ? (
                          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                            <Clock className="h-3.5 w-3.5 text-amber-700 animate-pulse" />
                            <span>Auto in </span>
                            <RowCountdown
                              scheduledChargeAt={alloc.scheduled_charge_at}
                              onTrigger={fetchDashboard}
                            />
                          </div>
                        ) : isVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            Ready ({draftCurrency})
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Awaiting card setup
                          </span>
                        )}
                        {alloc.last_error && (
                          <div className="mt-1 text-xs text-red-600">
                            {alloc.last_error}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-5 text-right">
                        {alloc.stripe_payment_method_id || isVerified ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={chargingId === alloc.id}
                              onClick={() => handleManualCharge(alloc)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
                            >
                              {chargingId === alloc.id ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>Processing...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="h-3.5 w-3.5" />
                                  <span>
                                    Charge{" "}
                                    {formatMoney(draftFee, draftCurrency)}
                                  </span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => openManualChargeModal(alloc)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
                              <span>Manual Charge</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setTxCustomerFilterId(alloc.id);
                                document
                                  .getElementById("transaction-history-section")
                                  ?.scrollIntoView({ behavior: "smooth" });
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            >
                              <Clock className="h-3.5 w-3.5 text-slate-500" />
                              <span>History</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openGenerateLinkModal(alloc)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
                          >
                            <Link2 className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Generate Payment Link</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transaction History Ledger Section */}
      <div
        id="transaction-history-section"
        className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
      >
        <div className="border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-600" />
              Transaction History Ledger ({transactions.length})
            </h3>
            <p className="text-xs text-slate-500">
              Complete log of every card validation charge, automatic timer
              charge, manual admin charge, and failed attempt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {txCustomerFilterId && (
              <button
                type="button"
                onClick={() => setTxCustomerFilterId(null)}
                className="rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 cursor-pointer"
              >
                Showing 1 Customer &times; Clear
              </button>
            )}
            {[
              { id: "all" as const, label: "All Transactions" },
              { id: "allocation_fee" as const, label: "Form / Allocation / Manual" },
              { id: "validation" as const, label: "Card Validations" },
              { id: "failed" as const, label: "Failed" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTxFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${txFilter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const filteredTx = transactions.filter((tx) => {
            if (
              txCustomerFilterId &&
              tx.allocation_id !== txCustomerFilterId
            ) {
              return false;
            }
            if (txFilter === "failed") return tx.status === "failed";
            if (txFilter === "allocation_fee")
              return tx.charge_type === "allocation_fee";
            if (txFilter === "validation")
              return tx.charge_type === "validation";
            return true;
          });

          if (filteredTx.length === 0) {
            return (
              <div className="py-12 text-center px-4 text-xs text-slate-500">
                No transactions match the current filter yet.
              </div>
            );
          }

          return (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">Date &amp; Time</th>
                    <th className="py-3 px-3">Customer &amp; IP Location</th>
                    <th className="py-3 px-3">Charge Type / Trigger</th>
                    <th className="py-3 px-3">Gateway &amp; Card</th>
                    <th className="py-3 px-3">Amount Billed</th>
                    <th className="py-3 px-5 text-right">
                      Status &amp; Reference
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredTx.map((tx) => {
                    const isSuccess = tx.status === "succeeded";
                    const triggerLabel =
                      tx.trigger_source === "checkout_validation"
                        ? "Initial Checkout Validation"
                        : tx.trigger_source === "immediate"
                          ? "Immediate Auto-Charge (0s)"
                          : tx.trigger_source === "timer"
                            ? "Auto Timer Charge"
                            : "Admin Manual Charge";

                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-slate-50/70 transition"
                      >
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {new Date(tx.created_at).toLocaleDateString()}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {new Date(tx.created_at).toLocaleTimeString()}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-slate-900">
                            {tx.customer_name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {tx.customer_email}
                            {tx.ip_country ? ` • ${tx.ip_country}` : ""}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${tx.charge_type === "validation"
                              ? "bg-sky-50 text-sky-800"
                              : "bg-emerald-50 text-emerald-800"
                              }`}
                          >
                            {tx.charge_type === "validation"
                              ? "Card Validation"
                              : "Form / Allocation / Manual"}
                          </span>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {triggerLabel}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-semibold uppercase text-slate-800">
                            {tx.gateway} &bull; {tx.card_brand || "CARD"} ••••{" "}
                            {tx.card_last4 || "****"}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <span className="text-sm font-bold text-slate-900">
                            {formatMoney(tx.amount, tx.currency)}
                          </span>{" "}
                          <span className="font-semibold text-slate-500">
                            ({tx.currency})
                          </span>
                        </td>

                        <td className="py-3.5 px-5 text-right">
                          {isSuccess ? (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Succeeded
                              </span>
                              {tx.reference_id && (
                                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                                  {tx.reference_id}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                                Failed
                              </span>
                              {tx.error_message && (
                                <div className="mt-0.5 text-[10px] text-red-600 max-w-[200px] ml-auto truncate">
                                  {tx.error_message}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      {/* MODAL 1: GENERATE USER-SPECIFIC SELECTION & PAYMENT ACCESS LINK */}
      {linkModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F1FFF8] px-2.5 py-0.5 text-[11px] font-bold text-[#1B7339]">
                  User-Specific Grant Selection &amp; Checkout Link
                </span>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  {linkModalUser.bn_name || linkModalUser.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {linkModalUser.bn_number
                    ? `BN: ${linkModalUser.bn_number} • Alloc: ${linkModalUser.allocation_number || "N/A"}`
                    : linkModalUser.email}{" "}
                  &bull; SMS: {linkModalUser.phone || "N/A"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkModalUser(null)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleConfirmGeneratePaymentLink}
              className="mt-5 space-y-4"
            >
              <div className="rounded-xl border border-emerald-200 bg-[#F1FFF8] p-3.5 text-xs text-slate-800 space-y-1">
                <div className="font-bold text-[#1B7339]">
                  What the applicant sees when they click this link:
                </div>
                <p className="italic text-slate-700">
                  &ldquo;{linkModalUser.bn_name || linkModalUser.full_name}, you
                  have been selected! Make the form payment of{" "}
                  <strong>
                    {formatMoney(
                      Number(linkModalFee) || 0,
                      linkModalCurrency
                    )}{" "}
                    ({linkModalCurrency})
                  </strong>
                  &rdquo;
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Grant Allocation
                  </label>
                  <select
                    value={linkModalCategory}
                    onChange={(e) => {
                      const nextCat = normalizeGrantCategory(e.target.value);
                      setLinkModalCategory(nextCat);
                      setLinkModalFee(
                        String(getAdminConfiguredCategoryFee(nextCat))
                      );
                    }}
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-xs font-bold text-[#1B7339] focus:border-emerald-600 focus:outline-hidden"
                  >
                    {GRANT_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Currency
                  </label>
                  <select
                    value={linkModalCurrency}
                    onChange={(e) =>
                      setLinkModalCurrency(normalizeCurrency(e.target.value))
                    }
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol.trim()})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Form Payment ({linkModalCurrency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={linkModalFee}
                    onChange={(e) => setLinkModalFee(e.target.value)}
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Unique Checkout URL for{" "}
                  {linkModalUser.bn_name || linkModalUser.full_name}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={getUserSpecificCheckoutUrl(linkModalUser.id)}
                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700"
                  />
                  <Link
                    href={`/alloc/${linkModalUser.id}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open</span>
                  </Link>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLinkModalUser(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={generatingLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B7339] px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#14592c] disabled:opacity-50 cursor-pointer"
                >
                  {generatingLink ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Updating &amp; Copying...</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Save Amount &amp; Copy Payment Link</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: MANUALLY ADD APPLICANT TO GRANT OR LAND ALLOCATION LIST */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-8">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Manual Admin Entry
                </span>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  Add Person to{" "}
                  {addTemplateMode === "grant_application"
                    ? "CAC Grant List"
                    : "Land Allocation List"}
                </h3>
                <p className="text-xs text-slate-500">
                  Creates the applicant record and immediately copies their
                  personalized payment link to your clipboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setAddTemplateMode("grant_application")}
                className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${addTemplateMode === "grant_application"
                  ? "bg-[#1B7339] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                CAC Grant Applicant
              </button>
              <button
                type="button"
                onClick={() => setAddTemplateMode("land_allocation")}
                className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${addTemplateMode === "land_allocation"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                Land Allocation Applicant
              </button>
            </div>

            <form
              onSubmit={handleManualAddApplicant}
              className="mt-4 space-y-3.5"
            >
              {addTemplateMode === "grant_application" ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Grant Allocation Category *
                    </label>
                    <select
                      value={newGrantCategory}
                      onChange={(e) => {
                        const nextCat = normalizeGrantCategory(e.target.value);
                        setNewGrantCategory(nextCat);
                        setNewCustomFee(
                          String(getAdminConfiguredCategoryFee(nextCat))
                        );
                      }}
                      className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-[#1B7339] focus:border-emerald-600 focus:outline-hidden"
                    >
                      {GRANT_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} (
                          {formatMoney(
                            getAdminConfiguredCategoryFee(cat.id),
                            newCustomCurrency
                          )}
                          )
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Applicant Full Legal Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Adewale Ogunleye"
                        value={newFullName}
                        onChange={(e) => setNewFullName(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bank Name *
                      </label>
                      <select
                        required
                        value={newBnName}
                        onChange={(e) => setNewBnName(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      >
                        <option value="">Select Nigerian Bank...</option>
                        {NIGERIAN_BANKS.map((bank) => (
                          <option key={bank} value={bank}>
                            {bank}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Account Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Bank 4920184"
                        value={newBnNumber}
                        onChange={(e) => setNewBnNumber(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Allocation Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. ALC-2026-1092"
                        value={newAllocationNumber}
                        onChange={(e) => setNewAllocationNumber(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        SMS Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+234 803 000 0000"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        State of Residence *
                      </label>
                      <input
                        type="text"
                        list="admin-states-list"
                        required
                        value={newStateOfResidence}
                        onChange={(e) => setNewStateOfResidence(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                      <datalist id="admin-states-list">
                        {NIGERIA_STATES.map((st) => (
                          <option key={st} value={st} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Monthly Income ({getCurrencySymbol(newCustomCurrency).trim()}
                      ) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={newMonthlyIncome}
                      onChange={(e) => setNewMonthlyIncome(e.target.value)}
                      className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Applicant Full Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chukwudi Nnamdi"
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        placeholder="applicant@example.com"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        placeholder="+234 803 000 0000"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Age
                      </label>
                      <input
                        type="number"
                        min={18}
                        max={120}
                        value={newAge}
                        onChange={(e) => setNewAge(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Country
                      </label>
                      <select
                        value={newCountry}
                        onChange={(e) => setNewCountry(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
                      >
                        {COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Acres
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0.5}
                        value={newAcres}
                        onChange={(e) => setNewAcres(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Land Zone
                      </label>
                      <select
                        value={newLandZone}
                        onChange={(e) => setNewLandZone(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        {LAND_ZONES.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Land Purpose
                      </label>
                      <select
                        value={newLandPurpose}
                        onChange={(e) => setNewLandPurpose(e.target.value)}
                        className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        {LAND_PURPOSES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Checkout Currency
                  </label>
                  <select
                    value={newCustomCurrency}
                    onChange={(e) =>
                      setNewCustomCurrency(normalizeCurrency(e.target.value))
                    }
                    className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol.trim()})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Form / Allocation Fee ({newCustomCurrency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newCustomFee}
                    onChange={(e) => setNewCustomFee(e.target.value)}
                    className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingApplicant}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {addingApplicant ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Adding &amp; Copying Link...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Add Person &amp; Copy Payment Link</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: DEDICATED MANUAL OFF-SESSION CHARGE MODAL */}
      {manualModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Manual Off-Session Card Charge
                </span>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  Charge {manualModalUser.bn_name || manualModalUser.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {manualModalUser.email} &bull;{" "}
                  {manualModalUser.ip_country || manualModalUser.country}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalUser(null)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleProcessModalCharge}
              className="mt-5 space-y-4"
            >
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Saved Payment Method:</span>
                  <span className="font-bold uppercase text-slate-900">
                    {manualModalUser.card_brand || "CARD"} ••••{" "}
                    {manualModalUser.card_last4 || "4242"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Stripe Customer ID:</span>
                  <span className="font-mono text-[11px] text-slate-700">
                    {manualModalUser.stripe_customer_id}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Previous Status:</span>
                  <span className="font-semibold uppercase text-emerald-700">
                    {manualModalUser.processing_status}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  1. Select Charge Currency
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setManualModalCurrency(c.code)}
                      className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${manualModalCurrency === c.code
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                    >
                      {c.code}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  2. Enter Amount to Charge ({manualModalCurrency})
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-500">
                    {getCurrencySymbol(manualModalCurrency).trim()}
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    autoFocus
                    value={manualModalAmount}
                    onChange={(e) => setManualModalAmount(e.target.value)}
                    placeholder="Enter charge amount..."
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-12 pr-16 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-xs font-bold text-slate-400">
                    {manualModalCurrency}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {getCurrencyOption(manualModalCurrency).presets.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setManualModalAmount(String(amt))}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      {formatMoney(amt, manualModalCurrency)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setManualModalUser(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={chargingId === manualModalUser.id}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {chargingId === manualModalUser.id ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Processing Charge...</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>
                        Process{" "}
                        {formatMoney(
                          Number(manualModalAmount) || 0,
                          manualModalCurrency
                        )}{" "}
                        ({manualModalCurrency}) Now
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
