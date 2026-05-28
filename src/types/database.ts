export type UserRole = 'owner' | 'receptionist' | 'mechanic' | 'admin'
export type ContactChannel = 'call' | 'sms' | 'email'
export type CommunicationDirection = 'inbound' | 'outbound'
export type CommunicationStatus = 'pending' | 'sent' | 'delivered' | 'failed' | 'answered' | 'no_answer'
export type ServiceStatus =
  | 'scheduled'
  | 'reminded'
  | 'checked_in'
  | 'in_progress'
  | 'awaiting_approval'
  | 'approved'
  | 'client_notified'
  | 'awaiting_client'
  | 'client_approved'
  | 'returned'
  | 'survey_sent'
  | 'completed'
  | 'cancelled'
export type SurveyRating = '1' | '2' | '3' | '4' | '5'
export type ModuleCategory = 'communication' | 'service' | 'analytics' | 'workflow'
export type LanguageCode = 'fr' | 'en' | 'es'
export type NotificationType = 'reminder' | 'survey' | 'approval_request' | 'client_notification' | 'google_review'

export interface IndustryProfile {
  id: string
  slug: string
  name_fr: string
  name_en: string
  name_es: string
  icon: string | null
  modules_default: string[]
  config_default: Record<string, unknown>
  sort_order: number
  created_at: string
}

export interface Module {
  id: string
  slug: string
  name_fr: string
  name_en: string
  name_es: string
  description_fr: string | null
  description_en: string | null
  description_es: string | null
  category: ModuleCategory
  is_core: boolean
  requires: string[]
  config_schema: Record<string, unknown>
  sort_order: number
  created_at: string
}

export interface Entrepreneur {
  id: string
  business_name: string
  industry_profile_id: string | null
  email: string
  phone: string | null
  address: string | null
  city: string | null
  country: string
  timezone: string
  locale: LanguageCode
  agent_language: LanguageCode
  logo_url: string | null
  google_review_url: string | null
  google_calendar_id: string | null
  twilio_phone_number: string | null
  forwarding_phone_number: string | null
  vapi_assistant_id: string | null
  stripe_customer_id: string | null
  subscription_plan: string
  subscription_ends_at: string | null
  is_active: boolean
  onboarding_completed: boolean
  created_at: string
  updated_at: string
}

export interface EntrepreneurModule {
  id: string
  entrepreneur_id: string
  module_slug: string
  is_active: boolean
  config: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface EntrepreneurUser {
  id: string
  entrepreneur_id: string
  auth_user_id: string
  role: UserRole
  first_name: string
  last_name: string
  email: string
  phone: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Client {
  id: string
  entrepreneur_id: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  preferred_channel: ContactChannel
  preferred_language: LanguageCode
  notes: string | null
  google_review_sent: boolean
  google_review_at: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ServiceType {
  id: string
  entrepreneur_id: string
  code: string | null
  name_fr: string
  name_en: string | null
  name_es: string | null
  description_fr: string | null
  estimated_duration: number
  default_price: number | null
  requires_quote: boolean
  requires_approval: boolean
  checklist_template_id: string | null
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface Appointment {
  id: string
  entrepreneur_id: string
  client_id: string
  service_type_id: string | null
  assigned_user_id: string | null
  scheduled_at: string
  duration_minutes: number
  google_calendar_event_id: string | null
  notes: string | null
  problem_description: string | null
  reminder_24h_sent: boolean
  reminder_48h_sent: boolean
  status: ServiceStatus
  cancelled_at: string | null
  cancellation_reason: string | null
  created_via: string
  vapi_call_id: string | null
  // Véhicule — référence + snapshot dénormalisé
  vehicle_id: string | null
  vehicle_make: string | null
  vehicle_model: string | null
  vehicle_version: string | null
  vehicle_year: number | null
  vehicle_license_plate: string | null
  vehicle_vin: string | null
  created_at: string
  updated_at: string
}

export interface Vehicle {
  id: string
  entrepreneur_id: string
  client_id: string
  make: string
  model: string | null
  version: string | null
  year: number | null
  license_plate: string | null
  vin: string | null
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Service {
  id: string
  appointment_id: string
  entrepreneur_id: string
  client_id: string
  assigned_user_id: string | null
  bay_label: string | null
  status: ServiceStatus
  checked_in_at: string | null
  checked_in_by: string | null
  work_started_at: string | null
  work_completed_at: string | null
  approved_at: string | null
  approved_by: string | null
  client_notified_at: string | null
  returned_at: string | null
  returned_by: string | null
  progress_percent: number
  quote_amount: number | null
  final_amount: number | null
  entrepreneur_notes: string | null
  mechanic_summary: string | null
  created_at: string
  updated_at: string
}

export interface ChecklistTemplate {
  id: string
  entrepreneur_id: string
  name: string
  description: string | null
  is_default: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ChecklistTemplateItem {
  id: string
  template_id: string
  label: string
  description: string | null
  requires_note: boolean
  sort_order: number
  created_at: string
}

export interface AppointmentServiceType {
  id: string
  appointment_id: string
  service_type_id: string
  sort_order: number
  created_at: string
}

export interface ServiceChecklistItem {
  id: string
  service_id: string
  template_item_id: string | null
  label: string
  section_label: string | null
  is_checked: boolean
  mechanic_note: string | null
  checked_at: string | null
  checked_by: string | null
  sort_order: number
  created_at: string
}

export interface FaqEntry {
  id: string
  entrepreneur_id: string
  question_fr: string
  question_en: string | null
  question_es: string | null
  answer_fr: string
  answer_en: string | null
  answer_es: string | null
  tags: string[]
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Communication {
  id: string
  entrepreneur_id: string
  client_id: string | null
  appointment_id: string | null
  service_id: string | null
  channel: ContactChannel
  direction: CommunicationDirection
  status: CommunicationStatus
  notification_type: NotificationType | null
  subject: string | null
  body: string | null
  language: LanguageCode
  external_id: string | null
  vapi_call_id: string | null
  twilio_sid: string | null
  resend_id: string | null
  duration_seconds: number | null
  transcript: string | null
  scheduled_at: string | null
  sent_at: string | null
  delivered_at: string | null
  failed_reason: string | null
  created_at: string
}

export interface Survey {
  id: string
  entrepreneur_id: string
  service_id: string
  client_id: string
  channel: ContactChannel
  sent_at: string | null
  responded_at: string | null
  rating: SurveyRating | null
  comment: string | null
  wants_callback: boolean
  callback_completed: boolean
  google_review_sent: boolean
  google_review_at: string | null
  created_at: string
}

export interface InvoiceLineItem {
  label: string
  qty: number
  unit_price: number
  total: number
}

export interface Invoice {
  id: string
  entrepreneur_id: string
  client_id: string
  service_id: string | null
  appointment_id: string | null
  invoice_number: string
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled'
  issued_at: string
  due_at: string | null
  paid_at: string | null
  line_items: InvoiceLineItem[]
  subtotal: number
  tax_rate: number
  tax_amount: number
  total: number
  notes: string | null
  created_at: string
  updated_at: string
}

export interface ServiceProgress {
  service_id: string
  entrepreneur_id: string
  status: ServiceStatus
  progress_percent: number
  assigned_user_id: string | null
  mechanic_name: string | null
  bay_label: string | null
  scheduled_at: string
  problem_description: string | null
  client_name: string
  client_phone: string | null
  total_items: number
  completed_items: number
  checklist_progress_percent: number
  work_started_at: string | null
  work_completed_at: string | null
  updated_at: string
}
