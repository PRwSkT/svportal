'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FormDefinition, FormField, SupportedLang, QuizSubmissionScore, ProctoringLog, ProctorViolationItem } from '@/types';
import { splitFieldsIntoSections, hasActiveBranching, resolveNextSection } from '@/lib/forms/section-branching';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image-compression';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2, AlertCircle, Upload, Star, Check, Globe,
  Lock, ArrowRight, Loader2, RefreshCw, FileText, ChevronRight, ChevronLeft,
  Info, Image as ImageIcon, Search, UserCheck, Shield, ShieldAlert,
  ShieldCheck, Timer, AlertOctagon, Maximize2, Minimize2, Award,
  XCircle, Clock, AlertTriangle, Eye, CheckCircle, X, Shuffle
} from 'lucide-react';

const UI_TEXT: Record<SupportedLang, {
  schoolName: string;
  subTitle: string;
  requiredBadge: string;
  selectPlaceholder: string;
  uploadButton: string;
  uploading: string;
  submitButton: string;
  submitting: string;
  submitSuccessTitle: string;
  submitSuccessDesc: string;
  submitAnother: string;
  internalOnlyTitle: string;
  internalOnlyDesc: string;
  loginButton: string;
  validationError: string;
  submittingAs: string;
  publicGuestBadge: string;
  switchAccount: string;
  nextSection: string;
  prevSection: string;
  sectionLabel: string;
  ofLabel: string;
  ratingLow: string;
  ratingHigh: string;
  inputPlaceholder: string;
  textareaPlaceholder: string;
}> = {
  th: {
    schoolName: 'โรงเรียนสมคิดวิทยา',
    subTitle: 'อ.เมือง จ.ระยอง',
    requiredBadge: 'จำเป็น',
    selectPlaceholder: 'เลือกคำตอบ',
    uploadButton: 'อัปโหลดไฟล์',
    uploading: 'กำลังอัปโหลด...',
    submitButton: 'ส่งแบบประเมิน',
    submitting: 'กำลังส่งข้อมูล...',
    submitSuccessTitle: 'บันทึกคำตอบเรียบร้อยแล้ว',
    submitSuccessDesc: 'ขอขอบคุณที่สละเวลาแบ่งปันความคิดเห็น',
    submitAnother: 'ส่งคำตอบอีกครั้ง',
    internalOnlyTitle: 'สำหรับบุคลากรภายในเท่านั้น',
    internalOnlyDesc: 'กรุณาเข้าสู่ระบบด้วยบัญชี @somkidvittaya.ac.th เพื่อเข้าถึงแบบฟอร์มนี้',
    loginButton: 'เข้าสู่ระบบ',
    validationError: 'กรุณาตอบคำถามที่จำเป็นให้ครบถ้วน',
    submittingAs: 'ลงชื่อเข้าใช้ด้วย',
    publicGuestBadge: '',
    switchAccount: 'เปลี่ยนบัญชี',
    nextSection: 'ถัดไป',
    prevSection: 'ย้อนกลับ',
    sectionLabel: 'ส่วนที่',
    ofLabel: '/',
    ratingLow: 'น้อยที่สุด',
    ratingHigh: 'มากที่สุด',
    inputPlaceholder: 'ระบุคำตอบ...',
    textareaPlaceholder: 'พิมพ์ความคิดเห็นเพิ่มเติม...',
  },
  en: {
    schoolName: 'Somkidvittaya School',
    subTitle: 'Rayong, Thailand',
    requiredBadge: 'Required',
    selectPlaceholder: 'Select an option',
    uploadButton: 'Upload file',
    uploading: 'Uploading...',
    submitButton: 'Submit',
    submitting: 'Submitting...',
    submitSuccessTitle: 'Response Recorded',
    submitSuccessDesc: 'Thank you for taking the time to share your feedback.',
    submitAnother: 'Submit another response',
    internalOnlyTitle: 'Staff Access Only',
    internalOnlyDesc: 'Please sign in with your @somkidvittaya.ac.th account to access this form.',
    loginButton: 'Sign in',
    validationError: 'Please complete all required fields.',
    submittingAs: 'Signed in as',
    publicGuestBadge: '',
    switchAccount: 'Switch',
    nextSection: 'Continue',
    prevSection: 'Back',
    sectionLabel: 'Step',
    ofLabel: '/',
    ratingLow: 'Lowest',
    ratingHigh: 'Highest',
    inputPlaceholder: 'Your answer...',
    textareaPlaceholder: 'Share your thoughts...',
  },
  zh: {
    schoolName: 'Somkidvittaya School',
    subTitle: 'Rayong, Thailand',
    requiredBadge: '必填',
    selectPlaceholder: '请选择',
    uploadButton: '上传文件',
    uploading: '正在上传...',
    submitButton: '提交',
    submitting: '正在提交...',
    submitSuccessTitle: '提交成功',
    submitSuccessDesc: '感谢您抽出宝贵时间提供反馈。',
    submitAnother: '再次填写',
    internalOnlyTitle: '仅限校内人员',
    internalOnlyDesc: '请使用 @somkidvittaya.ac.th 账号登录以访问此表单。',
    loginButton: '登录',
    validationError: '请完成所有必填项目。',
    submittingAs: '当前账号',
    publicGuestBadge: '',
    switchAccount: '切换',
    nextSection: '下一步',
    prevSection: '上一步',
    sectionLabel: '第',
    ofLabel: '/',
    ratingLow: '非常不满意',
    ratingHigh: '非常满意',
    inputPlaceholder: '请输入...',
    textareaPlaceholder: '请输入您的意见或建议...',
  },
};

interface FormViewerProps {
  initialForm: FormDefinition;
  initialFields: FormField[];
  currentUser: { id: string; email: string } | null;
  isDraftPreview?: boolean;
}

function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function shuffleExamFields(
  fields: FormField[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean
): FormField[] {
  if (!shuffleQuestions && !shuffleOptions) {
    return fields;
  }

  // 1. Shuffle options inside choice questions if shuffleOptions is true
  let processedFields = fields.map((f) => {
    if (
      shuffleOptions &&
      ['radio', 'checkbox', 'select'].includes(f.field_type) &&
      Array.isArray(f.options) &&
      f.options.length > 1
    ) {
      return {
        ...f,
        options: shuffleArray(f.options),
      };
    }
    return f;
  });

  if (!shuffleQuestions) {
    return processedFields;
  }

  // 2. Shuffle questions order:
  // Check if form has section headers
  const hasSections = processedFields.some((f) => f.field_type === 'section_header');

  if (hasSections) {
    const result: FormField[] = [];
    let currentHeader: FormField | null = null;
    let currentQuestions: FormField[] = [];

    const flushCurrentSection = () => {
      if (currentHeader) {
        result.push(currentHeader);
      }
      // Check if currentQuestions contains student info / profile fields
      const isStudentInfoSection =
        currentQuestions.length > 0 &&
        currentQuestions.every(
          (q) =>
            ['image', 'info_text'].includes(q.field_type) ||
            (!q.quiz_config?.points &&
              (q.label?.th?.includes('ชื่อ') ||
                q.label?.th?.includes('เลขประจำตัว') ||
                q.label?.th?.includes('นักเรียน') ||
                q.label?.th?.includes('ชั้น') ||
                q.label?.th?.includes('ห้อง')))
        );

      if (isStudentInfoSection) {
        result.push(...currentQuestions);
      } else {
        result.push(...shuffleArray(currentQuestions));
      }
      currentQuestions = [];
    };

    for (const field of processedFields) {
      if (field.field_type === 'section_header') {
        flushCurrentSection();
        currentHeader = field;
      } else {
        currentQuestions.push(field);
      }
    }
    flushCurrentSection();
    return result;
  } else {
    // No section headers:
    // Separate student identification / profile fields at top from actual questions
    const topInfoFields: FormField[] = [];
    const questionFields: FormField[] = [];

    for (const field of processedFields) {
      const isIntro =
        ['image', 'info_text'].includes(field.field_type) ||
        (!field.quiz_config?.points &&
          (field.label?.th?.includes('ชื่อ') ||
            field.label?.th?.includes('เลขประจำตัว') ||
            field.label?.th?.includes('นักเรียน') ||
            field.label?.th?.includes('ชั้น') ||
            field.label?.th?.includes('ห้อง')));

      if (isIntro && questionFields.length === 0) {
        topInfoFields.push(field);
      } else {
        questionFields.push(field);
      }
    }

    return [...topInfoFields, ...shuffleArray(questionFields)];
  }
}

function formatQuizQuestionLabel(label: string, questionIndex: number, isShuffled: boolean): string {
  if (!isShuffled) return label;
  const cleaned = label.replace(/^(?:ข้อ(?:ที่)?\s*\d+[\s.:)\-]*|\d+[\s.:)\-]+\s*)/i, '').trim();
  return `ข้อที่ ${questionIndex}. ${cleaned || label}`;
}

