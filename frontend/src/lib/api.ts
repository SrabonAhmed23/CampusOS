const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
const AI_URL = process.env.NEXT_PUBLIC_AI_URL || "http://localhost:8001/ai";

export interface CourseGrade {
  id: number;
  course_code: string;
  course_title: string;
  teacher_name: string;
  teacher_department?: string;
  is_non_departmental?: boolean;
  credit: string;
  letter_grade: string;
  grade_point: string;
  status: string;
}

export interface SemesterResult {
  id: number;
  serial_no: string;
  semester_code: string;
  exam_title: string;
  held_in: string;
  is_backlog: boolean;
  exam_session_name?: string;
  gpa: string;
  cgpa: string;
  credits_taken: string;
  credits_earned: string;
  publication_date: string;
  issue_date: string;
  course_grades: CourseGrade[];
}

export interface StudentProfileData {
  id: number;
  student_id: string;
  program_name: string;
  program_level: string;
  session_name: string;
  batch_label?: string;
  required_credits: number;
  hall_name: string;
  hall_phone: string;
  is_residential: boolean;
  valid_till: string;
  section: string;
  current_semester?: string;
  total_attempted_credit: number;
  total_earned_credit: number;
  latest_gpa: number;
  cgpa: number;
  latest_cgpa: number;
  average_cgpa: number;
  ucam_registered: boolean;
  admit_card_approved: boolean;
  admit_card_rejected?: boolean;
  admit_card_rejection_comment?: string;
  id_card_approved: boolean;
  current_exam_title: string;
  current_exam_held_in?: string;
  current_exam_start_date: string;
  regular_courses: string;
  backlog_courses: string;
  special_courses: string;
  is_alumni: boolean;
  alumni_requested: boolean;
  alumni_rejected?: boolean;
  alumni_rejection_comment?: string;
  is_eligible_for_alumni: boolean;
  semester_results: SemesterResult[];
}

export interface CampusUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  father_name: string;
  role: string;
  role_display: string;
  phone: string;
  nid_or_birth_id: string;
  blood_group: string;
  department_code?: string;
  department_name?: string;
  managed_hall_name?: string;
  photo_data: string;
  email_verified: boolean;
  approval_status: string;
  approval_note: string;
  student_profile_data: StudentProfileData | null;
}

export interface CampusModule {
  id: number;
  code: string;
  name: string;
  description: string;
  status: "ACTIVE" | "IN_PROGRESS" | "COMING_SOON";
  is_enabled: boolean;
}

export interface DepartmentItem {
  id: number;
  code: string;
  id_prefix: string;
  name: string;
  is_active: boolean;
}

export interface SessionItem {
  id: number;
  name: string;
  short_code: string;
  batch_number?: number;
  batch_label?: string;
  required_credits: string;
  current_semester_code?: string;
  exam_title?: string;
  exam_held_in?: string;
  exam_start_date?: string;
}

export interface HallItem {
  id: number;
  name: string;
  gender?: "MALE" | "FEMALE";
  portal_url: string;
  is_external_active: boolean;
  phone: string;
}

export interface FacultyItem {
  id: number;
  department_code: string;
  full_name: string;
  designation: string;
  is_chairman: boolean;
  on_leave: boolean;
  email: string;
  photo_url: string;
}

export interface ChairmanChangeReq {
  id: number;
  department_code: string;
  requested_by_name: string;
  reviewed_by_name?: string;
  change_type: string;
  summary: string;
  status: string;
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  actor_name: string;
  actor_role: string;
  department_code?: string;
  action: string;
  target: string;
  created_at: string;
}

// In-memory token mirror ONLY (never persisted to localStorage — browser auth uses HttpOnly cookies)
let _inMemoryAccessToken: string | null = null;

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { ...(extra || {}) };
  if (_inMemoryAccessToken) {
    h.Authorization = `Bearer ${_inMemoryAccessToken}`;
  }
  return h;
}

export function getToken(): string | null {
  return _inMemoryAccessToken;
}

export function saveTokens(access: string, _refresh?: string) {
  _inMemoryAccessToken = access || null;
  // Clean up any legacy localStorage tokens so JWTs are never stored in localStorage
  if (typeof window !== "undefined") {
    localStorage.removeItem("campusos_access");
    localStorage.removeItem("campusos_refresh");
  }
}

export function clearTokens() {
  _inMemoryAccessToken = null;
  if (typeof window !== "undefined") {
    localStorage.removeItem("campusos_access");
    localStorage.removeItem("campusos_refresh");
    fetch(`${API_URL}/auth/logout/`, { method: "POST", credentials: "include" }).catch(() => {});
  }
}

