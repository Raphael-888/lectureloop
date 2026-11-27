// Types mirror docs/api-contract.md. If the contract changes, update this file.

export interface Concept {
  id: string;
  name: string;
  summary?: string;
  pages: number[];
  prerequisites: string[]; // ids of DIRECT prerequisite concepts
}

export type QuestionType = "multiple_choice" | "short_answer";

export interface Question {
  id: string;
  concept_id: string;
  type: QuestionType;
  prompt: string;
  options?: string[]; // only for multiple_choice, e.g. "B. Bottom-up"
}

export type MasteryLabel = "mastered" | "confused" | "not_mastered" | "untested";

export interface Mastery {
  concept_id: string;
  p_mastery: number; // 0–1, from BKT
  label: MasteryLabel;
}

export interface TraceEvent {
  step: number;
  time: string; // ISO timestamp
  tool: string;
  reason: string;
  summary: string;
}

export type LectureStatus = "processing" | "ready" | "failed";

export interface UploadResponse {
  lecture_id: string;
  status: LectureStatus;
}

export interface ConceptsResponse {
  lecture_id: string;
  status: LectureStatus;
  error?: string | null;
  title?: string;
  page_count?: number;
  overview?: string; // Markdown, empty until ready
  concepts: Concept[];
  stage?: "parse" | "extract" | "render" | "done"; // processing progress
  timings?: Record<string, number>; // seconds per finished stage: parse_s, extract_s, render_s
  content_pages?: number; // slides with readable text
}

export interface LecturePage {
  page: number;
  title: string;
  page_type: string;
  text: string;
  concept_ids: string[];
}

export interface PagesResponse {
  lecture_id: string;
  pages: LecturePage[];
}

export interface SessionResponse {
  session_id: string;
  questions: Question[];
}

export type Difficulty = "easier" | "same" | "harder";

export interface Preferences {
  question_type: QuestionType | null; // null = the agent decides
  difficulty: Difficulty;
}

export interface ChatMessage {
  role: "student" | "tutor";
  text: string;
  time?: string;
}

// One concept on the review page (docs/api-contract.md, 3b). Text may contain **bold** and
// "p. N" / "pp. N–M" page references, which the page turns into links to the slides.
export interface ConceptCard {
  concept_id: string;
  one_line: string;
  formula?: string; // plain Unicode math; empty when the slides have none
  common_mistake?: string;
}

export interface SessionState {
  session_id: string;
  lecture_id: string;
  concept_ids: string[];
  scope_summary: string; // Markdown
  scope_cards?: ConceptCard[]; // one per concept; missing on sessions created before Nov 26
  preferences: Preferences;
  chat: ChatMessage[];
  current_question: Question | null;
  mastery: Mastery[];
  answered: number;
  done: boolean;
}

export interface ChatResponse {
  reply: string;
  preferences: Preferences;
  changed: string[]; // "question_type" | "difficulty"
}

export interface Citation {
  page: number;
  quote: string;
}

export type NextAction = "next_question" | "explain" | "test_prerequisite" | "done";

// The root-cause card after a wrong answer (docs/api-contract.md, 4).
export interface RootCauseFocus {
  status: "checking" | "found"; // checking = the prerequisite is tested next; found = the gap, being re-taught
  root: string;
  symptom: string;
  path: string[]; // root -> ... -> symptom
  context: string[]; // root's own prerequisites that were tested
}

export interface AnswerResponse {
  correct: boolean;
  concept_id: string;
  feedback: string;
  correct_option?: string | null; // multiple choice: the right letter, for colouring the options
  model_answer?: string | null; // short answer: the reference answer
  focus?: RootCauseFocus | null;
  citation?: Citation | null;
  mastery: Mastery[];
  next_action: NextAction;
  next_questions: Question[];
}

export interface TraceResponse {
  events: TraceEvent[];
}

export interface Flashcard {
  front: string;
  back: string;
  concept_id: string;
  page: number;
}

export interface NotesResponse {
  summary_markdown: string;
  weak_concepts: string[];
  flashcards: Flashcard[];
}

// ---------- Nov 12: main page colours, bookmarks, quiz settings ----------

export interface LectureMastery {
  lecture_id: string;
  mastery: Mastery[];
  sessions: number;
}

export interface BookmarkItem {
  question: Question;
  concept_name: string;
  your_answer?: string | null;
  correct?: boolean | null;
  added_at: string;
  session_id: string;
}

export interface BookmarksResponse {
  lecture_id: string;
  items: BookmarkItem[];
}

export interface PreferencesUpdate {
  question_type?: QuestionType;
  difficulty?: Difficulty;
  clear_question_type?: boolean;
}

// GET /api/sessions/{id}/summary: the screen after "End" or the last question.
export interface SummaryConcept {
  concept_id: string;
  name: string;
  pages: number[];
  p_before: number;
  p_after: number | null; // null = not tested this session
  label: MasteryLabel;
  in_scope: boolean; // false = the tutor tested it as a prerequisite
}

export interface SummaryRootCause {
  symptom: string;
  root: string;
  hidden: boolean; // the gap was in a different concept from the one answered wrong
  fixed: boolean;
  path: string[]; // root -> ... -> symptom
  context: string[];
  explanation: string;
  pages: number[];
}

export interface SummaryNote {
  concept_id: string;
  text: string;
  page: number;
}

export interface SummaryMistake {
  number: number; // question number in the session
  question_id: string;
  concept_id: string;
  type: QuestionType;
  prompt: string;
  your_answer: string;
  correct_answer: string;
  explanation?: string;
  page?: number | null;
  root_of?: string | null; // this concept was the root cause behind that one
  traced_to?: string | null; // this mistake was traced back to that concept
}

export interface SessionSummary {
  session_id: string;
  lecture_id: string;
  lecture_title: string;
  done: boolean;
  answered: number;
  correct: number;
  seconds: number;
  mastered: number;
  scope_total: number;
  concepts: SummaryConcept[];
  root_causes: SummaryRootCause[];
  notes: SummaryNote[];
  mistakes: SummaryMistake[];
}