export default function FormViewerClient({
  initialForm,
  initialFields,
  currentUser,
  isDraftPreview = false,
}: FormViewerProps) {
  // Quiz & Anti-Cheat Proctoring States
  const isQuiz = Boolean(initialForm.quiz_settings?.is_quiz);
  const examSubjectLang: SupportedLang = (isQuiz && initialForm.quiz_settings?.exam_language)
    ? initialForm.quiz_settings.exam_language
    : 'th';
  const [lang, setLang] = useState<SupportedLang>(examSubjectLang);
  const [displayFields, setDisplayFields] = useState<FormField[]>(initialFields);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [attachments, setAttachments] = useState<Record<string, string>>({});
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, boolean>>({});

  const antiCheat = initialForm.quiz_settings?.anti_cheat;
  const [examStarted, setExamStarted] = useState(!isQuiz);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(
    initialForm.quiz_settings?.time_limit_minutes
      ? initialForm.quiz_settings.time_limit_minutes * 60
      : null
  );
  const [timeSpentSeconds, setTimeSpentSeconds] = useState<number>(0);
  const [isInFullscreen, setIsInFullscreen] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(0);
  const [copyAttemptCount, setCopyAttemptCount] = useState<number>(0);
  const [fullscreenExitCount, setFullscreenExitCount] = useState<number>(0);
  const [showWarningModal, setShowWarningModal] = useState<boolean>(false);
  const [warningModalReason, setWarningModalReason] = useState<string>('');
  const [quizScoreResult, setQuizScoreResult] = useState<QuizSubmissionScore | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Stale-closure prevention refs for async timers & proctoring auto-submit
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const attachmentsRef = useRef(attachments);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  const timeSpentSecondsRef = useRef(timeSpentSeconds);
  useEffect(() => {
    timeSpentSecondsRef.current = timeSpentSeconds;
  }, [timeSpentSeconds]);

  const executeSubmitRef = useRef<(isForced?: boolean, forcedReason?: string) => Promise<void>>(() => Promise.resolve());

  // Conditional Section Branching State
  const formSections = useMemo(() => splitFieldsIntoSections(displayFields), [displayFields]);
  const isBranchedMode = useMemo(() => hasActiveBranching(displayFields), [displayFields]);
  const [sectionHistory, setSectionHistory] = useState<number[]>([0]);
  const currentSectionIdx = sectionHistory[sectionHistory.length - 1] ?? 0;
  const activeSection = isBranchedMode ? formSections[currentSectionIdx] ?? formSections[0] : null;
  const visibleFields = useMemo(() => {
    if (!isBranchedMode || !activeSection) return displayFields;
    return activeSection.header
      ? [activeSection.header, ...activeSection.fields]
      : activeSection.fields;
  }, [isBranchedMode, activeSection, displayFields]);
  const nextResolution = useMemo(
    () =>
      isBranchedMode
        ? resolveNextSection(formSections, currentSectionIdx, answers)
        : ({ type: 'submit' } as const),
    [isBranchedMode, formSections, currentSectionIdx, answers]
  );

  const validateFieldsList = (fieldsToCheck: FormField[]): boolean => {
    const nonInputTypes = ['section_header', 'image', 'info_text'];
    const errors: Record<string, boolean> = {};
    let hasError = false;

    for (const field of fieldsToCheck) {
      if (field.is_required && !nonInputTypes.includes(field.field_type)) {
        const val = answers[field.field_key];
        const isEmpty =
          val === undefined ||
          val === null ||
          val === '' ||
          (Array.isArray(val) && val.length === 0);

        if (isEmpty) {
          errors[field.field_key] = true;
          hasError = true;
        }
      }
    }

    if (hasError) {
      setValidationErrors(errors);
      toast.error(t.validationError);
      const firstErrorKey = Object.keys(errors)[0];
      const el = document.getElementById(`field-${firstErrorKey}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    }

    setValidationErrors({});
    return true;
  };

  const handleNextSection = () => {
    if (!validateFieldsList(visibleFields)) return;
    if (nextResolution.type === 'section') {
      setSectionHistory((prev) => [...prev, nextResolution.index]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevSection = () => {
    if (sectionHistory.length <= 1) return;
    setValidationErrors({});
    setSectionHistory((prev) => prev.slice(0, -1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Shuffle questions & choices on client mount if configured
  useEffect(() => {
    if (!isQuiz) return;
    const shouldShuffleQuestions = Boolean(initialForm.quiz_settings?.shuffle_questions);
    const shouldShuffleOptions = Boolean(initialForm.quiz_settings?.shuffle_options);
    if (shouldShuffleQuestions || shouldShuffleOptions) {
      setDisplayFields(shuffleExamFields(initialFields, shouldShuffleQuestions, shouldShuffleOptions));
    }
  }, [isQuiz, initialForm.quiz_settings?.shuffle_questions, initialForm.quiz_settings?.shuffle_options, initialFields]);

  const proctorLogRef = useRef<ProctoringLog>({
    tab_switch_count: 0,
    copy_attempt_count: 0,
    fullscreen_exit_count: 0,
    started_at: new Date().toISOString(),
    submitted_at: '',
    total_away_seconds: 0,
    violations: [],
  });

  const recordViolation = useCallback((type: ProctorViolationItem['type'], details?: string) => {
    const item: ProctorViolationItem = {
      type,
      timestamp: new Date().toISOString(),
      details,
    };
    proctorLogRef.current.violations.push(item);
    if (type === 'tab_switch' || type === 'window_blur') {
      proctorLogRef.current.tab_switch_count += 1;
      setTabSwitchCount(proctorLogRef.current.tab_switch_count);
    } else if (type === 'copy_attempt' || type === 'paste_attempt') {
      proctorLogRef.current.copy_attempt_count += 1;
      setCopyAttemptCount(proctorLogRef.current.copy_attempt_count);
    } else if (type === 'fullscreen_exit') {
      proctorLogRef.current.fullscreen_exit_count += 1;
      setFullscreenExitCount(proctorLogRef.current.fullscreen_exit_count);
    }
  }, []);

  const enterFullscreen = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsInFullscreen(true);
      }
    } catch (err) {
      console.warn('Fullscreen request blocked or not supported', err);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Student Suggestion & Autofill States
  const [studentSuggestions, setStudentSuggestions] = useState<Array<{ id: string; name: string; first_name: string; last_name: string; grade: string }>>([]);
  const [activeSuggestFieldKey, setActiveSuggestFieldKey] = useState<string | null>(null);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const suggestTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Helper: Detect if field asks for student name or student ID
  const isStudentLookupField = (lbl?: string | null) => {
    if (!lbl) return false;
    const l = lbl.toLowerCase();
    return (
      l.includes('นักเรียน') ||
      l.includes('ผู้เรียน') ||
      l.includes('ชื่อ-สกุล') ||
      l.includes('ชื่อ-นามสกุล') ||
      l.includes('ชื่อ - นามสกุล') ||
      (l.includes('student') && (l.includes('name') || l.includes('id')))
    );
  };

  const fetchStudentSuggestions = (query: string, fieldKey: string) => {
    if (suggestTimeoutRef.current) clearTimeout(suggestTimeoutRef.current);
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setStudentSuggestions([]);
      setActiveSuggestFieldKey(null);
      return;
    }

    setActiveSuggestFieldKey(fieldKey);
    setIsLoadingSuggestions(true);

    suggestTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/forms/students/suggest?q=${encodeURIComponent(trimmed)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setStudentSuggestions(json.data);
        } else {
          setStudentSuggestions([]);
        }
      } catch (err) {
        console.error('Failed to fetch student suggestions:', err);
        setStudentSuggestions([]);
      } finally {
        setIsLoadingSuggestions(false);
      }
    }, 250);
  };

  const handleSelectStudentSuggestion = (
    student: { id: string; name: string; grade: string },
    currentFieldKey: string
  ) => {
    // 1. Set current student name
    const newAnswers: Record<string, any> = { ...answers, [currentFieldKey]: student.name };

    // 2. Intelligent Auto-fill for related fields (Grade, Classroom, Student ID)
    initialFields.forEach((f) => {
      const lbl = (f.label?.[lang] || f.label?.th || '').toLowerCase();
      // If there is a grade / room field
      if (
        f.field_key !== currentFieldKey &&
        (lbl.includes('ระดับชั้น') || lbl.includes('ชั้นเรียน') || lbl.includes('ห้องเรียน') || lbl.includes('ชั้น/ห้อง') || lbl.includes('grade'))
      ) {
        newAnswers[f.field_key] = student.grade;
      }
      // If there is a student ID field
      if (
        f.field_key !== currentFieldKey &&
        (lbl.includes('รหัสนักเรียน') || lbl.includes('เลขประจำตัวนักเรียน') || (lbl.includes('student') && lbl.includes('id')))
      ) {
        newAnswers[f.field_key] = student.id;
      }
    });

    setAnswers(newAnswers);
    setStudentSuggestions([]);
    setActiveSuggestFieldKey(null);
    toast.success(`ดึงข้อมูล ${student.name} (${student.grade}) เรียบร้อยแล้ว`);
  };

  const supabase = createClient();
  const t = UI_TEXT[lang];

  // Helper to safely get localized text
  const getLocalized = (obj?: { th: string; en?: string; zh?: string } | null, fallback = '') => {
    if (!obj) return fallback;
    return obj[lang] || obj.th || fallback;
  };

  // Internal permission check
  const isInternal = initialForm.access_type !== 'public';
  if (isInternal && !currentUser) {
    return (
      <div className="min-h-screen bg-[#F5F4F2] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-xl border border-slate-200 text-center">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8" />
          </div>
          <Image
            src="/logo2.png"
            alt="School Logo"
            width={120}
            height={60}
            className="h-12 w-auto mx-auto mb-4 object-contain"
          />
          <h2 className="text-xl font-bold text-slate-900 mb-2">{t.internalOnlyTitle}</h2>
          <p className="text-sm text-slate-600 mb-6 leading-relaxed">{t.internalOnlyDesc}</p>
          <Link
            href={`/login?redirect=/forms/${initialForm.slug}`}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#7B1C3E] hover:bg-[#631430] text-white rounded-xl font-semibold shadow-sm transition-all"
          >
            <span>{t.loginButton}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  // Handle Input Changes
  const handleInputChange = (fieldKey: string, value: any) => {
    setAnswers((prev) => ({ ...prev, [fieldKey]: value }));
    if (validationErrors[fieldKey]) {
      setValidationErrors((prev) => ({ ...prev, [fieldKey]: false }));
    }
  };

  // Handle Checkbox Toggles
  const handleCheckboxToggle = (fieldKey: string, optionValue: string) => {
    const cur = (answers[fieldKey] as string[]) || [];
    let updated: string[];
    if (cur.includes(optionValue)) {
      updated = cur.filter((v) => v !== optionValue);
    } else {
      updated = [...cur, optionValue];
    }
    handleInputChange(fieldKey, updated);
  };

  // Handle File Upload to Supabase Storage
  const handleFileUpload = async (fieldKey: string, file: File) => {
    setUploadingField(fieldKey);
    try {
      let fileToUpload = file;
      if (file.type.startsWith('image/')) {
        fileToUpload = await compressImage(file, 1600, 0.85);
      }

      const fileExt = fileToUpload.name.split('.').pop() || 'bin';
      const fileName = `${initialForm.id}/${fieldKey}_${Date.now()}.${fileExt}`;

      const { data, error } = await supabase.storage
        .from('form-attachments')
        .upload(fileName, fileToUpload, {
          cacheControl: '31536000',
          upsert: true,
        });

      if (error) throw error;

      const { data: publicUrlData } = supabase.storage
        .from('form-attachments')
        .getPublicUrl(data.path);

      const url = publicUrlData.publicUrl;
      setAttachments((prev) => ({ ...prev, [fieldKey]: url }));
      handleInputChange(fieldKey, url);
      toast.success(lang === 'th' ? 'อัปโหลดไฟล์เรียบร้อยแล้ว' : lang === 'en' ? 'File uploaded successfully' : '文件上传成功');
    } catch (err: any) {
      console.error('File upload error:', err);
      toast.error(lang === 'th' ? 'อัปโหลดไฟล์ล้มเหลว' : 'Upload failed', { description: err.message });
    } finally {
      setUploadingField(null);
    }
  };

  // Timer Effect for Quiz Countdown
  useEffect(() => {
    if (!isQuiz || !examStarted || isSubmitted) return;

    const timer = setInterval(() => {
      setTimeSpentSeconds((prev) => prev + 1);

      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(timer);
          toast.warning('หมดเวลาการสอบ! ระบบกำลังส่งคำตอบอัตโนมัติ');
          handleAutoSubmit('หมดเวลาการสอบ (Time Expired)');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isQuiz, examStarted, isSubmitted]);

  // Fullscreen state listener
  useEffect(() => {
    const handleFsChange = () => {
      const isFs = Boolean(document.fullscreenElement);
      setIsInFullscreen(isFs);
      if (!isFs && isQuiz && examStarted && !isSubmitted && antiCheat?.enforce_fullscreen) {
        recordViolation('fullscreen_exit', 'ออกจากโหมดเต็มหน้าจอ');
        setWarningModalReason('คุณออกจากโหมดเต็มหน้าจอ กรุณากลับเข้าสู่โหมดเต็มหน้าจอเพื่อทำข้อสอบต่อตามระเบียบการสอบ');
        setShowWarningModal(true);
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [isQuiz, examStarted, isSubmitted, antiCheat?.enforce_fullscreen, recordViolation]);

  // Anti-Cheat Proctoring Event Listeners
  useEffect(() => {
    if (!isQuiz || !examStarted || isSubmitted) return;

    let awayStart: number | null = null;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        awayStart = Date.now();
        recordViolation('tab_switch', 'สลับหน้าต่างหรือแท็บเบราว์เซอร์');

        const currentSwitches = proctorLogRef.current.tab_switch_count;
        const maxSwitches = antiCheat?.max_tab_switches ?? 3;

        if (antiCheat?.auto_submit_on_violation && currentSwitches >= maxSwitches) {
          handleAutoSubmit(`สลับหน้าต่างเกินจำนวนที่อนุญาต (${maxSwitches} ครั้ง)`);
        } else if (antiCheat?.detect_tab_switch) {
          setWarningModalReason(`ตรวจพบการสลับหน้าต่างหรือแท็บ! (ครั้งที่ ${currentSwitches} จาก ${maxSwitches} ครั้งที่อนุญาต) หากเกินกำหนดระบบจะส่งข้อสอบทันที`);
          setShowWarningModal(true);
        }
      } else if (document.visibilityState === 'visible' && awayStart) {
        const awaySec = Math.round((Date.now() - awayStart) / 1000);
        proctorLogRef.current.total_away_seconds += awaySec;
        awayStart = null;
      }
    };

    const handleWindowBlur = () => {
      if (document.visibilityState === 'visible') {
        recordViolation('window_blur', 'หน้าต่างเบราว์เซอร์สูญเสียโฟกัส');
      }
    };

    const handleCopyCut = (e: ClipboardEvent) => {
      if (antiCheat?.block_clipboard) {
        e.preventDefault();
        recordViolation('copy_attempt', 'พยายามคัดลอกข้อความ');
        toast.error('ไม่อนุญาตให้คัดลอกข้อความในขณะสอบ');
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (antiCheat?.block_clipboard) {
        e.preventDefault();
        recordViolation('paste_attempt', 'พยายามวางข้อความ');
        toast.error('ไม่อนุญาตให้วางข้อความในขณะสอบ');
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (antiCheat?.block_right_click) {
        e.preventDefault();
        toast.warning('ไม่อนุญาตให้คลิกขวาในโหมดข้อสอบ');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!antiCheat?.block_keyboard_shortcuts) return;

      if (e.key === 'F12' || e.key === 'PrintScreen') {
        e.preventDefault();
        recordViolation('dev_tools', `กดปุ่ม ${e.key}`);
        toast.error(`ไม่อนุญาตให้ใช้ปุ่ม ${e.key} ขณะสอบ`);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'I', 'c', 'C', 'j', 'J'].includes(e.key)) {
        e.preventDefault();
        recordViolation('dev_tools', 'พยายามเปิด DevTools');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'u' || e.key === 'U')) {
        e.preventDefault();
        return;
      }

      if (antiCheat?.block_clipboard && (e.ctrlKey || e.metaKey) && ['c', 'x', 'a'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        toast.error('ไม่อนุญาตให้ใช้คีย์ลัดคัดลอกข้อความ');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('copy', handleCopyCut);
    window.addEventListener('cut', handleCopyCut);
    window.addEventListener('paste', handlePaste);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('copy', handleCopyCut);
      window.removeEventListener('cut', handleCopyCut);
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isQuiz, examStarted, isSubmitted, antiCheat, recordViolation]);

  // Start Exam Handler
  const handleStartExam = async () => {
    if (antiCheat?.enforce_fullscreen) {
      await enterFullscreen();
    }
    const shouldShuffleQuestions = Boolean(initialForm.quiz_settings?.shuffle_questions);
    const shouldShuffleOptions = Boolean(initialForm.quiz_settings?.shuffle_options);
    if (shouldShuffleQuestions || shouldShuffleOptions) {
      setDisplayFields(shuffleExamFields(initialFields, shouldShuffleQuestions, shouldShuffleOptions));
    }
    proctorLogRef.current.started_at = new Date().toISOString();
    setExamStarted(true);
    toast.success('เริ่มทำข้อสอบ ขอให้ตั้งใจทำข้อสอบอย่างเต็มที่');
  };

  // Form Submission Execution
  const executeSubmit = async (isForced: boolean = false, forcedReason?: string) => {
    if (isSubmitting) return;

    // 1. Validation check (skip if forced submission e.g. auto submit on time out or cheating strike)
    if (!isForced) {
      if (!validateFieldsList(visibleFields)) {
        return;
      }
    }

    // 2. Submit to API
    setIsSubmitting(true);
    try {
      proctorLogRef.current.submitted_at = new Date().toISOString();
      if (forcedReason) {
        proctorLogRef.current.violations.push({
          type: 'tab_switch',
          timestamp: new Date().toISOString(),
          details: `ระบบส่งข้อสอบอัตโนมัติ: ${forcedReason}`,
        });
      }

      let currentAnswers = answersRef.current;
      let currentAttachments = attachmentsRef.current;
      if (isBranchedMode) {
        const visitedKeys = new Set<string>();
        for (const secIdx of sectionHistory) {
          const sec = formSections[secIdx];
          if (sec) {
            for (const f of sec.fields) visitedKeys.add(f.field_key);
          }
        }
        currentAnswers = Object.fromEntries(
          Object.entries(currentAnswers).filter(([k]) => visitedKeys.has(k))
        );
        currentAttachments = Object.fromEntries(
          Object.entries(currentAttachments).filter(([k]) => visitedKeys.has(k))
        );
      }
      const currentTimeSpent = timeSpentSecondsRef.current;

      const res = await fetch(`/api/forms/${initialForm.slug}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: currentAnswers,
          attachments: Object.values(currentAttachments),
          lang,
          proctorLog: isQuiz ? proctorLogRef.current : undefined,
          timeSpentSeconds: isQuiz ? currentTimeSpent : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Submission failed');
      }

      if (data.quiz_score) {
        setQuizScoreResult(data.quiz_score);
      }

      setIsSubmitted(true);
      setShowWarningModal(false);

      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch (_) {}
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Submission error:', err);
      toast.error(err.message || 'Error submitting form');
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    executeSubmitRef.current = executeSubmit;
  });

  const handleAutoSubmit = (reason: string) => {
    executeSubmitRef.current(true, reason);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBranchedMode && nextResolution.type === 'section') {
      handleNextSection();
      return;
    }
    await executeSubmit(false);
  };

  // Exam Lobby / Briefing View before starting test
  if (isQuiz && !examStarted && !isSubmitted) {
    const formTitle = getLocalized(initialForm.title);
    const formDesc = getLocalized(initialForm.description);
    const totalQuestions = initialFields.filter(
      (f) => !['section_header', 'image', 'info_text'].includes(f.field_type)
    ).length;
    const totalPossiblePoints = initialFields
      .filter((f) => !['section_header', 'image', 'info_text'].includes(f.field_type))
      .reduce((sum, f) => sum + (f.quiz_config?.points ?? 1), 0);

    return (
      <div className="min-h-screen bg-[#F5F4F2] py-12 px-4 sm:px-6 flex items-center justify-center font-sans">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl max-w-xl w-full p-8 sm:p-10 shadow-xl border border-slate-200 text-left relative overflow-hidden"
        >
          {/* Top Brand Strip */}
          <div className="h-3 bg-[#7B1C3E] absolute top-0 left-0 right-0" />

          {/* School Emblem & Header */}
          <div className="flex items-center justify-between gap-3 mb-6 mt-2">
            <div className="flex items-center gap-3">
              <Image
                src="/logo2.png"
                alt="School Logo"
                width={120}
                height={60}
                className="h-10 w-auto object-contain"
              />
              <div className="border-l border-slate-200 pl-3">
                <span className="text-xs font-bold text-[#7B1C3E] block">
                  {t.schoolName}
                </span>
                <span className="text-[11px] text-slate-500">ระบบสอบออนไลน์มาตรฐาน</span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
              <Award className="w-3.5 h-3.5 text-amber-600" />
              <span>โหมดข้อสอบ</span>
            </span>
          </div>

          <h1 className="text-2xl font-black text-slate-900 leading-snug mb-3">
            {formTitle}
          </h1>

          {formDesc && (
            <p className="text-sm text-slate-600 whitespace-pre-wrap leading-relaxed mb-6">
              {formDesc}
            </p>
          )}

          {/* Exam Specs Grid */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl text-center">
              <Timer className="w-5 h-5 text-indigo-600 mx-auto mb-1" />
              <div className="text-[11px] text-slate-500 font-medium">เวลาทำข้อสอบ</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {initialForm.quiz_settings?.time_limit_minutes
                  ? `${initialForm.quiz_settings.time_limit_minutes} นาที`
                  : 'ไม่จำกัดเวลา'}
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl text-center">
              <FileText className="w-5 h-5 text-blue-600 mx-auto mb-1" />
              <div className="text-[11px] text-slate-500 font-medium">จำนวนข้อสอบ</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {totalQuestions} ข้อ ({totalPossiblePoints} คะแนน)
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl text-center">
              <Award className="w-5 h-5 text-emerald-600 mx-auto mb-1" />
              <div className="text-[11px] text-slate-500 font-medium">เกณฑ์ผ่าน</div>
              <div className="text-sm font-bold text-emerald-700 mt-0.5">
                {initialForm.quiz_settings?.passing_score_percentage ?? 60}%
              </div>
            </div>
          </div>

          {/* Anti-Cheating Rules Notice */}
          <div className="bg-gradient-to-br from-amber-50/70 to-orange-50/40 border border-amber-200/90 rounded-2xl p-4 sm:p-5 mb-8">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm mb-3">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <span>กฎระเบียบและระบบตรวจจับการทุจริต (Online Proctoring)</span>
            </div>
            <ul className="text-xs text-amber-950/80 space-y-2 leading-relaxed">
              {antiCheat?.enforce_fullscreen && (
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">•</span>
                  <span><strong>บังคับเต็มหน้าจอ:</strong> ระบบจะขยายหน้าต่างเป็นแบบเต็มหน้าจอ (Fullscreen) ตลอดระยะเวลาทำข้อสอบ</span>
                </li>
              )}
              {antiCheat?.detect_tab_switch && (
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">•</span>
                  <span><strong>ตรวจจับการสลับหน้าจอ:</strong> ห้ามสลับแท็บหรือเปิดโปรแกรมอื่น อนุญาตให้เกิดข้อผิดพลาดได้ไม่เกิน <strong>{antiCheat.max_tab_switches ?? 3} ครั้ง</strong> หากเกินระบบจะส่งข้อสอบทันที</span>
                </li>
              )}
              {antiCheat?.block_clipboard && (
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">•</span>
                  <span><strong>ปิดกั้นคลิปบอร์ด:</strong> ไม่อนุญาตให้ Copy, Cut หรือ Paste ข้อความ</span>
                </li>
              )}
              {antiCheat?.block_right_click && (
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">•</span>
                  <span><strong>ปิดกั้นคลิกขวา:</strong> ไม่อนุญาตให้เปิด Context Menu</span>
                </li>
              )}
              {initialForm.quiz_settings?.shuffle_questions && (
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">•</span>
                  <span><strong>สลับลำดับข้อสอบ:</strong> ลำดับข้อสอบของแต่ละคนจะถูกสุ่มสลับ เพื่อความโปร่งใสและยุติธรรมในการประเมิน</span>
                </li>
              )}
              {initialForm.quiz_settings?.shuffle_options && (
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">•</span>
                  <span><strong>สลับตัวเลือกคำตอบ:</strong> ตัวเลือก (ชอยส์) ในข้อสอบปรนัยจะถูกสุ่มสลับสำหรับผู้สอบแต่ละคน</span>
                </li>
              )}
              <li className="flex items-start gap-2">
                <span className="text-amber-600 font-bold">•</span>
                <span><strong>ส่งข้อสอบอัตโนมัติ:</strong> เมื่อหมดเวลา หรือเมื่อระบบตรวจพบการละเมิดกฎ ระบบจะส่งคะแนนทันที</span>
              </li>
            </ul>
          </div>

          {/* Start Exam Button */}
          <button
            onClick={handleStartExam}
            className="w-full flex items-center justify-center gap-2.5 py-4 px-6 bg-[#7B1C3E] hover:bg-[#631430] active:scale-[0.99] text-white rounded-2xl font-bold text-base shadow-lg hover:shadow-xl transition-all"
          >
            <Maximize2 className="w-5 h-5" />
            <span>เข้าสู่โหมดทำข้อสอบ (เริ่มทำข้อสอบ)</span>
          </button>
        </motion.div>
      </div>
    );
  }

  // Quiz Results View
  if (isSubmitted && isQuiz && quizScoreResult) {
    const passed = quizScoreResult.passed;
    const formTitle = getLocalized(initialForm.title);

    return (
      <div className="min-h-screen bg-[#F5F4F2] py-12 px-4 sm:px-6 flex items-center justify-center font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-3xl max-w-2xl w-full p-8 sm:p-10 shadow-xl border border-slate-200 text-center relative overflow-hidden"
        >
          {/* Top Brand Strip */}
          <div
            className={`h-3 absolute top-0 left-0 right-0 ${
              passed ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />

          {/* Logo */}
          <div className="mb-4 mt-2">
            <Image
              src="/logo2.png"
              alt="School Logo"
              width={140}
              height={70}
              className="h-12 w-auto mx-auto object-contain"
            />
          </div>

          {/* Pass/Fail Icon */}
          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${
              passed
                ? 'bg-emerald-50 border-2 border-emerald-300 text-emerald-600'
                : 'bg-rose-50 border-2 border-rose-300 text-rose-600'
            }`}
          >
            {passed ? <CheckCircle className="w-10 h-10" /> : <XCircle className="w-10 h-10" />}
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1">
            {passed ? 'ยินดีด้วย! คุณสอบผ่านเกณฑ์' : 'ยังไม่ผ่านเกณฑ์การทดสอบ'}
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            แบบทดสอบ: {formTitle}
          </p>

          {/* Score Banner */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-3xl p-6 mb-6">
            <div className="text-xs uppercase tracking-wider font-bold text-slate-400 mb-1">
              คะแนนที่ได้รับ (Your Score)
            </div>
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-4xl sm:text-5xl font-black text-slate-900">
                {quizScoreResult.total_score}
              </span>
              <span className="text-xl font-bold text-slate-400">
                / {quizScoreResult.max_score}
              </span>
            </div>
            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-700 shadow-2xs">
              <span>{quizScoreResult.percentage}%</span>
              <span>•</span>
              <span>เกณฑ์ผ่าน {initialForm.quiz_settings?.passing_score_percentage ?? 60}%</span>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200/80 grid grid-cols-2 gap-4 text-xs text-slate-600">
              <div>
                <span className="text-slate-400 block mb-0.5">เวลาที่ใช้</span>
                <span className="font-semibold text-slate-800">
                  {Math.floor(quizScoreResult.time_spent_seconds / 60)} นาที {quizScoreResult.time_spent_seconds % 60} วินาที
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">การตรวจสอบความซื่อสัตย์</span>
                <span className="font-semibold inline-flex items-center gap-1">
                  {tabSwitchCount === 0 && copyAttemptCount === 0 ? (
                    <span className="text-emerald-600 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> สมบูรณ์ (ไม่พบข้อสงสัย)</span>
                  ) : (
                    <span className="text-amber-600 inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> สลับจอ {tabSwitchCount} ครั้ง</span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Question Breakdown Review (if show_correct_answers) */}
          {initialForm.quiz_settings?.show_correct_answers && quizScoreResult.breakdown && (
            <div className="text-left mb-6">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span>เฉลยคำตอบและคำอธิบาย (Question Review)</span>
              </h3>
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {displayFields
                  .filter((f) => !['section_header', 'image', 'info_text'].includes(f.field_type))
                  .map((field, idx) => {
                    const item = quizScoreResult.breakdown[field.field_key];
                    if (!item) return null;
                    const rawLabel = getLocalized(field.label);
                    const qLabel = formatQuizQuestionLabel(rawLabel, idx + 1, Boolean(initialForm.quiz_settings?.shuffle_questions));
                    return (
                      <div
                        key={field.id}
                        className={`p-4 rounded-2xl border text-xs leading-relaxed ${
                          item.is_correct
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-rose-50/40 border-rose-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="font-bold text-slate-800">
                            {qLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[11px] shrink-0 ${
                              item.is_correct
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {item.points_awarded} / {item.max_points} คะแนน
                          </span>
                        </div>
                        {field.image_url && (
                          <div className="my-2 max-w-sm rounded-xl overflow-hidden border border-slate-200/80 bg-white p-1.5 shadow-2xs">
                            <img
                              src={field.image_url}
                              alt="รูปประกอบโจทย์"
                              className="max-h-44 w-auto object-contain rounded-lg mx-auto cursor-pointer hover:opacity-90 transition-opacity"
                              onClick={() => setPreviewImageUrl(field.image_url!)}
                            />
                          </div>
                        )}
                        <div className="space-y-1 text-slate-600">
                          <div>
                            <span className="text-slate-400">คำตอบของคุณ: </span>
                            <span className="font-medium text-slate-800">
                              {Array.isArray(item.student_answer)
                                ? item.student_answer.join(', ')
                                : String(item.student_answer || '-')}
                            </span>
                          </div>
                          {item.correct_answers && item.correct_answers.length > 0 && (
                            <div>
                              <span className="text-emerald-600 font-semibold">คำตอบที่ถูกต้อง: </span>
                              <span className="font-bold text-emerald-800">
                                {item.correct_answers.join(', ')}
                              </span>
                            </div>
                          )}
                          {item.explanation && (
                            <div className="mt-2 pt-2 border-t border-slate-200/60 text-slate-500 italic flex items-center gap-1.5">
                              <Info className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span>{item.explanation}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl text-xs text-slate-500 mb-6">
            <div className="font-semibold text-slate-700 mb-1">{t.schoolName}</div>
            <div>บันทึกผลการสอบและรายงานความซื่อสัตย์เข้าสู่ระบบบุคลากรเรียบร้อยแล้ว</div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Regular Thank You / Success View
  if (isSubmitted) {
    const thankTitle = getLocalized(initialForm.thank_you_title, t.submitSuccessTitle);
    const thankMsg = getLocalized(initialForm.thank_you_message, t.submitSuccessDesc);

    return (
      <div className="min-h-screen bg-[#F5F4F2] py-12 px-4 sm:px-6 flex items-center justify-center font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl max-w-lg w-full p-8 sm:p-10 shadow-sm border border-[#173D66]/12 text-center relative overflow-hidden"
        >
          {/* Top Brand Hairline */}
          <div className="h-[3px] bg-[#6E0D22] absolute top-0 left-0 right-0" />

          {/* School Emblem */}
          <div className="mb-6 mt-2">
            <Image
              src="/logo2.png"
              alt="School Logo"
              width={160}
              height={80}
              className="h-14 w-auto mx-auto object-contain"
            />
          </div>

          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-6 h-6" />
          </div>

          <h2 className="text-xl font-bold text-[#173D66] mb-2">{thankTitle}</h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-8">{thankMsg}</p>

          <div className="py-3.5 px-4 bg-[#F7F6F1] border border-[#173D66]/10 rounded-xl text-xs text-slate-500 mb-6">
            <div className="font-semibold text-[#173D66] mb-0.5">{t.schoolName}</div>
            <div>{t.subTitle}</div>
          </div>

          {initialForm.allow_multiple !== false && (
            <button
              onClick={() => {
                setAnswers({});
                setAttachments({});
                setSectionHistory([0]);
                setIsSubmitted(false);
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white hover:bg-[#F7F6F1] border border-[#173D66]/20 text-[#173D66] rounded-xl text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.submitAnother}
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  // Active Form Viewer
  const formTitle = getLocalized(initialForm.title);
  const formDesc = getLocalized(initialForm.description);

  return (
    <div className="min-h-screen bg-[#F4F3EE] font-sans text-[#1A202C] flex flex-col">
      {/* Minimal International Masthead Bar */}
      <header className="bg-[#F4F3EE]/90 backdrop-blur-md border-b border-[#173D66]/8 sticky top-0 z-30">
        <div className="max-w-[680px] mx-auto px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-3">
          <a
            href="https://www.somkidvittaya.ac.th"
            target="_blank"
            rel="noreferrer"
            className="flex items-center shrink-0"
            aria-label="Somkidvittaya School"
          >
            <Image
              src="/logo2.png"
              alt="Somkidvittaya School"
              width={200}
              height={96}
              className="h-11 sm:h-12 w-auto object-contain"
              priority
            />
          </a>

          {!isQuiz ? (
            <div className="flex items-center gap-0.5 text-xs">
              {(['th', 'en', 'zh'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    lang === code
                      ? 'bg-[#173D66] text-white'
                      : 'text-slate-500 hover:text-[#173D66]'
                  }`}
                >
                  {code === 'th' ? 'ไทย' : code === 'en' ? 'EN' : '中文'}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#173D66]">
              <Award className="w-3.5 h-3.5 text-[#6E0D22]" />
              <span>{lang === 'en' ? 'Exam' : lang === 'zh' ? '考试' : 'ข้อสอบ'}</span>
            </div>
          )}
        </div>
      </header>

      {/* Draft Preview Banner */}
      {isDraftPreview && (
        <div className="bg-amber-500 text-amber-950 px-4 py-2.5 shadow-sm border-b border-amber-600/30">
          <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <span className="bg-amber-900 text-amber-100 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider">
                โหมดตัวอย่างแบบร่าง
              </span>
              <span className="font-medium text-amber-950">
                ฟอร์มนี้ยังไม่เปิดเผยแพร่สู่บุคคลภายนอก (คุณมองเห็นหน้านี้เพราะเข้าสู่ระบบในฐานะบุคลากร)
              </span>
            </div>
            <Link
              href={`/admin/forms/${initialForm.id}/edit`}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-amber-50 text-amber-950 font-bold text-xs rounded-lg shadow-xs transition-colors shrink-0"
            >
              <span>แก้ไข / เผยแพร่ในสตูดิโอ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Quiz Proctoring Top Bar */}
      {isQuiz && examStarted && (
        <div className="bg-slate-900 text-white sticky top-[60px] z-20 shadow-md border-b border-slate-800 px-4 py-2.5">
          <div className="max-w-3xl mx-auto flex items-center justify-between text-xs gap-3">
            {/* Countdown Timer */}
            <div className="flex items-center gap-2">
              <Clock
                className={`w-4 h-4 ${
                  remainingSeconds !== null && remainingSeconds < 300
                    ? 'text-rose-400 animate-pulse'
                    : 'text-amber-400'
                }`}
              />
              <span className="text-slate-300">เวลาที่เหลือ:</span>
              <span
                className={`font-mono text-sm font-bold ${
                  remainingSeconds !== null && remainingSeconds < 300
                    ? 'text-rose-400 animate-pulse'
                    : 'text-white'
                }`}
              >
                {remainingSeconds !== null ? formatTimer(remainingSeconds) : 'ไม่จำกัด'}
              </span>
            </div>

            {/* Proctoring Status */}
            <div className="hidden sm:flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-slate-300 text-[11px]">ระบบคุมสอบกำลังทำงาน</span>
            </div>

            {/* Tab Switch Strike Counter */}
            {antiCheat?.detect_tab_switch && (
              <div className="flex items-center gap-1.5 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
                <AlertTriangle
                  className={`w-3.5 h-3.5 ${
                    tabSwitchCount > 0 ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                <span className="text-[11px] text-slate-300">
                  สลับจอ: <strong className={tabSwitchCount > 0 ? 'text-amber-400' : 'text-white'}>{tabSwitchCount}</strong> / {antiCheat.max_tab_switches ?? 3}
                </span>
              </div>
            )}

            {/* Fullscreen Button */}
            {!isInFullscreen && antiCheat?.enforce_fullscreen && (
              <button
                type="button"
                onClick={enterFullscreen}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-lg text-[11px] flex items-center gap-1 transition-colors"
              >
                <Maximize2 className="w-3 h-3" />
                <span>ขยายเต็มจอ</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Anti-Cheat Violation Warning Modal */}
      {showWarningModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 text-center shadow-2xl border-4 border-amber-400"
          >
            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-4">
              <AlertOctagon className="w-9 h-9" />
            </div>
            <h3 className="text-xl font-black text-slate-900 mb-2">
              คำเตือนการสอบ (Proctor Warning)
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed mb-6">
              {warningModalReason}
            </p>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 mb-6">
              การกระทำทั้งหมดถูกบันทึกในรายงานความซื่อสัตย์ประจำตัวผู้สอบ
            </div>
            <button
              type="button"
              onClick={async () => {
                setShowWarningModal(false);
                if (antiCheat?.enforce_fullscreen) {
                  await enterFullscreen();
                }
              }}
              className="w-full py-3 px-5 bg-[#7B1C3E] hover:bg-[#631430] text-white font-bold rounded-xl text-sm transition-all shadow-md"
            >
              รับทราบและกลับสู่การสอบ
            </button>
          </motion.div>
        </div>
      )}

      {/* Question / Media Image Lightbox Modal */}
      <AnimatePresence>
        {previewImageUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xs"
            onClick={() => setPreviewImageUrl(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              className="relative max-w-4xl max-h-[92vh] bg-white rounded-3xl overflow-hidden shadow-2xl p-2.5 sm:p-4 flex flex-col items-center border border-white/20"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="absolute top-4 right-4 z-10 p-2 bg-black/70 hover:bg-black/90 text-white rounded-full transition-all shadow-md"
                title="ปิดหน้าต่างรูปภาพ"
              >
                <X className="w-5 h-5" />
              </button>
              <img
                src={previewImageUrl}
                alt="รูปภาพประกอบโจทย์ขนาดใหญ่"
                className="max-h-[82vh] w-auto object-contain rounded-2xl"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Unified Editorial Sheet */}
      <main className={`flex-1 w-full max-w-[680px] mx-auto sm:px-6 pt-0 sm:pt-7 pb-12 ${antiCheat?.block_clipboard ? 'select-none' : ''}`}>
        <form onSubmit={handleSubmit}>
          <div className="bg-white sm:rounded-2xl sm:border sm:border-[#173D66]/10 sm:shadow-[0_1px_3px_rgba(23,61,102,0.04)] overflow-hidden">
            {/* Step Progress Track (Top Hairline when Branched) */}
            {isBranchedMode && formSections.length > 1 ? (
              <div className="h-[3px] w-full bg-[#ECEAE2]">
                <div
                  className="h-full bg-[#6E0D22] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.round(((currentSectionIdx + 1) / formSections.length) * 100))}%` }}
                />
              </div>
            ) : (
              <div className="h-[3px] w-full bg-[#6E0D22]" />
            )}

            {/* Cover Banner (Only on Step 1 / Single-page forms, and only when custom banner uploaded) */}
            {(!isBranchedMode || currentSectionIdx === 0) &&
              initialForm.banner_url &&
              initialForm.banner_url !== 'none' && (
                <div className="w-full border-b border-[#173D66]/8">
                  <img
                    src={initialForm.banner_url}
                    alt={formTitle}
                    className="w-full max-h-56 object-cover object-center"
                  />
                </div>
              )}

            {/* Full Masthead on Step 1; Compact Running Title on Subsequent Steps */}
            {!isBranchedMode || currentSectionIdx === 0 ? (
              <div className="px-5 sm:px-9 pt-7 sm:pt-9 pb-6 border-b border-[#173D66]/8">
                <h1 className="text-[21px] sm:text-[25px] font-bold text-[#173D66] leading-snug tracking-[-0.015em]">
                  {formTitle}
                </h1>

                {formDesc && (
                  <p className="text-[14px] text-slate-600 mt-3 whitespace-pre-wrap leading-relaxed">
                    {formDesc}
                  </p>
                )}

                {(currentUser || isBranchedMode) && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    {isBranchedMode && formSections.length > 1 ? (
                      <span className="font-medium text-[#173D66]/70">
                        {t.sectionLabel} {currentSectionIdx + 1} {t.ofLabel} {formSections.length}
                      </span>
                    ) : (
                      <span />
                    )}
                    {currentUser && (
                      <div className="flex items-center gap-2 max-w-[260px]">
                        <span className="truncate">{currentUser.email}</span>
                        <Link
                          href={`/login?redirect=/forms/${initialForm.slug}`}
                          className="text-[#6E0D22] hover:underline whitespace-nowrap font-medium"
                        >
                          {t.switchAccount}
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="px-5 sm:px-9 py-3.5 bg-[#FAF9F6] border-b border-[#173D66]/8 flex items-center justify-between gap-4 text-xs">
                <span className="font-medium text-slate-500 truncate">{formTitle}</span>
                <span className="font-semibold text-[#173D66] shrink-0">
                  {t.sectionLabel} {currentSectionIdx + 1} {t.ofLabel} {formSections.length}
                </span>
              </div>
            )}

            {/* Unified Form Flow (Hairline-separated, zero stacked Google-Form boxes) */}
            <div className="grid grid-cols-1 sm:grid-cols-2">
            {(() => {
              let quizQuestionCounter = 0;
              return visibleFields.map((field, fieldIdx) => {
                const prevField = fieldIdx > 0 ? visibleFields[fieldIdx - 1] : null;
                const isFirstRatingInGroup =
                  field.field_type === 'rating' && prevField?.field_type !== 'rating';
                const rawLabel = getLocalized(field.label);
                const isNonInput = ['section_header', 'image', 'info_text'].includes(field.field_type);
                const isStudentField = isStudentLookupField(rawLabel);
                let fieldLabel = rawLabel;

                if (isQuiz && !isNonInput && !isStudentField) {
                  quizQuestionCounter += 1;
                  fieldLabel = formatQuizQuestionLabel(rawLabel, quizQuestionCounter, Boolean(initialForm.quiz_settings?.shuffle_questions));
                }

                const rawHelp = getLocalized(field.help_text);

              // Helper: Check if help text is dummy placeholder text from template
              const isDummyHelp = (text?: string | null) => {
                if (!text) return true;
                const t = text.trim();
                if (!t) return true;
                if (t === 'คำอธิบายเพิ่มเติมสำหรับส่วนนี้ (ถ้ามี)') return true;
                if (t === 'Additional description for this section (optional)') return true;
                if (t === '本节补充说明（可选）') return true;
                if (t === 'คำอธิบายรูปภาพหรือคำแนะนำเพิ่มเติม (ถ้ามี)') return true;
                if (t === 'Image caption or instructions (optional)') return true;
                if (t === '图片说明或指引（可选）') return true;
                if (t === 'ระบุเนื้อหา รายละเอียด กฎระเบียบ หรือข้อมูลสำคัญที่ต้องการแจ้งให้ผู้ตอบฟอร์มทราบโดยไม่ต้องให้ตอบคำถาม') return true;
                if (t === 'Specify details, rules, or important information without requiring an answer') return true;
                if (t === '注明需要告知填写者的具体内容或注意事项，无需作答') return true;
                if (t.includes('(ถ้ามี)') && t.length <= 40) return true;
                if (t.includes('(optional)') && t.length <= 50) return true;
                if (t.includes('（可选）') && t.length <= 30) return true;
                return false;
              };

              const fieldHelp = isDummyHelp(rawHelp) ? null : rawHelp;
              const isError = validationErrors[field.field_key];
              const colSpanClass = field.width === 'half' ? 'sm:col-span-1' : 'col-span-full';

              // 1. Section Header Field
              if (field.field_type === 'section_header') {
                return (
                  <div
                    key={field.id}
                    className="col-span-full px-5 sm:px-9 pt-7 pb-4 bg-[#FAF9F6] border-b border-[#173D66]/8"
                  >
                    <h2 className="text-[17px] sm:text-[18px] font-bold text-[#173D66] leading-snug">{fieldLabel}</h2>
                    {fieldHelp && <p className="text-[13.5px] text-slate-500 mt-1 leading-relaxed">{fieldHelp}</p>}
                  </div>
                );
              }

              // 2. Informational Detail / Dimension Sub-header (No Input)
              if (field.field_type === 'info_text') {
                const isDummyTitle = fieldLabel === 'ข้อความชี้แจง / เงื่อนไขและรายละเอียด' || fieldLabel === 'Information & Guidelines' || fieldLabel === '须知与说明';
                if (isDummyTitle && !fieldHelp) return null;

                return (
                  <div
                    key={field.id}
                    className={`${colSpanClass} px-5 sm:px-9 pt-7 pb-2.5 bg-white`}
                  >
                    {fieldLabel && !isDummyTitle && (
                      <h3 className="text-[13px] font-bold text-[#6E0D22] leading-snug pb-2 border-b border-[#173D66]/10">
                        {fieldLabel}
                      </h3>
                    )}
                    {fieldHelp && (
                      <p className="text-[13px] text-slate-500 mt-2 whitespace-pre-wrap leading-relaxed">
                        {fieldHelp}
                      </p>
                    )}
                  </div>
                );
              }

              // 3. Image / Poster / QR Code Field (No Input)
              if (field.field_type === 'image') {
                // If no image uploaded, DO NOT render empty block on public form
                if (!field.image_url) {
                  return null;
                }

                const isDummyImageTitle = fieldLabel === 'รูปภาพประกอบ / โปสเตอร์กิจกรรม' || fieldLabel === 'Illustration / Event Poster' || fieldLabel === '活动海报 / 插图';

                return (
                  <div
                    key={field.id}
                    className={`${colSpanClass} px-5 sm:px-9 py-5 border-b border-[#173D66]/[0.06]`}
                  >
                    {fieldLabel && !isDummyImageTitle && (
                      <h3 className="text-sm font-semibold text-[#173D66] mb-3">{fieldLabel}</h3>
                    )}
                    <div className="rounded-lg overflow-hidden border border-[#173D66]/10 bg-[#FAF9F6] p-2 flex items-center justify-center">
                      <img
                        src={field.image_url}
                        alt={fieldLabel || 'รูปภาพประกอบ'}
                        className="max-h-96 w-auto object-contain rounded"
                      />
                    </div>
                    {fieldHelp && (
                      <p className="text-xs text-slate-500 mt-2 whitespace-pre-wrap leading-relaxed">{fieldHelp}</p>
                    )}
                  </div>
                );
              }

              // 4. Compact Likert Rating Row (Grouped seamlessly without repetitive labels)
              if (field.field_type === 'rating') {
                return (
                  <div
                    key={field.id}
                    id={`field-${field.field_key}`}
                    className={`col-span-full px-5 sm:px-9 transition-colors ${
                      isError ? 'bg-rose-50/40' : ''
                    }`}
                  >
                    {isFirstRatingInGroup && (
                      <div className="flex items-center justify-between pt-3 pb-2 text-[11px] text-slate-400">
                        <span>1 = {t.ratingLow}</span>
                        <span>5 = {t.ratingHigh}</span>
                      </div>
                    )}
                    <div className="py-3.5 border-b border-[#173D66]/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 pr-2">
                        <label className="block text-[14.5px] font-medium text-[#1F2937] leading-snug">
                          {fieldLabel}
                          {field.is_required && (
                            <span className="text-[#6E0D22] ml-1">*</span>
                          )}
                        </label>
                        {fieldHelp && (
                          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{fieldHelp}</p>
                        )}
                        {isError && (
                          <p className="text-xs font-medium text-rose-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {t.requiredBadge}
                          </p>
                        )}
                      </div>
                      <div className="grid grid-cols-5 gap-1.5 sm:flex sm:items-center sm:gap-1.5 shrink-0">
                        {[1, 2, 3, 4, 5].map((score) => {
                          const curRating = answers[field.field_key] || 0;
                          const isSelected = curRating === score;
                          return (
                            <button
                              key={score}
                              type="button"
                              onClick={() => handleInputChange(field.field_key, score)}
                              className={`h-10 sm:w-9 sm:h-9 rounded-lg border text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#173D66] border-[#173D66] text-white'
                                  : 'bg-white border-[#173D66]/15 text-slate-600 hover:border-[#173D66]/45 hover:bg-[#FAF9F6]'
                              }`}
                            >
                              {score}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              }

              // 5. Standard Interactive Input Questions (Flowing seamlessly on the sheet)
              return (
                <div
                  key={field.id}
                  id={`field-${field.field_key}`}
                  className={`${colSpanClass} px-5 sm:px-9 py-5 border-b border-[#173D66]/[0.07] transition-colors ${
                    isError ? 'bg-rose-50/40' : ''
                  }`}
                >
                  {/* Field Label & Required asterisk & Points badge */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <label className="block text-[15px] font-semibold text-[#182230] leading-snug">
                        {fieldLabel}
                        {field.is_required && (
                          <span className="text-[#6E0D22] ml-1">*</span>
                        )}
                      </label>
                      {fieldHelp && (
                        <p className="text-[13px] text-slate-500 mt-1 leading-relaxed">{fieldHelp}</p>
                      )}
                    </div>
                    {isQuiz && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-[#F2F1EA] text-[#173D66] shrink-0">
                        {field.quiz_config?.points ?? 1} คะแนน
                      </span>
                    )}
                  </div>

                  {/* Question Image (if attached) */}
                  {field.image_url && (
                    <div className="mb-4">
                      <div
                        onClick={() => setPreviewImageUrl(field.image_url!)}
                        className="group relative inline-block max-w-full rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-50/80 p-2 cursor-pointer hover:border-[#7B1C3E]/60 transition-all shadow-2xs"
                        title="คลิกเพื่อดูภาพขยาย"
                      >
                        <img
                          src={field.image_url}
                          alt={fieldLabel || 'รูปภาพประกอบโจทย์'}
                          className="max-h-72 sm:max-h-88 w-auto object-contain rounded-xl mx-auto group-hover:scale-[1.01] transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity rounded-xl">
                          <span className="px-3 py-1.5 bg-black/75 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-md">
                            <Maximize2 className="w-3.5 h-3.5" />
                            คลิกเพื่อดูภาพขนาดใหญ่
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Input Fields By Type */}
                  <div className="mt-2">
                    {/* Single Line Text */}
                    {field.field_type === 'text' && (
                      <div className="relative">
                        <input
                          type="text"
                          value={answers[field.field_key] || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            handleInputChange(field.field_key, val);
                            if (isStudentLookupField(fieldLabel)) {
                              fetchStudentSuggestions(val, field.field_key);
                            }
                          }}
                          onBlur={() => {
                            setTimeout(() => {
                              setActiveSuggestFieldKey(null);
                            }, 250);
                          }}
                          placeholder={
                            isStudentLookupField(fieldLabel)
                              ? 'พิมพ์ชื่อหรือรหัสนักเรียน (อย่างน้อย 3 ตัวอักษร)'
                              : t.inputPlaceholder
                          }
                          className="w-full px-3.5 py-2.5 bg-white border border-[#173D66]/20 hover:border-[#173D66]/40 rounded-lg text-base sm:text-[15px] text-[#182230] placeholder:text-slate-400 focus:outline-none focus:border-[#173D66] focus:ring-2 focus:ring-[#173D66]/10 transition-colors"
                        />

                        {/* Student Suggestion Dropdown */}
                        {activeSuggestFieldKey === field.field_key && (
                          <div className="absolute top-full left-0 right-0 z-40 mt-1.5 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden divide-y divide-slate-100 max-h-64 overflow-y-auto">
                            <div className="bg-slate-50/90 px-3.5 py-2 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-slate-700">
                                <Search className="w-3.5 h-3.5 text-[#7B1C3E]" />
                                <span>รายชื่อนักเรียนที่ตรงกัน (คลิกเพื่อเติมข้อมูลอัตโนมัติ)</span>
                              </span>
                              {isLoadingSuggestions && (
                                <span className="text-[10px] text-[#7B1C3E] flex items-center gap-1">
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  กำลังค้นหา...
                                </span>
                              )}
                            </div>
                            {studentSuggestions.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onMouseDown={(e) => {
                                  // Use onMouseDown so it fires before input blur
                                  e.preventDefault();
                                  handleSelectStudentSuggestion(s, field.field_key);
                                }}
                                className="w-full text-left px-4 py-2.5 hover:bg-[#7B1C3E]/5 flex items-center justify-between gap-3 transition-colors cursor-pointer group"
                              >
                                <div>
                                  <div className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-[#7B1C3E] transition-colors">
                                    {s.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    รหัสนักเรียน: {s.id}
                                  </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#7B1C3E]/10 text-[#7B1C3E] shrink-0 border border-[#7B1C3E]/20">
                                  {s.grade}
                                </span>
                              </button>
                            ))}
                            {studentSuggestions.length === 0 && !isLoadingSuggestions && (
                              <div className="px-4 py-3 text-xs text-slate-400 text-center">
                                ไม่พบข้อมูลนักเรียนที่ตรงกับคำค้นหานี้
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Multiline Paragraph Textarea */}
                    {field.field_type === 'textarea' && (
                      <textarea
                        rows={3}
                        value={answers[field.field_key] || ''}
                        onChange={(e) => handleInputChange(field.field_key, e.target.value)}
                        placeholder={t.textareaPlaceholder}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#173D66]/20 hover:border-[#173D66]/40 rounded-lg text-base sm:text-[15px] text-[#182230] placeholder:text-slate-400 focus:outline-none focus:border-[#173D66] focus:ring-2 focus:ring-[#173D66]/10 transition-colors resize-y"
                      />
                    )}

                    {/* Number */}
                    {field.field_type === 'number' && (
                      <input
                        type="number"
                        value={answers[field.field_key] || ''}
                        onChange={(e) => handleInputChange(field.field_key, e.target.value)}
                        placeholder="0"
                        className="w-full px-3.5 py-2.5 bg-white border border-[#173D66]/20 hover:border-[#173D66]/40 rounded-lg text-base sm:text-[15px] text-[#182230] placeholder:text-slate-400 focus:outline-none focus:border-[#173D66] focus:ring-2 focus:ring-[#173D66]/10 transition-colors"
                      />
                    )}

                    {/* Radio Choice (Single select) */}
                    {field.field_type === 'radio' && (
                      <div className="space-y-2 pt-0.5">
                        {(field.options || []).map((opt) => {
                          const optLabel = getLocalized(opt.label);
                          const isChecked = answers[field.field_key] === opt.value;
                          return (
                            <label
                              key={opt.value}
                              className={`flex items-center gap-3 px-3.5 py-3 rounded-lg border cursor-pointer transition-colors ${
                                isChecked
                                  ? 'border-[#6E0D22] bg-[#6E0D22]/[0.035] text-[#173D66] font-medium'
                                  : 'border-[#173D66]/14 hover:border-[#173D66]/35 hover:bg-[#F7F6F1]/60 bg-white text-[#2B333D]'
                              }`}
                            >
                              <input
                                type="radio"
                                name={field.field_key}
                                value={opt.value}
                                checked={isChecked}
                                onChange={() => handleInputChange(field.field_key, opt.value)}
                                className="w-4 h-4 accent-[#6E0D22] shrink-0"
                              />
                              <span className="text-[14.5px] leading-snug">{optLabel}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Checkbox (Multi select) */}
                    {field.field_type === 'checkbox' && (
                      <div className="space-y-2 pt-0.5">
                        {(field.options || []).map((opt) => {
                          const optLabel = getLocalized(opt.label);
                          const selectedArr = (answers[field.field_key] as string[]) || [];
                          const isChecked = selectedArr.includes(opt.value);
                          return (
                            <label
                              key={opt.value}
                              className={`flex items-center gap-3 px-3.5 py-3 rounded-lg border cursor-pointer transition-colors ${
                                isChecked
                                  ? 'border-[#6E0D22] bg-[#6E0D22]/[0.035] text-[#173D66] font-medium'
                                  : 'border-[#173D66]/14 hover:border-[#173D66]/35 hover:bg-[#F7F6F1]/60 bg-white text-[#2B333D]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                value={opt.value}
                                checked={isChecked}
                                onChange={() => handleCheckboxToggle(field.field_key, opt.value)}
                                className="w-4 h-4 rounded accent-[#6E0D22] shrink-0"
                              />
                              <span className="text-[14.5px] leading-snug">{optLabel}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Dropdown Select */}
                    {field.field_type === 'select' && (
                      <select
                        value={answers[field.field_key] || ''}
                        onChange={(e) => handleInputChange(field.field_key, e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#173D66]/20 hover:border-[#173D66]/40 rounded-lg text-base sm:text-[15px] text-[#182230] focus:outline-none focus:border-[#173D66] focus:ring-2 focus:ring-[#173D66]/10 transition-colors"
                      >
                        <option value="">{t.selectPlaceholder}</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {getLocalized(opt.label)}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Date */}
                    {field.field_type === 'date' && (
                      <input
                        type="date"
                        value={answers[field.field_key] || ''}
                        onChange={(e) => handleInputChange(field.field_key, e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#173D66]/20 hover:border-[#173D66]/40 rounded-lg text-base sm:text-[15px] text-[#182230] focus:outline-none focus:border-[#173D66] focus:ring-2 focus:ring-[#173D66]/10 transition-colors"
                      />
                    )}

                    {/* Time */}
                    {field.field_type === 'time' && (
                      <input
                        type="time"
                        value={answers[field.field_key] || ''}
                        onChange={(e) => handleInputChange(field.field_key, e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#173D66]/20 hover:border-[#173D66]/40 rounded-lg text-base sm:text-[15px] text-[#182230] focus:outline-none focus:border-[#173D66] focus:ring-2 focus:ring-[#173D66]/10 transition-colors"
                      />
                    )}

                    {/* File Upload / Slip */}
                    {field.field_type === 'file_upload' && (
                      <div className="space-y-3">
                        <label className="border-2 border-dashed border-slate-200 hover:border-[#7B1C3E] bg-slate-50 hover:bg-[#7B1C3E]/5 rounded-2xl p-5 flex flex-col items-center justify-center cursor-pointer transition-all text-center">
                          <Upload className="w-7 h-7 text-slate-400 mb-2" />
                          <span className="text-xs font-semibold text-slate-700">
                            {t.uploadButton}
                          </span>
                          <span className="text-[11px] text-slate-400 mt-0.5">
                            รองรับรูปภาพ (JPG, PNG) และเอกสาร (PDF) ขนาดสูงสุด 10MB
                          </span>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileUpload(field.field_key, file);
                            }}
                            className="hidden"
                          />
                        </label>

                        {uploadingField === field.field_key && (
                          <div className="flex items-center gap-2 text-xs text-[#7B1C3E] font-medium">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{t.uploading}</span>
                          </div>
                        )}

                        {attachments[field.field_key] && (
                          <div className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                            <div className="flex items-center gap-2 truncate">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="truncate">แนบไฟล์เรียบร้อยแล้ว</span>
                            </div>
                            <a
                              href={attachments[field.field_key]}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] font-semibold text-emerald-700 underline shrink-0 ml-2"
                            >
                              เปิดดูไฟล์
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isError && (
                    <p className="text-xs font-semibold text-rose-600 mt-2.5 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {t.requiredBadge}
                    </p>
                  )}
                </div>
              );
            });
          })()}
          </div>

            {/* Sheet Navigation Footer */}
            <div className="px-5 sm:px-9 py-5 bg-[#FAF9F6] flex items-center justify-between gap-3">
              {isBranchedMode && sectionHistory.length > 1 ? (
                <button
                  type="button"
                  onClick={handlePrevSection}
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 h-11 px-4 bg-white hover:bg-[#F2F1EA] border border-[#173D66]/18 text-[#173D66] rounded-lg font-medium text-sm transition-colors shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{t.prevSection}</span>
                </button>
              ) : (
                <span className="text-xs text-slate-400">* {t.requiredBadge}</span>
              )}

              {isBranchedMode && nextResolution.type === 'section' ? (
                <button
                  type="button"
                  onClick={handleNextSection}
                  className={`inline-flex items-center justify-center gap-1.5 h-11 px-7 text-white rounded-lg font-semibold text-sm transition-colors cursor-pointer ${
                    isQuiz
                      ? 'bg-[#173D66] hover:bg-[#112E4D]'
                      : 'bg-[#6E0D22] hover:bg-[#570A1B]'
                  }`}
                >
                  <span>{t.nextSection}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`inline-flex items-center justify-center gap-2 h-11 px-7 text-white rounded-lg font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer ${
                    isQuiz
                      ? 'bg-[#173D66] hover:bg-[#112E4D]'
                      : 'bg-[#6E0D22] hover:bg-[#570A1B]'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isQuiz ? 'กำลังส่ง...' : t.submitting}</span>
                    </>
                  ) : (
                    <>
                      {isQuiz ? <Award className="w-4 h-4" /> : null}
                      <span>{isQuiz ? 'ส่งข้อสอบ' : t.submitButton}</span>
                      {!isQuiz && <ChevronRight className="w-4 h-4" />}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </form>
      </main>

      {/* Official Somkidvittaya School Footer matching www.somkidvittaya.ac.th */}
      <footer className="border-t border-[#173D66]/10 bg-[#ECEAE2]/70 mt-auto">
        <div className="max-w-[680px] mx-auto px-5 sm:px-6 py-7 text-center space-y-2 text-[12px] text-slate-600">
          <div className="font-semibold text-[#173D66]">
            {lang === 'en' ? 'Somkidvittaya School' : lang === 'zh' ? 'Somkidvittaya School（颂吉维塔亚学校）' : 'โรงเรียนสมคิดวิทยา'}
          </div>
          <p className="text-[11.5px] text-slate-500 leading-relaxed">
            {lang === 'en'
              ? '80/5 Lang Wat Pa Pradu Rd., Tha Pradu, Mueang Rayong, Rayong 21000, Thailand'
              : lang === 'zh'
              ? '泰国罗勇府直辖县塔巴杜区瓦巴巴杜后路80/5号 21000'
              : '80/5 ถ.หลังวัดป่าประดู่ ต.ท่าประดู่ อ.เมืองระยอง จ.ระยอง 21000 ประเทศไทย'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
            <a href="tel:+6638611251" className="hover:text-[#173D66] transition-colors">
              Tel: (+66)38-611251
            </a>
            <span className="text-slate-300">·</span>
            <a href="mailto:mail@somkidvittaya.ac.th" className="hover:text-[#173D66] transition-colors">
              mail@somkidvittaya.ac.th
            </a>
            <span className="text-slate-300">·</span>
            <a
              href="https://www.somkidvittaya.ac.th"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#173D66] transition-colors"
            >
              www.somkidvittaya.ac.th
            </a>
          </div>
          <div className="pt-3 mt-3 border-t border-[#173D66]/8 text-[10.5px] tracking-[0.06em] text-slate-400">
            COPYRIGHT © SIRITHAM CO., LTD. ALL RIGHTS RESERVED.
          </div>
        </div>
      </footer>
    </div>
  );
}
