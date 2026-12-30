import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { api, type ApiResponse, GOOGLE_CLIENT_ID } from "./api";
import gymHero from "./assets/gym-hero.webp";
import { clipUrl, hasClip } from "./voiceClips";
import { pickEventVoice } from "./eventVoice";
import { prefs, loadLocalPrefs, saveLocalPrefs, applyPrefsToDocument, startDomTranslation, type Lang, type Theme, type VoiceKind, translateText } from "./i18n";
import {
  LM,
  angleDeg,
  demoPoseAt,
  drawSkeleton,
  ghostPoseAt,
  mid,
  type Pt,
} from "./pose";
import { analyzeLight, assessLight, checkPerson, PersonStability, type LightStats } from "./personGate";
import { applyGhostFit, distanceGuidance, fixedGhostFit, type GhostFit } from "./ghostFit";
import { VoiceGate } from "./voicePolicy.mjs";
import { MovementTracker, metrics as movementMetrics, isPushupPose, isPlankPose, isStandingPose } from "./movementGate.mjs";
import { createPoseLoader, downloadPoseAssets, PoseTimeoutError, POSE_WASM_BASE, type PoseLoaderState } from "./poseLoader";
import { buildWeeklyLog, formatDuration } from "./weeklyLog";
import { buildWeeklyPlan } from "./weeklyPlan";
import { buildStreak } from "./streak";

// ---------------------------------------------------------------- exercises

type Section = "gym" | "dabke";
type Kind = "reps" | "hold" | "steps";
type Mode = "camera" | "demo" | "test";

interface Exercise {
  id: string;
  name: string;
  section: Section;
  kind: Kind;
  tagline: string;
  corrects: string[];
  setup: string;
  cycleSec: number;
  targets: number[];
  unit: string;
  level: string;
}

const EXERCISES: Exercise[] = [
  {
    id: "squat",
    name: "سكوات",
    section: "gym",
    kind: "reps",
    tagline: "ملك تمارين الرجلين، بالبيت وبدون أوزان",
    corrects: ["عمق النزول", "ركب داخلة لجوا", "ظهر منحني"],
    setup: "حط الجوال قدامك على كرسي أو طاولة، مش بعيد كتير، وخلي جسمك كله يبين من الراس للرجلين. انزل مع الشبح واطلع معه.",
    cycleSec: 4.4,
    targets: [8, 12, 16],
    unit: "تكرار",
    level: "أساسي",
  },
  {
    id: "pushup",
    name: "ضغط",
    section: "gym",
    kind: "reps",
    tagline: "صدر وكتف وترايسبس بوزن جسمك",
    corrects: ["خصر نازل", "خصر مرفوع زيادة", "نزول ناقص"],
    setup: "حط الجوال على الأرض بجنبك أو قدامك بزاوية، بحيث يبين جسمك كامل وانت بوضعية الضغط.",
    cycleSec: 4.2,
    targets: [8, 12, 16],
    unit: "تكرار",
    level: "متوسط",
  },
  {
    id: "plank",
    name: "بلانك",
    section: "gym",
    kind: "hold",
    tagline: "ثبات وبطن مشدود، والمدرب عينه على خصرك",
    corrects: ["خصر نازل", "خصر مرفوع زيادة"],
    setup: "حط الجوال بجنبك على الأرض. اثبت على كوعك وخلي جسمك خط واحد مستقيم مثل الشبح.",
    cycleSec: 4,
    targets: [30, 45, 60],
    unit: "ثانية ثبات",
    level: "أساسي",
  },
  {
    id: "lunge",
    name: "لانج",
    section: "gym",
    kind: "reps",
    tagline: "توازن وقوة رجل وحدة كل مرة",
    corrects: ["ظهر مايل", "نزول ناقص"],
    setup: "حط الجوال قدامك مش بعيد كتير. خطوة لقدام، انزل مع الشبح، وارجع. بدّل الرجل كل مجموعة.",
    cycleSec: 4.6,
    targets: [8, 12, 16],
    unit: "تكرار",
    level: "متوسط",
  },
  {
    id: "dabke-basic",
    name: "المرحلة ١ · الشمالية الأساسية",
    section: "dabke",
    kind: "steps",
    tagline: "الخطوة الشامية الأصلية ببطء: ست عدّات، تقطيع ورفعة ودقّة",
    corrects: ["رجل غلط", "تأخير عن الإيقاع", "رفعة واطية", "توقيت الخطوة"],
    setup: "المرحلة الأولى والأسهل. حط الجوال قدامك وخلي رجليك يبينوا منيح. الشمالية ست عدّات: ١ قطّع شمالك قدام يمينك، ٢ خطوة يمين لبرّا، ٣ قطّع شمالك قدام يمينك مرة ثانية، ٤ خطوة يمين لبرّا، ٥ ارفع ركبتك الشمال واركل لقدام، ٦ ادقّها بالأرض بقوة. إيديك لفوق ماسك الصف مثل الشبح، والصف بيتحرك على جنب مع كل دورة.",
    cycleSec: 5.2,
    targets: [24, 36, 48],
    unit: "خطوة صح",
    level: "مرحلة ١",
  },
  {
    id: "dabke-stomp",
    name: "المرحلة ٢ · الشعراوية",
    section: "dabke",
    kind: "steps",
    tagline: "نفس الست عدّات بدقّات أقوى ورفعة أعلى، مثل الشعراوية",
    corrects: ["رجل غلط", "تأخير عن الإيقاع", "رفعة واطية", "قوة الدقّة"],
    setup: "المرحلة الثانية: الشعراوية معروفة بخطواتها ودقّاتها القوية. نفس ست عدّات الشمالية، بس الرفعة أعلى والدقّة أقوى والإيقاع أسرع شوي. ركّز على العدّة الخامسة: ركبة عالية وركلة واضحة، والسادسة دقّة تهز الأرض وجسمك ينزل معها.",
    cycleSec: 4.0,
    targets: [36, 48, 60],
    unit: "دقّة صح",
    level: "مرحلة ٢",
  },
  {
    id: "dabke-pro",
    name: "المرحلة ٣ · الغزل",
    section: "dabke",
    kind: "steps",
    tagline: "ست عدّات وبعدها ثلاث دقّات قوية بالرجل اليمين، علامة الغزل",
    corrects: ["رجل غلط", "تأخير عن الإيقاع", "رفعة واطية", "قوة الدقّة"],
    setup: "المرحلة الثالثة: الغزل مميزة بثلاث دقّات قوية بالرجل اليمين. اعمل الست عدّات مثل ما تعلمت، وبعدها ثلاث عدّات زيادة: ارفع يمينك وادقّها، ارفع وادقّ، ارفع وادقّ أقوى وحدة. تسع عدّات بالدورة، ونيفاليا بتقيّم كل عدّة لحالها.",
    cycleSec: 5.6,
    targets: [36, 54, 72],
    unit: "دقّة صح",
    level: "مرحلة ٣",
  },
  {
    id: "dabke-farah",
    name: "المرحلة ٤ · الفره",
    section: "dabke",
    kind: "steps",
    tagline: "أسرع مرحلة: ست عدّات نشيطة بقفزة خفيفة، بدها لياقة",
    corrects: ["رجل غلط", "تأخير عن الإيقاع", "رفعة واطية", "قوة الدقّة"],
    setup: "المرحلة الرابعة: الفره من أنشط أنواع الدبكة وبدها لياقة عالية. ست عدّات سريعة، قفزة خفيفة مع كل عدّة، رفعة عالية ودقّة قوية. حافظ على سلسلتك عشان الإيقاع يضل يسرع وما يوقف، وإذا تعبت ارجع لمرحلة أهدى.",
    cycleSec: 3.0,
    targets: [48, 60, 72],
    unit: "دقّة صح",
    level: "مرحلة ٤",
  },
];

const ENC = ["ممتاز!", "هيك الصح!", "قوي!", "كمّل هيك!", "وحش!", "برافو!", "ثابت!", "نظيف!", "قدها!", "روعة!"];

const TEACH_LINES: Record<string, string[]> = {
  squat: [
    "شوف الشبح منيح قبل ما تبدأ. رجليك بعرض كتافك بالضبط، وأصابع رجليك لبرّا شوي، وظهرك مستقيم وصدرك مفتوح لفوق.",
    "انزل ببطء وبهدوء، كأنك قاعد على كرسي وراك بالضبط. وزنك على كعوبك، وما تخلي ركبك تتقدم كثير عن أصابع رجليك.",
    "انتبه لركبك منيح: لازم يضلوا لبرّا بنفس اتجاه أصابع رجليك طول النزلة. إذا دخلوا لجوا، هاي غلطة بتوجع الركب مع الوقت.",
    "اطلع بقوة من كعوبك وشدّ عضلات رجليك وبطنك وانت طالع. هيك التكرار الصح، وهسا دورك تعمل مثله بالضبط.",
  ],
  pushup: [
    "شوف الشبح: جسمه خط واحد مستقيم من راسه لحد كعبه. لا خصره نازل لتحت، ولا مرفوع لفوق مثل الخيمة.",
    "انزل بصدرك ببطء وبتحكم كامل، وكوعك بزاوية مريحة قريبة من جسمك. النزلة البطيئة هي اللي بتبني العضلة صح.",
    "خصرك أهم شي بالضغط: لا ينزل ولا يطلع. شدّ بطنك وخلّي جسمك قطعة وحدة من أول تكرار لآخر تكرار.",
    "ادفع الأرض بإيديك بقوة واطلع لحد ما إيديك يستقيموا. تنفّس وانت طالع، وهسا دورك تقلّده تكرار ورا تكرار.",
  ],
  plank: [
    "شوف الشبح: ثابت على كوعه، وجسمه خط واحد مستقيم من راسه لكعبه. هاي وضعية البلانك الصحيحة اللي بدنا نثبت عليها.",
    "شدّ عضلات بطنك منيح، وانتبه خصرك ما ينزل لتحت أبدًا. أول ما ينزل خصرك، ظهرك هو اللي بيتحمل بدل بطنك.",
    "تنفّس عادي وبهدوء، وضلّك ثابت ما تهتز ولا تتحرك. الثبات الهادي أصعب وأفيد من الحركة العشوائية.",
    "هسا دورك: اثبت مثل الشبح بالضبط، وركّز على بطنك وظهرك المستقيم. كل ثانية ثبات صح بتنحسب إلك.",
  ],
  lunge: [
    "شوف الشبح: خطوة واسعة لقدام، ورجله الأمامية ثابتة على الأرض بثقة. التوازن هون هو نصف التمرين.",
    "انزل ببطء وبتحكم، وركبتك الأمامية فوق كعبك بالضبط. ما تخليها تتقدم كثير ولا تدخل لجوا.",
    "ظهرك مستقيم وصدرك لفوق طول الوقت، ما تميل لقدام أبدًا. إذا ملت، خفّف النزلة وارجع عدّل وضعيتك.",
    "ارجع لمكانك بقوة من رجلك الأمامية، وبدّل بين الرجلين كل مجموعة. هسا دورك تعمل مثله خطوة بخطوة.",
  ],
  dabke: [
    "أهلًا فيك بصف الدبكة. الشبح هو اللويح، قائد الصف، وإيديه لفوق ماسك إيدين اللي جنبه. الدبكة الشامية الأصلية ست عدّات، رح نتعلمها عدّة عدّة.",
    "العدّة الأولى: قطّع رجلك الشمال قدام رجلك اليمين، وحط وزنك عليها بثقة. هاي اسمها التقطيعة، وهي بداية كل دورة دبكة.",
    "العدّة الثانية: خطوة برجلك اليمين لبرّا على الجنب، وافتح وقفتك. الصف كله بيتحرك مع بعضه بنفس الاتجاه، مثل موجة وحدة.",
    "العدّة الثالثة والرابعة: قطّع شمالك قدام يمينك مرة ثانية، وبعدين خطوة يمين لبرّا كمان مرة. لاحظ جسم الشبح بيهتز خفيف مع كل عدّة، هاي روح الدبكة.",
    "العدّة الخامسة هي الرفعة: ارفع ركبتك الشمال لفوق بقوة واركل رجلك لقدام. كل ما كانت ركبتك أعلى، كانت دبكتك أقوى وأوضح.",
    "العدّة السادسة هي الدقّة، واسم الدبكة جاي منها: ادقّ رجلك الشمال بالأرض بقوة، وخلي جسمك ينزل مع الدقّة. الصف كله بيدقّ مع بعضه بنفس اللحظة.",
    "هسا شوف الست عدّات ورا بعض بسرعة طبيعية: تقطيع، خطوة، تقطيع، خطوة، رفعة، دقّة. إيديك لفوق ماسك الصف، وما تنزّلهم أبدًا طول ما انت بتدبك.",
    "آخر مرة ببطء عشان تثبت براسك، وبعدها دورك بسرعة طبيعية مع الشبح. إذا غلطت بعدّة، لا توقف، كمّل مع الإيقاع وارجع ادخل بالعدّة اللي بعدها.",
  ],
  "dabke-stomp": [
    "هاي المرحلة الثانية: الشعراوية. نفس ست عدّات الشمالية اللي تعلمتها، بس هون الدقّة أقوى والخطوة أثقل، لأن الشعراوية معروفة بقوة دقّاتها.",
    "العدّات من واحد لأربعة مثل قبل: تقطيعة شمال، خطوة يمين، تقطيعة، خطوة. بس انزل بجسمك شوي مع كل تقطيعة عشان تحس بثقل الخطوة.",
    "العدّة الخامسة: ارفع ركبتك الشمال أعلى من قبل واركل لقدام بوضوح. الرفعة الواطية بالشعراوية بتنحسب غلط.",
    "العدّة السادسة هي قلب الشعراوية: ادقّ رجلك بالأرض بقوة وخلي جسمك ينزل مع الدقّة. الصوت لازم ينسمع.",
    "هسا دورك بسرعة طبيعية مع الشبح. ست عدّات، رفعة عالية، ودقّة قوية كل دورة. أنا براقب كل عدّة وبصححك.",
  ],
  "dabke-pro": [
    "هاي المرحلة الثالثة: الغزل. علامتها المشهورة ثلاث دقّات قوية بالرجل اليمين، وهي من أصعب ما يميزها عن غيرها.",
    "أول ست عدّات مثل الشمالية والشعراوية: تقطيعة، خطوة، تقطيعة، خطوة، رفعة شمال، دقّة شمال. لا تستعجل، خلّيها نظيفة.",
    "بعد الدقّة الشمال بيجي توقيع الغزل: ارفع رجلك اليمين وادقّها بالأرض بقوة. هاي الدقّة اليمين الأولى.",
    "ارفع يمينك مرة ثانية وادقّها، وبعدين مرة ثالثة أقوى وحدة. ثلاث دقّات يمين ورا بعض على الإيقاع، بدون ما تخرب وقفتك.",
    "تسع عدّات بالدورة كاملة. هسا دورك مع الشبح بسرعة طبيعية، وأنا بعدّ معك عدّة عدّة وبصحح أي رجل غلط.",
  ],
  "dabke-farah": [
    "هاي المرحلة الرابعة والأخيرة: الفره. من أنشط أنواع الدبكة وبدها لياقة عالية، فخد نفس وخلّيك خفيف على رجليك.",
    "ست عدّات مثل ما تعلمت، بس أسرع وبقفزة خفيفة مع كل عدّة. جسمك بيطلع وبينزل مع الإيقاع مثل النابض.",
    "الرفعة عالية والدقّة قوية، وإيديك لفوق ماسك الصف طول الوقت. ما تنزّل إيديك حتى لو تعبت.",
    "إذا حسيت الإيقاع سريع عليك، لا توقف فجأة: خفف القفزة وكمل الخطوات، وبعدين ارجع للسرعة. أنا معك وبصححك.",
    "هسا دورك مع الشبح. ورجيني لياقة الفره، وخلّي سلسلتك طويلة عشان الإيقاع يضل يسرع.",
  ],
};

const DABKE_TEACH = TEACH_LINES.dabke ?? [];
// ------------------------------------------------------------------- speech

let currentClip: HTMLAudioElement | null = null;
let voiceUnlocked = false;
let clipGeneration = 0;

type VoicePriority = "teach" | "event" | "normal" | "urgent";
interface VoiceItem { text: string; priority: VoicePriority; enqueuedAt: number; resumeAt?: number; category?: string; context?: string; expiresAt?: number }
let voiceContext = "";
const voiceQueue: VoiceItem[] = [];
let currentVoice: VoiceItem | null = null;
let voicePlaying = false;

function isVoiceBusy() { return voicePlaying || voiceQueue.length > 0; }

// iOS only allows audio that was unlocked inside a user tap. Reuse one
// element and unlock it on the start tap so later coach clips can play.
function unlockVoice() {
  try {
    if (!currentClip) { currentClip = new Audio(); currentClip.preload = "auto"; }
    currentClip.volume = 1;
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if (Ctx) { const ctx = new Ctx(); void ctx.resume().catch(() => undefined); }
    if (voiceUnlocked) return;
    const url = clipUrl("يلا، ابدأ!");
    if (!url) return;
    const gen = ++clipGeneration;
    currentClip.src = url;
    currentClip.muted = true;
    void currentClip.play().then(() => {
      voiceUnlocked = true;
      if (gen !== clipGeneration || !currentClip || voicePlaying) return;
      currentClip.pause(); currentClip.currentTime = 0; currentClip.muted = false; currentClip.volume = 1;
    }).catch(() => { if (currentClip) currentClip.muted = false; });
    for (const k of ENC) {
      const u = clipUrl(k); if (u) { const a = new Audio(u); a.preload = "auto"; }
    }
  } catch { /* ignore */ }
}

function clipKeyFor(text: string): string | null {
  if (hasClip(text)) return text;
  const praise = text.match(/^(ممتاز!|هيك الصح!|قوي!|كمّل هيك!|وحش!|برافو!|ثابت!|نظيف!|قدها!|روعة!)\s*\d+/);
  if (praise?.[1]) return praise[1];
  if (/^ثابت!/.test(text)) return "ثابت!";
  if (/^سلسلة \d+!/.test(text)) return "سلسلة قوية! الإيقاع صار أسرع، ورجينا قوتك";
  if (/^خلصت الجلسة\./.test(text)) return "خلصت الجلسة. كمّل تدريب وبتصير أحسن.";
  if (/^خلصت!/.test(text)) return "خلصت! وحش!";
  if (/خطوة صح$/.test(text)) return "ممتاز!";
  return null;
}

function playNextVoice() {
  if (voicePlaying) return;
  const now = Date.now();
  // Drop stale praise/normal lines instead of letting them pile up and
  // talk over the lesson minutes later. Teach lines never expire.
  // Relevance gate: a queued line is spoken only while its exact event
  // is still the current context and only within a few seconds. A late
  // correction about a mistake that already ended is dropped, never
  // recited from memory while the user is doing something else.
  while (voiceQueue.length && ((voiceQueue[0]?.expiresAt ?? Infinity) < now || (voiceQueue[0]?.context && voiceQueue[0].context !== voiceContext))) voiceQueue.shift();
  const item = voiceQueue.shift();
  if (!item) return;
  currentVoice = item;
  voicePlaying = true;
  const done = () => {
    if (currentVoice !== item) return;
    currentVoice = null;
    voicePlaying = false;
    playNextVoice();
  };
  try {
    const key = clipKeyFor(item.text);
    const url = key ? clipUrl(key) : undefined;
    if (url) {
      if (!currentClip) currentClip = new Audio();
      const clip = currentClip;
      clipGeneration++;
      clip.onended = done;
      clip.onerror = done;
      clip.src = url;
      clip.muted = false;
      clip.volume = 1;
      clip.currentTime = item.resumeAt ?? 0;
      void clip.play().catch(done);
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth) { done(); return; }
    const spoken = (prefs.lang === "en" ? translateText(item.text) : item.text)
      .replace(/هسا/g, "الآن").replace(/هيك/g, "هكذا").replace(/عشان/g, "حتى")
      .replace(/ما عم/g, "لا").replace(/بدك/g, "تريد").replace(/يلا/g, "هيا")
      .replace(/شوي/g, "قليلًا").replace(/كتير/g, "كثيرًا").replace(/منيح/g, "جيد")
      .replace(/رجليك/g, "قدميك").replace(/رجلك/g, "قدمك").replace(/إيديك/g, "يديك")
      .replace(/شوف/g, "انظر إلى");
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = prefs.lang === "en" ? "en-US" : "ar-SA";
    u.rate = 0.98;
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(prefs.lang));
    // Device-voice fallback follows the chosen voice: man or girl.
    const femaleRe = /laila|layla|salma|amira|female|samantha|zira|aria|jenny|google uk english female/i;
    const maleRe = /majed|maged|tarik|tariq|male|david|daniel|alex|google uk english male/i;
    const best = prefs.voice === "man"
      ? voices.find((v) => maleRe.test(v.name)) ?? voices.find((v) => !femaleRe.test(v.name))
      : voices.find((v) => femaleRe.test(v.name)) ?? voices.find((v) => !maleRe.test(v.name));
    if (best) u.voice = best;
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  } catch { done(); }
}

/**
 * Voice queue rules (Husam: teach lines were being cut mid-sentence):
 * - teach lines always play to the end, in order, never interrupted by
 *   praise/corrections/environment hints (those wait or expire).
 * - only an urgent correction (wrong exercise) may interrupt, and the
 *   interrupted teach line resumes right after it.
 * - interrupt=true from legacy callers means "important", not "cut now":
 *   it jumps ahead of normal lines but never cuts a teach line.
 */
function speak(text: string, interrupt = false, priority: VoicePriority = "normal", category?: string) {
  if (!text.trim()) return;
  const ttl = priority === "urgent" ? 6000 : priority === "teach" ? 20000 : priority === "event" ? 4000 : 3000;
  const item: VoiceItem = { text, priority, enqueuedAt: Date.now(), category, context: category ? voiceContext : undefined, expiresAt: Date.now() + ttl };
  if (priority === "urgent") {
    // Safety correction: never cut a clip mid-sentence. Drop stale
    // praise/event lines, let the current sentence finish cleanly, then
    // the stop paragraph plays next. Teach lines stay queued after it.
    for (let i = voiceQueue.length - 1; i >= 0; i--) if (voiceQueue[i]?.priority === "normal" || voiceQueue[i]?.priority === "event") voiceQueue.splice(i, 1);
    if (voiceQueue.some((q) => q.priority === "urgent")) return;
    voiceQueue.unshift(item);
  } else if (priority === "event") {
    // Event paragraphs (3-5 sentences) wait behind teach lines and never
    // cut them; at most two wait, older ones expire in playNextVoice.
    if (voiceQueue.some((q) => q.text === text) || currentVoice?.text === text) return;
    // Anti-chatter: at most one event paragraph may wait; newer events
    // replace nothing and are dropped instead of piling up speech.
    if (voicePlaying && voiceQueue.some((q) => q.priority === "event")) return;
    voiceQueue.push(item);
    while (voiceQueue.filter((q) => q.priority === "event").length > 1) {
      const idx = voiceQueue.findIndex((q) => q.priority === "event");
      if (idx < 0) break;
      voiceQueue.splice(idx, 1);
    }
  } else if (priority === "teach") {
    voiceQueue.push(item);
  } else if (interrupt) {
    const firstNormal = voiceQueue.findIndex((q) => q.priority === "normal");
    if (firstNormal >= 0) voiceQueue.splice(firstNormal, 0, item); else voiceQueue.push(item);
  } else {
    if (voiceQueue.some((q) => q.text === text)) return;
    voiceQueue.push(item);
    while (voiceQueue.filter((q) => q.priority === "normal").length > 3) {
      const idx = voiceQueue.findIndex((q) => q.priority === "normal");
      if (idx < 0) break;
      voiceQueue.splice(idx, 1);
    }
  }
  playNextVoice();
}


