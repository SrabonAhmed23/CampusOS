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
}

export interface HallItem {
  id: number;
  name: string;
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

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("campusos_access");
}

export function saveTokens(access: string, refresh: string) {
  localStorage.setItem("campusos_access", access);
  localStorage.setItem("campusos_refresh", refresh);
}

export function clearTokens() {
  localStorage.removeItem("campusos_access");
  localStorage.removeItem("campusos_refresh");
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

export async function login(username: string, password: string) {
  const res = await fetch(`${API_URL}/auth/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Invalid credentials"));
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

export async function getMe(): Promise<CampusUser> {
  const res = await fetch(`${API_URL}/auth/me/`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error("Unauthorized");
  return res.json();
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
  const token = getToken();
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${API_URL}/modules/`, { headers });
  return res.ok ? res.json() : [];
}

export async function getApprovals(params?: { department?: string; session?: string; search?: string; sort?: string }) {
  const qs = new URLSearchParams();
  if (params?.department) qs.set("department", params.department);
  if (params?.session) qs.set("session", params.session);
  if (params?.search) qs.set("search", params.search);
  if (params?.sort) qs.set("sort", params.sort);
  const res = await fetch(`${API_URL}/auth/approvals/?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error("Not authorized to view approvals");
  return res.json();
}

export async function actOnRegistration(userId: number, action: "approve" | "forward_to_register" | "reject") {
  const res = await fetch(`${API_URL}/auth/approvals/${userId}/action/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}

export async function actOnAdmitCard(studentId: string, action: "mark_ucam_registered" | "approve" | "lock" | "reject", comment?: string) {
  const res = await fetch(`${API_URL}/auth/admit-card/${studentId}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action, comment: comment || "" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Admit card action failed"));
  return data;
}

export async function actOnAlumni(studentId: string, action: "request" | "approve" | "reject", comment?: string) {
  const res = await fetch(`${API_URL}/auth/alumni-verify/${studentId}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action, comment: comment || "" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Alumni action failed"));
  return data;
}

export async function submitChairmanChange(session_name: string, required_credits: number) {
  const res = await fetch(`${API_URL}/auth/change-requests/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ session_name, required_credits }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Change request failed"));
  return data;
}

export async function actOnChangeRequest(reqId: number, action: "approve" | "reject") {
  const res = await fetch(`${API_URL}/auth/change-requests/${reqId}/action/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Pre-approval failed"));
  return data;
}

export async function getHallPortal() {
  const res = await fetch(`${API_URL}/auth/hall-portal/`, {
    headers: { Authorization: `Bearer ${getToken()}` },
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
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Account creation failed"));
  return data;
}

export async function askCopilot(message: string) {
  const res = await fetch(`${AI_URL}/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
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
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "ID card update failed"));
  return data;
}

export async function actOnIDCorrection(reqId: number, action: "approve" | "reject") {
  const res = await fetch(`${API_URL}/auth/id-card-corrections/${reqId}/action/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}
export async function submitAdmitCardInfo(studentId: string, payload: Record<string, string>) {
  const res = await fetch(`${API_URL}/auth/admit-card/${studentId}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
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
  entries: CTMarkEntryItem[];
}

export async function getCTMarksSheet(session: string, course: string): Promise<CTMarksSheetData> {
  const res = await fetch(
    `${API_URL}/ct-marks/?session=${encodeURIComponent(session)}&course=${encodeURIComponent(course)}`,
    { headers: { Authorization: `Bearer ${getToken()}` } }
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
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to save CT marks"));
  return data;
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
    headers: { Authorization: `Bearer ${getToken()}` },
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
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to add resource"));
  return data;
}

export async function getPendingKnowledgeResources(): Promise<KnowledgeResourceItem[]> {
  const res = await fetch(`${API_URL}/knowledge/?pending=1`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  return res.ok ? res.json() : [];
}

export async function actOnKnowledgeResource(id: number, action: "approve" | "reject") {
  const res = await fetch(`${API_URL}/knowledge/${id}/action/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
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
    headers: { Authorization: `Bearer ${getToken()}` },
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
      headers: { Authorization: `Bearer ${getToken()}` },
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
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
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
    headers: { Authorization: `Bearer ${getToken()}` },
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
  class_participation?: number | null;
  ct_hw_assignment?: number | null;
  total_marks?: number | null;
  remarks?: string;
  graded_count?: number;
  total_students?: number;
}

export async function getCTMarksOverview(): Promise<{
  role_scope: "STUDENT" | "TEACHER";
  session_name?: string;
  batch_label?: string;
  items: CTOverviewItem[];
}> {
  const res = await fetch(`${API_URL}/ct-marks/overview/`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  return res.ok ? res.json() : { role_scope: "STUDENT", items: [] };
}

export interface ConsultationSlotItem {
  id: number;
  teacher: number;
  teacher_name: string;
  teacher_email: string;
  day_of_week: string;
  time_range: string;
  room: string;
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
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
}

export async function getConsultations(): Promise<{
  slots: ConsultationSlotItem[];
  bookings: ConsultationBookingItem[];
}> {
  const res = await fetch(`${API_URL}/consultations/`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error("Consultations are only available for Students, Alumni, and Teachers.");
  return res.json();
}

export async function bookConsultationSlot(slotId: number, topic: string) {
  const res = await fetch(`${API_URL}/consultations/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action: "book", slot_id: slotId, topic }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Booking failed"));
  return data;
}

export async function addConsultationSlot(day_of_week: string, time_range: string, room: string) {
  const res = await fetch(`${API_URL}/consultations/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action: "add_slot", day_of_week, time_range, room }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not add slot"));
  return data;
}

export async function actOnConsultationBooking(bookingId: number, action: "approve" | "reject" | "cancel") {
  const res = await fetch(`${API_URL}/consultations/${bookingId}/action/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Action failed"));
  return data;
}

export interface LibraryBookRequestItem {
  id: number;
  title: string;
  requested_by: string;
  votes: number;
  has_upvoted: boolean;
  created_at: string;
}

export async function getLibraryRequests(): Promise<LibraryBookRequestItem[]> {
  const res = await fetch(`${API_URL}/library/requests/`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  return res.ok ? res.json() : [];
}

export async function createLibraryRequest(title: string): Promise<LibraryBookRequestItem> {
  const res = await fetch(`${API_URL}/library/requests/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ title }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Could not request book"));
  return data;
}

export async function upvoteLibraryRequest(reqId: number): Promise<{ id: number; votes: number; has_upvoted: boolean }> {
  const res = await fetch(`${API_URL}/library/requests/${reqId}/upvote/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Already upvoted"));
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
  created_at: string;
}

export async function getNotices(): Promise<DepartmentNoticeItem[]> {
  const res = await fetch(`${API_URL}/notices/`, {
    headers: { Authorization: `Bearer ${getToken()}` },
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
}): Promise<DepartmentNoticeItem> {
  const res = await fetch(`${API_URL}/notices/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(data, "Failed to publish notice"));
  return data;
}