export type VerificationStatus = "pending" | "paid" | "failed";
export type ProcessingStatus = "pending" | "scheduled" | "paid" | "failed";
export type CurrencyCode = "NGN" | "USD" | "GBP" | "EUR" | "UAE";
export type PaymentGatewayMode = "auto" | "paystack" | "stripe";
export type ActiveTemplateMode = "land_allocation" | "grant_application";
export type GrantCategoryId = "agro" | "tech" | "fashion" | "creatives";

export interface AdminSettings {
  id: number;
  active_template: ActiveTemplateMode; // Controls pre-checkout public template & admin dashboard mode
  currency: CurrencyCode;
  payment_gateway: PaymentGatewayMode; // auto = Paystack Card-Only for NGN/Verve, Stripe for USD/GBP/EUR/UAW
  auto_charge_enabled: boolean;
  charge_delay_seconds: number; // 0 = immediate, 5 = 5s, 300 = 5m, 1200 = 20m
  verification_amount_ngn: number; // Card validation charge in selected currency (default 100)
  processing_amount_ngn: number; // Default Allocation processing / fallback Grant form charge in selected currency

  // Per-Grant Allocation Category Amounts set by Admin
  agro_grant_amount: number;
  tech_grant_amount: number;
  fashion_grant_amount: number;
  creatives_grant_amount: number;

  telegram_alerts_enabled: boolean;
  telegram_bot_token: string;
  telegram_chat_id: string;
  updated_at: string;
}

export interface LandAllocation {
  id: string;
  template_type: ActiveTemplateMode;
  full_name: string;
  email: string;
  phone: string;
  age: number;
  country: string;
  ip_address: string | null;
  ip_country: string | null;
  occupation: string;
  acres: number;
  land_zone: string;
  land_purpose: string;
  currency: CurrencyCode;

  // Grant Application Specific Fields
  grant_category: GrantCategoryId | null;
  bn_name: string | null;
  bn_number: string | null;
  allocation_number: string | null;
  potential_grant_amount: number | null;
  state_of_residence: string | null;
  monthly_income: number | null;
  grant_selected: boolean;

  stripe_customer_id: string | null;
  stripe_setup_intent_id: string | null;
  stripe_payment_method_id: string | null;
  card_brand: string | null;
  card_last4: string | null;

  verification_amount_ngn: number;
  verification_status: VerificationStatus;
  verification_payment_intent_id: string | null;
  verified_at: string | null;

  processing_amount_ngn: number;
  processing_status: ProcessingStatus;
  processing_payment_intent_id: string | null;
  scheduled_charge_at: string | null;
  charged_at: string | null;
  last_error: string | null;

  created_at: string;
}

export type TransactionChargeType = "validation" | "allocation_fee";
export type TransactionTriggerSource =
  | "checkout_validation"
  | "immediate"
  | "timer"
  | "admin_manual";

export interface TransactionLog {
  id: string;
  allocation_id: string;
  customer_name: string;
  customer_email: string;
  ip_country: string | null;
  charge_type: TransactionChargeType;
  trigger_source: TransactionTriggerSource;
  gateway: "stripe" | "paystack";
  card_brand: string | null;
  card_last4: string | null;
  amount: number;
  currency: CurrencyCode;
  status: "succeeded" | "failed";
  reference_id: string | null;
  error_message: string | null;
  created_at: string;
}
