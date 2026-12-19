export type Student = {
  id: string; // student code
  name: string; // Full name (legacy support)
  grade: string; // Class level (legacy support)
  citizen_id?: string | null;
  prefix?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  birth_date?: string | null;
  gender?: string | null;
  nationality?: string | null;
  religion?: string | null;
  height?: number | null;
  weight?: number | null;
  disability?: string | null;
  enrolled_date?: string | null;
  classroom?: string | null;
  allergies?: string | null;
  medical_conditions?: string | null;
  wallet_balance: number; // Thai Baht
  status: string; // 'กำลังศึกษาอยู่' etc.
  created_at: string;
  updated_at: string;
  // Relational joins
  student_addresses?: StudentAddress[];
  student_parents?: StudentParent[];
};

export type StudentAddress = {
  id: string;
  student_id: string;
  house_code?: string | null;
  house_number?: string | null;
  moo?: string | null;
  soi?: string | null;
  road?: string | null;
  sub_district?: string | null;
  district?: string | null;
  province?: string | null;
  zip_code?: string | null;
  created_at: string;
  updated_at: string;
};

export type StudentParent = {
  id: string;
  student_id: string;
  relationship: string;
  citizen_id?: string | null;
  prefix?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  occupation?: string | null;
  salary?: string | null;
  phone_number?: string | null;
  status?: string | null;
  created_at: string;
  updated_at: string;
};

export type TransactionType = 'tuition_payment' | 'shop_sale' | 'wallet_topup' | 'wallet_deduct' | 'wallet_purchase';

export type BaseTransaction = {
  id: string;
  student_id: string | null; // strictly string or null for walk-in
  amount: number; // Thai Baht, 2 decimal places
  transaction_type: TransactionType;
  created_at: string; // ISO 8601
};

export type TuitionPayment = {
  id: string;
  student_id: string;      // 4–5 digit numeric string
  fee_item_ids: string[];
  total_amount: number;    // Thai Baht
  payment_method: 'cash' | 'qr' | 'transfer';
  receipt_number: string;  // e.g. "REC-2568-00001"
  slip_url: string | null;
  cashier_note: string | null;
  svportal_sync_at: string | null;
  created_at: string;
};

export type WalletTopup = BaseTransaction & {
  transaction_type: 'wallet_topup';
  method: 'cash' | 'transfer';
};

export type WalletDeduct = BaseTransaction & {
  transaction_type: 'wallet_deduct';
  reason: string;
};

export type FeeType = {
  id: string;
  name: string;
  amount: number;          // Thai Baht
  academic_year: string;   // e.g. "2568"
  semester: string | null;
  due_date: string | null; // ISO 8601 date
  is_active: boolean;
  created_at: string;
};

export type FeeItem = {
  id: string;
  student_id: string;      // strictly string (4-5 digit numeric string)
  fee_type_id: string;
  fee_type?: FeeType;      // joined
  amount: number;          // Thai Baht
  status: 'unpaid' | 'paid' | 'waived';
  svportal_ref: string | null;
  created_at: string;      // ISO 8601
  updated_at: string;      // ISO 8601
};

export type Product = {
  id: string;
  name: string;
  price: number;          // Thai Baht, 2 decimal places
  category: string | null;
  stock_qty: number;
  barcode: string | null;
  is_active: boolean;
  created_at: string;     // ISO 8601
  updated_at: string;     // ISO 8601
};

export type CartItem = {
  product: Product;
  quantity: number;
  subtotal: number;       // Thai Baht — product.price * quantity
};

export type ShopTransaction = {
  id: string;
  student_id: string | null;   // 4–5 digit numeric string, null for walk-in
  items: CartItem[];           // jsonb snapshot
  total_amount: number;        // Thai Baht
  payment_method: 'cash' | 'wallet';
  cashier_note: string | null;
  created_at: string;
};

export type Transaction = TuitionPayment | ShopTransaction | WalletTopup | WalletDeduct;