function parseError(errObj: Record<string, unknown>, fallback: string): string {
  if (!errObj) return fallback;
  if (typeof errObj.detail === "string") return errObj.detail;
  if (Array.isArray(errObj.non_field_errors)) return String(errObj.non_field_errors[0]);
  const firstKey = Object.keys(errObj)[0];
  if (firstKey) {
    const val = errObj[firstKey];
    return `${firstKey}: ${Array.isArray(val) ? val[0] : String(val)}`;
  }
  return fallback;
}

export class EmailNotVerifiedError extends Error {
  email: string;
  constructor(message: string, email: string) {
    super(message);
    this.name = "EmailNotVerifiedError";
    this.email = email;
  }
}

export class OTPCooldownError extends Error {
  cooldownSeconds: number;
  retryCount: number;
  constructor(message: string, cooldownSeconds: number, retryCount = 0) {
    super(message);
    this.name = "OTPCooldownError";
    this.cooldownSeconds = cooldownSeconds;
    this.retryCount = retryCount;
  }
}

export async function login(username: string, password: string) {
  const res = await fetch(`${API_URL}/auth/login/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const codeVal = Array.isArray(data.code) ? data.code[0] : data.code;
    if (codeVal === "EMAIL_NOT_VERIFIED") {
      const emailVal = Array.isArray(data.email) ? String(data.email[0]) : String(data.email || username);
      const detailVal = Array.isArray(data.detail)
        ? String(data.detail[0])
        : String(data.detail || "Please verify your email with the 6-digit OTP before logging in.");
      throw new EmailNotVerifiedError(detailVal, emailVal);
    }
    throw new Error(parseError(data, "Invalid credentials"));
  }
  saveTokens(data.access, data.refresh);
  return data;
}

export async function registerUser(payload: Record<string, unknown>) {
  const res = await fetch(`${API_URL}/auth/register/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Registration failed"));
  return data;
}

export async function verifyEmailToken(token: string) {
  const res = await fetch(`${API_URL}/auth/verify-email/?token=${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Verification failed"));
  return data;
}

export async function verifyEmailOTP(email: string, otp: string): Promise<{ verified: boolean; already_verified?: boolean; message: string }> {
  const res = await fetch(`${API_URL}/auth/verify-otp/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "OTP verification failed"));
  return data;
}