// Anti-chatter event speech: gate first (per-event + global gaps,
// error persistence), only then draw a line from the shuffle bag so
// blocked events never burn lines. Intro/start/finish are one-shot
// milestones and bypass gaps, but still set the global clock.
const voiceGate = new VoiceGate();
function speakEvent(category: string, urgent = false) {
  const now = Date.now();
  const milestone = category === "intro" || category === "start" || category.startsWith("finish-");
  if (!milestone && !voiceGate.canSpeak(category, now, { safety: urgent })) return false;
  // Never queue a context event behind a long teach/event paragraph:
  // by the time it played, the movement/problem would have changed.
  if (!urgent && !milestone && isVoiceBusy()) return false;
  const text = pickEventVoice(category, prefs.voice, prefs.lang);
  if (!text) return false;
  voiceContext = category;
  voiceGate.markSpoken(category, now);
  speak(text, urgent, urgent ? "urgent" : "event", category);
  return true;
}

function stopSpeaking() {
  try {
    voiceQueue.length = 0;
    currentVoice = null;
    voicePlaying = false;
    clipGeneration++;
    if (currentClip) { currentClip.pause(); currentClip.currentTime = 0; }
    window.speechSynthesis?.cancel();
  } catch { /* ignore */ }
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getRecognitionCtor(): (new () => RecognitionLike) | null {
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function" ? (ctor as new () => RecognitionLike) : null;
}

// -------------------------------------------------------------------- types

interface SessionResult {
  exercise: Exercise;
  mode: Mode;
  reps: number;
  score: number;
  errors: string[];
  durationSec: number;
  prevBest: number | null;
}

type Page = "home" | "sports" | "how" | "sessions" | "account" | "settings" | "support" | "faq";
type Screen =
  | { name: "page"; page: Page }
  | { name: "auth" }
  | { name: "setup"; exercise: Exercise }
  | { name: "stage"; exercise: Exercise; mode: Mode; target: number; speed: number }
  | { name: "result"; result: SessionResult };

type SessionsData = ApiResponse<typeof api, "listSessions">;
type GraphicsLevel = "smooth" | "medium" | "strong";
interface AccountUser { email: string; name: string; birthdate: string }

// Graphics always start at "medium" (متوسط) — for visitors without an
// account too — unless the user personally changed the setting before.
// Only an explicit user choice (flagged below, or saved on the account)
// overrides the medium default; an auto-saved legacy value does not.
const DEFAULT_GRAPHICS: GraphicsLevel = "medium";

// ---------------------------------------------------------------------- app

export function App() {
  const queryClient = useQueryClient();
  const [screen, setScreen] = useState<Screen>(() =>
    // Password-reset email link lands here: open the auth screen directly.
    new URLSearchParams(location.search).get("reset")
      ? { name: "auth" }
      : { name: "page", page: "home" });
  const [, setPrefsTick] = useState(0);
  useEffect(() => { loadLocalPrefs(); startDomTranslation(); }, []);
  // Preload the body-tracking model in the background from the home and
  // sports screens, so entering an exercise does not start a ~20 MB
  // download from zero. Respect data-saver on the home screen only;
  // on sports/setup the user is clearly heading to training.
  useEffect(() => {
    const onHome = screen.name === "page" && screen.page === "home";
    const onSports = screen.name === "page" && screen.page === "sports";
    const onSetup = screen.name === "setup";
    if (!onHome && !onSports && !onSetup) return;
    const conn = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (onHome && conn?.saveData) return;
    const idle = window.setTimeout(preloadPoseModel, onSetup ? 0 : 700);
    return () => window.clearTimeout(idle);
  }, [screen]);
  const [graphics, setGraphics] = useState<GraphicsLevel>(() => {
    try {
      const chosen = localStorage.getItem("ghost-graphics-chosen") === "1";
      const saved = localStorage.getItem("ghost-graphics");
      if (chosen && (saved === "smooth" || saved === "medium" || saved === "strong")) return saved;
    } catch { /* ignore */ }
    return DEFAULT_GRAPHICS;
  });
  useEffect(() => {
    document.documentElement.dataset.graphics = graphics;
    try {
      localStorage.setItem("ghost-graphics", graphics);
    } catch { /* ignore */ }
  }, [graphics]);

  // ---- account gate for USE, open browsing -----------------------------
  // Everyone sees the full homepage and informational sections. Actual
  // use (exercise/camera/sessions/settings) requires a server-verified
  // official account session; visitors are sent to register/login.
  const [user, setUser] = useState<AccountUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(() => {
    try { return localStorage.getItem("ghost-token"); } catch { return null; }
  });
  const [gateChecked, setGateChecked] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!authToken) { setUser(null); setGateChecked(true); return; }
    setGateChecked(false);
    api.me({ token: authToken })
      .then((res) => {
        if (cancelled) return;
        if (res.user) setUser(res.user);
        else {
          setUser(null);
          setAuthToken(null);
          try { localStorage.removeItem("ghost-token"); } catch { /* ignore */ }
        }
      })
      .catch(() => { if (!cancelled) setUser(null); })
      .finally(() => { if (!cancelled) setGateChecked(true); });
    return () => { cancelled = true; };
  }, [authToken]);
  const signedIn = gateChecked && !!user && !!authToken;

  const settingsQuery = useQuery({
    queryKey: ["settings", authToken],
    queryFn: () => api.getSettings({ token: authToken }),
    enabled: signedIn,
  });
  const saveSettings = useMutation({
    mutationFn: (args: { graphics?: GraphicsLevel; lang?: Lang; theme?: Theme; voice?: VoiceKind }) =>
      api.saveSettings({ ...args, token: authToken }),
  });
  useEffect(() => {
    const d = settingsQuery.data;
    if (!d) return;
    if (d.graphics) {
      // A graphics level saved on the account is the user's own choice.
      try { localStorage.setItem("ghost-graphics-chosen", "1"); } catch { /* ignore */ }
      setGraphics(d.graphics);
    }
    let changed = false;
    if (d.lang && d.lang !== prefs.lang) { prefs.lang = d.lang; changed = true; }
    if (d.theme && d.theme !== prefs.theme) { prefs.theme = d.theme; changed = true; }
    if (d.voice && d.voice !== prefs.voice) { prefs.voice = d.voice; changed = true; }
    if (changed) {
      saveLocalPrefs(); applyPrefsToDocument(); startDomTranslation(); setPrefsTick((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);
  const changeGraphics = (g: GraphicsLevel) => {
    try { localStorage.setItem("ghost-graphics-chosen", "1"); } catch { /* ignore */ }
    setGraphics(g);
    if (signedIn) saveSettings.mutate({ graphics: g });
  };
  const changePrefs = (part: { lang?: Lang; theme?: Theme; voice?: VoiceKind }) => {
    Object.assign(prefs, part);
    saveLocalPrefs();
    applyPrefsToDocument();
    startDomTranslation();
    setPrefsTick((n) => n + 1);
    if (signedIn) {
      // Keep the cached server settings in step so a stale copy can never
      // flip the language/theme/voice back after the user changes it.
      queryClient.setQueryData(["settings", authToken], (old: Record<string, unknown> | undefined) =>
        old ? { ...old, ...part } : old);
      saveSettings.mutate(part);
    }
  };
  const sessions = useQuery({
    queryKey: ["sessions", authToken],
    queryFn: () => api.listSessions({ limit: 30, token: authToken }),
    enabled: signedIn,
  });
  const signIn = (token: string, u: AccountUser) => {
    try { localStorage.setItem("ghost-token", token); } catch { /* ignore */ }
    setUser(u);
    setGateChecked(true);
    setAuthToken(token);
    setAuthNotice(null);
    setScreen({ name: "page", page: "home" });
  };
  const signOut = () => {
    if (authToken) void api.logout({ token: authToken }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setGateChecked(true);
    setScreen({ name: "page", page: "home" });
    try { localStorage.removeItem("ghost-token"); } catch { /* ignore */ }
  };

  const requireAccount = (what = "استعمال المنصة") => {
    setAuthNotice(`تقدر تتصفح نيفاليا وتتعرف عليها بدون حساب، بس ${what} بده حساب رسمي. اعمل حسابك أولًا أو سجّل دخولك، وبعدها كمّل عطول.`);
    setScreen({ name: "auth" });
    window.scrollTo({ top: 0 });
  };
  const goPage = (page: Page) => {
    if ((page === "sessions" || page === "account") && !signedIn) {
      requireAccount(page === "sessions" ? "فتح جلساتك وتقدمك" : "فتح حسابك وإعداداتك");
      return;
    }
    setScreen({ name: "page", page });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const currentPage: Page | null = screen.name === "page" ? screen.page : null;
  const navItems: Array<[Page, string, string]> = [
    ["home", "الرئيسية", "⌂"],
    ["sports", "الرياضات", "✦"],
    ["how", "كيف تعمل", "◉"],
    ["sessions", "جلساتي", "↗"],
    ["account", "حسابي", "◎"],
  ];

  return (
    <div className="platform-shell min-h-screen text-[var(--text)]">
      <div aria-hidden className="h-[env(safe-area-inset-top)]" />
      {screen.name !== "stage" && (
        <header className="platform-topbar">
          <button type="button" onClick={() => goPage("home")} className="brand-lockup" aria-label="نيفاليا، الصفحة الرئيسية">
            <span className="brand-orb" aria-hidden="true">N</span>
            <span className="text-start leading-tight">
              <span className="block text-lg font-black tracking-wide">NIVALIA <span className="text-[var(--accent)]">نيفاليا</span></span>
              <span className="block text-[11px] font-bold text-[var(--dim)]">حمّل مهارة بجسمك</span>
            </span>
          </button>
          {signedIn ? (
            <button type="button" onClick={() => goPage("account")} className="topbar-account" aria-label="حسابي">
              <span className="topbar-avatar" aria-hidden="true">{user?.name?.trim().charAt(0) || "ن"}</span>
              <span className="max-w-24 truncate">{user?.name}</span>
            </button>
          ) : (
            <button type="button" onClick={() => requireAccount("بدء التدريب")} className="btn-primary rounded-full px-4 py-2.5 text-sm font-black text-[var(--on-accent)]" aria-label="إنشاء حساب أو تسجيل الدخول">
              {!gateChecked && authToken ? "عم نتحقق…" : "سجّل / ادخل"}
            </button>
          )}
        </header>
      )}
      {screen.name === "auth" && (
        <Auth onSignIn={signIn} notice={authNotice} onBack={() => goPage("home")} />
      )}
      {screen.name === "page" && (
        <Home
          page={screen.page}
          data={sessions.data}
          loading={sessions.isPending}
          graphics={graphics}
          onGraphics={changeGraphics}
          onPrefs={changePrefs}
          user={user}
          signedIn={signedIn}
          authToken={authToken}
          onNavigate={goPage}
          onRequireAccount={requireAccount}
          onSignOut={signOut}
          onPick={(exercise) => {
            if (!signedIn) requireAccount(`بدء تدريب ${exercise.name} وتشغيل الكاميرا`);
            else setScreen({ name: "setup", exercise });
          }}
        />
      )}
      {screen.name !== "stage" && (
        <nav className="platform-bottom-nav" aria-label="أقسام منصة نيفاليا">
          {navItems.map(([page, label, icon]) => (
            <button
              key={page}
              type="button"
              onClick={() => goPage(page)}
              aria-current={currentPage === page ? "page" : undefined}
              aria-label={label}
              className={`bottom-nav-item ${currentPage === page ? "is-active" : ""}`}
            >
              <span aria-hidden="true" className="bottom-nav-icon">{icon}</span>
              <span>{label}</span>
              {(page === "sessions" || page === "account") && !signedIn && <span className="nav-lock" aria-hidden="true">🔒</span>}
            </button>
          ))}
        </nav>
      )}
      {screen.name === "setup" && (
        <Setup
          exercise={screen.exercise}
          best={sessions.data?.bestByExercise[screen.exercise.id] ?? null}
          onBack={() => goPage("sports")}
          onStart={(mode, target, speed) =>
            setScreen({ name: "stage", exercise: screen.exercise, mode, target, speed })
          }
        />
      )}
      {screen.name === "stage" && (
        <Stage
          key={`${screen.exercise.id}-${screen.mode}-${screen.target}`}
          exercise={screen.exercise}
          mode={screen.mode}
          target={screen.target}
          speed={screen.speed}
          graphics={graphics}
          authToken={authToken}
          prevBest={sessions.data?.bestByExercise[screen.exercise.id] ?? null}
          onExit={() => goPage("sports")}
          onDemo={() => setScreen({ name: "stage", exercise: screen.exercise, mode: "demo", target: screen.target, speed: screen.speed })}
          onFinish={(result) => setScreen({ name: "result", result })}
        />
      )}
      {screen.name === "result" && (
        <Result
          result={screen.result}
          onHome={() => goPage("sessions")}
          onAgain={() => setScreen({ name: "setup", exercise: screen.result.exercise })}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------- animated ghost hero

function AnimatedGhost() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let cycle = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      cycle += dt / 2.6;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // alternate squat / dabke every two cycles, ghost fading in and out
      const move = Math.floor(cycle / 2) % 2 === 0 ? "squat" : "dabke-basic";
      const fade = 0.55 + 0.4 * Math.abs(Math.sin(cycle * Math.PI));
      drawSkeleton(ctx, ghostPoseAt(move, cycle), canvas.width, canvas.height, {
        color: "#22d3ee",
        alpha: fade,
        lineWidth: Math.max(4, canvas.width / 55),
        glow: true,
        jointColor: "#a5f3fc",
      });
    }, 33);
    return () => clearInterval(timer);
  }, []);
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-64 w-48 shrink-0 sm:h-80 sm:w-60"
    />
  );
}

// --------------------------------------------------------------------- home

function levelTitle(data: SessionsData | undefined): string {
  const best = Math.max(0, ...Object.values(data?.bestByExercise ?? {}));
  const total = data?.totalSessions ?? 0;
  if (best >= 90 && total >= 10) return "لويح الصالة 🏆";
  if (best >= 80) return "وحش الدبكة والجيم";
  if (best >= 60) return "متقدم وعم يتقن";
  if (total >= 3) return "على الطريق الصح";
  return "مبتدئ بالصف";
}
function totalMinutes(data: SessionsData | undefined): number {
  const sec = (data?.sessions ?? []).reduce((a, s) => a + s.durationSec, 0);
  return Math.round(sec / 60);
}

function WeeklyPlanCard({ data, onPick }: { data: SessionsData | undefined; onPick: (e: Exercise) => void }) {
  const plan = buildWeeklyPlan(data?.weeklySessions ?? data?.sessions, data?.bestByExercise ?? {});
  const streakInfo = buildStreak(data?.weeklySessions ?? data?.sessions);
  const streakDays = data?.streakDays ?? streakInfo.streak;
  const activeSet = data?.activeDates
    ? new Set(data.activeDates)
    : new Set(streakInfo.line.filter((d) => d.active).map((d) =>
        `${d.date.getFullYear()}-${String(d.date.getMonth() + 1).padStart(2, "0")}-${String(d.date.getDate()).padStart(2, "0")}`));
  const streakLine = streakInfo.line.map((d) => ({
    ...d,
    active: activeSet.has(`${d.date.getFullYear()}-${String(d.date.getMonth() + 1).padStart(2, "0")}-${String(d.date.getDate()).padStart(2, "0")}`),
  }));
  const locale = prefs.lang === "en" ? "en" : "ar";
  const dayLabel = (date: Date) =>
    date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" });
  return (
    <section className="glass-card mt-6 rounded-3xl p-5" aria-label="خطتي الأسبوعية">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="section-title text-2xl font-black">خطتي الأسبوعية</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">جيم ودبكة وراحة، بأهداف يومية بتتعدل حسب إتقانك، والإنجاز بينعلّم تلقائيًا من جلساتك.</p>
        </div>
        <span className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-black text-[var(--accent)]">
          {`مستوى الخطة: ${plan.level.label}`}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-2xl font-black text-[var(--good)]">{plan.todayPercent}٪</p>
          <p className="text-xs font-bold text-[var(--dim)]">إنجاز اليوم</p>
          <span className="mastery-track mt-2 block" aria-hidden="true">
            <span className="mastery-fill block" style={{ width: `${plan.todayPercent}%` }} />
          </span>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-2xl font-black text-[var(--accent)]">{plan.weekPercent}٪</p>
          <p className="text-xs font-bold text-[var(--dim)]">إنجاز الأسبوع لحد هسا</p>
          <span className="mastery-track mt-2 block" aria-hidden="true">
            <span className="mastery-fill block" style={{ width: `${plan.weekPercent}%` }} />
          </span>
        </div>
      </div>
      <div className="mt-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-black">{`🔥 سلسلة الالتزام: ${streakDays} يوم متتالي`}</p>
          <p className="text-xs font-bold text-[var(--dim)]">
            {streakInfo.activeToday ? "تدرّبت اليوم، سلسلتك تجددت ✅" : "أي تمرين اليوم بيجدّد سلسلتك، ويوم كامل بدون تمرين بيكسرها."}
          </p>
        </div>
        <div className="mt-3 flex items-center justify-between gap-1" aria-label="خط أيام سلسلة الالتزام">
          {streakLine.map((d) => (
            <span key={d.key} className="flex flex-col items-center gap-1">
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                  d.active
                    ? "bg-[var(--good)] text-black"
                    : "border border-[var(--border)] text-[var(--dim)]"
                } ${d.isToday ? "ring-2 ring-[var(--accent)]" : ""}`}
              >
                {d.active ? "✓" : "·"}
              </span>
              <span className="text-[10px] font-bold text-[var(--dim)]">
                {d.date.toLocaleDateString(locale, { weekday: "narrow" })}
              </span>
            </span>
          ))}
        </div>
      </div>
      <ul className="mt-4 grid gap-2">
        {plan.days.map((day) => (
          <li
            key={day.key}
            className={`rounded-3xl border px-4 py-3 ${day.isToday ? "border-[var(--accent)] bg-[var(--surface2)]" : "border-[var(--border)] bg-[var(--surface)]"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-black">
                {dayLabel(day.date)}
                {day.isToday && <span className="ms-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-black text-[var(--on-accent)]">اليوم</span>}
              </p>
              <p className="text-xs font-bold text-[var(--dim)]">{day.title} · {`أنجزت ${day.percent}٪`}</p>
            </div>
            {day.kind === "rest" ? (
              <p className="mt-1 text-sm font-bold text-[var(--dim)]">😴 راحة واستشفاء — جسمك بيبني العضل وانت مرتاح.</p>
            ) : (
              <ul className="mt-2 grid gap-1.5">
                {day.items.map((item) => {
                  const exercise = EXERCISES.find((e) => e.id === item.exerciseId);
                  return (
                    <li key={item.exerciseId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-bold">
                        {item.complete ? "✅ " : "⬜ "}
                        <span>{item.name}</span>
                        <span className="text-[var(--dim)]">{` — الهدف ${item.target} ${item.unit} · عملت ${item.done}`}</span>
                      </span>
                      {day.isToday && !item.complete && exercise && (
                        <button
                          type="button"
                          onClick={() => onPick(exercise)}
                          aria-label={`ابدأ ${item.name}`}
                          className="btn-primary rounded-full px-4 py-1.5 text-xs font-black text-[var(--on-accent)]"
                        >
                          ابدأ هسا
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <span className="mastery-track mt-2 block" aria-hidden="true">
              <span className="mastery-fill block" style={{ width: `${day.percent}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function WeeklyLogCard({ data }: { data: SessionsData | undefined }) {
  const weekly = buildWeeklyLog(data?.weeklySessions ?? data?.sessions);
  const maxReps = Math.max(1, ...weekly.days.map((d) => d.reps));
  const locale = prefs.lang === "en" ? "en" : "ar";
  const dayLabel = (date: Date) =>
    date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" });
  return (
    <section className="glass-card mt-6 rounded-3xl p-5" aria-label="سجلّي الأسبوعي">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="section-title text-2xl font-black">سجلّي الأسبوعي</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">آخر ٧ أيام من جلسات حسابك الحقيقية، يوم بيوم.</p>
        </div>
        <span className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-black text-[var(--accent)]">
          {`🔥 سلسلة الالتزام ${weekly.streak} يوم`}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-2xl font-black text-[var(--accent)]">{weekly.totals.sessions}</p>
          <p className="text-xs font-bold text-[var(--dim)]">جلسة هالأسبوع</p>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-2xl font-black text-[var(--good)]">{weekly.totals.reps}</p>
          <p className="text-xs font-bold text-[var(--dim)]">تكرار وخطوة</p>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-lg font-black leading-8 text-[var(--warn)]">{formatDuration(weekly.totals.durationSec)}</p>
          <p className="text-xs font-bold text-[var(--dim)]">وقت التدريب</p>
        </div>
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-2xl font-black text-[var(--accent)]">{weekly.totals.activeDays}/٧</p>
          <p className="text-xs font-bold text-[var(--dim)]">أيام نشيطة</p>
        </div>
      </div>
      <p className="mt-3 text-sm font-bold text-[var(--dim)]">
        {weekly.bestDay
          ? `أفضل يوم هالأسبوع: ${dayLabel(weekly.bestDay.date)} · ${weekly.bestDay.reps} تكرار/خطوة · إتقان ${weekly.bestDay.mastery ?? 0}٪`
          : "لسا ما تدرّبت هالأسبوع. أول جلسة اليوم بتفتح سجلّك الأسبوعي."}
        {weekly.totals.mastery != null && <> · {`متوسط إتقان الأسبوع ${weekly.totals.mastery}٪`}</>}
      </p>
      <ul className="mt-4 grid gap-2">
        {weekly.days.map((day) => (
          <li key={day.key} className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-black">{dayLabel(day.date)}</p>
              {day.sessions.length ? (
                <p className="text-xs font-bold text-[var(--dim)]">
                  {`${day.sessions.length} جلسة · ${day.reps} تكرار/خطوة · إتقان ${day.mastery ?? 0}٪ · ${formatDuration(day.durationSec)}`}
                </p>
              ) : (
                <p className="text-xs font-bold text-[var(--dim)]">راحة — ما في جلسات</p>
              )}
            </div>
            {day.exercises.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold text-[var(--accent)]">
                {day.exercises.map((name) => (
                  <span key={name} className="rounded-full border border-[var(--border)] px-2 py-0.5">{name}</span>
                ))}
              </p>
            )}
            <span className="mastery-track mt-2 block" aria-hidden="true">
              <span className="mastery-fill block" style={{ width: `${Math.round((day.reps / maxReps) * 100)}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Auth({
  onSignIn,
  notice: gateNotice,
  onBack,
}: {
  onSignIn: (token: string, user: AccountUser) => void;
  notice: string | null;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<"register" | "login">("register");
  const [forgot, setForgot] = useState(false);
  const [resetToken] = useState(() => new URLSearchParams(location.search).get("reset") || "");
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState<{ credential: string; email: string; name: string } | null>(null);
  const [googlePassword, setGooglePassword] = useState("");
  const [googleConfirm, setGoogleConfirm] = useState("");
  const [googleName, setGoogleName] = useState("");
  const [googleBirthdate, setGoogleBirthdate] = useState("");
  const [googlePhone, setGooglePhone] = useState("");
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !googleButtonRef.current) return;
    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !window.google || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        auto_select: false,
        cancel_on_tap_outside: true,
        callback: async (response) => {
          if (!response.credential) {
            setError("ما وصلنا تأكيد من جيميل، جرّب مرة ثانية");
            return;
          }
          setGoogleBusy(true);
          setError(null);
          setNotice(null);
          try {
            const res = tab === "register"
              ? await api.googleRegister({ credential: response.credential })
              : await api.googleLogin({ credential: response.credential });
            if (res.ok && res.token && res.user) onSignIn(res.token, res.user);
            else if (res.needPassword) {
              setPendingGoogle({ credential: response.credential, email: res.email ?? "", name: res.name ?? "" });
              setGoogleName(res.name ?? "");
              if (res.error) setError(res.error);
            }
            else if (res.ok) { setTab("login"); setNotice(res.message ?? "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك."); }
            else setError(res.error ?? "ما قدرنا ندخّلك بجيميل، جرّب مرة ثانية");
          } catch {
            setError("ما قدرنا نوصل لخادم التحقق من جيميل، جرّب مرة ثانية");
          } finally {
            setGoogleBusy(false);
          }
        },
      });
      googleButtonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: tab === "register" ? "signup_with" : "continue_with",
        shape: "pill",
        logo_alignment: "left",
        locale: prefs.lang,
        width: Math.min(360, Math.max(260, googleButtonRef.current.clientWidth || 320)),
      });
    };
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (window.google) renderGoogleButton();
    else if (existing) existing.addEventListener("load", renderGoogleButton, { once: true });
    else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleButton;
      script.onerror = () => { if (!cancelled) setError("ما قدرنا نحمّل زر جيميل، تأكد من الإنترنت أو سجّل يدويًا"); };
      document.head.appendChild(script);
    }
    return () => { cancelled = true; };
  }, [onSignIn, tab]);

  const submit = async () => {
    setError(null);
    if (!/^[^\s@]+@gmail\.com$/i.test(email.trim())) {
      setError("حط جيميل صحيح بينتهي بـ gmail.com");
      return;
    }
    if (password.length < 6) {
      setError("كلمة المرور لازم تكون 6 حروف على الأقل");
      return;
    }
    if (tab === "register" && name.trim().length < 2) {
      setError("حط اسمك الكامل");
      return;
    }
    if (tab === "register" && password !== confirmPassword) {
      setError("كلمة المرور وتأكيدها مش متطابقين");
      return;
    }
    if (tab === "register" && !birthdate) {
      setError("حط تاريخ ميلادك عشان تقدر تسترجع حسابك بعدين");
      return;
    }
    setBusy(true);
    try {
      const res =
        tab === "register"
          ? await api.register({ email: email.trim(), password, confirmPassword, name: name.trim(), birthdate, phone: phone.trim() })
          : await api.login({ email: email.trim(), password });
      if (res.ok && res.token && res.user) {
        onSignIn(res.token, res.user);
      } else if (res.ok) {
        setTab("login");
        setNotice(res.message ?? "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك.");
        setPassword("");
      } else {
        setError(res.error ?? "صار خطأ، جرّب مرة ثانية");
      }
    } catch {
      setError("ما قدرنا نوصل للخادم، تأكد من الإنترنت وجرّب مرة ثانية");
    } finally {
      setBusy(false);
    }
  };

  const requestReset = async () => {
    setError(null); setNotice(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("حط جيميل حسابك عشان نبعتلك رمز الاسترجاع");
      return;
    }
    setBusy(true);
    try {
      const res = await api.requestPasswordReset({ email: email.trim() });
      if (res.ok) { setResetSent(true); setNotice(res.message ?? "إذا هاد الجيميل مسجل في نيفاليا، وصلته رسالة فيها رمز الاسترجاع."); }
      else setError(res.error ?? "ما قدرنا نبعت رمز الاسترجاع، جرّب مرة ثانية");
    } finally { setBusy(false); }
  };
  const submitReset = async () => {
    setError(null); setNotice(null);
    if (!resetToken && resetCode.trim().length < 6) { setError("حط رمز الاسترجاع اللي وصلك على جيميلك"); return; }
    if (password.length < 6) { setError("كلمة المرور الجديدة لازم تكون 6 حروف على الأقل"); return; }
    if (password !== confirmPassword) { setError("كلمة المرور الجديدة وتأكيدها مش متطابقين"); return; }
    setBusy(true);
    try {
      const res = await api.resetPassword(resetToken
        ? { token: resetToken, password, confirmPassword }
        : { email: email.trim(), code: resetCode.trim(), password, confirmPassword });
      if (res.ok) {
        setForgot(false); setResetSent(false); setResetCode(""); setPassword(""); setConfirmPassword("");
        setTab("login");
        setNotice(res.message ?? "انغيّرت كلمة مرورك بنجاح. هسا سجّل دخولك بكلمة المرور الجديدة.");
        history.replaceState(null, "", location.pathname);
      } else setError(res.error ?? "الرمز غلط أو خلصت صلاحيته. اطلب رمز جديد وحاول مرة ثانية.");
    } finally { setBusy(false); }
  };

  const inputCls =
    "w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-base outline-none focus:border-[var(--accent)]";
  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-32 pt-4">
      <button type="button" onClick={onBack} className="mb-3 rounded-full border border-[var(--border)] bg-black/30 px-4 py-2 text-sm font-black" aria-label="رجوع للصفحة الرئيسية">→ رجوع للرئيسية</button>
      {gateNotice && <p role="alert" className="mb-4 rounded-3xl border border-amber-300/40 bg-amber-400/10 px-5 py-4 text-center text-sm font-black leading-relaxed text-amber-100">{gateNotice}</p>}
      <div className="hero-stage mt-2 px-5 py-8 text-center">
        <p className="gym-sign relative z-10 mx-auto w-fit rounded-full border border-cyan-300/40 bg-black/50 px-4 py-1.5 text-sm font-black text-[var(--accent)]">
          ✦ نيفاليا NIVALIA ✦ حمّل مهارة بجسمك ✦
        </p>
        <h1 className="relative z-10 mt-4 text-3xl font-black">
          {tab === "register" ? "اعمل حسابك بنيفاليا وادخل الصف" : "أهلًا برجعتك لنيفاليا"}
        </h1>
        <p className="relative z-10 mt-2 text-sm text-[var(--dim)]">
          {prefs.voice === "man" ? "أنا نيفاليا، مساعدك ومدربك هون." : "أنا نيفاليا، مساعدتك ومدربتك هون."} حسابك بيحفظ جلساتك وإتقانك وتقدمك باسمك، ومنفصل تمامًا عن أي منصة ثانية.
          تقدر تتصفح المنصة بدون حساب، بس التدريب والكاميرا والجلسات والإعدادات بدها حساب رسمي مسجّل.
        </p>
      </div>

      <div className="mt-6 flex gap-1.5" role="group" aria-label="نوع الدخول">
        {(
          [
            ["register", "حساب جديد"],
            ["login", "تسجيل الدخول"],
          ] as Array<["register" | "login", string]>
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            aria-label={label}
            onClick={() => { setTab(value); setError(null); }}
            className={`flex-1 rounded-full px-4 py-3 font-black ${
              tab === value
                ? "btn-primary text-[var(--on-accent)]"
                : "border border-[var(--border)] text-[var(--dim)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && <p className="mt-4 rounded-2xl border border-emerald-300/40 bg-emerald-400/10 px-4 py-3 text-center text-sm font-black text-emerald-200" role="status">{notice}</p>}
      {(forgot || resetToken) && (
        <form className="glass-card mt-4 flex flex-col gap-3 rounded-3xl p-5" onSubmit={(e) => { e.preventDefault(); void (resetSent || resetToken ? submitReset() : requestReset()); }}>
          <h2 className="text-lg font-black">نسيت كلمة المرور؟ بنرجّعلك حسابك</h2>
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            {resetToken
              ? "فتحت رابط إعادة التعيين من بريدك. حط كلمة مرور جديدة لحسابك في نيفاليا وبعدها سجّل دخولك فيها."
              : resetSent
                ? "شيّك على جيميلك، بتلاقي رسالة من نيفاليا فيها رمز الاسترجاع. انسخ الرمز وحطه هون مع كلمة مرور جديدة. الرمز بيخلص بعد 15 دقيقة وبيشتغل مرة وحدة بس."
                : "حط جيميل حسابك وبنبعتلك رسالة بطابع نيفاليا فيها رمز استرجاع ورابط إعادة تعيين كلمة المرور."}
          </p>
          {!resetToken && (
            <>
              <label className="text-sm font-bold" htmlFor="reset-email">الجيميل</label>
              <input id="reset-email" className={inputCls} dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" autoComplete="email" />
            </>
          )}
          {(resetSent || resetToken) && (
            <>
              {!resetToken && (
                <>
                  <label className="text-sm font-bold" htmlFor="reset-code">رمز الاسترجاع</label>
                  <input id="reset-code" className={inputCls} dir="ltr" inputMode="numeric" value={resetCode} onChange={(e) => setResetCode(e.target.value)} placeholder="123456" autoComplete="one-time-code" />
                </>
              )}
              <label className="text-sm font-bold" htmlFor="reset-password">كلمة المرور الجديدة</label>
              <input id="reset-password" className={inputCls} dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
              <label className="text-sm font-bold" htmlFor="reset-confirm">تأكيد كلمة المرور الجديدة</label>
              <input id="reset-confirm" className={inputCls} dir="ltr" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </>
          )}
          {error && <p role="alert" className="rounded-2xl border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm font-bold text-red-300">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary rounded-full px-5 py-4 font-black text-[var(--on-accent)] disabled:opacity-60" aria-label={resetSent || resetToken ? "تغيير كلمة المرور" : "ابعت رمز الاسترجاع على جيميلي"}>
            {busy ? "لحظة…" : resetSent || resetToken ? "غيّر كلمة مروري" : "ابعت رمز الاسترجاع على جيميلي"}
          </button>
          {resetSent && !resetToken && (
            <button type="button" disabled={busy} onClick={() => void requestReset()} className="text-sm font-black text-[var(--accent)] underline" aria-label="ابعت رمز جديد">
              ما وصلتك الرسالة؟ ابعت رمز جديد
            </button>
          )}
          <button type="button" onClick={() => { setForgot(false); setError(null); history.replaceState(null, "", location.pathname); }} className="text-sm font-black text-[var(--dim)] underline" aria-label="رجوع لتسجيل الدخول">
            رجوع لتسجيل الدخول
          </button>
        </form>
      )}
      {!forgot && !resetToken && (<>
      <section className="glass-card mt-4 rounded-3xl p-5 text-center" aria-label={tab === "register" ? "إنشاء حساب بجيميل" : "الدخول بجيميل"}>
        <h2 className="text-lg font-black">{tab === "register" ? "اعمل حسابك بجيميل أولًا" : "ادخل بجيميل"}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{tab === "register" ? "ادعس الزر واختر حسابك عشان نعملك حساب رسمي في نيفاليا، وبعدها سجّل دخولك." : "الدخول بس للحسابات المسجلة في نيفاليا. ادعس الزر واختر حسابك المسجل وبتدخل مباشرة."}</p>
        {GOOGLE_CLIENT_ID ? (
          <div className="mt-4 flex min-h-11 justify-center" dir="ltr">
            <div ref={googleButtonRef} aria-label={tab === "register" ? "إنشاء حساب بجيميل" : "الدخول بجيميل"} />
          </div>
        ) : (
          <button type="button" disabled className="mt-4 w-full rounded-full border border-[var(--border)] bg-white px-5 py-3.5 font-black text-slate-700 opacity-70" aria-label="الدخول بجيميل">
            G&nbsp;&nbsp;{tab === "register" ? "إنشاء حساب بجيميل" : "الدخول بجيميل"}
          </button>
        )}
        {googleBusy && <p className="mt-3 text-sm font-bold text-[var(--accent)]">لحظة، عم نتحقق من حسابك…</p>}
        {!GOOGLE_CLIENT_ID && <p className="mt-3 text-xs font-bold text-amber-300">الزر جاهز بالكود، وبينتظر ربط حساب Google من الإدارة عشان يشتغل فعليًا.</p>}
      </section>

      {pendingGoogle && (
        <form
          className="glass-card mt-4 flex flex-col gap-3 rounded-3xl p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (googlePassword.length < 6) { setError("كلمة المرور لازم تكون 6 حروف على الأقل"); return; }
            if (googlePassword !== googleConfirm) { setError("كلمة المرور وتأكيدها مش متطابقين"); return; }
            if (googleName.trim().length < 2) { setError("حط اسمك الكامل"); return; }
            if (!googleBirthdate) { setError("حط تاريخ ميلادك عشان تقدر تسترجع حسابك بعدين"); return; }
            setGoogleBusy(true);
            try {
              const res = await api.googleRegister({ credential: pendingGoogle.credential, password: googlePassword, confirmPassword: googleConfirm, name: googleName.trim(), birthdate: googleBirthdate, phone: googlePhone.trim() });
              if (res.ok) {
                setPendingGoogle(null); setGooglePassword(""); setGoogleConfirm("");
                setTab("login");
                setNotice(res.message ?? "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك.");
              } else setError(res.error ?? "ما قدرنا نكمل إنشاء الحساب، جرّب مرة ثانية");
            } catch { setError("ما قدرنا نوصل للخادم، تأكد من الإنترنت وجرّب مرة ثانية"); }
            finally { setGoogleBusy(false); }
          }}
        >
          <h2 className="text-lg font-black">كمّل تفاصيل حسابك بنيفاليا</h2>
          <p className="text-sm text-[var(--dim)]">
            اخترت جيميلك <span dir="ltr" className="font-black">{pendingGoogle.email}</span>. ضل خطوة وحدة: عيّن كلمة مرور للمنصة وحط تاريخ ميلادك وتفاصيلك الأساسية عشان تقدر تسترجع حسابك لو نسيت كلمة المرور، وبعدها بيكمل إنشاء حسابك.
          </p>
          <label className="text-sm font-bold" htmlFor="google-name">الاسم الكامل</label>
          <input id="google-name" className={inputCls} value={googleName} onChange={(e) => setGoogleName(e.target.value)} placeholder="مثال: حسام أبو بطنين" autoComplete="name" />
          <label className="text-sm font-bold" htmlFor="google-password">كلمة مرور المنصة</label>
          <input id="google-password" className={inputCls} dir="ltr" type="password" value={googlePassword} onChange={(e) => setGooglePassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
          <label className="text-sm font-bold" htmlFor="google-confirm">تأكيد كلمة المرور</label>
          <input id="google-confirm" className={inputCls} dir="ltr" type="password" value={googleConfirm} onChange={(e) => setGoogleConfirm(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
          <label className="text-sm font-bold" htmlFor="google-birthdate">تاريخ الميلاد</label>
          <input id="google-birthdate" className={inputCls} dir="ltr" type="date" value={googleBirthdate} onChange={(e) => setGoogleBirthdate(e.target.value)} />
          <label className="text-sm font-bold" htmlFor="google-phone">رقم الجوال (اختياري)</label>
          <input id="google-phone" className={inputCls} dir="ltr" type="tel" value={googlePhone} onChange={(e) => setGooglePhone(e.target.value)} placeholder="+9705xxxxxxxx" autoComplete="tel" />
          <button type="submit" disabled={googleBusy} className="btn-primary rounded-full px-5 py-4 font-black text-[var(--on-accent)] disabled:opacity-60" aria-label="إتمام إنشاء الحساب بكلمة المرور">
            {googleBusy ? "لحظة…" : "تمام، كمّل إنشاء حسابي"}
          </button>
        </form>
      )}

      <div className="mt-5 flex items-center gap-3 text-xs font-black text-[var(--dim)]" aria-hidden="true">
        <span className="h-px flex-1 bg-[var(--border)]" /> أو سجّل يدويًا <span className="h-px flex-1 bg-[var(--border)]" />
      </div>

      <form
        className="glass-card mt-4 flex flex-col gap-3 rounded-3xl p-5"
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
      >
        {tab === "register" && (
          <>
            <label className="text-sm font-bold" htmlFor="auth-name">الاسم الكامل</label>
            <input id="auth-name" name="name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: حسام أبو بطنين" autoComplete="name" />
          </>
        )}
        <label className="text-sm font-bold" htmlFor="auth-email">الجيميل</label>
        <input id="auth-email" name="email" className={inputCls} dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" autoComplete="email" />
        <label className="text-sm font-bold" htmlFor="auth-password">كلمة المرور</label>
        <input id="auth-password" name="password" className={inputCls} dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={tab === "register" ? "new-password" : "current-password"} />
        {tab === "register" && (
          <>
            <label className="text-sm font-bold" htmlFor="auth-confirm">تأكيد كلمة المرور</label>
            <input id="auth-confirm" className={inputCls} dir="ltr" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            <label className="text-sm font-bold" htmlFor="auth-birthdate">تاريخ الميلاد</label>
            <input id="auth-birthdate" className={inputCls} dir="ltr" type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} />
            <label className="text-sm font-bold" htmlFor="auth-phone">رقم الجوال (اختياري)</label>
            <input id="auth-phone" className={inputCls} dir="ltr" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+9705xxxxxxxx" autoComplete="tel" />
            <p className="text-xs leading-relaxed text-[var(--dim)]">تاريخ ميلادك وتفاصيلك بينحفظوا بحسابك عشان تقدر تسترجعه لو نسيت كلمة المرور.</p>
          </>
        )}
        {error && (
          <p role="alert" className="rounded-2xl border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm font-bold text-red-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          aria-label={tab === "register" ? "إنشاء الحساب والدخول" : "تسجيل الدخول الآن"}
          className="btn-primary mt-1 rounded-full px-5 py-4 text-base font-black text-[var(--on-accent)] disabled:opacity-60"
        >
          {busy ? "لحظة…" : tab === "register" ? "سجّل الآن وادخل الصالة" : "سجّل دخولك وكمّل"}
        </button>
        <p className="text-center text-xs text-[var(--dim)]">
          {tab === "register"
            ? "عندك حساب من قبل؟ بدّل لتسجيل الدخول فوق وادخل عطول."
            : "لسا ما عندك حساب؟ بدّل لحساب جديد فوق وسجّل بدقيقة."}
        </p>
        {tab === "login" && (
          <button type="button" onClick={() => { setForgot(true); setError(null); setNotice(null); }} className="text-sm font-black text-[var(--accent)] underline" aria-label="نسيت كلمة المرور">
            نسيت كلمة المرور؟
          </button>
        )}
      </form>
      </>)}
      <p className="mt-5 text-center text-sm text-[var(--dim)]">
        بتسجيلك إنت موافق على{" "}
        <a href={`${import.meta.env.BASE_URL}privacy.html`} className="font-black text-[var(--accent)] underline">
          سياسة الخصوصية
        </a>
      </p>
    </main>
  );
}


function GhostFigure({ exerciseId, size = 92 }: { exerciseId: string; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pts = ghostPoseAt(exerciseId, exerciseId.startsWith("dabke") ? 0.25 : 0.5);
    drawSkeleton(ctx, pts, canvas.width, canvas.height, {
      color: "#22d3ee",
      alpha: 0.95,
      lineWidth: Math.max(3, canvas.width / 45),
      glow: true,
      jointColor: "#a5f3fc",
    });
  }, [exerciseId, size]);
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="shrink-0"
    />
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
let deferredInstall: BeforeInstallPromptEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstall = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event("nivalia-installable"));
  });
}
function InstallApp() {
  const [canInstall, setCanInstall] = useState(Boolean(deferredInstall));
  const [installed, setInstalled] = useState(
    typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches,
  );
  const [showHelp, setShowHelp] = useState(false);
  const isAndroid = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
  useEffect(() => {
    const onReady = () => setCanInstall(true);
    const onInstalled = () => { setInstalled(true); setCanInstall(false); };
    window.addEventListener("nivalia-installable", onReady);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("nivalia-installable", onReady);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed) return null;
  return (
    <section className="glass-card mt-6 rounded-3xl p-5 text-center" aria-label="ثبّت تطبيق نيفاليا">
      <h2 className="text-xl font-black">📲 ثبّت تطبيق نيفاليا على جوالك</h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[var(--dim)]">
        نزّل نيفاليا كتطبيق على شاشتك الرئيسية: بيفتح بملء الشاشة مثل أي تطبيق، وبيشتغل أسرع.
      </p>
      <button
        type="button"
        aria-label="ثبّت التطبيق"
        onClick={async () => {
          if (deferredInstall) {
            await deferredInstall.prompt();
            const choice = await deferredInstall.userChoice.catch(() => null);
            if (choice?.outcome === "accepted") { setInstalled(true); deferredInstall = null; }
          } else {
            setShowHelp(true);
          }
        }}
        className="btn-primary mt-4 rounded-full px-7 py-3.5 font-black text-[var(--on-accent)]"
      >
        ثبّت التطبيق
      </button>
      {showHelp && (
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--dim)]">
          {isAndroid
            ? "على أندرويد: ادعس قائمة النقاط الثلاث بمتصفح Chrome، بعدين «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، وأكّد التثبيت."
            : "على آيفون: ادعس زر المشاركة بمتصفح Safari، بعدين «إضافة إلى الشاشة الرئيسية»، وأكّد."}
        </p>
      )}
      <p className="mt-3 text-xs text-[var(--dim)]">
        <a className="font-bold text-[var(--accent)]" href={`${import.meta.env.BASE_URL}nivalia.apk`} download>
          أو نزّل ملف APK للأندرويد مباشرة
        </a>
      </p>
    </section>
  );
}

function Home({
  page,
  data,
  loading,
  graphics,
  onGraphics,
  onPrefs,
  user,
  signedIn,
  authToken,
  onNavigate,
  onRequireAccount,
  onSignOut,
  onPick,
}: {
  page: Page;
  data: SessionsData | undefined;
  loading: boolean;
  graphics: GraphicsLevel;
  onGraphics: (g: GraphicsLevel) => void;
  onPrefs: (part: { lang?: Lang; theme?: Theme; voice?: VoiceKind }) => void;
  user: AccountUser | null;
  signedIn: boolean;
  authToken: string | null;
  onNavigate: (page: Page) => void;
  onRequireAccount: (what?: string) => void;
  onSignOut: () => void;
  onPick: (e: Exercise) => void;
}) {
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  const [supportName, setSupportName] = useState("");
  const [supportTopic, setSupportTopic] = useState("مشكلة بالكاميرا أو الصوت");
  const [supportMessage, setSupportMessage] = useState("");
  const queryClient = useQueryClient();
  const del = useMutation({
    mutationFn: (id: number) => api.deleteSession({ id, token: authToken }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sessions"] }),
  });

  const sectionBlock = (section: Section, title: string, sub: string) => (
    <section className="mt-8">
      <h2 className="section-title text-2xl font-black">{title}</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">{sub}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {EXERCISES.filter((e) => e.section === section).map((e) => {
          const best = data?.bestByExercise[e.id];
          const dabkeOrder = ["dabke-basic", "dabke-stomp", "dabke-pro", "dabke-farah"];
          const stageIdx = dabkeOrder.indexOf(e.id);
          const prevId = stageIdx > 0 ? dabkeOrder[stageIdx - 1] : null;
          const prevBest = prevId ? data?.bestByExercise[prevId] : null;
          const locked = !!prevId && signedIn && (prevBest == null || prevBest < 70);
          const prevName = prevId ? EXERCISES.find((x) => x.id === prevId)?.name : "";
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => locked
                ? setLockMsg(`هاي المرحلة مقفولة هسا. اخلص ${prevName} بإتقان ٧٠٪ على الأقل وبتفتح لحالها. إتقانك الحالي فيها ${prevBest ?? 0}٪.`)
                : onPick(e)}
              aria-label={`ابدأ تدريب ${e.name}`}
              className="sport-card card-lift glass-card flex items-center gap-4 rounded-3xl p-5 text-start"
            >
              <GhostFigure exerciseId={e.id} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-xl font-bold">{e.name}</span>
                  <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs font-bold text-[var(--dim)]">
                    {e.level}
                  </span>
                  {best != null && (
                    <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs font-bold text-[var(--good)]">
                      أفضل إتقان {best}٪
                    </span>
                  )}
                  {!signedIn && <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-2 py-0.5 text-xs font-black text-amber-200">🔒 للمسجلين</span>}
                  {locked && <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-2 py-0.5 text-xs font-black text-amber-200">🔒 مقفولة</span>}
                </span>
                <span className="mt-1 block text-sm text-[var(--dim)]">{e.tagline}</span>
                <span className="mt-2 block text-xs text-[var(--accent)]">
                  بيصححلك: {e.corrects.join(" · ")}
                </span>
                <span className="mastery-track mt-3 block" aria-hidden="true">
                  <span
                    className="mastery-fill block"
                    style={{ width: `${best ?? 0}%` }}
                  />
                </span>
                <span className="mt-1 block text-[11px] font-bold text-[var(--dim)]">
                  {locked
                    ? `افتحها بإتقان ٧٠٪ في المرحلة اللي قبلها (حاليًا ${prevBest ?? 0}٪)`
                    : !signedIn
                    ? "تصفّحها هسا، وسجّل عشان تبدأ وتشغّل الكاميرا"
                    : best != null
                      ? `إتقانك ${best}٪ — الشبح ${best >= 80 ? "قرب يختفي" : "لسا ظاهر معك"}`
                      : "لسا ما جرّبتها — الشبح بيشرحلك أول مرة"}
                </span>
              </span>
              <span aria-hidden="true" className="text-2xl text-[var(--dim)]">‹</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  const pageTitles: Record<Exclude<Page, "home">, [string, string]> = {
    sports: ["الرياضات والمهارات", "كل المتوفر حاليًا في نيفاليا، والقادم بنضيفه وحدة وحدة بعد ما نثبت دقته."],
    how: ["كيف تعمل نيفاليا؟", "شبح يعلّمك، كاميرا تتابعك، صوت يصححك، وبعدين الشبح بيختفي وبتعملها لحالك."],
    sessions: ["جلساتي وتقدمي", "كل جلسة وإتقانك وأكثر غلطة تكررت معك، محفوظة بحسابك."],
    account: ["حسابي وإعداداتي", "بيانات حسابك ورسوميات جهازك والدعم والخصوصية بمكان واحد."],
    support: ["الدعم الفني", "واجهتك مشكلة بالكاميرا أو الصوت أو الحساب؟ ابعتلنا وصفها وبنراجعها."],
    faq: ["الأسئلة الشائعة", "أجوبة سريعة عن الحساب والكاميرا والخصوصية وطريقة التدريب."],
    settings: ["الإعدادات", "اللغة والمظهر والصوت، بتنحفظ بحسابك وبتتطبق على أي جهاز."],
  };
  const howSection = (
    <section className="mt-10">
      <h2 className="section-title text-2xl font-black">من أول نظرة لحد ما تعملها لحالك</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {[
          ["١", "الشبح بيشرح", "نيفاليا بتوريك الحركة ببطء خطوة خطوة، وبتحكي معك بالعامية قبل ما تبدأ."],
          ["٢", "الكاميرا بتتابع جسمك", "حط الجوال قدامك، والتتبع بيصير على جهازك. فيديوك ما بيطلع من جوالك."],
          ["٣", "تصحيح فوري بالصوت", "إذا وقفت أو غلطت أو تعبت، نيفاليا بتنتبه وبتحكي معك فقرة كاملة وبترجعك للحركة الصح."],
          ["٤", "الشبح بيختفي", "كل ما إتقانك يزيد، حضور الشبح بيخف. وبآخر الطريق في اختبار بدون شبح عشان تثبت إن المهارة صارت بجسمك."],
        ].map(([num, title, body]) => (
          <article key={num} className="glass-card rounded-3xl p-5">
            <span className="how-number">{num}</span>
            <h3 className="mt-3 text-lg font-black">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{body}</p>
          </article>
        ))}
      </div>
      <div className="glass-card mt-4 rounded-3xl p-5">
        <h3 className="font-black">قبل ما تبدأ، نيفاليا بتجهّز المكان معك</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">إذا الكاميرا بتهتز أو الإضاءة ضعيفة أو الجوال مايل أو جسمك مقصوص من الإطار، بتقلك شو تصلّح قبل العدّ. وإذا عملت تمرين غير المطلوب، بتوقف العدّ وبترجعك للتمرين الصح.</p>
      </div>
    </section>
  );
  const faqSection = (
    <section className="mt-8 grid gap-3">
      {[
        ["بقدر أتصفح المنصة بدون حساب؟", "أيوه. الصفحة الرئيسية والرياضات وكيف تعمل والدعم والأسئلة الشائعة مفتوحة للتصفح. بس بدء التمرين والكاميرا والدبكة والجلسات والإعدادات بده حساب رسمي مسجل."],
        ["ليش لازم أعمل حساب قبل تسجيل الدخول؟", "عشان جلساتك وإتقانك وإعداداتك ينحفظوا باسمك. الدخول بجيميل غير مسجل بينرفض، ونيفاليا ما بتعملك حساب تلقائيًا من زر الدخول."],
        ["هل فيديو الكاميرا بينرفع أو بينحفظ؟", "لا. تتبع الجسم بيصير على جوالك، وما بنرفع فيديوك ولا بنحفظه. اللي بينحفظ بحسابك هو نتيجة الجلسة: التمرين والعدد والإتقان والأخطاء."],
        ["شو الرياضات المتوفرة هسا؟", "الجيم: سكوات وضغط وبلانك ولانج. والدبكة الشامية بثلاثة مستويات. كرة القدم قادمة بعد تثبيت دقة الجيم والدبكة."],
        ["شو يعني الشبح بيختفي؟", "بالبداية الشبح ظاهر بقوة عشان تقلده. مع التكرارات الصح وإتقانك، حضوره بيخف تدريجيًا، وبالاختبار الأخير بتعمل الحركة لحالك."],
        ["الكاميرا ما اشتغلت، شو أعمل؟", "افتح الرابط الرسمي بمتصفح Safari، واسمح للكاميرا من إعدادات الآيفون، وسكّر أي تطبيق بيستخدمها. وإذا ضلت المشكلة، ابعتلنا من الدعم الفني."],
      ].map(([q, a]) => (
        <details key={q} className="faq-item glass-card rounded-3xl px-5 py-4">
          <summary className="cursor-pointer font-black">{q}</summary>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{a}</p>
        </details>
      ))}
    </section>
  );
  const supportSection = (
    <section className="mt-8">
      <div className="glass-card rounded-3xl p-5">
        <h2 className="text-xl font-black">ابعت رسالة للدعم</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">املأ النموذج وادعس إرسال، وبيفتح بريدك برسالة جاهزة لعنوان الدعم الرسمي. ما بنطلب كلمة مرورك أبدًا.</p>
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const subject = encodeURIComponent(`دعم نيفاليا: ${supportTopic}`);
            const body = encodeURIComponent(`الاسم: ${supportName || "غير مذكور"}\nالحساب: ${user?.email ?? "زائر غير مسجل"}\nالموضوع: ${supportTopic}\n\n${supportMessage}`);
            window.location.href = `mailto:forhusam829@gmail.com?subject=${subject}&body=${body}`;
          }}
        >
          <label className="text-sm font-bold" htmlFor="support-name">اسمك</label>
          <input id="support-name" className="support-input" value={supportName} onChange={(e) => setSupportName(e.target.value)} placeholder="مثال: حسام" autoComplete="name" />
          <label className="text-sm font-bold" htmlFor="support-topic">الموضوع</label>
          <select id="support-topic" className="support-input" value={supportTopic} onChange={(e) => setSupportTopic(e.target.value)}>
            <option>مشكلة بالكاميرا أو الصوت</option>
            <option>مشكلة بالحساب أو تسجيل الدخول</option>
            <option>مشكلة بالدبكة أو عدّ التكرارات</option>
            <option>اقتراح رياضة أو مهارة</option>
            <option>موضوع ثاني</option>
          </select>
          <label className="text-sm font-bold" htmlFor="support-message">شو صار معك بالضبط؟</label>
          <textarea id="support-message" required rows={5} className="support-input resize-none" value={supportMessage} onChange={(e) => setSupportMessage(e.target.value)} placeholder="اكتب الخطوات اللي عملتها، وشو طلعلك على الشاشة…" />
          <button type="submit" className="btn-primary rounded-full px-5 py-4 font-black text-[var(--on-accent)]" aria-label="إرسال رسالة الدعم بالبريد">إرسال للدعم بالبريد</button>
        </form>
        <p className="mt-4 text-center text-sm text-[var(--dim)]">
          أو ابعت مباشرة إلى{" "}
          <a href="mailto:forhusam829@gmail.com" dir="ltr" className="font-black text-[var(--accent)] underline">forhusam829@gmail.com</a>
        </p>
      </div>
    </section>
  );
  const platformFooter = (
    <footer className="mt-12 border-t border-[var(--border)] pt-6 text-center">
      <p className="gym-sign text-sm font-black text-[var(--accent)]">NIVALIA · نيفاليا · حمّل مهارة بجسمك</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm font-black">
        <button type="button" onClick={() => onNavigate("support")} className="footer-link">الدعم الفني</button>
        <button type="button" onClick={() => onNavigate("faq")} className="footer-link">الأسئلة الشائعة</button>
        <a href={`${import.meta.env.BASE_URL}privacy.html`} className="footer-link">سياسة الخصوصية</a>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">تصفّح بحرية، وتدرّب بحسابك الرسمي. فيديو الكاميرا بيضل على جوالك.</p>
    </footer>
  );

  return (
    <main className="page-enter mx-auto w-full max-w-3xl px-4 pb-32">
      {page !== "home" && (
        <header className="page-hero mt-4">
          <button type="button" onClick={() => onNavigate("home")} className="mb-3 text-sm font-black text-[var(--accent)]" aria-label="رجوع للصفحة الرئيسية">› رجوع للرئيسية</button>
          <p className="gym-sign text-xs font-black text-[var(--accent)]">NIVALIA · نيفاليا</p>
          <h1 className="headline-gradient mt-2 text-3xl font-black leading-tight sm:text-4xl">{pageTitles[page][0]}</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--dim)]">{pageTitles[page][1]}</p>
        </header>
      )}
      {page === "home" && (<>
      <header className="pt-4">
        <div className="hero-stage px-5 pb-6 pt-6 text-center">
          <img
            src={gymHero}
            alt=""
            aria-hidden="true"
            className="hero-live-img absolute inset-0 h-full w-full object-cover opacity-70"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(5,7,13,.55), rgba(5,7,13,.25) 40%, rgba(5,7,13,.88))",
            }}
          />
          <div aria-hidden="true" className="hero-live-lights">
            <span className="hero-beam hero-beam-1" />
            <span className="hero-beam hero-beam-2" />
            <span className="hero-beam hero-beam-3" />
            <span className="hero-beam hero-beam-4" />
            <span className="hero-spark hero-spark-1" />
            <span className="hero-spark hero-spark-2" />
            <span className="hero-spark hero-spark-3" />
            <span className="hero-spark hero-spark-4" />
            <span className="hero-spark hero-spark-5" />
            <span className="hero-spark hero-spark-6" />
            <span className="hero-pool hero-pool-1" />
            <span className="hero-pool hero-pool-2" />
            <span className="hero-pool hero-pool-3" />
            <span className="hero-pool hero-pool-4" />
            <span className="hero-sheen" />
          </div>
          <p className="gym-sign relative z-10 mx-auto w-fit rounded-full border border-cyan-300/40 bg-black/50 px-4 py-1.5 text-sm font-black text-[var(--accent)]">
            ✦ نيفاليا NIVALIA ✦ حمّل مهارة بجسمك ✦
          </p>
          <div className="hero-ghost-wrap relative z-10 mx-auto -mb-2 mt-1 w-fit">
            <span aria-hidden="true" className="hero-halo" />
            <span aria-hidden="true" className="hero-halo hero-halo-2" />
            <AnimatedGhost />
          </div>
          <h1 className="headline-gradient relative z-10 text-4xl font-black leading-tight sm:text-5xl">
            نيفاليا بتعلّمك…
            <br />
            وبعدين الشبح بيختفي
          </h1>
          <p className="relative z-10 mx-auto mt-3 max-w-xl text-base leading-relaxed text-[var(--dim)]">
            حط الجوال قدامك وقلّد المدرب الشفاف. بيشرحلك الحركة خطوة خطوة ببطء،
            وبعدين الكاميرا بتتابع جسمك وتصححك بصوت عالٍ لحد ما تعملها لحالك.
          </p>
          <div className="relative z-10 mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => signedIn ? onNavigate("sports") : onRequireAccount("بدء أول تدريب")} className="btn-primary rounded-full px-6 py-3.5 font-black text-[var(--on-accent)]" aria-label={signedIn ? "ابدأ التدريب" : "اعمل حسابك وابدأ التدريب"}>
              {signedIn ? "ابدأ التدريب" : "اعمل حسابك وابدأ"}
            </button>
            <button type="button" onClick={() => onNavigate("how")} className="rounded-full border border-cyan-200/40 bg-black/40 px-6 py-3.5 font-black" aria-label="شوف كيف تعمل نيفاليا">شوف كيف بتشتغل</button>
          </div>
          {!signedIn && <p className="relative z-10 mt-3 text-xs font-bold text-amber-100">إنت بتتصفح كزائر: شوف كل المنصة، وسجّل بس لما بدك تستعملها فعليًا.</p>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full border border-[var(--border)] px-3 py-1.5">تتبع جسم مباشر على جوالك</span>
          <span className="rounded-full border border-[var(--border)] px-3 py-1.5">تصحيح بالصوت</span>
          <span className="rounded-full border border-[var(--border)] px-3 py-1.5">أوامر بالمايك: أعد · أبطأ · وقف</span>
          <span className="rounded-full border border-[var(--border)] px-3 py-1.5">فيديوك ما بيطلع من جوالك</span>
        </div>
      </header>
      <InstallApp />
      <nav className="mt-8" aria-label="قوائم منصة نيفاليا">
        <h2 className="section-title text-2xl font-black">قوائم المنصة</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">كل قسم بشاشته المستقلة، ادخل عليه من هون أو من التنقّل تحت.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {([
            ["sports", "🏋️", "الرياضات والمهارات", "الجيم والدبكة المتوفرة حاليًا"],
            ["how", "👻", "كيف تعمل نيفاليا؟", "الشبح والكاميرا والتصحيح بالصوت"],
            ["sessions", "📈", "جلساتي وتقدمي", signedIn ? "سجلّك وإتقانك" : "للمسجلين: سجلّك وإتقانك"],
            ["account", "👤", "حسابي", signedIn ? "بياناتك ورسوميات جهازك" : "للمسجلين: بياناتك وإعداداتك"],
            ["settings", "⚙️", "الإعدادات", "اللغة والمظهر وصوت رجل أو بنت"],
            ["support", "🛟", "الدعم الفني", "ابعت مشكلتك بالبريد"],
            ["faq", "❓", "الأسئلة الشائعة", "أجوبة سريعة عن المنصة"],
          ] as Array<[Page, string, string, string]>).map(([target, icon, title, sub]) => (
            <button key={target} type="button" onClick={() => onNavigate(target)} aria-label={title} className="sport-card card-lift glass-card flex items-center gap-4 rounded-3xl p-5 text-start">
              <span aria-hidden="true" className="text-3xl">{icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-black">{title}</span>
                <span className="mt-0.5 block text-sm text-[var(--dim)]">{sub}</span>
              </span>
              <span aria-hidden="true" className="text-2xl text-[var(--dim)]">‹</span>
            </button>
          ))}
          <a href={`${import.meta.env.BASE_URL}privacy.html`} aria-label="سياسة الخصوصية" className="sport-card card-lift glass-card flex items-center gap-4 rounded-3xl p-5 text-start">
            <span aria-hidden="true" className="text-3xl">🔒</span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black">سياسة الخصوصية</span>
              <span className="mt-0.5 block text-sm text-[var(--dim)]">شو بينحفظ وشو لا</span>
            </span>
            <span aria-hidden="true" className="text-2xl text-[var(--dim)]">‹</span>
          </a>
        </div>
      </nav>
      </>)}
      {page === "sessions" && signedIn && data && data.totalSessions > 0 && (
        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          <div className="glass-card rounded-[var(--radius)] p-3">
            <p className="text-2xl font-black text-[var(--accent)]">{data.totalSessions}</p>
            <p className="text-xs font-bold text-[var(--dim)]">جلسة خلصتها</p>
          </div>
          <div className="glass-card rounded-[var(--radius)] p-3">
            <p className="text-2xl font-black text-[var(--good)]">{data.totalReps}</p>
            <p className="text-xs font-bold text-[var(--dim)]">تكرار وخطوة صح</p>
          </div>
          <div className="glass-card rounded-[var(--radius)] p-3">
            <p className="text-2xl font-black text-[var(--warn)]">
              {Math.max(0, ...Object.values(data.bestByExercise))}٪
            </p>
            <p className="text-xs font-bold text-[var(--dim)]">أعلى إتقان وصلته</p>
          </div>
        </div>
      )}

      {page === "account" && (
      <div className="glass-card mt-6 rounded-3xl p-4">
        {user ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate font-black">أهلًا {user.name} 👋</h2>
              <p className="mt-0.5 truncate text-xs text-[var(--dim)]" dir="ltr">{user.email}</p>
              <p className="mt-1 text-sm font-bold text-[var(--accent)]">
                {levelTitle(data)} · {totalMinutes(data)} دقيقة تدريب
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="تسجيل الخروج"
              className="shrink-0 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-black"
            >
              خروج
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-black">حسابك بالصالة</h2>
              <p className="mt-0.5 text-xs text-[var(--dim)]">
                تصفحك مفتوح، بس تقدمك وجلساتك بينحفظوا بس بحساب رسمي باسمك.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRequireAccount("حفظ تقدمك وجلساتك")}
              aria-label="إنشاء حساب أو تسجيل الدخول"
              className="btn-primary shrink-0 rounded-full px-5 py-3 text-sm font-black text-[var(--on-accent)]"
            >
              سجّل الآن
            </button>
          </div>
        )}
      </div>
      )}
      {(page === "settings" || page === "account") && (
      <div className="glass-card mt-6 rounded-3xl p-4">
        <h2 className="font-black">اللغة والمظهر والصوت</h2>
        <p className="mt-0.5 text-xs text-[var(--dim)]">إعداداتك بتنحفظ بحسابك وبتتطبق على أي جهاز بتسجل دخولك منه.</p>
        {([
          ["لغة المنصة", [["ar", "العربية"], ["en", "الإنجليزية"]], prefs.lang, (v: string) => onPrefs({ lang: v as Lang })],
          ["مظهر المنصة", [["dark", "داكن"], ["light", "فاتح"]], prefs.theme, (v: string) => onPrefs({ theme: v as Theme })],
          ["صوت نيفاليا", [["man", "صوت رجل"], ["girl", "صوت بنت"]], prefs.voice, (v: string) => onPrefs({ voice: v as VoiceKind })],
        ] as Array<[string, Array<[string, string]>, string, (v: string) => void]>).map(([title, options, current, apply]) => (
          <div key={title} className="mt-4">
            <p className="text-sm font-black">{title}</p>
            <div className="mt-2 flex w-full gap-1.5" role="group" aria-label={title}>
              {options.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={current === value}
                  aria-label={label}
                  onClick={() => apply(value)}
                  className={`flex-1 whitespace-nowrap rounded-full px-3.5 py-2.5 text-sm font-black ${
                    current === value ? "btn-primary text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      )}
      {page === "account" && signedIn && (
      <div className="glass-card mt-6 rounded-3xl p-4">
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="font-black">رسوميات الجهاز</h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              اخترنا لك المستوى المناسب تلقائيًا، واختيارك بينحفظ.
            </p>
          </div>
          <div className="flex w-full gap-1.5" role="group" aria-label="مستوى الرسوميات">
            {(
              [
                ["smooth", "سلس"],
                ["medium", "متوسط"],
                ["strong", "قوي"],
              ] as Array<[GraphicsLevel, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={graphics === value}
                aria-label={`رسوميات ${label}`}
                onClick={() => onGraphics(value)}
                className={`flex-1 whitespace-nowrap rounded-full px-3.5 py-2.5 text-sm font-black ${
                  graphics === value
                    ? "btn-primary text-[var(--on-accent)]"
                    : "border border-[var(--border)] text-[var(--dim)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      )}
      {lockMsg && page === "sports" && (
        <p role="alert" className="mt-6 rounded-3xl border border-amber-300/40 bg-amber-400/10 px-5 py-4 text-center text-sm font-black leading-relaxed text-amber-100">{lockMsg}</p>
      )}
      {page === "sports" && (<>
      {sectionBlock("gym", "الجيم", "تمارين بيت أساسية بعدّ تكرارات وتصحيح ظهر وركب وكوع.")}
      {sectionBlock("dabke", "الدبكة", "خطوات على الإيقاع، وتصحيح رجل يمين وشمال وتأخير.")}

      <div className="mt-4 rounded-[var(--radius)] border border-dashed border-[var(--border)] p-4 text-sm text-[var(--dim)]">
        <span className="font-bold text-[var(--text)]">كرة القدم — قريبًا.</span>{" "}
        بنبدأ بالجيم والدبكة وبنثبت دقة التصحيح، وبعدها بنضيف رياضات ثانية وحدة وحدة.
      </div>

      </>)}
      {page === "how" && howSection}
      {page === "support" && supportSection}
      {page === "faq" && faqSection}
      {page === "account" && signedIn && (
        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          <button type="button" onClick={() => onNavigate("sessions")} className="glass-card rounded-3xl p-5 text-start font-black">جلساتي وتقدمي<span className="mt-1 block text-sm font-bold text-[var(--dim)]">سجلّك وإتقانك</span></button>
          <button type="button" onClick={() => onNavigate("support")} className="glass-card rounded-3xl p-5 text-start font-black">الدعم الفني<span className="mt-1 block text-sm font-bold text-[var(--dim)]">ابعت مشكلتك بالبريد</span></button>
          <a href={`${import.meta.env.BASE_URL}privacy.html`} className="glass-card rounded-3xl p-5 font-black">سياسة الخصوصية<span className="mt-1 block text-sm font-bold text-[var(--dim)]">شو بينحفظ وشو لا</span></a>
        </section>
      )}
      {page === "sessions" && signedIn && !loading && <WeeklyPlanCard data={data} onPick={onPick} />}
      {page === "sessions" && signedIn && !loading && <WeeklyLogCard data={data} />}
      {page === "sessions" && signedIn && (
      <section className="mt-10">
        <h2 className="section-title text-2xl font-black">سجلّك</h2>
        {loading && <p className="mt-3 text-sm text-[var(--dim)]">عم بحمّل سجلّك…</p>}
        {!loading && (!data || data.sessions.length === 0) && (
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            لسا ما في جلسات. اختار تمرين أو خطوة دبكة وابدأ أول جلسة، ونتيجتك بتنحفظ هون.
          </p>
        )}
        {data && data.sessions.length > 0 && (
          <ul className="mt-4 divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
            {data.sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {s.exerciseName}
                    <span className="ms-2 text-xs font-bold text-[var(--dim)]">
                      {s.mode === "demo" ? "تجريبي" : s.mode === "test" ? "اختبار بدون شبح" : "كاميرا"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    {new Date(s.createdAt).toLocaleString(prefs.lang === "en" ? "en" : "ar", {
                      day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                    })}
                    {" · "}{s.reps} تكرار/خطوة
                    {s.errors.length > 0 && <> · أكثر غلط: {s.errors[0]}</>}
                  </p>
                </div>
                <span
                  className="text-xl font-black"
                  style={{ color: s.score >= 80 ? "var(--good)" : s.score >= 55 ? "var(--warn)" : "var(--bad)" }}
                >
                  {s.score}٪
                </span>
                <button
                  type="button"
                  aria-label={`احذف جلسة ${s.exerciseName}`}
                  onClick={() => del.mutate(s.id)}
                  className="rounded-full px-2 text-lg text-[var(--dim)]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}
      {platformFooter}
    </main>
  );
}

// -------------------------------------------------------------------- setup


// ------------------------------------------------------------------ camera
function cameraErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (!window.isSecureContext)
    return "الكاميرا ما بتشتغل إلا على رابط آمن بيبدأ بـ https. افتح رابط المنصة الرسمي بمتصفح Safari وجرّب مرة ثانية.";
  if (!navigator.mediaDevices?.getUserMedia)
    return "هاد المتصفح ما بيدعم تشغيل الكاميرا من الموقع. افتح الرابط بمتصفح Safari على الآيفون، مش من داخل تطبيق ثاني.";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError")
    return "الكاميرا مرفوضة. على الآيفون: افتح الإعدادات، بعدين Safari، بعدين الكاميرا واختر «سماح». وكمان تأكد من الإعدادات، الخصوصية والأمن، الكاميرا، إن Safari مسموح له. بعدين ارجع واضغط «جرّب الكاميرا مرة ثانية».";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError")
    return "ما لقينا كاميرا أمامية جاهزة على جهازك. سكّر أي تطبيق ثاني بيستخدم الكاميرا وجرّب مرة ثانية، أو كمّل بالوضع التجريبي.";
  if (name === "TimeoutError")
    return "الكاميرا أخدت وقت طويل وما ردّت. سكّر أي تطبيق بيستخدمها، وبعدين اضغط «جرّب الكاميرا مرة ثانية»، أو كمّل بالوضع التجريبي بدون كاميرا.";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError")
    return "الكاميرا مشغولة أو ما قدرنا نقرأ صورتها. سكّر تطبيقات الكاميرا والمكالمات، وبعدين اضغط «جرّب الكاميرا مرة ثانية».";
  return "ما قدرنا نشغّل الكاميرا. تأكد إنك فاتح الرابط بـ Safari وإنك سامح للكاميرا، وبعدين جرّب مرة ثانية أو كمّل بالوضع التجريبي.";
}

let pendingCameraStream: MediaStream | null = null;
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      window.setTimeout(() => reject(new DOMException(label, "TimeoutError")), ms),
    ),
  ]);
}
async function requestFrontCamera(): Promise<MediaStream> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    throw new DOMException("camera unavailable", "NotSupportedError");
  // Front camera first, widest natural frame (no forced crop/zoom on iPhone).
  // Fallbacks only for devices that reject a constraint set.
  const attempts: MediaStreamConstraints[] = [
    // Ask for a proper HD frame: Safari's bare default can be a low,
    // underexposed 640x480 stream, far darker than the native camera app.
    { video: { facingMode: { ideal: "user" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } }, audio: false },
    { video: { facingMode: "user" }, audio: false },
    { video: true, audio: false },
  ];
  let lastError: unknown = null;
  for (const constraints of attempts) {
    try { return await withTimeout(navigator.mediaDevices.getUserMedia(constraints), 12000, "camera timeout"); }
    catch (err) {
      lastError = err;
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") throw err;
    }
  }
  throw lastError ?? new Error("camera failed");
}

// One shared pose-model loader for the whole session. It preloads from
// the home/sports screens (see App effect), downloads the lite model +
// wasm in parallel with real byte progress into a persistent cache, and
// a retry reattaches to in-flight work or reuses cached assets instead
// of re-downloading. iOS gets the CPU delegate only: Safari's GPU
// delegate is the known hang, and trying it second doubled the wait.
const poseLoader = createPoseLoader<PoseLandmarker>({
  download: (onProgress) => downloadPoseAssets({ onProgress }),
  create: async (modelBuffer) => {
    const vision = await import("@mediapipe/tasks-vision");
    const fileset = await vision.FilesetResolver.forVisionTasks(POSE_WASM_BASE);
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const make = (delegate: "GPU" | "CPU") =>
      vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          // Bytes we already downloaded/cached: MediaPipe must not
          // download the model a second time.
          modelAssetBuffer: modelBuffer ? modelBuffer.slice() : undefined,
          delegate,
        },
        runningMode: "VIDEO",
        numPoses: 1,
        // First-version tracking settings (Husam: tracking was excellent
        // then, weak/noisy later): MediaPipe defaults, not loosened.
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    // First version ran the GPU delegate on iPhone and tracked best.
    // Try GPU first everywhere; CPU is only the fallback if GPU fails
    // or hangs, so a bad GPU can never brick the coach.
    try {
      return await withTimeout(make("GPU"), isIOS ? 20000 : 45000, "model timeout");
    } catch {
      return make("CPU");
    }
  },
  // Long leash for slow phones/networks; on timeout the work keeps
  // going in the background and retry reattaches to it.
  createTimeoutMs: 150000,
});

function preloadPoseModel() {
  poseLoader.preload();
}

function Setup({
  exercise,
  best,
  onBack,
  onStart,
}: {
  exercise: Exercise;
  best: number | null;
  onBack: () => void;
  onStart: (mode: Mode, target: number, speed: number) => void;
}) {
  const [target, setTarget] = useState(exercise.targets[1] ?? exercise.targets[0] ?? 12);
  const [testMode, setTestMode] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1.35);

  return (
    <main className="page-enter mx-auto w-full max-w-3xl px-4 pb-32">
      <button type="button" onClick={onBack} className="mt-4 text-sm font-bold text-[var(--accent)]">
        › رجوع
      </button>
      <div className="mt-2 flex items-center gap-4">
        <GhostFigure exerciseId={exercise.id} size={110} />
        <div>
          <h1 className="text-3xl font-black">{exercise.name}</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">{exercise.tagline}</p>
          {best != null && (
            <p className="mt-1 text-sm font-bold text-[var(--good)]">أفضل إتقان إلك: {best}٪</p>
          )}
        </div>
      </div>

      <div className="glass-card mt-6 rounded-[var(--radius)] p-4">
        <h2 className="font-bold">كيف تجهّز حالك</h2>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">{exercise.setup}</p>
        <p className="mt-3 text-sm">
          <span className="font-bold text-[var(--accent)]">المدرب بيصححلك: </span>
          {exercise.corrects.join(" · ")}
        </p>
      </div>

      <div className="glass-card mt-4 rounded-[var(--radius)] p-4">
        <h2 className="font-bold">قبل ما تبدأ، زبّط هدول</h2>
        <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
          <li>💡 <span className="font-bold text-[var(--text)]">إضاءة منيحة:</span> ضو الغرفة شغال أو قريب من شباك، والضو مش وراك.</li>
          <li>📱 <span className="font-bold text-[var(--text)]">جوال ثابت:</span> على كرسي أو طاولة وما بيهتز، ومستقيم مش مايل.</li>
          <li>🧍 <span className="font-bold text-[var(--text)]">جسمك كله مبين:</span> من الراس للرجلين، والجوال مش لازم يكون بعيد كتير.</li>
          <li>👕 <span className="font-bold text-[var(--text)]">لبس واضح:</span> لون لبسك مختلف عن لون الخلفية وراك.</li>
          <li>🔊 <span className="font-bold text-[var(--text)]">الصوت عالي:</span> عشان تسمع التصحيح وانت بعيد عن الشاشة.</li>
        </ul>
        <p className="mt-2 text-xs text-[var(--dim)]">
          وإذا صار شي غلط أثناء التمرين — اهتزت الكاميرا أو ضعفت الإضاءة — المدرب بيقلك شو تعمل بالضبط.
        </p>
      </div>

      <h2 className="mt-6 font-bold">هدف الجلسة</h2>
      <div className="mt-2 flex gap-2" role="group" aria-label="هدف الجلسة">
        {exercise.targets.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={target === t}
            onClick={() => setTarget(t)}
            className={`flex-1 rounded-[var(--radius)] border px-3 py-3 font-black ${
              target === t
                ? "border-[var(--accent)] bg-[var(--surface2)] text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
            }`}
          >
            {t} {exercise.unit}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs font-bold">
        {[
          ["١", "حط الجوال قدامك", "على كرسي أو طاولة، مش بعيد كتير"],
          ["٢", "وقف بمكانك", "خلي جسمك كله يبين بالشاشة"],
          ["٣", "قلّد الشبح", "واسمع التصحيح، بدون ما تلمس الشاشة"],
        ].map(([num, title, sub]) => (
          <div key={num} className="glass-card rounded-[var(--radius)] p-3">
            <p className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-[var(--accent)] font-black text-[var(--on-accent)]">
              {num}
            </p>
            <p className="mt-2 text-sm">{title}</p>
            <p className="mt-1 font-normal leading-relaxed text-[var(--dim)]">{sub}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-6 font-bold">سرعة الشبح</h2>
      <div className="mt-2 flex gap-2" role="group" aria-label="سرعة الشبح">
        {[
          { label: "على مهلي", value: 1.35 },
          { label: "عادية", value: 1 },
          { label: "سريعة", value: 0.72 },
        ].map((opt) => (
          <button
            key={opt.label}
            type="button"
            aria-pressed={speed === opt.value}
            onClick={() => setSpeed(opt.value)}
            className={`flex-1 rounded-[var(--radius)] border px-3 py-3 font-black ${
              speed === opt.value
                ? "border-[var(--accent)] bg-[var(--surface2)] text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <input
          type="checkbox"
          checked={testMode}
          onChange={(e) => setTestMode(e.target.checked)}
          className="h-6 w-6 accent-[#22d3ee]"
          aria-label="اختبار بدون الشبح"
        />
        <span>
          <span className="block font-bold">اختبر حالك بدون الشبح</span>
          <span className="block text-sm text-[var(--dim)]">
            الشبح بيختفي تمامًا، والكاميرا والتصحيح بيضلوا شغالين. هاد امتحان الإتقان الحقيقي.
          </span>
        </span>
      </label>

      {cameraError && (
        <p role="alert" className="mt-5 rounded-2xl border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm font-bold leading-relaxed text-red-300">
          {cameraError}
        </p>
      )}
      <button
        type="button"
        disabled={cameraBusy}
        onClick={async () => {
          unlockVoice();
          setCameraError(null);
          setCameraBusy(true);
          try {
            // Ask inside the tap itself: iOS Safari can refuse getUserMedia
            // that is not tied to a user gesture. Permission is remembered
            // for this site, so the stage reopens the camera without asking.
            // Keep this exact stream for the stage: stopping and reopening
            // the camera immediately is what hung on iPhone.
            pendingCameraStream = await requestFrontCamera();
            onStart(testMode ? "test" : "camera", target, speed);
          } catch (err) {
            setCameraError(cameraErrorMessage(err));
          } finally {
            setCameraBusy(false);
          }
        }}
        className="mt-6 w-full btn-primary rounded-[var(--radius)] py-4 text-lg font-black text-[var(--on-accent)] disabled:opacity-60"
      >
        {cameraBusy ? "عم نفتح الكاميرا…" : testMode ? "ابدأ الاختبار بالكاميرا" : "ابدأ بالكاميرا"}
      </button>
      <button
        type="button"
        onClick={() => { unlockVoice(); onStart("demo", target, speed); }}
        className="mt-3 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3.5 font-bold"
      >
        جرّب بوضع تجريبي (جسم افتراضي، بدون كاميرا)
      </button>
      <p className="mt-3 text-center text-xs leading-relaxed text-[var(--dim)]">
        الكاميرا بتشتغل على جوالك نفسه وتتبع الجسم بصير محليًا؛ ما في فيديو بيطلع من الجهاز.
        الوضع التجريبي لتشوف كيف بيشتغل المدرب قبل ما تصوّر حالك.
      </p>
    </main>
  );
}

// -------------------------------------------------------------------- stage

interface Hud {
  reps: number;
  score: number;
  feedback: string;
  feedbackKind: "good" | "bad" | "info";
  ghostPct: number;
  bodySeen: boolean;
  expectedSide: "right" | "left" | null;
  framing: string | null;
  envHint: string | null;
  streak: number;
  detected: string;
  lightOk: boolean | null;
  steadyOk: boolean | null;
}

interface EngineState {
  cycle: number;
  tempoFactor: number;
  reps: number;
  qualitySum: number;
  qualityCount: number;
  phase: "up" | "down";
  minAngle: number;
  repErrors: Set<string>;
  errorCounts: Map<string, number>;
  goodTime: number;
  totalTime: number;
  lastStepIndex: number;
  stepGood: boolean;
  stepWrongFoot: boolean;
  beatsTotal: number;
  beatsGood: number;
  streak: number;
  bestStreak: number;
  stepQualitySum: number;
  stepBestLift: number;
  stepFirstLiftFrac: number;
  stepLiftSeen: boolean;
  lastImpactCycle: number;
  lastImpactSide: "right" | "left" | null;
  startedAt: number;
  elapsed: number;
  lastSpoken: Map<string, number>;
  tracker: MovementTracker | null;
  finished: boolean;
}

function freshEngine(tempoFactor = 1): EngineState {
  return {
    cycle: 0,
    tempoFactor,
    reps: 0,
    qualitySum: 0,
    qualityCount: 0,
    phase: "up",
    minAngle: 999,
    repErrors: new Set(),
    errorCounts: new Map(),
    goodTime: 0,
    totalTime: 0,
    lastStepIndex: -1,
    stepGood: false,
    stepWrongFoot: false,
    beatsTotal: 0,
    beatsGood: 0,
    streak: 0,
    bestStreak: 0,
    stepQualitySum: 0,
    stepBestLift: 0,
    stepFirstLiftFrac: -1,
    stepLiftSeen: false,
    lastImpactCycle: -9,
    lastImpactSide: null,
    startedAt: performance.now(),
    elapsed: 0,
    lastSpoken: new Map(),
    tracker: null,
    finished: false,
  };
}

function Stage({
  exercise,
  mode,
  target,
  speed,
  graphics,
  authToken,
  prevBest,
  onExit,
  onDemo,
  onFinish,
}: {
  exercise: Exercise;
  mode: Mode;
  target: number;
  speed: number;
  graphics: GraphicsLevel;
  authToken: string | null;
  prevBest: number | null;
  onExit: () => void;
  onDemo: () => void;
  onFinish: (r: SessionResult) => void;
}) {
  const [supportName, setSupportName] = useState("");
  const [supportTopic, setSupportTopic] = useState("مشكلة بالكاميرا أو الصوت");
  const [supportMessage, setSupportMessage] = useState("");
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (r: SessionResult) =>
      api.saveSession({
        exerciseId: r.exercise.id,
        exerciseName: r.exercise.name,
        mode: r.mode,
        reps: r.reps,
        score: r.score,
        errors: r.errors,
        durationSec: r.durationSec,
        token: authToken,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sessions"] }),
  });
  const saveRef = useRef(save);
  saveRef.current = save;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EngineState>(freshEngine(speed));
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const latestPtsRef = useRef<Pt[] | null>(null);
  const smoothPtsRef = useRef<Pt[] | null>(null);
  const lastDetectRef = useRef(0);
  const ghostAlphaRef = useRef(mode === "test" ? 0 : 0.9);
  const ghostFitRef = useRef<GhostFit>(fixedGhostFit(false));

  const [paused, setPaused] = useState(false);
  const isDabke = exercise.kind === "steps";
  const teachLines = TEACH_LINES[exercise.id] ?? (isDabke ? DABKE_TEACH : []);
  const [started, setStarted] = useState(false);
  const startedRef = useRef(false);
  const [teaching, setTeaching] = useState(mode === "demo");
  const teachingRef = useRef(mode === "demo");
  const taughtRef = useRef(false);
  const teachStepRef = useRef(-1);
  const teachTRef = useRef(0);
  const ghostCycleRef = useRef(0);
  const [teachStep, setTeachStep] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const frameTimerRef = useRef(0);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGrayRef = useRef<Float32Array | null>(null);
  const shakeStreakRef = useRef(0);
  const lastEnvCheckRef = useRef(0);
  const envStateRef = useRef<{ hint: string | null; lightOk: boolean | null; steadyOk: boolean | null; light: LightStats | null; lightState: "ok" | "dark" | "bright" | "unknown" }>({
    hint: null,
    lightOk: null,
    steadyOk: null,
    light: null,
    lightState: "unknown",
  });
  const personConfidenceRef = useRef(0);
  const darkStreakRef = useRef(0);
  const brightStreakRef = useRef(0);
  const personStabilityRef = useRef(new PersonStability());
  const personStableRef = useRef(false);
  const lastNotSeenWarnRef = useRef(0);
  const envSpokenRef = useRef<Map<string, number>>(new Map());
  const activityRef = useRef<ActivitySample[]>([]);
  const lastActivityCheckRef = useRef(0);
  const wrongSinceRef = useRef(0);
  const lastWrongWarnRef = useRef(0);
  const detectedRef = useRef<Activity>("other");
  const hasMovedRef = useRef(false);
  const lastWaitMsgRef = useRef(0);
  const [muted, setMuted] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [camState, setCamState] = useState<"demo" | "loading" | "ready" | "error">(
    mode === "demo" ? "demo" : "loading",
  );
  const [camError, setCamError] = useState("");
  const [camAttempt, setCamAttempt] = useState(0);
  const [cameraLive, setCameraLive] = useState(false);
  const [poseState, setPoseState] = useState<PoseLoaderState>(() => poseLoader.getState());
  useEffect(() => poseLoader.subscribe(setPoseState), []);
  const [camWaitSec, setCamWaitSec] = useState(0);
  useEffect(() => {
    if (camState !== "loading") { setCamWaitSec(0); return; }
    const t = window.setInterval(() => setCamWaitSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [camState, camAttempt]);
  const [demoErrors, setDemoErrors] = useState(true);
  const demoErrorsRef = useRef(true);
  const [demoWrong, setDemoWrong] = useState(false);
  const demoWrongRef = useRef(false);
  const [hud, setHud] = useState<Hud>({
    reps: 0,
    score: 100,
    feedback: mode === "demo" ? "وضع تجريبي: جسم افتراضي بيقلّد الشبح" : "جهّز حالك قدام الكاميرا…",
    feedbackKind: "info",
    ghostPct: mode === "test" ? 0 : 90,
    bodySeen: mode === "demo",
    expectedSide: null,
    framing: null,
    envHint: null,
    streak: 0,
    lightOk: null,
    steadyOk: null,
    detected: "other",
  });
  const hudRef = useRef(hud);
  hudRef.current = hud;

  const finish = useCallback(() => {
    const eng = engineRef.current;
    if (eng.finished) return;
    eng.finished = true;
    const score =
      exercise.kind === "hold"
        ? Math.round(eng.totalTime > 0 ? (eng.goodTime / eng.totalTime) * 100 : 0)
        : exercise.kind === "steps"
          ? Math.round(eng.beatsTotal > 0 ? eng.stepQualitySum / eng.beatsTotal : 0)
          : Math.round(eng.qualityCount > 0 ? eng.qualitySum / eng.qualityCount : 0);
    const reps =
      exercise.kind === "hold" ? Math.floor(eng.goodTime) : exercise.kind === "steps" ? eng.beatsGood : eng.reps;
    const errors = [...eng.errorCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([msg]) => msg);
    const result: SessionResult = {
      exercise,
      mode,
      reps,
      score: Math.max(0, Math.min(100, score)),
      errors,
      durationSec: Math.round(eng.elapsed),
      prevBest: mode === "demo" ? null : prevBest,
    };
    if (!mutedRef.current) {
      speakEvent(result.score >= 80 ? "finish-high" : "finish-low");
    }
    saveRef.current.mutate(result);
    onFinish(result);
  }, [exercise, mode, prevBest, onFinish]);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const restart = useCallback(() => {
    engineRef.current = freshEngine(speed);
    ghostAlphaRef.current = mode === "test" ? 0 : 0.9;
    setHud((h) => ({ ...h, reps: 0, score: 100, feedback: "من الأول! قلّد الشبح", feedbackKind: "info" }));
    if (!mutedRef.current) speakEvent("start");
  }, [mode, speed]);

  // ---- camera + model ------------------------------------------------------
  useEffect(() => {
    if (mode === "demo") return;
    let cancelled = false;
    setCamState("loading");
    setCameraLive(false);
    pausedRef.current = false;
    setPaused(false);
    // The model preloads from home/sports and keeps loading in parallel
    // with opening the camera; this promise reattaches to that work.
    const modelPromise = poseLoader.load();
    modelPromise.catch(() => undefined);
    (async () => {
      let stream: MediaStream;
      try {
        stream = pendingCameraStream ?? (await requestFrontCamera());
        pendingCameraStream = null;
      } catch (err) {
        if (cancelled) return;
        setCamState("error");
        setCamError(cameraErrorMessage(err));
        return;
      }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      track?.addEventListener("ended", () => {
        if (cancelled) return;
        setCameraLive(false);
        pausedRef.current = false;
        setPaused(false);
        setCamState("error");
        setCamError("الكاميرا وقفت فجأة. يمكن تطبيق ثاني أخدها أو النظام وقّفها. اضغط «جرّب الكاميرا مرة ثانية» أو كمّل بالوضع التجريبي.");
      });
      try {
        const caps = track?.getCapabilities?.() as { zoom?: { min: number; max: number } } | undefined;
        if (track && caps?.zoom) {
          await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] }).catch(() => undefined);
        }
        // Continuous auto-exposure/white-balance/focus where the browser
        // exposes them, so the preview matches the native camera's light.
        if (track) {
          await track.applyConstraints({
            advanced: [{
              exposureMode: "continuous",
              whiteBalanceMode: "continuous",
              focusMode: "continuous",
            } as MediaTrackConstraintSet],
          }).catch(() => undefined);
        }
        const video = videoRef.current;
        if (video) {
          video.muted = true;
          video.playsInline = true;
          video.autoplay = true;
          video.srcObject = stream;
          await new Promise<void>((resolve) => {
            if (video.readyState >= 1) { resolve(); return; }
            const timer = window.setTimeout(resolve, 5000);
            video.onloadedmetadata = () => { window.clearTimeout(timer); resolve(); };
          });
          await video.play().catch(async () => {
            await new Promise((r) => window.setTimeout(r, 350));
            await video.play().catch(() => undefined);
          });
        }
      } catch { /* preview is best-effort; tracking below decides readiness */ }
      if (cancelled) return;
      // Camera is live from here. Model loading is a separate stage so a
      // slow/failed model never reads as "the camera does not work".
      setCameraLive(true);
      try {
        const landmarker = await modelPromise;
        if (cancelled) return;
        landmarkerRef.current = landmarker;
        setCamState("ready");
        if (!mutedRef.current) speakEvent("intro");
      } catch (err) {
        if (cancelled) return;
        pausedRef.current = false;
        setPaused(false);
        setCamState("error");
        setCamError(err instanceof PoseTimeoutError
          ? "الكاميرا شغالة، ومدرب التتبع لسه عم يجهّز بالخلفية. اضغط «كمّل تجهيز المدرب» وبيكمل من محل ما وصل، بدون إعادة تنزيل."
          : "الكاميرا شغالة، بس تنزيل مدرب التتبع ما كمّل. تأكد من الإنترنت واضغط «كمّل تجهيز المدرب»، واللي نزّل بينحفظ وما بينعاد.");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      // The landmarker is the shared session singleton: never close it here,
      // or the next attempt/exercise would reuse a closed model.
      landmarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, camAttempt]);

  // ---- main loop -----------------------------------------------------------
  useEffect(() => {
    let last = performance.now();
    let hudTimer = 0;

    const sayFeedback = (msg: string, kind: Hud["feedbackKind"], speakIt: boolean) => {
      const eng = engineRef.current;
      if (hudRef.current.feedback !== msg) {
        setHud((h) => ({ ...h, feedback: msg, feedbackKind: kind }));
      }
      if (speakIt && !mutedRef.current) {
        // Husam: every event is a short colloquial paragraph (3-5
        // sentences), rotating variants, never a single repeated line.
        const category =
          /افتح ركبك/.test(msg) ? "correct:knees"
          : /ظهرك|صدرك لفوق/.test(msg) ? "correct:back"
          : /انزل أكثر/.test(msg) ? "correct:depth"
          : /خصرك|خصر/.test(msg) ? "correct:hips"
          : /رجل غلط|قطّع رجلك/.test(msg) ? "correct:dabke-leg"
          : /تأخرت|متأخرة/.test(msg) ? "correct:dabke-timing"
          : /ارفع ركبتك|ادقّ رجلك/.test(msg) ? "correct:dabke-lift"
          : /^سلسلة/.test(msg) ? "streak"
          : /^(ممتاز!|هيك الصح!|قوي!|كمّل هيك!|وحش!)/.test(msg) ? "praise"
          : null;
        if (!category) return;
        // Anti-chatter (Husam): praise only every 10 reps; form
        // corrections only after the same error repeats/persists
        // (noteError owns that counting), never on a single mistake.
        if (category === "praise") {
          const n = Number(msg.match(/(\d+)/)?.[1] ?? 0);
          if (n === 0 || n % 10 !== 0) return;
          speakEvent(category);
        } else if (category === "streak") {
          speakEvent(category);
        }
        void eng;
      }
    };

    const noteError = (msg: string) => {
      const eng = engineRef.current;
      const isNewThisRep = !eng.repErrors.has(msg);
      eng.repErrors.add(msg);
      if (isNewThisRep) {
        eng.errorCounts.set(msg, (eng.errorCounts.get(msg) ?? 0) + 1);
      }
      sayFeedback(msg, "bad", false);
      // Speak only when the same error repeats across reps/beats or
      // persists; a single small mistake gets the on-screen hint only.
      // Counted once per rep (isNewThisRep), not once per frame.
      if (isNewThisRep && !mutedRef.current) {
        const category =
          /افتح ركبك/.test(msg) ? "correct:knees"
          : /ظهرك|صدرك لفوق/.test(msg) ? "correct:back"
          : /انزل أكثر/.test(msg) ? "correct:depth"
          : /خصرك|خصر/.test(msg) ? "correct:hips"
          : /رجل غلط|قطّع رجلك/.test(msg) ? "correct:dabke-leg"
          : /تأخرت|متأخرة/.test(msg) ? "correct:dabke-timing"
          : /ارفع ركبتك|ادقّ رجلك/.test(msg) ? "correct:dabke-lift"
          : null;
        if (category && voiceGate.noteError(category, Date.now())) {
          speakEvent(category);
        }
      }
    };

    const frame = () => {
      const now = performance.now();
      const dt = Math.min(0.34, (now - last) / 1000);
      last = now;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const parent = canvas.parentElement;
      if (parent) {
        const w = parent.clientWidth;
        const h = parent.clientHeight;
        const dpr = Math.min(graphics === "smooth" ? 1 : graphics === "medium" ? 1.5 : 2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      const eng = engineRef.current;
      const running =
        startedRef.current && !pausedRef.current && !eng.finished && camState !== "error";
      if (teachingRef.current && !pausedRef.current && camState !== "error") {
        // Slow-motion teaching: narration first, then the ghost performs
        // exactly that phase (lift, then stomp, per leg for dabke).
        // Hold the phase until its full narration finishes: teach clips run
        // 10-14s, so a fixed 3.4s step was cutting sentences mid-word.
        if (!isVoiceBusy() || teachStepRef.current < 0) teachTRef.current += dt / 7.5;
        const step = Math.floor(teachTRef.current);
        const phaseFrac = teachTRef.current - step;
        const move = Math.max(0, Math.min(1, (phaseFrac - 0.55) / 0.45));
        if (isDabke && exercise.id === "dabke-basic") {
          // Map teach phases to ghost cycles so words and legs match:
          // 0 lift R, 1 stomp R, 2 lift L, 3 stomp L, 4 arms hold,
          // 5-7 alternating steps.
          const map: Array<[number, number]> = [
            [0, 0], [0, 1 / 6], [1 / 6, 2 / 6], [2 / 6, 4 / 6],
            [4 / 6, 5 / 6], [5 / 6, 1], [1, 2], [2, 3],
          ];
          const seg = map[Math.min(step, map.length - 1)] ?? [0, 0];
          ghostCycleRef.current = seg[0] + (seg[1] - seg[0]) * move;
        } else if (isDabke) {
          ghostCycleRef.current = (step + move) / 3;
        } else {
          ghostCycleRef.current = teachTRef.current / 2;
        }
        eng.cycle = ghostCycleRef.current;
        if (step !== teachStepRef.current && step < teachLines.length) {
          teachStepRef.current = step;
          setTeachStep(step);
          voiceContext = `teach:${exercise.id}:${step}`; if (!mutedRef.current) speak(teachLines[step] ?? "", false, "teach", voiceContext);
        }
        if (teachTRef.current >= teachLines.length && !isVoiceBusy()) {
          teachingRef.current = false;
          taughtRef.current = true;
          setTeaching(false);
          eng.cycle = 0;
          eng.lastStepIndex = -1;
          startedRef.current = true;
          setStarted(true);
          if (!mutedRef.current) speakEvent("start");
          setHud((h) => ({
            ...h,
            feedback: "دورك! ادقّ مع الشبح بسرعة طبيعية",
            feedbackKind: "good",
          }));
        }
      } else if (running) {
        eng.elapsed += dt;
        eng.cycle += dt / (exercise.cycleSec * eng.tempoFactor);
      }

      // user pose
      let pts: Pt[] | null = null;
      if (mode === "demo") {
        const demoId = demoWrongRef.current
          ? exercise.id === "pushup"
            ? "squat"
            : "pushup"
          : exercise.id;
        pts = demoPoseAt(demoId, eng.cycle, demoErrorsRef.current);
      } else if (landmarkerRef.current && videoRef.current && videoRef.current.readyState >= 2) {
        if (now - lastDetectRef.current > (graphics === "smooth" ? 55 : graphics === "medium" ? 33 : 16)) {
          lastDetectRef.current = now;
          try {
            const res = landmarkerRef.current.detectForVideo(videoRef.current, now);
            const first = res.landmarks[0];
            // Real-person gate: missing visibility is ZERO confidence, and
            // only a plausible, high-confidence body is ever stored. Empty
            // rooms, darkness, and landmark noise produce no pose at all.
            const raw = first
              ? first.map((p) => ({
                  x: 1 - p.x,
                  y: p.y,
                  visibility: p.visibility ?? 0,
                }))
              : null;
            const horizontal = exercise.id === "pushup" || exercise.id === "plank";
            const check = checkPerson(raw, horizontal);
            personConfidenceRef.current = check.ok ? check.confidence : 0;
            personStableRef.current = personStabilityRef.current.update(check, raw, now);
            if (raw && check.ok) {
              const prevSmooth = smoothPtsRef.current;
              smoothPtsRef.current = prevSmooth
                ? raw.map((p, i) => {
                    const q = prevSmooth[i] ?? p;
                    return {
                      // First-version fixed smoothing (0.55): stable
                      // green skeleton without laggy swimming.
                      x: q.x + (p.x - q.x) * 0.55,
                      y: q.y + (p.y - q.y) * 0.55,
                      visibility: p.visibility,
                    };
                  })
                : raw;
              latestPtsRef.current = smoothPtsRef.current;
            } else {
              latestPtsRef.current = null;
              smoothPtsRef.current = null;
              activityRef.current = [];
              hasMovedRef.current = false;
              detectedRef.current = "still";
              wrongSinceRef.current = 0;
            }
          } catch {
            // Never keep a stale pose: a detection error means not seen.
            latestPtsRef.current = null;
            smoothPtsRef.current = null;
            personStabilityRef.current.reset();
            personStableRef.current = false;
            personConfidenceRef.current = 0;
            activityRef.current = [];
            hasMovedRef.current = false;
          }
        }
        pts = latestPtsRef.current;
      }

      // ghost (fades as mastery rises; hidden in test mode)
      const liveScore =
        exercise.kind === "steps"
          ? eng.beatsTotal > 0
            ? eng.stepQualitySum / eng.beatsTotal
            : 50
          : exercise.kind === "hold"
            ? eng.totalTime > 2
              ? (eng.goodTime / eng.totalTime) * 100
              : 50
            : eng.qualityCount > 0
              ? eng.qualitySum / eng.qualityCount
              : 50;
      // Ghost presence: starts fully visible, fades clearly as correct
      // streak + live mastery rise, and returns when performance drops.
      const doneCount =
        exercise.kind === "steps" ? eng.beatsGood : exercise.kind === "hold" ? eng.goodTime : eng.reps;
      const mastery =
        doneCount <= 0
          ? 0
          : Math.min(100, liveScore * 0.78 + Math.min(26, eng.streak * 3.2) + Math.min(10, doneCount));
      const targetAlpha =
        mode === "test" ? 0 : Math.max(0.04, Math.min(0.95, 1.08 - mastery / 92));
      ghostAlphaRef.current += (targetAlpha - ghostAlphaRef.current) * Math.min(1, dt * 2.2);
      // Displayed video rect (object-contain): landmarks and ghost are drawn
      // inside it so nothing is cropped or zoomed.
      const video = videoRef.current;
      let rect = { x: 0, y: 0, w: W, h: H };
      if (mode !== "demo" && video && video.videoWidth > 0) {
        const scale = Math.min(W / video.videoWidth, H / video.videoHeight);
        rect = {
          x: (W - video.videoWidth * scale) / 2,
          y: (H - video.videoHeight * scale) / 2,
          w: video.videoWidth * scale,
          h: video.videoHeight * scale,
        };
      }
      const inRect = (list: Pt[]): Pt[] =>
        list.map((pt) => ({
          x: (rect.x + pt.x * rect.w) / W,
          y: (rect.y + pt.y * rect.h) / H,
          visibility: pt.visibility,
        }));

      // Framing coach + auto countdown for camera modes.
      // Fixed ghost (Husam): centered, slightly low, never chases the
      // body and never shakes with the camera.
      ghostFitRef.current = fixedGhostFit(exercise.id === "pushup" || exercise.id === "plank");
      let framing: string | null = null;
      if (mode !== "demo" && pts && personStableRef.current) {
        const guide = distanceGuidance(pts, exercise.id === "pushup" || exercise.id === "plank");
        if (guide === "cut") {
          framing = "راسك أو رجليك طالعين برا الشاشة — ابعد خطوة وحدة بس";
        } else if (guide === "close") {
          framing = "إنت قريب كتير — ابعد خطوة وحدة";
        } else if (guide === "far") {
          framing = "إنت بعيد كتير — قرّب شوي عشان أشوفك منيح";
        }
        if (framing && !mutedRef.current && !teachingRef.current) {
          const lastSaid = envSpokenRef.current.get(framing) ?? 0;
          if (now - lastSaid > 26000) {
            envSpokenRef.current.set(framing, now);
            const cat = framing.includes("بعيد") ? "framing:far" : framing.includes("قريب") ? "framing:close" : "framing:cut";
            speakEvent(cat);
          }
        }
        if (!startedRef.current && !pausedRef.current) {
          if (framing === null && !envStateRef.current.hint && assessLight(envStateRef.current.light, personConfidenceRef.current).ok) {
            frameTimerRef.current += dt;
            const remain = Math.ceil(3 - frameTimerRef.current);
            setCountdown(remain > 0 ? remain : null);
            if (frameTimerRef.current >= 3) {
              setCountdown(null);
              if (!taughtRef.current) {
                teachingRef.current = true;
                setTeaching(true);
                eng.cycle = 0;
                teachTRef.current = 0;
                teachStepRef.current = -1;
                if (!mutedRef.current) speak("أول شي شوف الشبح واتعلّم الحركة", true);
              } else {
                startedRef.current = true;
                setStarted(true);
                if (!mutedRef.current) speakEvent("start");
              }
            }
          } else {
            frameTimerRef.current = 0;
            setCountdown(null);
          }
        }
      }

      // Environment coach: lighting, camera shake, phone tilt.
      if (mode !== "demo" && video && video.readyState >= 2 && now - lastEnvCheckRef.current > 600) {
        lastEnvCheckRef.current = now;
        try {
          if (!sampleCanvasRef.current) sampleCanvasRef.current = document.createElement("canvas");
          const sc = sampleCanvasRef.current;
          sc.width = 48;
          sc.height = 36;
          const sctx = sc.getContext("2d", { willReadFrequently: true });
          if (sctx) {
            sctx.drawImage(video, 0, 0, 48, 36);
            const data = sctx.getImageData(0, 0, 48, 36).data;
            const gray = new Float32Array(48 * 36);
            // Light is judged on the center region (where the body is),
            // not the whole frame: dark walls/corners must not drag a
            // lit room into "dark".
            const centerVals: number[] = [];
            for (let i = 0; i < gray.length; i++) {
              const r = data[i * 4] ?? 0;
              const g = data[i * 4 + 1] ?? 0;
              const b = data[i * 4 + 2] ?? 0;
              gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
              const x = i % 48;
              const y = Math.floor(i / 48);
              if (x >= 10 && x < 38 && y >= 4 && y < 33) centerVals.push(gray[i] ?? 0);
            }
            const light = analyzeLight(centerVals);
            // Corner-strip frame difference = camera shake (background moves),
            // unlike the user's own movement in the center.
            let shake = false;
            const prev = prevGrayRef.current;
            if (prev) {
              // Signed mean first: auto-exposure shifts every pixel the same
              // way and must not read as shake. Only deviation from that
              // global shift counts, and only when sustained.
              let signedSum = 0;
              let count = 0;
              for (let y = 0; y < 36; y++) {
                for (let x = 0; x < 48; x++) {
                  if (x > 9 && x < 38 && y > 7 && y < 28) continue;
                  const idx = y * 48 + x;
                  signedSum += (gray[idx] ?? 0) - (prev[idx] ?? 0);
                  count++;
                }
              }
              const meanShift = count > 0 ? signedSum / count : 0;
              let devSum = 0;
              for (let y = 0; y < 36; y++) {
                for (let x = 0; x < 48; x++) {
                  if (x > 9 && x < 38 && y > 7 && y < 28) continue;
                  const idx = y * 48 + x;
                  devSum += Math.abs((gray[idx] ?? 0) - (prev[idx] ?? 0) - meanShift);
                }
              }
              const dev = count > 0 ? devSum / count : 0;
              shakeStreakRef.current = dev > 30 ? shakeStreakRef.current + 1 : 0;
              shake = shakeStreakRef.current >= 3;
            }
            prevGrayRef.current = gray;
            let tilt = false;
            if (pts && exercise.id !== "pushup" && exercise.id !== "plank") {
              const shL = pts[LM.shoulderL];
              const shR = pts[LM.shoulderR];
              if (shL && shR) {
                const ang =
                  (Math.atan2(Math.abs(shR.y - shL.y), Math.abs(shR.x - shL.x)) * 180) / Math.PI;
                tilt = ang > 16;
              }
            }
            // A clearly tracked body is the primary proof the light is
            // enough; dark/bright warnings need sustained samples so a
            // single auto-exposure dip never nags or blocks.
            const assessment = assessLight(light, personConfidenceRef.current);
            darkStreakRef.current = assessment.state === "dark" ? darkStreakRef.current + 1 : 0;
            brightStreakRef.current = assessment.state === "bright" ? brightStreakRef.current + 1 : 0;
            const dark = darkStreakRef.current >= 3;
            const bright = brightStreakRef.current >= 2 && personConfidenceRef.current < 0.68;
            const hint = shake
              ? "الكاميرا عم تهتز! ثبّت الجوال على كرسي أو طاولة وما تلمسه"
              : dark
                ? "الإضاءة مش منيحة! شغّل ضو الغرفة أو قرّب من شباك عشان أكمل معك"
                : bright
                  ? "الإضاءة قوية زيادة وعم تعمي الكاميرا! ابعد عن الضو المباشر"
                  : tilt
                    ? "الجوال مايل! عدّله وخليه مستقيم قدامك"
                    : null;
            envStateRef.current = {
              hint,
              lightOk: assessment.ok,
              steadyOk: !shake,
              light,
              lightState: assessment.state,
            };
            if (hint && !mutedRef.current) {
              const lastSaid = envSpokenRef.current.get(hint) ?? 0;
              if (now - lastSaid > 26000) {
                envSpokenRef.current.set(hint, now);
                const cat = hint.includes("تهتز") ? "env:shake" : hint.includes("مش منيحة") ? "env:dark" : hint.includes("قوية زيادة") ? "env:bright" : "env:tilt";
                speakEvent(cat);
              }
            }
          }
        } catch {
          /* environment check is best-effort */
        }
      }

      const ghost = applyGhostFit(ghostPoseAt(exercise.id, eng.cycle), ghostFitRef.current);
      if (ghostAlphaRef.current > 0.02) {
        drawSkeleton(ctx, inRect(ghost), W, H, {
          color: "#22d3ee",
          alpha: ghostAlphaRef.current,
          lineWidth: Math.max(4, (W / 85) * Math.max(0.55, ghostFitRef.current.scale)),
          glow: graphics !== "smooth",
          jointColor: "#a5f3fc",
        });
      }

      let expectedSide: Hud["expectedSide"] = null;
      if (exercise.kind === "steps" && (running || teachingRef.current)) {
        const stepFrac = (eng.cycle * 2) % 1;
        const expected: "right" | "left" = Math.floor(eng.cycle * 2) % 2 === 0 ? "right" : "left";
        // Beat pulse ring from the floor center
        const pulseR = (0.15 + stepFrac * 0.55) * Math.min(W, H);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(rect.x + ghostFitRef.current.anchorX * rect.w, rect.y + ghostFitRef.current.anchorY * rect.h, pulseR * Math.max(0.45, ghostFitRef.current.scale), pulseR * 0.22 * Math.max(0.45, ghostFitRef.current.scale), 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(34, 211, 238, ${0.35 * (1 - stepFrac)})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        // Footprints: expected side glows and grows toward the beat
        for (const side of ["left", "right"] as const) {
          const fx = rect.x + (ghostFitRef.current.anchorX + (side === "right" ? 0.14 : -0.14) * ghostFitRef.current.scale) * rect.w;
          const fy = rect.y + ghostFitRef.current.anchorY * rect.h;
          const active = side === expected;
          const scale = active ? 1 + 0.35 * Math.sin(stepFrac * Math.PI) : 0.85;
          ctx.beginPath();
          ctx.ellipse(fx, fy, W * 0.055 * scale, H * 0.028 * scale, side === "right" ? -0.25 : 0.25, 0, Math.PI * 2);
          ctx.fillStyle = active
            ? `rgba(52, 211, 153, ${0.35 + 0.4 * Math.sin(stepFrac * Math.PI)})`
            : "rgba(125, 147, 173, 0.18)";
          ctx.fill();
          ctx.strokeStyle = active ? "rgba(167, 243, 208, 0.9)" : "rgba(125, 147, 173, 0.4)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        // Impact ring where the last correct stomp landed
        const sinceImpact = eng.cycle - eng.lastImpactCycle;
        if (sinceImpact >= 0 && sinceImpact < 0.35 && eng.lastImpactSide) {
          const fx = rect.x + (ghostFitRef.current.anchorX + (eng.lastImpactSide === "right" ? 0.14 : -0.14) * ghostFitRef.current.scale) * rect.w;
          const r = (0.04 + sinceImpact * 0.5) * Math.min(W, H);
          ctx.beginPath();
          ctx.ellipse(fx, rect.y + ghostFitRef.current.anchorY * rect.h, r, r * 0.25, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(52, 211, 153, ${0.8 * (1 - sinceImpact / 0.35)})`;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.restore();
      }
      const personReady =
        mode === "demo" ||
        (personStableRef.current && assessLight(envStateRef.current.light, personConfidenceRef.current).ok);
      if (personReady && (voiceContext.startsWith("env:") || voiceContext.startsWith("framing:"))) voiceContext = `exercise:${exercise.id}`;
      if (mode !== "demo" && startedRef.current && running && !personReady) {
        // Nobody clearly there (empty / dark / unclear): counting,
        // correction, and praise all stop; say so by voice and banner.
        if (now - lastNotSeenWarnRef.current > 20000) {
          lastNotSeenWarnRef.current = now;
          sayFeedback("مش شايفك! قرّب من الكاميرا وشغّل ضو عشان أكمل معك", "info", false);
          if (!mutedRef.current) {
            const dark = envStateRef.current.lightState === "dark";
            speakEvent(dark ? "env:dark" : "framing:cut");
          }
        }
      }
      if (pts && running && personReady) {
        // --- motion gate: no counting, no correction without real movement ---
        activityRef.current.push(sampleActivity(pts, now));
        activityRef.current = activityRef.current.slice(-60);
        if (now - lastActivityCheckRef.current > 400) {
          lastActivityCheckRef.current = now;
          detectedRef.current = classifyActivity(activityRef.current);
          const sm = activityRef.current;
          const rng = (f: (x: ActivitySample) => number) =>
            sm.length ? Math.max(...sm.map(f)) - Math.min(...sm.map(f)) : 0;
          if (
            rng((x) => x.knee) > 11 ||
            rng((x) => x.elbow) > 11 ||
            rng((x) => x.hipY) > 0.015 ||
            rng((x) => x.ankleDiff) > 0.032
          ) {
            hasMovedRef.current = true;
          }
        }
        const detected = detectedRef.current;
        const expected = expectedActivity(exercise.id);
        const isWrong =
          detected !== expected && detected !== "other" && detected !== "still";
        if (isWrong) {
          if (wrongSinceRef.current === 0) wrongSinceRef.current = now;
        } else {
          wrongSinceRef.current = 0;
        }
        const wrongConfirmed =
          isWrong && wrongSinceRef.current > 0 && now - wrongSinceRef.current > 1200;
        // Positive confirmation only: counting/correction run solely when the
        // detected activity matches the required exercise. Still, unknown,
        // noise, or a different exercise all keep the gate closed.
        const confirmed = detected === expected;
        // Generous gate: a real learner moving imperfectly ("other") still
        // counts. Only a confirmed different exercise, or standing still,
        // closes the gate.
        const gateClosed = wrongConfirmed || detected === "still" || !hasMovedRef.current;

        if (gateClosed) {
          // Waiting / wrong-exercise state: freeze counting and corrections.
          if (!wrongConfirmed && eng.elapsed > 1.2 && now - lastWaitMsgRef.current > 20000) {
            lastWaitMsgRef.current = now;
            const msg = hasMovedRef.current
              ? `وقفت! أنا شايفك، كمّل ${exercise.name} مثل الشبح`
              : `أنا شايفك، ابدأ الحركة: ${exercise.name} مثل الشبح`;
            sayFeedback(msg, "info", false);
            if (!mutedRef.current) {
              speakEvent(hasMovedRef.current ? `stopped:${exercise.id}` : "waiting");
            }
          }
          if (wrongConfirmed && now - lastWrongWarnRef.current > 20000) {
            lastWrongWarnRef.current = now;
            const msg = `اللي بتعمله غلط، هاد ${ACTIVITY_NAMES[detected]}! اعمل التمرين المطلوب على الشاشة: ${exercise.name} مثل الشبح`;
            sayFeedback(msg, "bad", false);
            if (!mutedRef.current) speakEvent("safety", true);
            eng.errorCounts.set(
              `عمل تمرين غلط بدل ${exercise.name}`,
              (eng.errorCounts.get(`عمل تمرين غلط بدل ${exercise.name}`) ?? 0) + 1,
            );
          }
          drawSkeleton(ctx, inRect(pts), W, H, {
            color: wrongConfirmed ? "#f87171" : "#fbbf24",
            alpha: 0.95,
            lineWidth: Math.max(4, W / 110),
            jointColor: "#ffffff",
          });
        } else {
          if (voiceContext.startsWith("correct:") || voiceContext.startsWith("stopped:") || voiceContext === "waiting" || voiceContext === "safety") voiceContext = `exercise:${exercise.id}`;
          const form = evaluate(exercise, pts, eng, dt, {
            noteError,
            sayFeedback,
            target,
            onTargetReached: () => finishRef.current(),
          });
          expectedSide = form.expectedSide;
          drawSkeleton(ctx, inRect(pts), W, H, {
            color: form.ok ? "#34d399" : "#f87171",
            alpha: 0.95,
            lineWidth: Math.max(4, W / 110),
            jointColor: "#ffffff",
          });
        }
      } else if (pts) {
        drawSkeleton(ctx, inRect(pts), W, H, {
          color: "#34d399",
          alpha: 0.9,
          lineWidth: Math.max(4, W / 110),
          jointColor: "#ffffff",
        });
      }

      hudTimer += dt;
      if (hudTimer > 0.15) {
        hudTimer = 0;
        const reps =
          exercise.kind === "hold"
            ? Math.floor(eng.goodTime)
            : exercise.kind === "steps"
              ? eng.beatsGood
              : eng.reps;
        setHud((h) => ({
          ...h,
          reps,
          score: Math.round(Math.max(0, Math.min(100, liveScore))),
          ghostPct: Math.round(ghostAlphaRef.current * 100),
          bodySeen: mode === "demo" ? true : personStableRef.current && assessLight(envStateRef.current.light, personConfidenceRef.current).ok,
          expectedSide,
          framing,
          envHint: envStateRef.current.hint,
          streak: eng.streak,
          detected: `${detectedRef.current} · عينات ${activityRef.current.length} · دورة ${engineRef.current.cycle.toFixed(2)}`,
          lightOk: envStateRef.current.lightOk,
          steadyOk: envStateRef.current.steadyOk,
        }));
      }
    };
    // Interval-driven (not rAF) so the coach keeps time even when the
    // webview throttles animation frames.
    const timer = setInterval(frame, 33);
    frame();
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise, mode, target, camState]);

  // ---- mic commands ----------------------------------------------------------
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const toggleMic = useCallback(() => {
    if (micOn) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setMicOn(false);
      return;
    }
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setHud((h) => ({
        ...h,
        feedback: "المايك الصوتي مش مدعوم بهالمتصفح، استخدم الأزرار",
        feedbackKind: "info",
      }));
      return;
    }
    const rec = new Ctor();
    rec.lang = prefs.lang === "en" ? "en-US" : "ar-SA";
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      const lastResult = e.results[e.results.length - 1];
      const transcript = lastResult?.[0]?.transcript ?? "";
      const eng = engineRef.current;
      if (/خلصت|إنهاء|انهاء|خلاص|done|finish|stop session/i.test(transcript)) finishRef.current();
      else if (/أعد|عيد|من الأول|من الاول|restart|again/i.test(transcript)) restart();
      else if (/أبطأ|ابطأ|بطيء|على مهلك|slower/i.test(transcript)) {
        eng.tempoFactor = Math.min(2, eng.tempoFactor * 1.3);
        setHud((h) => ({ ...h, feedback: "أبطأ، على مهلك", feedbackKind: "info" }));
      } else if (/أسرع|اسرع|faster/i.test(transcript)) {
        eng.tempoFactor = Math.max(0.5, eng.tempoFactor / 1.3);
        setHud((h) => ({ ...h, feedback: "أسرع! يلا", feedbackKind: "info" }));
      } else if (/استراحة|وقف|pause|stop/i.test(transcript)) {
        pausedRef.current = true;
        setPaused(true);
      } else if (/كمل|كمّل|تابع|يلا|continue|resume|go/i.test(transcript)) {
        pausedRef.current = false;
        setPaused(false);
      }
    };
    rec.onend = () => {
      if (recognitionRef.current === rec) {
        try {
          rec.start();
        } catch {
          setMicOn(false);
          recognitionRef.current = null;
        }
      }
    };
    rec.onerror = () => undefined;
    try {
      rec.start();
      recognitionRef.current = rec;
      setMicOn(true);
      setHud((h) => ({
        ...h,
        feedback: "المايك مفتوح: قول أعد، أبطأ، أسرع، وقف، خلصت",
        feedbackKind: "info",
      }));
    } catch {
      setHud((h) => ({ ...h, feedback: "ما قدرنا نفتح المايك", feedbackKind: "info" }));
    }
  }, [micOn, restart]);

  useEffect(
    () => () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      window.speechSynthesis?.cancel();
    },
    [],
  );

  const togglePause = () => {
    // Pause only exists during a ready session; it must never overlay
    // loading/error cards or their buttons.
    if (mode !== "demo" && camState !== "ready") return;
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  };
  const retryCamera = () => {
    unlockVoice();
    pausedRef.current = false;
    setPaused(false);
    const stream = streamRef.current;
    const live = !!stream && stream.getVideoTracks().some((t) => t.readyState === "live");
    if (live && cameraLive) {
      // Camera already works: only the model needs another go. Reattach
      // to in-flight/cached model work without reopening the camera or
      // re-downloading finished assets.
      setCamState("loading");
      poseLoader.load()
        .then((landmarker) => {
          landmarkerRef.current = landmarker;
          setCamState("ready");
          if (!mutedRef.current) speakEvent("intro");
        })
        .catch((err) => {
          setCamState("error");
          setCamError(err instanceof PoseTimeoutError
            ? "الكاميرا شغالة، ومدرب التتبع لسه عم يجهّز بالخلفية. اضغط «كمّل تجهيز المدرب» وبيكمل من محل ما وصل، بدون إعادة تنزيل."
            : "الكاميرا شغالة، بس تنزيل مدرب التتبع ما كمّل. تأكد من الإنترنت واضغط «كمّل تجهيز المدرب»، واللي نزّل بينحفظ وما بينعاد.");
        });
      return;
    }
    pendingCameraStream?.getTracks().forEach((t) => t.stop());
    pendingCameraStream = null;
    setCamAttempt((n) => n + 1);
  };
  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    if (mutedRef.current) stopSpeaking();
  };
  const changeTempo = (factor: number) => {
    const eng = engineRef.current;
    eng.tempoFactor = Math.max(0.5, Math.min(2, eng.tempoFactor * factor));
  };

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8">
      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={onExit} className="text-sm font-bold text-[var(--accent)]">
          › خروج
        </button>
        <p className="font-black">
          {exercise.name}
          <span className="ms-2 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs font-bold text-[var(--dim)]">
            {mode === "demo" ? "وضع تجريبي" : mode === "test" ? "اختبار بدون شبح" : "كاميرا مباشرة"}
          </span>
        </p>
        <p className="text-sm font-bold text-[var(--dim)]">
          الهدف {target} {exercise.unit}
        </p>
      </div>

      <div className="stage-glow relative mt-3 aspect-[9/14] max-h-[72vh] w-full overflow-hidden rounded-[var(--radius)] border border-[var(--border)] sm:aspect-[4/3]">
        {mode !== "demo" && (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-label="صورة الكاميرا"
            className="absolute inset-0 h-full w-full -scale-x-100 object-contain opacity-100"
          />
        )}
        {mode === "demo" && (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 70% 45% at 50% 88%, rgba(34,211,238,0.22), transparent 70%), linear-gradient(#070d1a, #05070d)",
            }}
          />
        )}
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="الشبح وهيكل جسمك" />

        {/* HUD */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <div className="rounded-2xl bg-black/55 px-4 py-2 text-center backdrop-blur-sm">
            <p className="text-4xl font-black leading-none">{hud.reps}</p>
            <p className="mt-1 text-[11px] font-bold text-[var(--dim)]">
              من {target} {exercise.unit}
            </p>
          </div>
          <div className="rounded-2xl bg-black/55 px-4 py-2 text-center backdrop-blur-sm">
            <p
              className="text-4xl font-black leading-none"
              style={{ color: hud.score >= 80 ? "var(--good)" : hud.score >= 55 ? "var(--warn)" : "var(--bad)" }}
            >
              {hud.score}٪
            </p>
            <p className="mt-1 text-[11px] font-bold text-[var(--dim)]">إتقانك</p>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-x-3 top-[5.5rem] h-2 overflow-hidden rounded-full bg-black/50"
        >
          <div
            className="progress-shimmer h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.min(100, (hud.reps / Math.max(1, target)) * 100)}%` }}
          />
        </div>

        {teaching && (
          <div className="absolute inset-x-0 bottom-14 mx-auto w-fit max-w-[94%] rounded-2xl bg-black/75 px-5 py-4 text-center backdrop-blur-sm">
            <p className="text-xs font-black tracking-wide text-[var(--accent)]">
              الشبح بيشرحلك ببطء · خطوة {Math.min(teachStep + 1, teachLines.length)} من {teachLines.length}
            </p>
            <p key={teachStep} className="feedback-pop mt-1 text-lg font-black leading-snug">
              {teachLines[Math.min(teachStep, teachLines.length - 1)]}
            </p>
            <div className="mt-2 flex justify-center gap-1.5" aria-hidden="true">
              {teachLines.map((_, i) => (
                <span
                  key={i}
                  className="h-1.5 w-5 rounded-full"
                  style={{
                    background: i <= teachStep ? "var(--accent)" : "rgba(125,147,173,0.35)",
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                teachingRef.current = false;
                taughtRef.current = true;
                setTeaching(false);
                engineRef.current.cycle = 0;
                engineRef.current.lastStepIndex = -1;
                startedRef.current = true;
                setStarted(true);
                if (!mutedRef.current) speak("يلا، بسرعة طبيعية", true);
              }}
              className="btn-primary mt-3 rounded-full px-5 py-2.5 font-black text-[var(--on-accent)]"
            >
              فهمت، يلا نبدأ بسرعة طبيعية
            </button>
          </div>
        )}

        {mode !== "demo" && !started && !teaching && camState === "ready" && (
          <div className="absolute inset-x-0 bottom-14 mx-auto w-fit max-w-[92%] rounded-2xl bg-black/70 px-4 py-3 text-center backdrop-blur-sm">
            {countdown != null ? (
              <>
                <p key={countdown} className="count-pop text-5xl font-black text-[var(--accent)]">
                  {countdown}
                </p>
                <p className="mt-1 text-sm font-bold">مكانك ممتاز… استعد</p>
              </>
            ) : (
              <>
                <p className="font-bold">
                  {hud.envHint ?? hud.framing ?? "وقف قدام الكاميرا وخلي جسمك كله يبين"}
                </p>
                <ul className="mx-auto mt-2 w-fit space-y-1 text-start text-sm">
                  {[
                    [hud.lightOk, "الإضاءة منيحة", "الإضاءة مش منيحة — شغّل ضو أو قرّب من شباك"],
                    [hud.steadyOk, "الجوال ثابت", "الكاميرا عم تهتز — ثبّت الجوال وما تلمسه"],
                    [hud.bodySeen, "جسمك مبين", "مش شايف جسمك — وقف قدام الكاميرا"],
                    [hud.bodySeen && !hud.framing, "مكانك مزبوط", "عدّل مكانك لحد ما يبين جسمك كله"],
                  ].map(([ok, good, bad]) => (
                    <li
                      key={good as string}
                      className={
                        ok === null
                          ? "text-[var(--dim)]"
                          : ok
                            ? "text-[var(--good)]"
                            : "text-[var(--warn)]"
                      }
                    >
                      {ok === null ? "… عم بفحص" : ok ? `✓ ${good as string}` : `⚠ ${bad as string}`}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-[var(--dim)]">
                  بس تزبط كلها بيبدأ العد لحاله. الجوال مش لازم يكون بعيد كتير.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCountdown(null);
                    if (!taughtRef.current) {
                      teachingRef.current = true;
                      setTeaching(true);
                      engineRef.current.cycle = 0;
                      teachTRef.current = 0;
                      teachStepRef.current = -1;
                    } else {
                      startedRef.current = true;
                      setStarted(true);
                    }
                  }}
                  className="mt-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-[var(--on-accent)]"
                >
                  ابدأ هسا بدون انتظار
                </button>
              </>
            )}
          </div>
        )}
        {mode !== "demo" && started && (hud.envHint || hud.framing) && (
          <div
            className="absolute inset-x-0 bottom-14 mx-auto w-fit max-w-[92%] rounded-2xl px-4 py-2 text-center text-sm font-bold backdrop-blur-sm"
            style={{
              background: hud.envHint ? "rgba(120, 53, 15, 0.75)" : "rgba(0,0,0,0.65)",
              color: hud.envHint ? "#fde68a" : "var(--text)",
            }}
          >
            {hud.envHint ?? hud.framing}
          </div>
        )}

        {exercise.kind === "steps" && (started || teaching) && (
          <div className="absolute inset-x-0 top-[7.5rem] mx-auto w-fit rounded-full bg-black/70 px-5 py-2 text-base font-black text-[var(--accent)] backdrop-blur-sm" role="status">
            {(() => {
              const countsPer = exercise.id === "dabke-pro" ? 9 : 6;
              const count = ((Math.floor(engineRef.current.cycle * countsPer) % countsPer) + countsPer) % countsPer;
              const labels = ["١ · قطّع شمالك قدام يمينك", "٢ · خطوة يمينك لبرّا", "٣ · قطّع شمالك قدام يمينك", "٤ · خطوة يمينك لبرّا", "٥ · ارفع ركبتك الشمال", "٦ · ادقّ شمالك بالأرض", "٧ · ارفع يمينك وادقّها", "٨ · ارفع يمينك وادقّها", "٩ · دقّة يمين قوية"];
              return labels[count] ?? "";
            })()}
          </div>
        )}
        {mode !== "test" && (
          <div className="absolute bottom-3 start-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold backdrop-blur-sm">
            <span className="flex items-center gap-2">
              <span>
                حضور الشبح {hud.ghostPct}٪ ·{" "}
                {hud.ghostPct > 70
                  ? "ظاهر بقوة، قلّده"
                  : hud.ghostPct > 40
                    ? "عم يخفّ، إنت عم تتقن"
                    : hud.ghostPct > 15
                      ? "قرب يختفي، كمّل هيك"
                      : "اختفى تقريبًا، إنت لحالك هسا"}
              </span>
              <span className="h-2 w-24 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-cyan-300 transition-all duration-500"
                  style={{ width: `${hud.ghostPct}%` }}
                />
              </span>
            </span>
          </div>
        )}
        {exercise.kind === "steps" && hud.streak >= 4 && (
          <div className="absolute bottom-3 end-3 rounded-full bg-black/60 px-3 py-1.5 text-sm font-black text-[var(--warn)] backdrop-blur-sm">
            🔥 سلسلة {hud.streak}
          </div>
        )}
        {hud.expectedSide && !(exercise.kind === "steps" && hud.streak >= 4) && (
          <div
            aria-hidden="true"
            className="absolute bottom-3 end-3 rounded-full bg-black/55 px-3 py-1.5 text-sm font-black text-[var(--accent)] backdrop-blur-sm"
          >
            {hud.expectedSide === "right" ? "الخطوة هاي الجهة ◀" : "▶ الخطوة هاي الجهة"}
          </div>
        )}

        {camState === "loading" && (
          // Compact bottom card only, in loading AND error: a full-stage
          // black overlay darkened the live camera to a quarter of its
          // light and hid the real room behind the error message.
          <div className="absolute inset-x-3 bottom-3 max-h-[46%] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-4 text-center shadow-2xl backdrop-blur-sm">
            <p className="ghost-pulse text-lg font-black text-[var(--accent)]">
              {!cameraLive
                ? "عم نفتح الكاميرا الأمامية…"
                : poseState.phase === "compiling"
                  ? "عم نشغّل مدرب تتبع الجسم…"
                  : "عم ننزّل مدرب تتبع الجسم…"}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              إذا طلب الآيفون إذن الكاميرا، اختر «سماح». أول مرة بينزّل نموذج تتبع الجسم، بعدها بيصير أسرع.
            </p>
            {poseState.totalBytes > 0 && poseState.phase !== "ready" && (
              <p className="mt-2 text-sm font-black" dir="ltr">
                {poseState.percent}% · {(poseState.loadedBytes / 1048576).toFixed(1)} / {(poseState.totalBytes / 1048576).toFixed(1)} MB
              </p>
            )}
            {camWaitSec >= 4 && (
              <p className="mt-1 text-xs font-bold text-[var(--dim)]">
                <span>عم نجهّز من</span> {camWaitSec} <span>ثانية</span>
              </p>
            )}
            <div className="mx-auto mt-3 h-2.5 w-full max-w-72 overflow-hidden rounded-full bg-black/30" aria-hidden="true">
              <div
                className="progress-shimmer h-full rounded-full transition-[width] duration-300"
                style={{ width: `${Math.max(4, poseState.percent)}%` }}
              />
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={onDemo} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-black">
                كمّل بالوضع التجريبي بدون كاميرا
              </button>
            </div>
          </div>
        )}
        {camState === "error" && (
          <div className="absolute inset-x-3 bottom-3 max-h-[52%] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-4 text-center shadow-2xl backdrop-blur-sm">
            <p className="text-lg font-black text-[var(--bad)]">{cameraLive ? "مدرب التتبع ما كمّل" : "الكاميرا ما اشتغلت"}</p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{camError}</p>
            {poseState.totalBytes > 0 && poseState.percent > 0 && poseState.percent < 100 && (
              <p className="mt-2 text-sm font-black" dir="ltr">
                {poseState.percent}% · {(poseState.loadedBytes / 1048576).toFixed(1)} / {(poseState.totalBytes / 1048576).toFixed(1)} MB
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={retryCamera}
                className="rounded-[var(--radius)] bg-[var(--accent)] px-5 py-3 font-black text-[var(--on-accent)]"
              >
                {cameraLive ? "كمّل تجهيز المدرب" : "جرّب الكاميرا مرة ثانية"}
              </button>
              <button
                type="button"
                onClick={onDemo}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-5 py-3 font-black"
              >
                كمّل بالوضع التجريبي بدون كاميرا
              </button>
              <button type="button" onClick={onExit} className="px-5 py-2 font-bold text-[var(--dim)]">
                ارجع للرئيسية
              </button>
            </div>
          </div>
        )}
        {camState === "ready" && started && !hud.bodySeen && !paused && (
          <div className="absolute inset-x-0 bottom-14 mx-auto w-fit rounded-full bg-black/65 px-4 py-2 text-sm font-bold backdrop-blur-sm">
            مش شايفك! قرّب من الكاميرا وشغّل ضو عشان أكمل معك
          </div>
        )}
        {paused && (mode === "demo" || camState === "ready") && (
          // Small pill only: the old full-stage "استراحة" overlay sat on
          // top of error/loading buttons and darkened the whole video.
          <div className="pointer-events-none absolute inset-x-0 top-[7rem] mx-auto w-fit rounded-full bg-black/65 px-5 py-2 text-base font-black backdrop-blur-sm" role="status">
            استراحة
          </div>
        )}
      </div>

      <p
        role="status"
        key={hud.feedback}
        className="feedback-pop feedback-banner mt-3 rounded-[var(--radius)] px-4 py-4 text-center text-lg font-black"
        style={{
          borderColor:
            hud.feedbackKind === "bad" ? "var(--bad)" : hud.feedbackKind === "good" ? "var(--good)" : "var(--border)",
          color:
            hud.feedbackKind === "bad" ? "var(--bad)" : hud.feedbackKind === "good" ? "var(--good)" : "var(--text)",
          background: "var(--surface)",
        }}
      >
        {hud.feedback}
      </p>

      {mode === "demo" && (
        <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <input
            type="checkbox"
            checked={demoErrors}
            onChange={(e) => {
              setDemoErrors(e.target.checked);
              demoErrorsRef.current = e.target.checked;
            }}
            className="h-6 w-6 accent-[#22d3ee]"
            aria-label="أخطاء تجريبية بالجسم الافتراضي"
          />
          <span className="text-sm">
            <span className="font-bold">الجسم الافتراضي يغلط أحيانًا</span>
            <span className="block text-[var(--dim)]">عشان تشوف المدرب وهو بيصحح. طفّيها وشوف الإتقان الكامل والشبح وهو بيختفي.</span>
          </span>
        </label>
      )}

      {mode === "demo" && (
        <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <input
            type="checkbox"
            checked={demoWrong}
            onChange={(e) => {
              setDemoWrong(e.target.checked);
              demoWrongRef.current = e.target.checked;
            }}
            className="h-6 w-6 accent-[#f87171]"
            aria-label="الجسم الافتراضي يعمل تمرين غلط"
          />
          <span className="text-sm">
            <span className="font-bold">الجسم الافتراضي يعمل تمرين غلط</span>
            <span className="block text-[var(--dim)]">عشان تشوف المدرب وهو بيكتشف الغلط وبيقلك اعمل التمرين المطلوب.</span>
          </span>
        </label>
      )}

      <div className="mt-4 grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={togglePause}
          disabled={mode !== "demo" && camState !== "ready"}
          aria-label={paused ? "كمّل التدريب" : "استراحة"}
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3 font-bold disabled:opacity-40"
        >
          {paused ? "▶ كمّل" : "⏸ وقف"}
        </button>
        <button
          type="button"
          onClick={() => changeTempo(1.3)}
          aria-label="أبطأ"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3 font-bold"
        >
          أبطأ
        </button>
        <button
          type="button"
          onClick={() => changeTempo(1 / 1.3)}
          aria-label="أسرع"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3 font-bold"
        >
          أسرع
        </button>
        <button
          type="button"
          onClick={restart}
          aria-label="أعد من الأول"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3 font-bold"
        >
          أعد
        </button>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "شغّل صوت المدرب" : "سكّت صوت المدرب"}
          aria-pressed={muted}
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3 font-bold"
        >
          {muted ? "🔇 صامت" : "🔊 الصوت"}
        </button>
        <button
          type="button"
          onClick={toggleMic}
          aria-label={micOn ? "سكّر المايك" : "افتح المايك للأوامر الصوتية"}
          aria-pressed={micOn}
          className={`rounded-[var(--radius)] border py-3 font-bold ${
            micOn
              ? "border-[var(--accent)] bg-[var(--surface2)] text-[var(--accent)]"
              : "border-[var(--border)] bg-[var(--surface)]"
          }`}
        >
          {micOn ? "🎙 المايك مفتوح" : "🎙 المايك"}
        </button>
        <button
          type="button"
          onClick={() => finishRef.current()}
          aria-label="إنهاء الجلسة وعرض النتيجة"
          className="btn-primary col-span-2 rounded-[var(--radius)] py-3 font-black text-[var(--on-accent)]"
        >
          خلصت · شوف نتيجتي
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-[var(--dim)]">
        بالمايك قول: «أعد» · «أبطأ» · «أسرع» · «وقف» · «كمّل» · «خلصت»
      </p>
    </main>
  );
}

// ------------------------------------------------------- activity classifier
// The coach recognizes what the learner is actually doing and calls out
// when it is not the exercise on screen.

type Activity = "squat" | "pushup" | "plank" | "lunge" | "dabke" | "still" | "other";

const ACTIVITY_NAMES: Record<Activity, string> = {
  squat: "سكوات",
  pushup: "ضغط",
  plank: "بلانك",
  lunge: "لانج",
  dabke: "دبكة",
  still: "واقف بدون حركة",
  other: "حركة ثانية",
};

interface ActivitySample {
  t: number;
  knee: number;
  kneeAsym: number;
  elbow: number;
  hipY: number;
  ankleDiff: number;
  horizontal: boolean;
}

function sampleActivity(pts: Pt[], t: number): ActivitySample {
  const p = (i: number): Pt => pts[i] ?? { x: 0.5, y: 0.5 };
  const kneeL = angleDeg(p(LM.hipL), p(LM.kneeL), p(LM.ankleL));
  const kneeR = angleDeg(p(LM.hipR), p(LM.kneeR), p(LM.ankleR));
  const elbow =
    (angleDeg(p(LM.shoulderL), p(LM.elbowL), p(LM.wristL)) +
      angleDeg(p(LM.shoulderR), p(LM.elbowR), p(LM.wristR))) / 2;
  const shMid = mid(p(LM.shoulderL), p(LM.shoulderR));
  const hipMid = mid(p(LM.hipL), p(LM.hipR));
  return {
    t,
    knee: (kneeL + kneeR) / 2,
    kneeAsym: Math.abs(kneeL - kneeR),
    elbow,
    hipY: hipMid.y,
    ankleDiff: p(LM.ankleL).y - p(LM.ankleR).y,
    horizontal: Math.abs(shMid.x - hipMid.x) > Math.abs(shMid.y - hipMid.y) * 1.15,
  };
}

function classifyActivity(samples: ActivitySample[]): Activity {
  if (samples.length < 4) return "other";
  const range = (f: (s: ActivitySample) => number) => {
    const vals = samples.map(f);
    return Math.max(...vals) - Math.min(...vals);
  };
  const kneeRange = range((s) => s.knee);
  const elbowRange = range((s) => s.elbow);
  const hipRange = range((s) => s.hipY);
  const ankleRange = range((s) => s.ankleDiff);
  const asymAvg = samples.reduce((a, s) => a + s.kneeAsym, 0) / samples.length;
  const horizontalShare = samples.filter((s) => s.horizontal).length / samples.length;
  let signChanges = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]?.ankleDiff ?? 0;
    const b = samples[i]?.ankleDiff ?? 0;
    if (Math.abs(a) > 0.025 && Math.abs(b) > 0.025 && Math.sign(a) !== Math.sign(b)) {
      signChanges++;
    }
  }
  if (horizontalShare > 0.45) {
    return elbowRange > 18 ? "pushup" : "plank";
  }
  if (signChanges >= 1 && ankleRange > 0.03 && kneeRange < 95) return "dabke";
  if (kneeRange > 13 && hipRange > 0.01) {
    return asymAvg > 26 ? "lunge" : "squat";
  }
  if (kneeRange < 9 && elbowRange < 9 && hipRange < 0.012 && ankleRange < 0.03) {
    return "still";
  }
  return "other";
}

function expectedActivity(exerciseId: string): Activity {
  if (exerciseId.startsWith("dabke")) return "dabke";
  if (exerciseId === "pushup") return "pushup";
  if (exerciseId === "plank") return "plank";
  if (exerciseId === "lunge") return "lunge";
  return "squat";
}

// ------------------------------------------------------------- form engine

interface EvalHooks {
  noteError: (msg: string) => void;
  sayFeedback: (msg: string, kind: Hud["feedbackKind"], speakIt: boolean) => void;
  target: number;
  onTargetReached: () => void;
}

function evaluate(
  exercise: Exercise,
  pts: Pt[],
  eng: EngineState,
  dt: number,
  hooks: EvalHooks,
): { ok: boolean; expectedSide: Hud["expectedSide"] } {
  const p = (i: number): Pt => pts[i] ?? { x: 0.5, y: 0.5 };
  const shoulderMid = mid(p(LM.shoulderL), p(LM.shoulderR));
  const hipMid = mid(p(LM.hipL), p(LM.hipR));
  const ankleMid = mid(p(LM.ankleL), p(LM.ankleR));

  // torso lean from vertical, degrees
  const lean =
    (Math.atan2(Math.abs(shoulderMid.x - hipMid.x), Math.max(0.01, hipMid.y - shoulderMid.y)) * 180) /
    Math.PI;
  // hip sag relative to shoulder-ankle line (side-view exercises)
  const lineYatHip =
    shoulderMid.y +
    ((ankleMid.y - shoulderMid.y) * (hipMid.x - shoulderMid.x)) /
      (Math.abs(ankleMid.x - shoulderMid.x) < 0.01 ? 0.01 : ankleMid.x - shoulderMid.x);
  const sag = hipMid.y - lineYatHip;

  let ok = true;
  let expectedSide: Hud["expectedSide"] = null;

  const countRep = (quality: number) => {
    eng.reps += 1;
    eng.qualitySum += Math.max(0, Math.min(100, quality));
    eng.qualityCount += 1;
    if (eng.repErrors.size === 0) {
      const enc = ENC[eng.reps % ENC.length] ?? "ممتاز!";
      hooks.sayFeedback(`${enc} ${eng.reps}`, "good", true);
    } else {
      hooks.sayFeedback(`انحسبت ${eng.reps}، بس صلّح وضعيتك قبل اللي بعدها`, "bad", false);
    }
    eng.repErrors.clear();
    eng.minAngle = 999;
    if (eng.reps >= hooks.target) hooks.onTargetReached();
  };

  if (exercise.id === "squat" || exercise.id === "lunge") {
    if (!eng.tracker) eng.tracker = new MovementTracker(exercise.id);
    const gate = eng.tracker.update(pts, dt);
    if (!gate.valid) {
      // Not the real standing movement: cancel any partial rep.
      eng.phase = "up"; eng.minAngle = 999;
      return { ok: false, expectedSide };
    }
    const kneeL = angleDeg(p(LM.hipL), p(LM.kneeL), p(LM.ankleL));
    const kneeR = angleDeg(p(LM.hipR), p(LM.kneeR), p(LM.ankleR));
    const angle = exercise.id === "squat" ? (kneeL + kneeR) / 2 : Math.min(kneeL, kneeR);
    eng.minAngle = Math.min(eng.minAngle, angle);
    if (angle < 138) {
      if (exercise.id === "squat") {
        // Knees caving = knees inside the ankles toward the center line.
        const cave =
          p(LM.kneeL).x - p(LM.ankleL).x + (p(LM.ankleR).x - p(LM.kneeR).x);
        if (angle < 140 && cave > 0.02) {
          ok = false;
          hooks.noteError("افتح ركبك لبرّا، لا تدخّلهم لجوا");
        }
        if (lean > 42) {
          ok = false;
          hooks.noteError("عدّل ظهرك، صدرك لفوق");
        }
      } else if (lean > 35) {
        ok = false;
        hooks.noteError("ظهرك مستقيم، لا تميل لقدام");
      }
    }
    if (eng.phase === "up" && angle < 140) eng.phase = "down";
    if (eng.phase === "down" && angle > 158 && gate.counted) {
      eng.phase = "up";
      let quality = eng.minAngle <= 95 ? 100 : eng.minAngle <= 115 ? 88 : eng.minAngle <= 132 ? 74 : 60;
      if (eng.minAngle > 128) hooks.noteError("انزل أكثر، النزول ناقص");
      quality -= eng.repErrors.size * 14;
      countRep(quality);
    }
  } else if (exercise.id === "pushup") {
    if (!eng.tracker) eng.tracker = new MovementTracker(exercise.id);
    const gate = eng.tracker.update(pts, dt);
    if (!gate.valid) {
      // Standing / random arm movement / camera shake: never a rep.
      eng.phase = "up"; eng.minAngle = 999;
      hooks.sayFeedback("اعمل ضغط حقيقي: جسمك أفقي مثل الشبح، انزل بصدرك واطلع", "bad", false);
      return { ok: false, expectedSide };
    }
    const elbowL = angleDeg(p(LM.shoulderL), p(LM.elbowL), p(LM.wristL));
    const elbowR = angleDeg(p(LM.shoulderR), p(LM.elbowR), p(LM.wristR));
    const angle = (elbowL + elbowR) / 2;
    eng.minAngle = Math.min(eng.minAngle, angle);
    if (sag > 0.07) {
      ok = false;
      hooks.noteError("ارفع خصرك، جسمك خط واحد");
    } else if (sag < -0.09) {
      ok = false;
      hooks.noteError("نزّل خصرك شوي، لا ترفعه زيادة");
    }
    if (eng.phase === "up" && angle < 128) eng.phase = "down";
    if (eng.phase === "down" && angle > 152 && gate.counted) {
      eng.phase = "up";
      let quality = eng.minAngle <= 90 ? 100 : eng.minAngle <= 110 ? 88 : eng.minAngle <= 125 ? 72 : 60;
      if (eng.minAngle > 122) hooks.noteError("انزل أكثر بصدرك، النزول ناقص");
      quality -= eng.repErrors.size * 14;
      countRep(quality);
    }
  } else if (exercise.id === "plank") {
    eng.totalTime += dt;
    if (!isPlankPose(movementMetrics(pts))) {
      hooks.sayFeedback("اعمل بلانك حقيقي: جسمك أفقي على كوعك مثل الشبح", "bad", false);
      return { ok: false, expectedSide };
    }
    if (sag > 0.065) {
      ok = false;
      hooks.noteError("خصرك نازل! ارفعه وخلي جسمك خط واحد");
    } else if (sag < -0.085) {
      ok = false;
      hooks.noteError("خصرك مرفوع زيادة، نزّله شوي");
    } else {
      eng.goodTime += dt;
      if (Math.floor(eng.goodTime) % 10 === 0 && eng.goodTime > 1) {
        hooks.sayFeedback(`ثابت! ${Math.floor(eng.goodTime)} ثانية`, "good", false);
      }
    }
    if (eng.goodTime >= hooks.target) hooks.onTargetReached();
  } else if (exercise.kind === "steps") {
    if (!isStandingPose(movementMetrics(pts))) {
      return { ok: false, expectedSide };
    }
    // Real dabke 6-count: 1 cross left in front · 2 step right to the side ·
    // 3 cross left in front again · 4 step right · 5 lift/kick left · 6 stomp.
    // Ghazal (stage 3) = 6 basic counts + 3 strong right stomps = 9.
    const countsPer = exercise.id === "dabke-pro" ? 9 : 6;
    const countIndex = Math.floor(eng.cycle * countsPer);
    const count = ((countIndex % countsPer) + countsPer) % countsPer;
    const stepFrac = eng.cycle * countsPer - countIndex;
    expectedSide = count === 1 || count === 3 || count >= 6 ? "right" : "left";
    const ankleL = p(LM.ankleL);
    const ankleR = p(LM.ankleR);
    const bodyH = Math.max(0.25, ankleMid.y - shoulderMid.y);
    const liftThreshold = Math.max(
      0.014,
      bodyH * (exercise.id === "dabke-basic" ? 0.032 : 0.05),
    );
    const kneeDiff = p(LM.kneeL).y - p(LM.kneeR).y;
    const liftDiff =
      Math.abs(ankleL.y - ankleR.y) >= Math.abs(kneeDiff) * 0.8
        ? ankleL.y - ankleR.y
        : kneeDiff * 1.25;
    const leftLifted = liftDiff < -liftThreshold;
    const rightLifted = liftDiff > liftThreshold;
    const crossed = ankleL.x > ankleR.x - 0.09;
    const stanceWide = Math.abs(ankleR.x - ankleL.x) > 0.085;
    if (count >= 6 && rightLifted) eng.stepLiftSeen = true;
    const countDone =
      count === 0 || count === 2
        ? crossed
        : count === 1 || count === 3
          ? stanceWide
          : count === 4
            ? leftLifted
            : count === 5
              ? !leftLifted && ankleL.y > ankleR.y - liftThreshold // left stomp landed
              : eng.stepLiftSeen && !rightLifted && ankleR.y > ankleL.y - liftThreshold; // right stomp landed
    const wrongFoot =
      (count === 4 && rightLifted) || ((count === 0 || count === 2) && rightLifted) ||
      (count >= 6 && leftLifted && !rightLifted);

    if (countIndex !== eng.lastStepIndex) {
      if (eng.lastStepIndex >= 0) {
        eng.beatsTotal += 1;
        let quality = 0;
        if (eng.stepGood) {
          const heightScore = Math.min(1, eng.stepBestLift / (liftThreshold * 2.2)) * 25;
          const timingScore =
            eng.stepFirstLiftFrac >= 0
              ? Math.max(0, 25 - Math.abs(eng.stepFirstLiftFrac - 0.45) * 45)
              : 12;
          quality = 62 + heightScore * 0.7 + timingScore * 0.6;
          eng.beatsGood += 1;
          eng.streak += 1;
          eng.bestStreak = Math.max(eng.bestStreak, eng.streak);
          eng.lastImpactCycle = eng.cycle;
          eng.lastImpactSide = "left";
          if (eng.streak > 0 && eng.streak % 12 === 0) {
            eng.tempoFactor = Math.max(0.55, eng.tempoFactor * 0.92);
            hooks.sayFeedback(`سلسلة ${eng.streak}! الإيقاع صار أسرع، ورجينا قوتك`, "good", true);
          } else if (eng.beatsGood % 12 === 0) {
            hooks.sayFeedback(
              `${ENC[eng.beatsGood % ENC.length]} ${eng.beatsGood} خطوة صح`,
              "good",
              true,
            );
          }
        } else {
          eng.streak = 0;
          const prevCount = ((eng.lastStepIndex % countsPer) + countsPer) % countsPer;
          if (eng.stepWrongFoot) {
            hooks.noteError("رجل غلط! الرجل الثانية، ركّز مع الشبح");
          } else if (prevCount === 0 || prevCount === 2) {
            hooks.noteError("قطّع رجلك الشمال قدام اليمين، مثل الشبح");
          } else if (prevCount === 4) {
            hooks.noteError(
              exercise.id !== "dabke-basic"
                ? "ارفع ركبتك أعلى وادقّ أقوى!"
                : "ارفع ركبتك أعلى شوي",
            );
          } else if (prevCount === 5) {
            hooks.noteError("ادقّ رجلك بالأرض بقوة، هاي الدقّة");
          } else if (prevCount >= 6) {
            hooks.noteError("دقّات الغزل باليمين: ارفع يمينك وادقّها بقوة ثلاث مرات");
          } else {
            hooks.noteError("تأخرت! ارفع رجلك مع النبضة وادقّ بالأرض");
          }
        }
        eng.stepQualitySum += quality;
        if (eng.beatsGood >= hooks.target) hooks.onTargetReached();
      }
      eng.lastStepIndex = countIndex;
      eng.stepGood = false;
      eng.stepWrongFoot = false;
      eng.stepBestLift = 0;
      eng.stepFirstLiftFrac = -1;
      eng.stepLiftSeen = false;
    }
    const partialMove = Math.abs(liftDiff) > liftThreshold * 0.45 || crossed || stanceWide;
    if (countDone || (exercise.id === "dabke-basic" && partialMove && !wrongFoot)) {
      if (!eng.stepGood) eng.stepFirstLiftFrac = stepFrac;
      eng.stepGood = true;
      eng.stepBestLift = Math.max(eng.stepBestLift, Math.abs(liftDiff));
    } else if (wrongFoot) {
      eng.stepWrongFoot = true;
      ok = false;
    }
  }
  return { ok, expectedSide };
}

// ------------------------------------------------------------------- result

function Result({
  result,
  onHome,
  onAgain,
}: {
  result: SessionResult;
  onHome: () => void;
  onAgain: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const verdict =
    result.score >= 90
      ? "إتقان وحش. الشبح ما عاد إله لزوم تقريبًا"
      : result.score >= 75
        ? "قريب جدًا من الإتقان. كم جلسة وبيختفي الشبح"
        : result.score >= 55
          ? "عم تتحسن. ركّز على أغلاطك تحت وكمّل"
          : "البداية دايمًا صعبة. أبطأ الإيقاع وقلّد الشبح خطوة خطوة";
  const shareText = `مع نيفاليا NIVALIA حمّلت مهارة بجسمي: ${result.exercise.name} — ${result.reps} ${result.exercise.unit} بإتقان ${result.score}٪${result.mode === "test" ? " وبدون الشبح" : ""}. الشبح بيعلّمك وبعدين بيختفي.`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="page-enter mx-auto w-full max-w-3xl px-4 pb-32">
      <div className="pt-10 text-center">
        <GhostFigure exerciseId={result.exercise.id} size={120} />
        <p className="mt-2 text-sm font-bold text-[var(--dim)]">
          {result.exercise.name}
          {result.mode === "demo" ? " · جلسة تجريبية" : result.mode === "test" ? " · اختبار بدون شبح" : ""}
        </p>
        <div className="relative mx-auto mt-2 h-44 w-44">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="44" fill="none" stroke="var(--border)" strokeWidth="7" />
            <circle
              cx="50" cy="50" r="44" fill="none"
              stroke={result.score >= 80 ? "var(--good)" : result.score >= 55 ? "var(--warn)" : "var(--bad)"}
              strokeWidth="7" strokeLinecap="round"
              strokeDasharray={`${(result.score / 100) * 276.5} 276.5`}
            />
          </svg>
          <p
            className="absolute inset-0 grid place-items-center text-5xl font-black"
            style={{ color: result.score >= 80 ? "var(--good)" : result.score >= 55 ? "var(--warn)" : "var(--bad)" }}
          >
            {result.score}٪
          </p>
        </div>
        <p className="mt-2 text-lg font-bold">{verdict}</p>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-3xl font-black">{result.reps}</p>
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">{result.exercise.unit}</p>
        </div>
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-3xl font-black">{result.durationSec}</p>
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">ثانية جلسة</p>
        </div>
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-3xl font-black">
            {result.prevBest != null ? `${result.prevBest}٪` : "—"}
          </p>
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">أفضل إتقان قبل</p>
        </div>
      </div>

      {result.prevBest != null && (
        <p className="mt-4 text-center font-bold">
          {result.score > result.prevBest ? (
            <span className="text-[var(--good)]">
              قبل {result.prevBest}٪ ← هسا {result.score}٪. تقدّمت {result.score - result.prevBest} نقطة
            </span>
          ) : result.score === result.prevBest ? (
            <span className="text-[var(--dim)]">نفس أفضل نتيجة إلك. الجلسة الجاي بتكسرها</span>
          ) : (
            <span className="text-[var(--dim)]">
              أفضل نتيجة إلك لسا {result.prevBest}٪. هاي الجلسة {result.score}٪، عادي، كمّل
            </span>
          )}
        </p>
      )}

      <div className="glass-card mt-6 rounded-[var(--radius)] p-4">
        <h2 className="font-bold">أكثر أغلاطك بهالجلسة</h2>
        {result.errors.length === 0 ? (
          <p className="mt-2 text-[var(--good)]">ما في أغلاط مسجلة. أداء نظيف.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {result.errors.map((e) => (
              <li key={e} className="flex gap-2 text-[var(--dim)]">
                <span aria-hidden="true" className="text-[var(--bad)]">●</span>
                {e}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-[var(--dim)]">نتيجتك انحفظت بسجلّك على الصفحة الرئيسية.</p>
      </div>

      <button
        type="button"
        onClick={copy}
        className="mt-6 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3.5 font-bold"
      >
        {copied ? "اننسخت نتيجتك ✓ الصقها وين ما بدك" : "انسخ نتيجتي وشاركها"}
      </button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onAgain}
          className="btn-primary rounded-[var(--radius)] py-3.5 font-black text-[var(--on-accent)]"
        >
          جلسة ثانية
        </button>
        <button
          type="button"
          onClick={onHome}
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-3.5 font-bold"
        >
          الرئيسية
        </button>
      </div>
    </main>
  );
}