export type AppUser = {
  id: string;
  full_name: string;
  role: 'admin' | 'executive' | 'teacher' | 'academic staff' | 'non-academic staff' | 'cashier';
  is_active: boolean;
  assigned_features: string[];
  created_at: string;
  personnel_id?: string | null;
  personnel?: Personnel | null;
  auth_users?: { email?: string };
};

export type AuditLog = {
  id: string;
  user_id: string | null;
  user_name: string | null;
  action: string;
  table_name: string;
  record_id: string;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
};

export type DailySummary = {
  date: string;              // ISO 8601 date
  total_received: number;    // Thai Baht
  tuition_count: number;
  tuition_amount: number;    // Thai Baht
  shop_count: number;
  shop_amount: number;       // Thai Baht
  topup_count: number;
  topup_amount: number;      // Thai Baht
};

export type WalletAccount = {
  id: string;
  student_id: string;           // 4–5 digit numeric string
  balance: number;              // Thai Baht, 2 decimal places, never negative
  daily_limit: number | null;   // Thai Baht, null = no limit
  card_uid: string | null;      // NFC UID hex string, e.g. "A3F2C1B0"
  is_active: boolean;
  created_at: string;           // ISO 8601
  updated_at: string;           // ISO 8601
};

export type WalletTransaction = {
  id: string;
  student_id: string;           // 4–5 digit numeric string
  type: 'topup' | 'purchase' | 'refund' | 'adjustment';
  amount: number;               // Thai Baht, always positive
  balance_before: number;       // Thai Baht, snapshot
  balance_after: number;        // Thai Baht, snapshot
  channel: 'counter' | 'svportal' | 'system' | null;
  reference_id: string | null;
  svportal_ref: string | null;
  cashier_note: string | null;
  created_at: string;           // ISO 8601
};

export type DailySpendTracking = {
  id: string;
  student_id: string;           // 4–5 digit numeric string
  spend_date: string;           // ISO 8601 date
  total_spent: number;          // Thai Baht
};

export type GoogleBackupPayload = {
  transaction_id: string;
  timestamp: string; // ISO 8601
  student_id: string | null; // strictly string (4-5 digit numeric string)
  transaction_type: TransactionType;
  amount: number; // Thai Baht, 2 decimal places
  description: string;
  receipt_url?: string;
};

// ==========================================
// Website Content Management Tables
// ==========================================

export type Personnel = {
  id: string;
  name_th: string;
  name_en: string;
  position_th: string;
  position_en: string;
  category: string; // 'executive', 'teacher', 'staff'
  image_url: string;
  bio_th: string | null;
  bio_en: string | null;
  email?: string | null;
  phone?: string | null;
  line_id?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  tiktok_url?: string | null;
  linkedin_url?: string | null;
  office_room?: string | null;
  card_bio?: string | null;
  education_history?: string | null;
  experience_history?: string | null;
  academic_year?: string | null;
  card_issue_date?: string | null;
  card_expire_date?: string | null;
  social_links?: Record<string, string> | null;
  user_id?: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  app_user?: AppUser | null;
};