export async function resendEmailOTP(email: string): Promise<{
  sent?: boolean;
  already_verified?: boolean;
  email?: string;
  otp_expires_in_seconds?: number;
  cooldown_seconds?: number;
  retry_count?: number;
  message: string;
}> {
  const res = await fetch(`${API_URL}/auth/resend-otp/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new OTPCooldownError(
      data.detail || "Please wait before requesting another OTP.",
      Number(data.cooldown_seconds || 60),
      Number(data.retry_count || 0)
    );
  }
  if (!res.ok) throw new Error(parseError(data, "Could not resend OTP"));
  return data;
}

export async function getMe(): Promise<CampusUser> {
  const res = await fetch(`${API_URL}/auth/me/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Unauthorized");
  return res.json();
}

export async function setCurrentSemester(current_semester: string): Promise<{ status: string; current_semester: string; user: CampusUser }> {
  const res = await fetch(`${API_URL}/auth/set-current-semester/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ current_semester }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not update current semester"));
  return data;
}

export async function getDepartments(): Promise<DepartmentItem[]> {
  const res = await fetch(`${API_URL}/departments/`);
  return res.ok ? res.json() : [];
}

export async function getSessions(): Promise<SessionItem[]> {
  const res = await fetch(`${API_URL}/sessions/`);
  return res.ok ? res.json() : [];
}

export async function getHalls(): Promise<HallItem[]> {
  const res = await fetch(`${API_URL}/halls/`);
  return res.ok ? res.json() : [];
}

export async function getFaculty(dept = "CSE"): Promise<FacultyItem[]> {
  const res = await fetch(`${API_URL}/faculty/?department=${encodeURIComponent(dept)}`);
  return res.ok ? res.json() : [];
}

export async function getModules(): Promise<CampusModule[]> {
  const res = await fetch(`${API_URL}/modules/`, { credentials: "include", headers: authHeaders() });
  return res.ok ? res.json() : [];
}

export async function getApprovals(params?: { department?: string; session?: string; search?: string; sort?: string }) {
  const qs = new URLSearchParams();
  if (params?.department) qs.set("department", params.department);
  if (params?.session) qs.set("session", params.session);
  if (params?.search) qs.set("search", params.search);
  if (params?.sort) qs.set("sort", params.sort);
  const res = await fetch(`${API_URL}/auth/approvals/?${qs.toString()}`, {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Not authorized to view approvals");
  return res.json();
}

export async function actOnRegistration(userId: number, action: "approve" | "forward_to_register" | "reject") {
  const res = await fetch(`${API_URL}/auth/approvals/${userId}/action/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}

export async function actOnAdmitCard(
  studentId: string,
  action: "mark_ucam_registered" | "approve" | "lock" | "reject" | "dismiss_rejection" | "set_exam_date",
  comment?: string,
  exam_start_date?: string
) {
  const res = await fetch(`${API_URL}/auth/admit-card/${studentId}/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action, comment: comment || "", exam_start_date: exam_start_date || "" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Admit card action failed"));
  return data;
}

export async function setSessionExamSchedule(payload: {
  session_name: string;
  exam_start_date: string;
  exam_held_in?: string;
  exam_title?: string;
  current_semester_code?: string;
}) {
  const res = await fetch(`${API_URL}/auth/admit-card/session-schedule/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      action: "set_session_exam_date",
      ...payload,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to update examination schedule"));
  return data;
}

export async function actOnAlumni(studentId: string, action: "request" | "approve" | "reject" | "dismiss_rejection", comment?: string) {
  const res = await fetch(`${API_URL}/auth/alumni-verify/${studentId}/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action, comment: comment || "" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Alumni action failed"));
  return data;
}

export async function submitChairmanChange(session_name: string, required_credits: number) {
  const res = await fetch(`${API_URL}/auth/change-requests/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ session_name, required_credits }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Change request failed"));
  return data;
}

export async function actOnChangeRequest(reqId: number, action: "approve" | "reject") {
  const res = await fetch(`${API_URL}/auth/change-requests/${reqId}/action/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Pre-approval failed"));
  return data;
}

export async function getHallPortal() {
  const res = await fetch(`${API_URL}/auth/hall-portal/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Not authorized");
  return res.json();
}

export async function createRoleAccount(payload: {
  role: string;
  username: string;
  full_name: string;
  email: string;
  password: string;
  department_code?: string;
}) {
  const res = await fetch(`${API_URL}/auth/create-role-account/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Account creation failed"));
  return data;
}

export async function askCopilot(message: string) {
  const res = await fetch(`${AI_URL}/chat`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ message }),
  });
  if (!res.ok) throw new Error("AI Service unavailable");
  return res.json();
}
export interface IDCardCorrectionItem {
  id: number;
  student_id: string;
  current_full_name: string;
  department_code: string;
  proposed_full_name: string;
  proposed_father_name: string;
  proposed_nid_or_birth_id: string;
  proposed_blood_group: string;
  proposed_photo_data: string;
  note: string;
  status: string;
  created_at: string;
}

export async function forgotPassword(identifier: string) {
  const res = await fetch(`${API_URL}/auth/forgot-password/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Request failed"));
  return data;
}

export async function verifyResetOTP(email: string, otp: string): Promise<{ verified: boolean; reset_token: string; message: string }> {
  const res = await fetch(`${API_URL}/auth/forgot-password/verify-otp/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "OTP verification failed"));
  return data;
}

export async function resendResetOTP(email: string): Promise<{
  sent?: boolean;
  email?: string;
  otp_expires_in_seconds?: number;
  cooldown_seconds?: number;
  retry_count?: number;
  message: string;
}> {
  const res = await fetch(`${API_URL}/auth/forgot-password/resend-otp/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new OTPCooldownError(
      data.detail || "Please wait before requesting another OTP.",
      Number(data.cooldown_seconds || 60),
      Number(data.retry_count || 0)
    );
  }
  if (!res.ok) throw new Error(parseError(data, "Could not resend OTP"));
  return data;
}

export async function resetPassword(token: string, new_password: string) {
  const res = await fetch(`${API_URL}/auth/reset-password/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Password reset failed"));
  return data;
}

export async function updateStudentIDCard(payload: Record<string, string>) {
  const res = await fetch(`${API_URL}/auth/id-card/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "ID card update failed"));
  return data;
}

export async function actOnIDCorrection(reqId: number, action: "approve" | "reject") {
  const res = await fetch(`${API_URL}/auth/id-card-corrections/${reqId}/action/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}
export interface AdmitCardSuggestionCourse {
  code: string;
  title: string;
  semester_code?: string;
  credit: number;
  running_batch?: string;
  reason?: string;
  status?: string;
}

export interface AdmitCardSuggestionsResponse {
  semester: string;
  session: string;
  exam_title: string;
  term_type: string;
  regular_courses: { code: string; title: string; credit: number }[];
  regular_courses_csv: string;
  running_batches: { semester_code: string; session: string; batch_label: string }[];
  suggested_backlog_courses: AdmitCardSuggestionCourse[];
  suggested_special_courses: AdmitCardSuggestionCourse[];
  cleared_backlog_courses: AdmitCardSuggestionCourse[];
}

export function normalizeBloodGroup(raw: string): string {
  const s = (raw || "").trim();
  if (!s) return "";
  const compact = s.replace(/[\s()]+/g, "").toUpperCase();
  const m = compact.match(/^(AB|A|B|O)(\+VE|-VE|\+|-|POSITIVE|NEGATIVE|POS|NEG)$/);
  if (!m) return s;
  const [, group, sign] = m;
  const isPos = sign === "+" || sign === "+VE" || sign === "POSITIVE" || sign === "POS";
  return `${group} (${isPos ? "+ve" : "-ve"})`;
}

export async function getAdmitCardSuggestions(
  studentId: string,
  semester?: string,
  session?: string
): Promise<AdmitCardSuggestionsResponse> {
  const params = new URLSearchParams();
  if (semester) params.set("semester", semester);
  if (session) params.set("session", session);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${API_URL}/auth/admit-card/${studentId}/suggestions/${qs}`, {
    credentials: "include",
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not load course suggestions"));
  return data;
}

export async function submitAdmitCardInfo(studentId: string, payload: Record<string, string>) {
  const res = await fetch(`${API_URL}/auth/admit-card/${studentId}/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action: "submit_admit_info", ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to save admit card info"));
  return data;
}
export async function identifyAccount(q: string): Promise<string> {
  if (!q || q.trim().length < 3) return "";
  try {
    const res = await fetch(`${API_URL}/auth/identify/?q=${encodeURIComponent(q.trim())}`);
    if (!res.ok) return "";
    const data = await res.json();
    return data.badge || "";
  } catch {
    return "";
  }
}

export interface CourseItem {
  id: number;
  code: string;
  title: string;
  credit: string;
  semester_code: string;
  course_type: string;
  theory_hours: string;
  lab_hours: string;
  prerequisite: string;
  offering_department: string;
  level: string;
  department_code: string;
}

export async function getCourses(params?: { semester?: string; q?: string; department?: string }): Promise<CourseItem[]> {
  const qs = new URLSearchParams();
  if (params?.semester) qs.set("semester", params.semester);
  if (params?.q) qs.set("q", params.q);
  if (params?.department) qs.set("department", params.department);
  const res = await fetch(`${API_URL}/courses/?${qs.toString()}`);
  return res.ok ? res.json() : [];
}

export interface CTMarkEntryItem {
  id?: number;
  student_id: string;
  student_name: string;
  is_readmission: boolean;
  display_order: number;
  class_participation: number | null;
  ct_hw_assignment: number | null;
  total_marks: number | null;
  remarks: string;
}

export interface CTMarksSheetData {
  id: number;
  department_name: string;
  session_name: string;
  batch_label: string;
  course_code: string;
  course_title: string;
  course_credit: string;
  semester_code: string;
  examiner_name: string;
  exam_title: string;
  full_marks: number;
  status: "DRAFT" | "PUBLISHED";
  manual_register_forwarded: boolean;
  published_at: string | null;
  updated_at: string;
  was_edited_after_publish?: boolean;
  entries: CTMarkEntryItem[];
}

export async function getCTMarksSheet(session: string, course: string): Promise<CTMarksSheetData> {
  const res = await fetch(
    `${API_URL}/ct-marks/?session=${encodeURIComponent(session)}&course=${encodeURIComponent(course)}`,
    { credentials: "include", headers: authHeaders() }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to load CT marks sheet"));
  return data;
}

export async function saveCTMarksSheet(payload: {
  session: string;
  course: string;
  action: "draft" | "publish";
  examiner_name: string;
  exam_title: string;
  full_marks: number;
  manual_register_forwarded: boolean;
  entries: {
    student_id: string;
    student_name: string;
    is_readmission: boolean;
    class_participation: number | null;
    ct_hw_assignment: number | null;
    remarks: string;
  }[];
}): Promise<CTMarksSheetData> {
  const res = await fetch(`${API_URL}/ct-marks/save/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to save CT marks"));
  return data;
}

export async function deleteCTMarksSheet(sheetId: number): Promise<{
  deleted: boolean;
  id: number;
  course_code: string;
  session: string;
}> {
  const res = await fetch(`${API_URL}/ct-marks/${sheetId}/`, {
    method: "DELETE",
    credentials: "include",
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to delete CT marks sheet"));
  return data;
}

export function formatCTTimestamp(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export interface KnowledgeResourceItem {
  id: number;
  course_code: string;
  course_title: string;
  semester_code: string;
  title: string;
  resource_type: string;
  teacher_name: string;
  contributor: string;
  batch_label: string;
  archive_rel_path: string;
  external_url: string;
  is_verified: boolean;
  has_local_file: boolean;
  uploader_id: number | null;
  uploader_name: string;
  zip_bundle_id: number | null;
  zip_bundle_title: string;
  created_at: string;
}

export interface ZipFolderClassification {
  folder_path: string;
  file_count: number;
  course_code: string;
  semester_code: string;
  resource_type: string;
  confidence: string;
}

export interface SeniorZipBundleItem {
  id: number;
  title: string;
  year_label: string;
  file_name: string;
  file_size_bytes: number;
  ai_classification: ZipFolderClassification[];
  status: "UPLOADING" | "AWAITING_UPLOADER" | "PENDING_LIBRARIAN" | "PUBLISHED" | "REJECTED";
  uploader_id: number;
  uploader_name: string;
  uploader_username: string;
  created_at: string;
}

export interface UploaderProfileData {
  id: number;
  full_name: string;
  username: string;
  student_id: string;
  role_display: string;
  department_name: string;
  session_name: string;
  batch_label: string;
  email: string;
  phone: string;
  photo_data: string;
  verified_contributions: number;
  verified_zip_bundles: number;
}

export async function getKnowledgeResources(params?: { semester?: string; type?: string; q?: string }): Promise<KnowledgeResourceItem[]> {
  const qs = new URLSearchParams();
  if (params?.semester && params.semester !== "ALL") qs.set("semester", params.semester);
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  if (params?.q) qs.set("q", params.q);
  const res = await fetch(`${API_URL}/knowledge/?${qs.toString()}`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : [];
}

export async function createKnowledgeResource(payload: {
  course_code: string;
  semester_code: string;
  title: string;
  resource_type: string;
  teacher_name: string;
  contributor?: string;
  batch_label?: string;
  external_url?: string;
}): Promise<KnowledgeResourceItem> {
  const res = await fetch(`${API_URL}/knowledge/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to add resource"));
  return data;
}

export async function getPendingKnowledgeResources(): Promise<KnowledgeResourceItem[]> {
  const res = await fetch(`${API_URL}/knowledge/?pending=1`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : [];
}

export async function actOnKnowledgeResource(id: number, action: "approve" | "reject") {
  const res = await fetch(`${API_URL}/knowledge/${id}/action/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}

export function getKnowledgeOpenUrl(id: number): string {
  return `${API_URL}/knowledge/${id}/open/`;
}

export async function getZipBundles(): Promise<SeniorZipBundleItem[]> {
  const res = await fetch(`${API_URL}/knowledge/zip/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : [];
}

export async function uploadKnowledgeZipChunked(
  file: File,
  title: string,
  yearLabel: string,
  onProgress: (pct: number) => void
): Promise<{ status: string; message?: string; bundle: SeniorZipBundleItem }> {
  const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB chunks -> safely supports 2-3GB ZIP files
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
  const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  let lastData: { status: string; message?: string; bundle: SeniorZipBundleItem } | null = null;
  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(file.size, start + CHUNK_SIZE);
    const blob = file.slice(start, end);
    const fd = new FormData();
    fd.append("upload_id", uploadId);
    fd.append("chunk_index", String(i));
    fd.append("total_chunks", String(totalChunks));
    fd.append("file_name", file.name);
    fd.append("title", title);
    fd.append("year_label", yearLabel);
    fd.append("chunk", blob, file.name);

    const res = await fetch(`${API_URL}/knowledge/zip/`, {
      method: "POST",
      credentials: "include",
    headers: authHeaders(),
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(parseError(data, "ZIP upload failed"));
    lastData = data;
    onProgress(Math.round(((i + 1) / totalChunks) * 100));
  }
  return lastData!;
}

export async function actOnZipBundle(
  bundleId: number,
  action: "confirm_by_uploader" | "approve_by_librarian" | "reject",
  aiClassification?: ZipFolderClassification[]
) {
  const res = await fetch(`${API_URL}/knowledge/zip/${bundleId}/action/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action, ai_classification: aiClassification }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "ZIP action failed"));
  return data;
}

export function getZipDownloadUrl(bundleId: number): string {
  return `${API_URL}/knowledge/zip/${bundleId}/download/`;
}

export async function getUploaderProfile(userId: number): Promise<UploaderProfileData> {
  const res = await fetch(`${API_URL}/knowledge/uploader/${userId}/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not load uploader profile"));
  return data;
}

export interface CTOverviewItem {
  id: number;
  session_name: string;
  batch_label: string;
  course_code: string;
  course_title: string;
  semester_code: string;
  examiner_name: string;
  full_marks: number;
  status: "DRAFT" | "PUBLISHED";
  published_at: string | null;
  updated_at?: string | null;
  was_edited_after_publish?: boolean;
  is_my_course?: boolean;
  can_manage?: boolean;
  class_participation?: number | null;
  ct_hw_assignment?: number | null;
  total_marks?: number | null;
  remarks?: string;
  graded_count?: number;
  total_students?: number;
}

export interface TeacherRoutineSlot {
  day: string;
  time: string;
  start_24h: string;
  semester_code: string;
  semester_label: string;
  batch: string;
  course_code: string;
  course_title: string;
  credit: string;
  course: string;
  room: string;
  teacher_initial: string;
}

export interface TeacherRoutineResponse {
  effective_from: string;
  teacher_initial: string;
  teacher_name: string;
  next_class: TeacherRoutineSlot | null;
  routine: TeacherRoutineSlot[];
}

export interface ClassroomCardItem {
  id: number;
  course_code: string;
  course_title: string;
  semester_code: string;
  session_name: string;
  batch_label: string;
  teacher_id: number | null;
  teacher_name: string;
  teacher_initial: string;
  join_code: string;
  theme_color: string;
  schedule_summary: string;
  posts_count: number;
  assignments_count: number;
  is_my_class: boolean;
  can_manage: boolean;
}

export interface ClassroomCommentItem {
  id: number;
  author_name: string;
  author_role: string;
  body: string;
  created_at: string;
}

export interface AssignmentSubmissionItem {
  id: number;
  student_id_code: string;
  student_name: string;
  submission_text: string;
  attachment_url: string;
  attachment_name: string;
  grade: string;
  feedback: string;
  submitted_at: string;
}

export interface ClassroomPostItem {
  id: number;
  post_type: "ANNOUNCEMENT" | "SLIDE" | "ASSIGNMENT" | "MATERIAL" | "LAB";
  post_type_label: string;
  title: string;
  body: string;
  author_name: string;
  attachment_url: string;
  attachment_name: string;
  due_date: string;
  points: number;
  created_at: string;
  comments: ClassroomCommentItem[];
  my_submission: AssignmentSubmissionItem | null;
  submissions: AssignmentSubmissionItem[];
  submissions_count: number;
}

export interface ClassroomDetailResponse {
  classroom: ClassroomCardItem;
  posts: ClassroomPostItem[];
  people: {
    teacher: { name: string; initial: string; email: string };
    students: { student_id: string; full_name: string; is_readmission: boolean }[];
    student_count: number;
  };
}

export async function getClassrooms(): Promise<{
  role_scope: "STUDENT" | "TEACHER";
  session_name?: string;
  batch_label?: string;
  current_classrooms: ClassroomCardItem[];
  backlog_classrooms: ClassroomCardItem[];
}> {
  const res = await fetch(`${API_URL}/classrooms/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) return { role_scope: "STUDENT", current_classrooms: [], backlog_classrooms: [] };
  return res.json();
}

export async function publishTeacherAllotment() {
  const res = await fetch(`${API_URL}/classrooms/publish-allotment/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to publish teacher allotment"));
  return data;
}

export async function getClassroomDetail(classroomId: number): Promise<ClassroomDetailResponse> {
  const res = await fetch(`${API_URL}/classrooms/${classroomId}/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not load classroom"));
  return data;
}

export async function createClassroomPost(
  classroomId: number,
  payload: {
    post_type: string;
    title: string;
    body?: string;
    attachment_url?: string;
    attachment_name?: string;
    due_date?: string;
    points?: number;
  }
) {
  const res = await fetch(`${API_URL}/classrooms/${classroomId}/posts/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not create post"));
  return data;
}

export async function deleteClassroomPost(classroomId: number, postId: number) {
  const res = await fetch(`${API_URL}/classrooms/${classroomId}/posts/${postId}/`, {
    method: "DELETE",
    credentials: "include",
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not delete post"));
  return data;
}

export async function addClassroomComment(postId: number, body: string) {
  const res = await fetch(`${API_URL}/classrooms/posts/${postId}/comments/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not add comment"));
  return data;
}

export async function submitClassroomAssignment(
  postId: number,
  payload: {
    action?: "submit" | "grade";
    submission_text?: string;
    attachment_url?: string;
    attachment_name?: string;
    submission_id?: number;
    grade?: string;
    feedback?: string;
  }
) {
  const res = await fetch(`${API_URL}/classrooms/posts/${postId}/submit/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Submission failed"));
  return data;
}

export async function getTeacherRoutine(): Promise<TeacherRoutineResponse> {
  const res = await fetch(`${API_URL}/teacher-routine/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) {
    return { effective_from: "26/09/2026", teacher_initial: "", teacher_name: "", next_class: null, routine: [] };
  }
  return res.json();
}

export async function getCTMarksOverview(): Promise<{
  role_scope: "STUDENT" | "TEACHER";
  session_name?: string;
  batch_label?: string;
  items: CTOverviewItem[];
}> {
  const res = await fetch(`${API_URL}/ct-marks/overview/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : { role_scope: "STUDENT", items: [] };
}

export interface ConsultationSlotBooking {
  id: number;
  requester_name: string;
  requester_username: string;
  status: "PENDING" | "APPROVED";
  topic: string;
}

export interface ConsultationSlotItem {
  id: number;
  teacher: number;
  teacher_name: string;
  teacher_email: string;
  day_of_week: string;
  time_range: string;
  room: string;
  is_active: boolean;
  active_bookings: ConsultationSlotBooking[];
  bookings_count?: number;
  is_my_project_supervisor?: boolean;
  is_my_course_teacher?: boolean;
  linked_courses?: string[];
}

export interface ProjectAllocationItem {
  id: number;
  student_id?: string;
  student_name?: string;
  session_name: string;
  batch_label?: string;
  semester_code: string;
  course_code: string;
  course_title: string;
  supervisor_name: string;
  project_note: string;
}

export interface ConsultationBookingItem {
  id: number;
  slot: number;
  teacher_name: string;
  day_of_week: string;
  time_range: string;
  room: string;
  requester_name: string;
  requester_username: string;
  requester_role: string;
  topic: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  created_at: string;
}

export async function getConsultations(): Promise<{
  slots: ConsultationSlotItem[];
  bookings: ConsultationBookingItem[];
  my_project_allocations?: ProjectAllocationItem[];
  supervised_projects?: ProjectAllocationItem[];
}> {
  const res = await fetch(`${API_URL}/consultations/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Consultations are only available for Students, Alumni, and Teachers.");
  return res.json();
}

export async function bookConsultationSlot(slotId: number, topic: string) {
  const res = await fetch(`${API_URL}/consultations/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action: "book", slot_id: slotId, topic }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Booking failed"));
  return data;
}

export async function cancelConsultationSlot(slotId: number): Promise<{ status: string; id: number; notified_count: number }> {
  const res = await fetch(`${API_URL}/consultations/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action: "cancel_slot", slot_id: slotId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not cancel slot"));
  return data;
}

export async function addConsultationSlot(day_of_week: string, time_range: string, room: string) {
  const res = await fetch(`${API_URL}/consultations/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action: "add_slot", day_of_week, time_range, room }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not add slot"));
  return data;
}

export async function actOnConsultationBooking(bookingId: number, action: "approve" | "reject" | "cancel") {
  const res = await fetch(`${API_URL}/consultations/${bookingId}/action/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}

export interface LibraryBookItem {
  id: number;
  title: string;
  author: string;
  edition: string;
  publisher: string;
  year: string;
  course_codes: string;
  semester_code: string;
  total_copies: number;
  available_copies: number;
  shelf_location: string;
}

export async function getLibraryBooks(semester?: string, q?: string): Promise<LibraryBookItem[]> {
  const params = new URLSearchParams();
  if (semester && semester !== "ALL") params.set("semester", semester);
  if (q && q.trim()) params.set("q", q.trim());
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${API_URL}/library/books/${qs}`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : [];
}

export async function addLibraryBook(payload: {
  title: string;
  author: string;
  edition?: string;
  publisher?: string;
  year?: string;
  course_codes?: string;
  semester_code?: string;
  total_copies?: number;
  shelf_location?: string;
}): Promise<LibraryBookItem> {
  const res = await fetch(`${API_URL}/library/books/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not add book"));
  return data;
}

export interface LibraryBookRequestItem {
  id: number;
  title: string;
  requested_by: string;
  votes: number;
  has_upvoted: boolean;
  status?: "REQUESTED" | "AVAILABLE";
  available_note?: string;
  created_at: string;
}

export async function getLibraryRequests(): Promise<LibraryBookRequestItem[]> {
  const res = await fetch(`${API_URL}/library/requests/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : [];
}

export async function createLibraryRequest(title: string): Promise<LibraryBookRequestItem> {
  const res = await fetch(`${API_URL}/library/requests/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ title }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not request book"));
  return data;
}

export async function upvoteLibraryRequest(reqId: number): Promise<{ id: number; votes: number; has_upvoted: boolean }> {
  const res = await fetch(`${API_URL}/library/requests/${reqId}/upvote/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Already upvoted"));
  return data;
}

export async function markLibraryRequestAvailable(
  reqId: number,
  payload: { available_note?: string; copies?: number; author?: string; shelf_location?: string }
): Promise<{ id: number; status: string; notified_count: number; message: string }> {
  const res = await fetch(`${API_URL}/library/requests/${reqId}/available/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to mark book available"));
  return data;
}

export interface PhysicalMarksheetNoticeItem {
  id: number;
  exam_title: string;
  semester_code: string;
  message: string;
  total_listed_ids: number;
  target_student_ids?: string[];
  posted_by_name: string;
  created_at: string;
  notified_registered_count?: number;
}

export interface AvailableExamForMarksheet {
  exam_title: string;
  semester_code: string;
  student_ids: string[];
  count: number;
}

export async function getPhysicalMarksheetNotices(): Promise<{
  notices: PhysicalMarksheetNoticeItem[];
  available_exams: AvailableExamForMarksheet[];
}> {
  const res = await fetch(`${API_URL}/library/marksheets/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : { notices: [], available_exams: [] };
}

export async function postPhysicalMarksheetNotice(payload: {
  exam_title: string;
  semester_code?: string;
  message: string;
  student_ids: string | string[];
}): Promise<PhysicalMarksheetNoticeItem> {
  const res = await fetch(`${API_URL}/library/marksheets/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to post physical marksheet notice"));
  return data;
}

export interface DepartmentNoticeItem {
  id: number;
  title: string;
  body: string;
  target_role: string;
  target_program: string;
  target_session: string;
  posted_by_name: string;
  attachment_name: string;
  attachment_data: string;
  is_pinned?: boolean;
  created_at: string;
  notified_count?: number;
  target_summary?: string;
}

export async function getNotices(q?: string): Promise<DepartmentNoticeItem[]> {
  const qs = q ? `?q=${encodeURIComponent(q)}` : "";
  const res = await fetch(`${API_URL}/notices/${qs}`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : [];
}

export async function createNotice(payload: {
  title: string;
  body: string;
  target_role: string;
  target_program: string;
  target_session?: string;
  attachment_name?: string;
  attachment_data?: string;
  is_pinned?: boolean;
}): Promise<DepartmentNoticeItem> {
  const res = await fetch(`${API_URL}/notices/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to publish notice"));
  return data;
}

export async function deleteNotice(noticeId: number) {
  const res = await fetch(`${API_URL}/notices/${noticeId}/`, {
    method: "DELETE",
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to delete notice");
  return res.json();
}

export async function updateNotice(
  noticeId: number,
  payload: {
    is_pinned?: boolean;
    attachment_name?: string;
    attachment_data?: string;
  }
): Promise<DepartmentNoticeItem> {
  const res = await fetch(`${API_URL}/notices/${noticeId}/`, {
    method: "PATCH",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to update notice");
  return data;
}

export async function triggerWeeklyNoticeReport(): Promise<{
  status: string;
  notified_chairmen: number;
  download_url: string;
}> {
  const res = await fetch(`${API_URL}/notices/send-weekly-report/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to send weekly report");
  return data;
}

export function getWeeklyNoticePdfUrl(): string {
  return `${API_URL}/notices/weekly-report-pdf/`;
}

export async function deleteConsultationSlot(slotId: number) {
  const res = await fetch(`${API_URL}/consultations/slots/${slotId}/`, {
    method: "DELETE",
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to delete slot");
  return res.json();
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  link: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

export async function getNotifications(): Promise<{ unread_count: number; items: NotificationItem[] }> {
  const res = await fetch(`${API_URL}/notifications/`, {
    credentials: "include",
    headers: authHeaders(),
  });
  return res.ok ? res.json() : { unread_count: 0, items: [] };
}

export async function markNotificationsRead(id?: number) {
  await fetch(`${API_URL}/notifications/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(id ? { id } : {}),
  });
}

export async function aiDraftNotice(raw_text: string, author_role: string) {
  const res = await fetch(`${AI_URL}/notices/draft`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw_text, author_role }),
  });
  if (!res.ok) throw new Error("AI Service unavailable on port 8001");
  return res.json() as Promise<{
    suggested_title: string;
    polished_body: string;
    recommended_target_role: string;
    recommended_program: string;
    recommended_session: string;
  }>;
}

export async function aiStudyTutor(course_code: string, question: string, days_until_exam = 4) {
  const res = await fetch(`${AI_URL}/tutor/ask`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ course_code, question, days_until_exam }),
  });
  if (!res.ok) throw new Error("AI Service unavailable on port 8001");
  return res.json();
}

export async function aiIngestDocument(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${AI_URL}/documents/ingest`, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || "Could not analyze PDF");
  return data;
}

export async function aiPlanCGPA(payload: {
  current_earned_credits: number;
  current_cgpa: number;
  required_graduation_credits: number;
  planned_courses: { code: string; credit: number; expected_gp: number }[];
}) {
  const res = await fetch(`${AI_URL}/analyze/cgpa`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("AI CGPA Planner unavailable");
  return res.json();
}

export async function aiCheckSimilarity(payload: {
  course_code: string;
  assignment_title: string;
  submissions: { student_id: string; content: string }[];
  threshold?: number;
}) {
  const res = await fetch(`${AI_URL}/analyze/similarity`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("AI Copy Detector unavailable");
  return res.json();
}

export async function aiExtractResultPdf(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${AI_URL}/results/extract`, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || "Could not extract result PDF");
  return data;
}

export async function publishOfficialResultPdf(file: File, semesterCode: string, primaryIdPrefix = "CE24") {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("semester_code", semesterCode);
  fd.append("primary_id_prefix", primaryIdPrefix);
  const res = await fetch(`${API_URL}/results/publish/`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders(),
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not publish result PDF"));
  return data;
}

export async function aiLibraryPurchasePlan() {
  const res = await fetch(`${AI_URL}/library/purchase-plan`, {
    method: "POST",
    credentials: "include",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("AI Library Agent unavailable on port 8001");
  return res.json();
}