export type News = {
  id: string;
  title_th: string;
  title_en: string;
  content_th: string;
  content_en: string;
  cover_image_url: string | null;
  album_id: string | null;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Album = {
  id: string;
  title_th: string;
  title_en: string;
  description_th: string | null;
  description_en: string | null;
  cover_image_url: string | null;
  event_date: string;
  created_at: string;
  updated_at: string;
};

export type AlbumPhoto = {
  id: string;
  album_id: string;
  image_url: string;
  caption_th: string | null;
  caption_en: string | null;
  sort_order: number;
  created_at: string;
};

export type CalendarCategory = 
  | 'academic' 
  | 'activity' 
  | 'holiday' 
  | 'duty' 
  | 'meeting' 
  | 'administrative' 
  | 'other';

export type CalendarEvent = {
  id: string;
  title_th: string;
  title_en?: string | null;
  start_date: string;
  end_date: string | null;
  is_holiday: boolean;
  category: CalendarCategory;
  description?: string | null;
  location?: string | null;
  target_role?: string | null; // 'all' | 'teacher' | 'academic staff' | 'executive' | 'parent'
  assigned_personnel_ids?: string[] | null;
  assigned_personnel?: Array<{ id: string; name_th: string; role?: string; user_id?: string }> | null;
  is_duty?: boolean;
  duty_type?: 'morning_gate' | 'evening_gate' | 'canteen' | 'holiday_watch' | 'academic_duty' | 'other' | null;
  publish_to_web?: boolean;
  color_code?: string | null;
  action_url?: string | null;
  notification_dispatched_at?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
};

export type Document = {
  id: string;
  title_th: string;
  title_en: string;
  file_url: string;
  category: string; // 'form', 'policy', etc.
  file_type: string; // 'pdf', 'docx', etc.
  file_size_bytes: number | null;
  created_at: string;
  updated_at: string;
};

// ==========================================
// SV-Forms Builder & Multilingual System
// ==========================================

export type SupportedLang = 'th' | 'en' | 'zh';

export type MultiLangText = {
  th: string;
  en?: string;
  zh?: string;
};

export type SectionJumpTarget = 'next' | 'submit' | string;

export type FormFieldOption = {
  value: string;
  label: MultiLangText;
  next_section?: SectionJumpTarget;
};

export type FormFieldType = 
  | 'text' 
  | 'textarea' 
  | 'number' 
  | 'radio' 
  | 'checkbox' 
  | 'select' 
  | 'date' 
  | 'time' 
  | 'file_upload' 
  | 'rating' 
  | 'section_header'
  | 'image'
  | 'info_text';

export type FormField = {
  id: string;
  form_id: string;
  field_key: string;
  label: MultiLangText;
  help_text?: MultiLangText | null;
  field_type: FormFieldType;
  is_required: boolean;
  options?: FormFieldOption[] | null;
  validation?: Record<string, any> | null;
  quiz_config?: QuestionQuizConfig | null;
  image_url?: string | null;
  sort_order: number;
  width: 'full' | 'half';
  created_at?: string;
};

export interface QuestionQuizConfig {
  points?: number; // คะแนนของข้อนี้ (เช่น 1, 2)
  correct_answers?: string[]; // คำตอบที่ถูกต้อง (เช่น opt_1 หรือข้อความคำตอบ)
  explanation?: MultiLangText | null; // คำอธิบายเฉลย
  grading_rubric?: string | null; // หลักแนวคำตอบ / รูบริกการให้คะแนนสำหรับข้อเขียน (ให้ AI ช่วยวิเคราะห์)
  enable_search_grounding?: boolean; // ให้น้องฟ้าค้นหา Google Search เพื่อตรวจสอบข้อเท็จจริง
}

export interface AntiCheatConfig {
  enabled?: boolean; // เปิดระบบป้องกันการทุจริต
  enforce_fullscreen?: boolean; // บังคับเต็มหน้าจอ
  detect_tab_switch?: boolean; // ตรวจจับการสลับแท็บ/หน้าต่าง
  max_tab_switches?: number; // สลับหน้าจอได้สูงสุดกี่ครั้ง
  block_clipboard?: boolean; // ปิดกั้น Copy / Cut / Paste
  block_right_click?: boolean; // ปิดกั้นคลิกขวา
  block_keyboard_shortcuts?: boolean; // ปิดกั้นคีย์ลัดตรวจสอบและคัดลอก
  prevent_text_selection?: boolean; // ป้องกันการไฮไลต์ข้อความ
  auto_submit_on_violation?: boolean; // ส่งข้อสอบอัตโนมัติเมื่อทำผิดกฎเกินกำหนด
}

export interface QuizSettings {
  is_quiz: boolean; // เปิดโหมดข้อสอบ
  exam_language?: SupportedLang; // ภาษาตายตัวของวิชาที่ออกข้อสอบ (เช่น th, en, zh) ปิดโหมด 3 ภาษา
  time_limit_minutes?: number | null; // เวลาทำข้อสอบ (นาที, null = ไม่จำกัด)
  passing_score_percentage?: number; // เกณฑ์ผ่าน (%)
  shuffle_questions?: boolean; // สลับลำดับข้อสอบ
  shuffle_options?: boolean; // สลับชอยส์
  show_score_immediately?: boolean; // แจ้งคะแนนหลังส่งทันที
  show_correct_answers?: boolean; // แสดงเฉลยหลังส่ง
  max_attempts?: number; // จำนวนครั้งที่อนุญาตให้ทำ
  anti_cheat: AntiCheatConfig; // การตั้งค่าระบบป้องกันการทุจริต
}

export type FormDefinition = {
  id: string;
  slug: string;
  title: MultiLangText;
  description?: MultiLangText | null;
  banner_url?: string | null;
  category: string;
  access_type: 'public' | 'internal_all' | 'internal_teacher';
  is_published: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  max_responses?: number | null;
  response_count: number;
  allow_multiple: boolean;
  thank_you_title?: MultiLangText | null;
  thank_you_message?: MultiLangText | null;
  notify_emails?: string[] | null;
  quiz_settings?: QuizSettings | null;
  created_by?: string | null;
  collaborator_ids?: string[] | null;
  creator?: {
    id: string;
    name_th: string;
    position_th?: string;
    email?: string | null;
    image_url?: string | null;
  } | null;
  collaborators?: {
    id: string;
    name_th: string;
    position_th?: string;
    email?: string | null;
    image_url?: string | null;
  }[] | null;
  is_owner?: boolean;
  can_manage_permissions?: boolean;
  can_edit?: boolean;
  created_at: string;
  updated_at: string;
  fields?: FormField[];
};

export interface ProctorViolationItem {
  type: 'tab_switch' | 'fullscreen_exit' | 'copy_attempt' | 'paste_attempt' | 'context_menu' | 'shortcut_attempt' | 'window_blur' | 'dev_tools';
  timestamp: string;
  details?: string;
}

export interface ProctoringLog {
  integrity_status?: 'clean' | 'suspicious' | 'flagged'; // ปลอดภัย, มีข้อสงสัย, น่าสงสัยสูง
  tab_switch_count: number;
  fullscreen_exit_count: number;
  copy_attempt_count: number;
  total_away_seconds: number;
  violations: ProctorViolationItem[];
  started_at: string;
  ended_at?: string;
  submitted_at?: string;
  device_info?: {
    user_agent?: string;
    screen_resolution?: string;
    is_mobile?: boolean;
  };
}

export interface QuizSubmissionScore {
  total_score: number;
  max_score: number;
  percentage: number;
  passed: boolean;
  time_spent_seconds: number;
  submitted_at: string;
  breakdown: Record<string, {
    field_key: string;
    points_awarded: number;
    max_points: number;
    is_correct: boolean;
    student_answer: any;
    correct_answers?: string[];
    explanation?: string;
    teacher_score?: number | null;
    teacher_comment?: string | null;
    ai_evaluation?: {
      suggested_points: number;
      max_points: number;
      feedback: string;
      key_points_covered: string[];
      key_points_missed: string[];
      evaluated_at: string;
    } | null;
    graded_by?: 'auto' | 'ai_assisted' | 'teacher' | null;
  }>;
}

export type FormResponse = {
  id: string;
  form_id: string;
  respondent_id?: string | null;
  respondent_email?: string | null;
  respondent_ip?: string | null;
  submission_lang: SupportedLang;
  answers: Record<string, any>;
  attachments?: string[] | null;
  quiz_score?: QuizSubmissionScore | null;
  proctor_log?: ProctoringLog | null;
  submitted_at: string;
};

export * from './academic';
