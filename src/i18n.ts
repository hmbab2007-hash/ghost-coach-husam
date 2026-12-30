// NIVALIA preferences: language (ar/en), theme (dark/light), voice (man/girl). Internal strings stay Arabic (they are voice-clip keys);
// when English is chosen, displayed text is translated through EN below
// (exact strings + dynamic patterns) and voice clips switch to the
// English recordings in the chosen voice.

export type Lang = "ar" | "en";
export type Theme = "dark" | "light";
export type VoiceKind = "man" | "girl";

export const prefs: { lang: Lang; theme: Theme; voice: VoiceKind } = {
  lang: "ar",
  theme: "dark",
  voice: "girl",
};

export function loadLocalPrefs() {
  try {
    const l = localStorage.getItem("nivalia-lang");
    const t = localStorage.getItem("nivalia-theme");
    const v = localStorage.getItem("nivalia-voice");
    if (l === "ar" || l === "en") prefs.lang = l;
    if (t === "dark" || t === "light") prefs.theme = t;
    if (v === "man" || v === "girl") prefs.voice = v;
    else if (v === "woman") prefs.voice = "girl"; // old woman option removed
  } catch { /* ignore */ }
  applyPrefsToDocument();
}

export function saveLocalPrefs() {
  try {
    localStorage.setItem("nivalia-lang", prefs.lang);
    localStorage.setItem("nivalia-theme", prefs.theme);
    localStorage.setItem("nivalia-voice", prefs.voice);
  } catch { /* ignore */ }
}

export function applyPrefsToDocument() {
  const root = document.documentElement;
  root.lang = prefs.lang;
  root.dir = prefs.lang === "ar" ? "rtl" : "ltr";
  root.dataset.theme = prefs.theme;
  root.style.colorScheme = prefs.theme;
}

export const EN: Record<string, string> = {
  "إنت بعيد كتير — قرّب شوي عشان أشوفك منيح": "You are too far — step closer so I can see you well",
  "اعمل ضغط حقيقي: جسمك أفقي مثل الشبح، انزل بصدرك واطلع": "Do a real push-up: body horizontal like the ghost, lower your chest and rise",
  "اعمل بلانك حقيقي: جسمك أفقي على كوعك مثل الشبح": "Do a real plank: body horizontal on your elbows like the ghost",
  "نيفاليا": "Nivalia",
  "حمّل مهارة بجسمك": "Download a skill into your body",
  "NIVALIA · نيفاليا": "NIVALIA",
  "NIVALIA · نيفاليا · حمّل مهارة بجسمك": "NIVALIA · Download a skill into your body",
  "✦ نيفاليا NIVALIA ✦ حمّل مهارة بجسمك ✦": "✦ NIVALIA ✦ Download a skill into your body ✦",
  "الرئيسية": "Home",
  "الرياضات": "Sports",
  "كيف تعمل": "How it works",
  "جلساتي": "My sessions",
  "حسابي": "My account",
  "أقسام منصة نيفاليا": "Nivalia sections",
  "نيفاليا، الصفحة الرئيسية": "Nivalia, home page",
  "سجّل / ادخل": "Sign up / Log in",
  "عم نتحقق…": "Checking…",
  "إنشاء حساب أو تسجيل الدخول": "Create account or log in",
  "الدعم الفني": "Support",
  "الأسئلة الشائعة": "FAQ",
  "سياسة الخصوصية": "Privacy policy",
  "تصفّح بحرية، وتدرّب بحسابك الرسمي. فيديو الكاميرا بيضل على جوالك.":
    "Browse freely, train with your official account. Your camera video stays on your phone.",
  "نيفاليا بتعلّمك…": "Nivalia teaches you…",
  "وبعدين الشبح بيختفي": "then the ghost disappears",
  "حط الجوال قدامك وقلّد المدرب الشفاف. بيشرحلك الحركة خطوة خطوة ببطء، وبعدين الكاميرا بتتابع جسمك وتصححك بصوت عالٍ لحد ما تعملها لحالك.":
    "Put your phone in front of you and copy the transparent coach. She explains the move slowly, step by step, then the camera tracks your body and corrects you out loud until you can do it alone.",
  "ابدأ التدريب": "Start training",
  "اعمل حسابك وابدأ": "Create your account and start",
  "اعمل حسابك وابدأ التدريب": "Create your account and start training",
  "شوف كيف بتشتغل": "See how it works",
  "شوف كيف تعمل نيفاليا": "See how Nivalia works",
  "إنت بتتصفح كزائر: شوف كل المنصة، وسجّل بس لما بدك تستعملها فعليًا.":
    "You are browsing as a guest: see the whole platform, and sign up only when you want to actually use it.",
  "تتبع جسم مباشر على جوالك": "Live body tracking on your phone",
  "تصحيح بالصوت": "Voice correction",
  "أوامر بالمايك: أعد · أبطأ · وقف": "Mic commands: restart · slower · stop",
  "فيديوك ما بيطلع من جوالك": "Your video never leaves your phone",
  "جلسة خلصتها": "sessions completed",
  "تكرار وخطوة صح": "correct reps & steps",
  "أعلى إتقان وصلته": "best mastery reached",
  "خروج": "Log out",
  "تسجيل الخروج": "Log out",
  "حسابك بالصالة": "Your gym account",
  "تصفحك مفتوح، بس تقدمك وجلساتك بينحفظوا بس بحساب رسمي باسمك.":
    "Browsing is open, but your progress and sessions are saved only with an official account in your name.",
  "سجّل الآن": "Sign up now",
  "رسوميات الجهاز": "Device graphics",
  "اخترنا لك المستوى المناسب تلقائيًا، واختيارك بينحفظ.":
    "We picked the right level for your device automatically, and your choice is saved.",
  "مستوى الرسوميات": "Graphics level",
  "سلس": "Smooth",
  "متوسط": "Medium",
  "قوي": "Strong",
  "الجيم": "Gym",
  "تمارين بيت أساسية بعدّ تكرارات وتصحيح ظهر وركب وكوع.":
    "Core home exercises with rep counting and back, knee and elbow correction.",
  "الدبكة": "Dabke",
  "خطوات على الإيقاع، وتصحيح رجل يمين وشمال وتأخير.":
    "Steps on the beat, with right/left foot and timing correction.",
  "كرة القدم — قريبًا.": "Football — coming soon.",
  "بنبدأ بالجيم والدبكة وبنثبت دقة التصحيح، وبعدها بنضيف رياضات ثانية وحدة وحدة.":
    "We start with gym and dabke and prove the correction accuracy, then add more sports one by one.",
  "جلساتي وتقدمي": "My sessions & progress",
  "سجلّك وإتقانك": "Your record and mastery",
  "ابعت مشكلتك بالبريد": "Email us your problem",
  "شو بينحفظ وشو لا": "What is saved and what is not",
  "سجلّك": "Your record",
  "سجلّي الأسبوعي": "My weekly log",
  "آخر ٧ أيام من جلسات حسابك الحقيقية، يوم بيوم.": "Your last 7 days from your real account sessions, day by day.",
  "جلسة هالأسبوع": "sessions this week",
  "تكرار وخطوة": "reps & steps",
  "وقت التدريب": "training time",
  "أيام نشيطة": "active days",
  "راحة — ما في جلسات": "Rest — no sessions",
  "لسا ما تدرّبت هالأسبوع. أول جلسة اليوم بتفتح سجلّك الأسبوعي.": "No training yet this week. Your first session today opens your weekly log.",
  "خطتي الأسبوعية": "My weekly plan",
  "جيم ودبكة وراحة، بأهداف يومية بتتعدل حسب إتقانك، والإنجاز بينعلّم تلقائيًا من جلساتك.": "Gym, dabke and rest, with daily goals that adapt to your mastery, and completion marked automatically from your sessions.",
  "إنجاز اليوم": "Today's completion",
  "إنجاز الأسبوع لحد هسا": "Week completion so far",
  "اليوم": "Today",
  "جيم · رجلين وصدر": "Gym · legs & chest",
  "دبكة · إيقاع وخطوات": "Dabke · rhythm & steps",
  "راحة واستشفاء": "Rest & recovery",
  "جيم · توازن وبطن": "Gym · balance & core",
  "دبكة · تثبيت المرحلة": "Dabke · lock in the stage",
  "جيم · جسم كامل": "Gym · full body",
  "😴 راحة واستشفاء — جسمك بيبني العضل وانت مرتاح.": "😴 Rest & recovery — your body builds muscle while you rest.",
  "ابدأ هسا": "Start now",
  "مبتدئ": "Beginner",
  "تدرّبت اليوم، سلسلتك تجددت ✅": "You trained today, your streak renewed ✅",
  "أي تمرين اليوم بيجدّد سلسلتك، ويوم كامل بدون تمرين بيكسرها.": "Any exercise today renews your streak; a full day with none breaks it.",
  "خط أيام سلسلة الالتزام": "Commitment streak day line",
  "عم بحمّل سجلّك…": "Loading your record…",
  "لسا ما في جلسات. اختار تمرين أو خطوة دبكة وابدأ أول جلسة، ونتيجتك بتنحفظ هون.":
    "No sessions yet. Pick an exercise or a dabke stage and start your first session; your result will be saved here.",
  "تجريبي": "Demo",
  "اختبار بدون شبح": "No-ghost test",
  "كاميرا": "Camera",
  "الرياضات والمهارات": "Sports & skills",
  "كل المتوفر حاليًا في نيفاليا، والقادم بنضيفه وحدة وحدة بعد ما نثبت دقته.":
    "Everything available in Nivalia now; more is added one by one after its accuracy is proven.",
  "كيف تعمل نيفاليا؟": "How does Nivalia work?",
  "شبح يعلّمك، كاميرا تتابعك، صوت يصححك، وبعدين الشبح بيختفي وبتعملها لحالك.":
    "A ghost teaches you, the camera tracks you, a voice corrects you, then the ghost disappears and you do it alone.",
  "كل جلسة وإتقانك وأكثر غلطة تكررت معك، محفوظة بحسابك.":
    "Every session, your mastery and your most repeated mistake, saved in your account.",
  "حسابي وإعداداتي": "My account & settings",
  "بيانات حسابك ورسوميات جهازك والدعم والخصوصية بمكان واحد.":
    "Your account details, device graphics, support and privacy in one place.",
  "واجهتك مشكلة بالكاميرا أو الصوت أو الحساب؟ ابعتلنا وصفها وبنراجعها.":
    "Camera, voice or account problem? Send us the details and we will review it.",
  "أجوبة سريعة عن الحساب والكاميرا والخصوصية وطريقة التدريب.":
    "Quick answers about accounts, camera, privacy and how training works.",
  "من أول نظرة لحد ما تعملها لحالك": "From first look to doing it alone",
  "الشبح بيشرح": "The ghost explains",
  "نيفاليا بتوريك الحركة ببطء خطوة خطوة، وبتحكي معك بالعامية قبل ما تبدأ.":
    "Nivalia shows you the move slowly, step by step, and talks you through it before you start.",
  "الكاميرا بتتابع جسمك": "The camera tracks your body",
  "حط الجوال قدامك، والتتبع بيصير على جهازك. فيديوك ما بيطلع من جوالك.":
    "Put the phone in front of you; tracking happens on your device. Your video never leaves your phone.",
  "تصحيح فوري بالصوت": "Instant voice correction",
  "إذا وقفت أو غلطت أو تعبت، نيفاليا بتنتبه وبتحكي معك فقرة كاملة وبترجعك للحركة الصح.":
    "If you stop, make a mistake or get tired, Nivalia notices, talks you through it and brings you back to the right move.",
  "الشبح بيختفي": "The ghost disappears",
  "كل ما إتقانك يزيد، حضور الشبح بيخف. وبآخر الطريق في اختبار بدون شبح عشان تثبت إن المهارة صارت بجسمك.":
    "As your mastery grows, the ghost fades. At the end there is a no-ghost test to prove the skill is in your body.",
  "قبل ما تبدأ، نيفاليا بتجهّز المكان معك": "Before you start, Nivalia prepares the space with you",
  "إذا الكاميرا بتهتز أو الإضاءة ضعيفة أو الجوال مايل أو جسمك مقصوص من الإطار، بتقلك شو تصلّح قبل العدّ. وإذا عملت تمرين غير المطلوب، بتوقف العدّ وبترجعك للتمرين الصح.":
    "If the camera shakes, the light is weak, the phone is tilted or your body is cut out of frame, she tells you what to fix before counting. If you do the wrong exercise, she stops counting and brings you back.",
  "بقدر أتصفح المنصة بدون حساب؟": "Can I browse without an account?",
  "أيوه. الصفحة الرئيسية والرياضات وكيف تعمل والدعم والأسئلة الشائعة مفتوحة للتصفح. بس بدء التمرين والكاميرا والدبكة والجلسات والإعدادات بده حساب رسمي مسجل.":
    "Yes. Home, sports, how it works, support and FAQ are open. Starting training, camera, dabke, sessions and settings need a registered official account.",
  "ليش لازم أعمل حساب قبل تسجيل الدخول؟": "Why must I create an account before logging in?",
  "عشان جلساتك وإتقانك وإعداداتك ينحفظوا باسمك. الدخول بجيميل غير مسجل بينرفض، ونيفاليا ما بتعملك حساب تلقائيًا من زر الدخول.":
    "So your sessions, mastery and settings are saved in your name. Logging in with an unregistered Gmail is rejected, and Nivalia never creates an account automatically from the login button.",
  "هل فيديو الكاميرا بينرفع أو بينحفظ؟": "Is camera video uploaded or saved?",
  "لا. تتبع الجسم بيصير على جوالك، وما بنرفع فيديوك ولا بنحفظه. اللي بينحفظ بحسابك هو نتيجة الجلسة: التمرين والعدد والإتقان والأخطاء.":
    "No. Body tracking happens on your phone; we never upload or save your video. What is saved is the session result: exercise, count, mastery and mistakes.",
  "شو الرياضات المتوفرة هسا؟": "What sports are available now?",
  "الجيم: سكوات وضغط وبلانك ولانج. والدبكة الشامية بثلاثة مستويات. كرة القدم قادمة بعد تثبيت دقة الجيم والدبكة.":
    "Gym: squat, push-up, plank and lunge. Levantine dabke in staged levels. Football comes after gym and dabke accuracy is proven.",
  "شو يعني الشبح بيختفي؟": "What does the ghost disappearing mean?",
  "بالبداية الشبح ظاهر بقوة عشان تقلده. مع التكرارات الصح وإتقانك، حضوره بيخف تدريجيًا، وبالاختبار الأخير بتعمل الحركة لحالك.":
    "At first the ghost is fully visible so you can copy it. With correct reps and mastery it fades gradually, and in the final test you do the move alone.",
  "الكاميرا ما اشتغلت، شو أعمل؟": "The camera did not work, what do I do?",
  "افتح الرابط الرسمي بمتصفح Safari، واسمح للكاميرا من إعدادات الآيفون، وسكّر أي تطبيق بيستخدمها. وإذا ضلت المشكلة، ابعتلنا من الدعم الفني.":
    "Open the official link in Safari, allow the camera in iPhone settings, and close any app using it. If it persists, message support.",
  "ابعت رسالة للدعم": "Send a support message",
  "املأ النموذج وادعس إرسال، وبيفتح بريدك برسالة جاهزة لعنوان الدعم الرسمي. ما بنطلب كلمة مرورك أبدًا.":
    "Fill the form and tap send; your mail opens with a ready message to the official support address. We never ask for your password.",
  "اسمك": "Your name",
  "مثال: حسام": "e.g. Husam",
  "الموضوع": "Topic",
  "مشكلة بالكاميرا أو الصوت": "Camera or voice problem",
  "مشكلة بالحساب أو تسجيل الدخول": "Account or login problem",
  "مشكلة بالدبكة أو عدّ التكرارات": "Dabke or rep-counting problem",
  "اقتراح رياضة أو مهارة": "Suggest a sport or skill",
  "موضوع ثاني": "Something else",
  "شو صار معك بالضبط؟": "What exactly happened?",
  "اكتب الخطوات اللي عملتها، وشو طلعلك على الشاشة…": "Write the steps you took and what appeared on screen…",
  "إرسال للدعم بالبريد": "Send to support by email",
  "إرسال رسالة الدعم بالبريد": "Send support email",
  "أو ابعت مباشرة إلى": "Or email directly:",
  "🔒 للمسجلين": "🔒 Members",
  "تصفّحها هسا، وسجّل عشان تبدأ وتشغّل الكاميرا": "Browse it now, sign up to start and use the camera",
  "لسا ما جرّبتها — الشبح بيشرحلك أول مرة": "Not tried yet — the ghost explains it first",
  "قرب يختفي": "almost gone",
  "لسا ظاهر معك": "still with you",
  // exercises
  "سكوات": "Squat",
  "ضغط": "Push-up",
  "بلانك": "Plank",
  "لانج": "Lunge",
  "دبكة أساسية": "Dabke basics",
  "دبكة الدقّة": "Dabke stomp",
  "دبكة وحش": "Beast dabke",
  "أساسي": "Basic",
  "متقدم": "Advanced",
  "وحش": "Beast",
  "تكرار": "reps",
  "ثانية ثبات": "seconds hold",
  "خطوة صح": "correct steps",
  "دقّة صح": "correct stomps",
  "ملك تمارين الرجلين، بالبيت وبدون أوزان": "The king of leg exercises, at home, no weights",
  "صدر وكتف وترايسبس بوزن جسمك": "Chest, shoulders and triceps with your body weight",
  "ثبات وبطن مشدود، والمدرب عينه على خصرك": "Hold still, core tight, the coach watches your hips",
  "توازن وقوة رجل وحدة كل مرة": "Balance and one-leg strength at a time",
  "الخطوة الشامية الأصلية: ست عدّات، تقطيع ورفعة ودقّة":
    "The original Levantine step: six counts, cross, lift and stomp",
  "رفعة عالية ودقّة قوية، إيقاع أسرع": "High lift, strong stomp, faster beat",
  "إيقاع سريع ودقّات قوية، للوحوش بس": "Fast beat and powerful stomps, beasts only",
  "عمق النزول": "squat depth",
  "ركب داخلة لجوا": "knees caving in",
  "ظهر منحني": "rounded back",
  "خصر نازل": "hips sagging",
  "خصر مرفوع زيادة": "hips too high",
  "نزول ناقص": "not going low enough",
  "ظهر مايل": "leaning back",
  "رجل غلط": "wrong foot",
  "تأخير عن الإيقاع": "off the beat",
  "رفعة واطية": "low lift",
  "توقيت الخطوة": "step timing",
  "قوة الدقّة": "stomp power",
  "حط الجوال قدامك على كرسي أو طاولة، مش بعيد كتير، وخلي جسمك كله يبين من الراس للرجلين. انزل مع الشبح واطلع معه.":
    "Put the phone in front of you on a chair or table, not too far, with your whole body visible head to feet. Go down with the ghost and come up with it.",
  "حط الجوال على الأرض بجنبك أو قدامك بزاوية، بحيث يبين جسمك كامل وانت بوضعية الضغط.":
    "Put the phone on the floor beside you or at an angle in front, so your whole body shows in push-up position.",
  "حط الجوال بجنبك على الأرض. اثبت على كوعك وخلي جسمك خط واحد مستقيم مثل الشبح.":
    "Put the phone beside you on the floor. Hold on your elbows, body in one straight line like the ghost.",
  "حط الجوال قدامك مش بعيد كتير. خطوة لقدام، انزل مع الشبح، وارجع. بدّل الرجل كل مجموعة.":
    "Put the phone in front of you, not too far. Step forward, go down with the ghost, come back. Switch legs each set.",
  "حط الجوال قدامك وخلي رجليك يبينوا منيح. الدبكة ست عدّات: قطّع شمالك قدام يمينك، خطوة يمين لبرّا، قطّع مرة ثانية، خطوة يمين، ارفع ركبتك الشمال واركل لقدام، وبعدين ادقّها بالأرض بقوة. إيديك لفوق ماسك الصف مثل الشبح، وكل ١٢ عدّة صح ورا بعض الإيقاع بيسرع لحاله.":
    "Put the phone in front of you with your feet clearly visible. Dabke is six counts: cross left in front of right, step right out, cross again, step right, lift the left knee and kick forward, then stomp it down hard. Arms up holding the line like the ghost; every 12 correct counts in a row, the beat speeds up.",
  "نفس الست عدّات، بس الرفعة أعلى والدقّة أقوى والإيقاع أسرع. ركّز على العدّة الخامسة: ركبة عالية وركلة واضحة، والسادسة دقّة تهز الأرض.":
    "Same six counts, but higher lift, stronger stomp and faster beat. Focus on count five: high knee, clear kick; count six: a ground-shaking stomp.",
  "مستوى اللويح: ست عدّات سريعة، قفزة خفيفة مع كل عدّة، رفعة عالية ودقّة وحشية. حافظ على سلسلتك عشان الإيقاع يضل يسرع وما يوقف.":
    "Lawweeh level: six fast counts, a light hop on every count, high lift and a beastly stomp. Keep your streak so the beat keeps speeding up.",
  // auth
  "→ رجوع للرئيسية": "← Back home",
  "رجوع للصفحة الرئيسية": "Back to home page",
  "اعمل حسابك بنيفاليا وادخل الصف": "Create your Nivalia account and join the line",
  "أهلًا برجعتك لنيفاليا": "Welcome back to Nivalia",
  "أنا نيفاليا، مساعدتك ومدربتك هون. حسابك بيحفظ جلساتك وإتقانك وتقدمك باسمك، ومنفصل تمامًا عن أي منصة ثانية. تقدر تتصفح المنصة بدون حساب، بس التدريب والكاميرا والجلسات والإعدادات بدها حساب رسمي مسجّل.":
    "I am Nivalia, your assistant and coach here. Your account saves your sessions, mastery and progress in your name, fully separate from any other platform. You can browse without an account, but training, camera, sessions and settings need a registered official account.",
  "نوع الدخول": "Sign-in type",
  "حساب جديد": "New account",
  "تسجيل الدخول": "Log in",
  "اعمل حسابك بجيميل أولًا": "Create your account with Gmail first",
  "ادخل بجيميل": "Log in with Gmail",
  "إنشاء حساب بجيميل": "Create account with Gmail",
  "الدخول بجيميل": "Log in with Gmail",
  "ادعس الزر واختر حسابك عشان نعملك حساب رسمي في نيفاليا، وبعدها سجّل دخولك.":
    "Tap the button and choose your account so we create your official Nivalia account, then log in.",
  "الدخول بس للحسابات المسجلة في نيفاليا. ادعس الزر واختر حسابك المسجل وبتدخل مباشرة.":
    "Login is only for accounts registered in Nivalia. Tap the button, choose your registered account and you are in.",
  "لحظة، عم نتحقق من حسابك…": "One moment, verifying your account…",
  "الزر جاهز بالكود، وبينتظر ربط حساب Google من الإدارة عشان يشتغل فعليًا.":
    "The button is ready in code and waiting for the Google account link from admin to work for real.",
  "أو سجّل يدويًا": "or register manually",
  "الاسم الكامل": "Full name",
  "مثال: حسام أبو بطنين": "e.g. Husam Abubatnein",
  "الجيميل": "Gmail",
  "كلمة المرور": "Password",
  "تاريخ الميلاد": "Date of birth",
  "لحظة…": "One moment…",
  "سجّل الآن وادخل الصالة": "Sign up and enter the gym",
  "سجّل دخولك وكمّل": "Log in and continue",
  "إنشاء الحساب والدخول": "Create account and enter",
  "تسجيل الدخول الآن": "Log in now",
  "عندك حساب من قبل؟ بدّل لتسجيل الدخول فوق وادخل عطول.":
    "Already have an account? Switch to log in above and come straight in.",
  "لسا ما عندك حساب؟ بدّل لحساب جديد فوق وسجّل بدقيقة.":
    "No account yet? Switch to new account above and register in a minute.",
  "بتسجيلك إنت موافق على": "By registering you agree to the",
  "حط كلمة مرور لحسابك بنيفاليا": "Set a password for your Nivalia account",
  "كلمة مرور المنصة": "Platform password",
  "تأكيد كلمة المرور": "Confirm password",
  "تمام، كمّل إنشاء حسابي": "Done, finish creating my account",
  "إتمام إنشاء الحساب بكلمة المرور": "Finish creating account with password",
  "ما وصلنا تأكيد من جيميل، جرّب مرة ثانية": "No confirmation arrived from Gmail, try again",
  "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك.": "Your Nivalia account was created. Now log in.",
  "ما قدرنا ندخّلك بجيميل، جرّب مرة ثانية": "We could not log you in with Gmail, try again",
  "ما قدرنا نوصل لخادم التحقق من جيميل، جرّب مرة ثانية": "Could not reach the Gmail verification server, try again",
  "حط جيميل صحيح بينتهي بـ gmail.com": "Enter a valid Gmail ending in gmail.com",
  "كلمة المرور لازم تكون 6 حروف على الأقل": "Password must be at least 6 characters",
  "كلمة المرور وتأكيدها مش متطابقين": "Password and confirmation do not match",
  "حط اسمك الكامل": "Enter your full name",
  "حط تاريخ ميلادك": "Enter your date of birth",
  "صار خطأ، جرّب مرة ثانية": "Something went wrong, try again",
  "ما قدرنا نوصل للخادم، تأكد من الإنترنت وجرّب مرة ثانية": "Could not reach the server, check your internet and try again",
  "ما قدرنا نحمّل زر جيميل، تأكد من الإنترنت أو سجّل يدويًا": "Could not load the Gmail button, check your internet or register manually",
  "ما قدرنا نكمل إنشاء الحساب، جرّب مرة ثانية": "We could not finish creating the account, try again",
  "كمّل تفاصيل حسابك بنيفاليا": "Complete your Nivalia account details",
  "رقم الجوال (اختياري)": "Mobile number (optional)",
  "تاريخ ميلادك وتفاصيلك بينحفظوا بحسابك عشان تقدر تسترجعه لو نسيت كلمة المرور.":
    "Your date of birth and details are saved in your account so you can recover it if you forget your password.",
  "حط تاريخ ميلادك عشان تقدر تسترجع حسابك بعدين": "Enter your date of birth so you can recover your account later",
  "نسيت كلمة المرور؟": "Forgot your password?",
  "نسيت كلمة المرور؟ بنرجّعلك حسابك": "Forgot your password? We will recover your account",
  "فتحت رابط إعادة التعيين من بريدك. حط كلمة مرور جديدة لحسابك في نيفاليا وبعدها سجّل دخولك فيها.":
    "You opened the reset link from your email. Set a new password for your Nivalia account, then log in with it.",
  "شيّك على جيميلك، بتلاقي رسالة من نيفاليا فيها رمز الاسترجاع. انسخ الرمز وحطه هون مع كلمة مرور جديدة. الرمز بيخلص بعد 15 دقيقة وبيشتغل مرة وحدة بس.":
    "Check your Gmail for a Nivalia message with the recovery code. Copy the code here with a new password. It expires in 15 minutes and works once.",
  "حط جيميل حسابك وبنبعتلك رسالة بطابع نيفاليا فيها رمز استرجاع ورابط إعادة تعيين كلمة المرور.":
    "Enter your account Gmail and we will send a Nivalia-branded email with a recovery code and reset link.",
  "رمز الاسترجاع": "Recovery code",
  "كلمة المرور الجديدة": "New password",
  "تأكيد كلمة المرور الجديدة": "Confirm new password",
  "غيّر كلمة مروري": "Change my password",
  "تغيير كلمة المرور": "Change password",
  "ابعت رمز الاسترجاع على جيميلي": "Send the recovery code to my Gmail",
  "ما وصلتك الرسالة؟ ابعت رمز جديد": "Did not get it? Send a new code",
  "ابعت رمز جديد": "Send a new code",
  "رجوع لتسجيل الدخول": "Back to log in",
  "حط جيميل حسابك عشان نبعتلك رمز الاسترجاع": "Enter your account Gmail so we can send the recovery code",
  "حط رمز الاسترجاع اللي وصلك على جيميلك": "Enter the recovery code sent to your Gmail",
  "كلمة المرور الجديدة لازم تكون 6 حروف على الأقل": "New password must be at least 6 characters",
  "كلمة المرور الجديدة وتأكيدها مش متطابقين": "New password and confirmation do not match",
  "الرمز غلط أو خلصت صلاحيته. اطلب رمز جديد وحاول مرة ثانية.": "The code is wrong or expired. Request a new code and try again.",
  "إذا هاد الجيميل مسجل في نيفاليا، وصلته رسالة فيها رمز الاسترجاع.": "If this Gmail is registered in Nivalia, it received a recovery code email.",
  // setup
  "› رجوع": "‹ Back",
  "كيف تجهّز حالك": "How to prepare",
  "المدرب بيصححلك:": "The coach corrects:",
  "قبل ما تبدأ، زبّط هدول": "Before you start, fix these",
  "إضاءة منيحة:": "Good lighting:",
  "ضو الغرفة شغال أو قريب من شباك، والضو مش وراك.": "Room light on or near a window, light not behind you.",
  "جوال ثابت:": "Steady phone:",
  "على كرسي أو طاولة وما بيهتز، ومستقيم مش مايل.": "On a chair or table, not shaking, straight not tilted.",
  "جسمك كله مبين:": "Whole body visible:",
  "من الراس للرجلين، والجوال مش لازم يكون بعيد كتير.": "Head to feet; the phone does not need to be far.",
  "لبس واضح:": "Clear clothing:",
  "لون لبسك مختلف عن لون الخلفية وراك.": "Your clothes a different color from the background.",
  "الصوت عالي:": "Volume up:",
  "عشان تسمع التصحيح وانت بعيد عن الشاشة.": "So you hear corrections away from the screen.",
  "وإذا صار شي غلط أثناء التمرين — اهتزت الكاميرا أو ضعفت الإضاءة — المدرب بيقلك شو تعمل بالضبط.":
    "If something goes wrong mid-exercise — camera shake or weak light — the coach tells you exactly what to do.",
  "هدف الجلسة": "Session goal",
  "حط الجوال قدامك": "Phone in front of you",
  "على كرسي أو طاولة، مش بعيد كتير": "On a chair or table, not too far",
  "وقف بمكانك": "Stand in place",
  "خلي جسمك كله يبين بالشاشة": "Keep your whole body on screen",
  "قلّد الشبح": "Copy the ghost",
  "واسمع التصحيح، بدون ما تلمس الشاشة": "And hear corrections, without touching the screen",
  "سرعة الشبح": "Ghost speed",
  "على مهلي": "Slow",
  "عادية": "Normal",
  "سريعة": "Fast",
  "اختبر حالك بدون الشبح": "Test yourself without the ghost",
  "اختبار بدون الشبح": "No-ghost test",
  "الشبح بيختفي تمامًا، والكاميرا والتصحيح بيضلوا شغالين. هاد امتحان الإتقان الحقيقي.":
    "The ghost disappears completely; camera and correction keep working. This is the real mastery test.",
  "عم نفتح الكاميرا…": "Opening the camera…",
  "ابدأ الاختبار بالكاميرا": "Start the camera test",
  "ابدأ بالكاميرا": "Start with camera",
  "جرّب بوضع تجريبي (جسم افتراضي، بدون كاميرا)": "Try demo mode (virtual body, no camera)",
  "الكاميرا بتشتغل على جوالك نفسه وتتبع الجسم بصير محليًا؛ ما في فيديو بيطلع من الجهاز. الوضع التجريبي لتشوف كيف بيشتغل المدرب قبل ما تصوّر حالك.":
    "The camera runs on your phone and body tracking is local; no video leaves the device. Demo mode shows how the coach works before you film yourself.",
  // camera errors
  "الكاميرا ما بتشتغل إلا على رابط آمن بيبدأ بـ https. افتح رابط المنصة الرسمي بمتصفح Safari وجرّب مرة ثانية.":
    "The camera only works on a secure https link. Open the official platform link in Safari and try again.",
  "هاد المتصفح ما بيدعم تشغيل الكاميرا من الموقع. افتح الرابط بمتصفح Safari على الآيفون، مش من داخل تطبيق ثاني.":
    "This browser does not support camera from websites. Open the link in Safari on iPhone, not inside another app.",
  "الكاميرا مرفوضة. على الآيفون: افتح الإعدادات، بعدين Safari، بعدين الكاميرا واختر «سماح». وكمان تأكد من الإعدادات، الخصوصية والأمن، الكاميرا، إن Safari مسموح له. بعدين ارجع واضغط «جرّب الكاميرا مرة ثانية».":
    "Camera denied. On iPhone: Settings, then Safari, then Camera, choose Allow. Also check Settings, Privacy & Security, Camera, that Safari is allowed. Then come back and tap Try the camera again.",
  "ما لقينا كاميرا أمامية جاهزة على جهازك. سكّر أي تطبيق ثاني بيستخدم الكاميرا وجرّب مرة ثانية، أو كمّل بالوضع التجريبي.":
    "No ready front camera found. Close any other app using the camera and try again, or continue in demo mode.",
  "الكاميرا مشغولة أو ما قدرنا نقرأ صورتها. سكّر تطبيقات الكاميرا والمكالمات، وبعدين اضغط «جرّب الكاميرا مرة ثانية».":
    "The camera is busy or unreadable. Close camera and call apps, then tap Try the camera again.",
  "ما قدرنا نشغّل الكاميرا. تأكد إنك فاتح الرابط بـ Safari وإنك سامح للكاميرا، وبعدين جرّب مرة ثانية أو كمّل بالوضع التجريبي.":
    "We could not start the camera. Make sure you opened the link in Safari and allowed the camera, then try again or continue in demo mode.",
  "الكاميرا وقفت فجأة. يمكن تطبيق ثاني أخدها أو النظام وقّفها. اضغط «جرّب الكاميرا مرة ثانية» أو كمّل بالوضع التجريبي.":
    "The camera stopped suddenly. Another app may have taken it or the system stopped it. Tap Try the camera again or continue in demo mode.",
  "الكاميرا اشتغلت، بس نموذج تتبع الجسم ما نزّل. تأكد من الإنترنت أول مرة واضغط «جرّب الكاميرا مرة ثانية»، أو كمّل بالوضع التجريبي بدون كاميرا.":
    "The camera works, but the body-tracking model did not download. Check your internet the first time and tap Try the camera again, or continue in demo mode without camera.",
  "عم ننزّل مدرب تتبع الجسم…": "Downloading the body-tracking coach…",
  "مدرب التتبع ما كمّل": "The tracking coach did not finish",
  "كمّل تجهيز المدرب": "Continue preparing the coach",
  "الكاميرا شغالة، ومدرب التتبع لسه عم يجهّز بالخلفية. اضغط «كمّل تجهيز المدرب» وبيكمل من محل ما وصل، بدون إعادة تنزيل.":
    "The camera works and the tracking coach is still preparing in the background. Tap Continue preparing the coach and it resumes where it reached, without re-downloading.",
  "الكاميرا شغالة، بس تنزيل مدرب التتبع ما كمّل. تأكد من الإنترنت واضغط «كمّل تجهيز المدرب»، واللي نزّل بينحفظ وما بينعاد.":
    "The camera works, but downloading the tracking coach did not finish. Check your internet and tap Continue preparing the coach; what already downloaded is saved and will not repeat.",
  "عم نفتح الكاميرا الأمامية…": "Opening the front camera…",
  "الكاميرا اشتغلت. عم نجهّز مدرب تتبع الجسم…": "Camera is on. Preparing the body-tracking coach…",
  "عم ننزّل نموذج تتبع الجسم… أول مرة بس بياخد وقت": "Downloading the body-tracking model… first time only takes a while",
  "عم نشغّل مدرب تتبع الجسم…": "Starting the body-tracking coach…",
  "عم نجهّز من": "Preparing for",
  "ثانية": "seconds",
  // stage
  "› خروج": "‹ Exit",
  "وضع تجريبي": "Demo mode",
  "كاميرا مباشرة": "Live camera",
  "إتقانك": "Your mastery",
  "الشبح بيشرحلك ببطء · خطوة": "The ghost explains slowly · step",
  "فهمت، يلا نبدأ بسرعة طبيعية": "Got it, start at natural speed",
  "مكانك ممتاز… استعد": "Perfect position… get ready",
  "وقف قدام الكاميرا وخلي جسمك كله يبين": "Stand in front of the camera, whole body visible",
  "الإضاءة منيحة": "Lighting is good",
  "الإضاءة مش منيحة — شغّل ضو أو قرّب من شباك": "Lighting is weak — turn on a light or move near a window",
  "الجوال ثابت": "Phone is steady",
  "الكاميرا عم تهتز — ثبّت الجوال وما تلمسه": "Camera is shaking — steady the phone and do not touch it",
  "جسمك مبين": "Your body is visible",
  "مش شايف جسمك — وقف قدام الكاميرا": "I cannot see your body — stand in front of the camera",
  "مكانك مزبوط": "Your position is right",
  "عدّل مكانك لحد ما يبين جسمك كله": "Adjust your position until your whole body shows",
  "… عم بفحص": "… checking",
  "بس تزبط كلها بيبدأ العد لحاله. الجوال مش لازم يكون بعيد كتير.":
    "When everything is right, the countdown starts by itself. The phone does not need to be far.",
  "ابدأ هسا بدون انتظار": "Start now without waiting",
  "ظاهر بقوة، قلّده": "fully visible, copy it",
  "عم يخفّ، إنت عم تتقن": "fading, you are mastering it",
  "قرب يختفي، كمّل هيك": "almost gone, keep going",
  "اختفى تقريبًا، إنت لحالك هسا": "almost gone, you are on your own now",
  "الخطوة هاي الجهة ◀": "This step this way ▶",
  "▶ الخطوة هاي الجهة": "◀ This step this way",
  "إذا طلب الآيفون إذن الكاميرا، اختر «سماح». أول مرة بينزّل نموذج تتبع الجسم، بعدها بيصير أسرع.":
    "If iPhone asks for camera permission, choose Allow. The body-tracking model downloads the first time, then it gets faster.",
  "الكاميرا ما اشتغلت": "The camera did not work",
  "جرّب الكاميرا مرة ثانية": "Try the camera again",
  "كمّل بالوضع التجريبي بدون كاميرا": "Continue in demo mode without camera",
  "ارجع للرئيسية": "Back home",
  "مش شايف جسمك… ابعد شوي وخلي جسمك كله يبين": "I cannot see your body… step back a little, whole body visible",
  "استراحة": "Rest",
  "الجسم الافتراضي يغلط أحيانًا": "The virtual body makes mistakes sometimes",
  "أخطاء تجريبية بالجسم الافتراضي": "Demo mistakes by the virtual body",
  "عشان تشوف المدرب وهو بيصحح. طفّيها وشوف الإتقان الكامل والشبح وهو بيختفي.":
    "So you see the coach correcting. Turn it off to see full mastery and the ghost disappearing.",
  "الجسم الافتراضي يعمل تمرين غلط": "The virtual body does the wrong exercise",
  "عشان تشوف المدرب وهو بيكتشف الغلط وبيقلك اعمل التمرين المطلوب.":
    "So you see the coach catch the mistake and tell you to do the required exercise.",
  "كمّل التدريب": "Continue training",
  "▶ كمّل": "▶ Continue",
  "⏸ وقف": "⏸ Stop",
  "أبطأ": "Slower",
  "أسرع": "Faster",
  "أعد من الأول": "Restart from the beginning",
  "أعد": "Restart",
  "شغّل صوت المدرب": "Turn coach voice on",
  "سكّت صوت المدرب": "Mute coach voice",
  "🔇 صامت": "🔇 Muted",
  "🔊 الصوت": "🔊 Voice",
  "افتح المايك للأوامر الصوتية": "Open mic for voice commands",
  "سكّر المايك": "Close mic",
  "🎙 المايك مفتوح": "🎙 Mic on",
  "🎙 المايك": "🎙 Mic",
  "إنهاء الجلسة وعرض النتيجة": "Finish session and show result",
  "خلصت · شوف نتيجتي": "Done · see my result",
  "بالمايك قول: «أعد» · «أبطأ» · «أسرع» · «وقف» · «كمّل» · «خلصت»":
    "With the mic say: restart · slower · faster · stop · continue · done",
  "صورة الكاميرا": "Camera image",
  "الشبح وهيكل جسمك": "The ghost and your body skeleton",
  "وضع تجريبي: جسم افتراضي بيقلّد الشبح": "Demo mode: a virtual body copies the ghost",
  "جهّز حالك قدام الكاميرا…": "Get ready in front of the camera…",
  "من الأول! قلّد الشبح": "From the start! Copy the ghost",
  "دورك! ادقّ مع الشبح بسرعة طبيعية": "Your turn! Stomp with the ghost at natural speed",
  "المايك الصوتي مش مدعوم بهالمتصفح، استخدم الأزرار": "Voice mic is not supported in this browser, use the buttons",
  "المايك مفتوح: قول أعد، أبطأ، أسرع، وقف، خلصت": "Mic on: say restart, slower, faster, stop, done",
  "ما قدرنا نفتح المايك": "We could not open the mic",
  // feedback / errors (display)
  "افتح ركبك لبرّا، لا تدخّلهم لجوا": "Push your knees out, do not let them cave in",
  "عدّل ظهرك، صدرك لفوق": "Fix your back, chest up",
  "ظهرك مستقيم، لا تميل لقدام": "Back straight, do not lean forward",
  "انزل أكثر، النزول ناقص": "Go lower, the depth is not enough",
  "ارفع خصرك، جسمك خط واحد": "Lift your hips, body in one line",
  "نزّل خصرك شوي، لا ترفعه زيادة": "Lower your hips a little, not too high",
  "انزل أكثر بصدرك، النزول ناقص": "Lower your chest more, depth is not enough",
  "خصرك نازل! ارفعه وخلي جسمك خط واحد": "Your hips are sagging! Lift them, body in one line",
  "خصرك مرفوع زيادة، نزّله شوي": "Your hips are too high, lower them a little",
  "رجل غلط! الرجل الثانية، ركّز مع الشبح": "Wrong foot! The other leg, focus on the ghost",
  "قطّع رجلك الشمال قدام اليمين، مثل الشبح": "Cross your left foot in front of the right, like the ghost",
  "ارفع ركبتك أعلى وادقّ أقوى!": "Lift your knee higher and stomp harder!",
  "ارفع ركبتك أعلى شوي": "Lift your knee a little higher",
  "ادقّ رجلك بالأرض بقوة، هاي الدقّة": "Stomp your foot down hard, that is the stomp",
  "تأخرت! ارفع رجلك مع النبضة وادقّ بالأرض": "Late! Lift with the beat and stomp down",
  "راسك أو رجليك طالعين برا الشاشة — ابعد خطوة وحدة بس": "Your head or feet are out of frame — one step back",
  "إنت قريب كتير — ابعد خطوة وحدة": "You are too close — one step back",
  "إنت بعيد — قرّب شوي، ما في داعي تبعد كتير": "You are far — come a little closer, no need to be far",
  "إنت بعيد كتير — قرّب شوي عشان أشوفك منيح، والشبح بيزبط حجمه عليك":
    "You are very far — come a little closer so I can see you well; the ghost adjusts its size to you",
  "الكاميرا عم تهتز! ثبّت الجوال على كرسي أو طاولة وما تلمسه":
    "The camera is shaking! Steady the phone on a chair or table and do not touch it",
  "الإضاءة مش منيحة! شغّل ضو الغرفة أو قرّب من شباك عشان أكمل معك":
    "The lighting is weak! Turn on the room light or move near a window so I can continue with you",
  "الإضاءة قوية زيادة وعم تعمي الكاميرا! ابعد عن الضو المباشر":
    "The light is too strong and blinding the camera! Move away from direct light",
  "الجوال مايل! عدّله وخليه مستقيم قدامك": "The phone is tilted! Straighten it in front of you",
  "واقف بدون حركة": "standing still",
  "حركة ثانية": "another movement",
  "دبكة": "Dabke",
  // result
  "· جلسة تجريبية": "· demo session",
  "· اختبار بدون شبح": "· no-ghost test",
  "إتقان وحش. الشبح ما عاد إله لزوم تقريبًا": "Beast mastery. The ghost is almost unnecessary now",
  "قريب جدًا من الإتقان. كم جلسة وبيختفي الشبح": "Very close to mastery. A few sessions and the ghost is gone",
  "عم تتحسن. ركّز على أغلاطك تحت وكمّل": "You are improving. Focus on your mistakes below and continue",
  "البداية دايمًا صعبة. أبطأ الإيقاع وقلّد الشبح خطوة خطوة":
    "Beginnings are always hard. Slow the beat and copy the ghost step by step",
  "ثانية جلسة": "session seconds",
  "أفضل إتقان قبل": "previous best mastery",
  "نفس أفضل نتيجة إلك. الجلسة الجاي بتكسرها": "Same as your best. Next session you break it",
  "أكثر أغلاطك بهالجلسة": "Your most frequent mistakes this session",
  "ما في أغلاط مسجلة. أداء نظيف.": "No mistakes recorded. Clean performance.",
  "نتيجتك انحفظت بسجلّك على الصفحة الرئيسية.": "Your result was saved in your record on the home page.",
  "اننسخت نتيجتك ✓ الصقها وين ما بدك": "Result copied ✓ paste it anywhere",
  "انسخ نتيجتي وشاركها": "Copy my result and share it",
  "جلسة ثانية": "Another session",
  // levels
  "لويح الصالة 🏆": "Gym lawweeh 🏆",
  "وحش الدبكة والجيم": "Dabke & gym beast",
  "متقدم وعم يتقن": "Advanced and mastering",
  "على الطريق الصح": "On the right track",
  "مبتدئ بالصف": "Beginner in the line",
  "المرحلة ١ · الشمالية الأساسية": "Stage 1 · Shamaliyya basics",
  "المرحلة ٢ · الشعراوية": "Stage 2 · Sha'rawiyya",
  "المرحلة ٣ · الغزل": "Stage 3 · Ghazal",
  "المرحلة ٤ · الفره": "Stage 4 · Farah",
  "مرحلة ١": "Stage 1", "مرحلة ٢": "Stage 2", "مرحلة ٣": "Stage 3", "مرحلة ٤": "Stage 4",
  "الخطوة الشامية الأصلية ببطء: ست عدّات، تقطيع ورفعة ودقّة": "The original Levantine step, slowly: six counts, cross, lift and stomp",
  "نفس الست عدّات بدقّات أقوى ورفعة أعلى، مثل الشعراوية": "Same six counts with stronger stomps and higher lift, Sha'rawiyya style",
  "ست عدّات وبعدها ثلاث دقّات قوية بالرجل اليمين، علامة الغزل": "Six counts then three strong right-foot stomps, the Ghazal signature",
  "أسرع مرحلة: ست عدّات نشيطة بقفزة خفيفة، بدها لياقة": "Fastest stage: six energetic counts with a light hop, needs fitness",
  "🔒 مقفولة": "🔒 Locked",
  "دقّات الغزل باليمين: ارفع يمينك وادقّها بقوة ثلاث مرات": "Ghazal stomps are with the right: lift your right foot and stomp hard three times",
  "المرحلة الأولى والأسهل. حط الجوال قدامك وخلي رجليك يبينوا منيح. الشمالية ست عدّات: ١ قطّع شمالك قدام يمينك، ٢ خطوة يمين لبرّا، ٣ قطّع شمالك قدام يمينك مرة ثانية، ٤ خطوة يمين لبرّا، ٥ ارفع ركبتك الشمال واركل لقدام، ٦ ادقّها بالأرض بقوة. إيديك لفوق ماسك الصف مثل الشبح، والصف بيتحرك على جنب مع كل دورة.":
    "Stage one, the easiest. Phone in front of you, feet clearly visible. Shamaliyya is six counts: 1 cross left in front of right, 2 step right out, 3 cross left in front again, 4 step right out, 5 lift the left knee and kick forward, 6 stomp it down hard. Arms up holding the line like the ghost; the line travels sideways each cycle.",
  "المرحلة الثانية: الشعراوية معروفة بخطواتها ودقّاتها القوية. نفس ست عدّات الشمالية، بس الرفعة أعلى والدقّة أقوى والإيقاع أسرع شوي. ركّز على العدّة الخامسة: ركبة عالية وركلة واضحة، والسادسة دقّة تهز الأرض وجسمك ينزل معها.":
    "Stage two: Sha'rawiyya is known for strong steps and stomps. Same six Shamaliyya counts, but higher lift, stronger stomp, slightly faster beat. Focus on count five: high knee, clear kick; count six: a ground-shaking stomp, body dipping with it.",
  "المرحلة الثالثة: الغزل مميزة بثلاث دقّات قوية بالرجل اليمين. اعمل الست عدّات مثل ما تعلمت، وبعدها ثلاث عدّات زيادة: ارفع يمينك وادقّها، ارفع وادقّ، ارفع وادقّ أقوى وحدة. تسع عدّات بالدورة، ونيفاليا بتقيّم كل عدّة لحالها.":
    "Stage three: Ghazal is marked by three strong right-foot stomps. Do the six counts as learned, then three more: lift right and stomp, lift and stomp, lift and stomp hardest. Nine counts per cycle, and Nivalia scores every count.",
  "المرحلة الرابعة: الفره من أنشط أنواع الدبكة وبدها لياقة عالية. ست عدّات سريعة، قفزة خفيفة مع كل عدّة، رفعة عالية ودقّة قوية. حافظ على سلسلتك عشان الإيقاع يضل يسرع وما يوقف، وإذا تعبت ارجع لمرحلة أهدى.":
    "Stage four: Farah is one of the most active dabke types and needs high fitness. Six fast counts, a light hop on every count, high lift and strong stomp. Keep your streak so the beat keeps speeding up; if you tire, return to a calmer stage.",
  // settings (new)
  "لغة المنصة": "Platform language",
  "العربية": "Arabic",
  "الإنجليزية": "English",
  "مظهر المنصة": "Platform appearance",
  "داكن": "Dark",
  "فاتح": "Light",
  "صوت نيفاليا": "Nivalia's voice",
  "صوت رجل": "Man's voice",
  "› رجوع للرئيسية": "‹ Back to home",
  "قوائم المنصة": "Platform menus",
  "كل قسم بشاشته المستقلة، ادخل عليه من هون أو من التنقّل تحت.": "Each section has its own screen; open it here or from the navigation below.",
  "الجيم والدبكة المتوفرة حاليًا": "Gym and dabke available now",
  "الشبح والكاميرا والتصحيح بالصوت": "The ghost, camera and voice correction",
  "للمسجلين: سجلّك وإتقانك": "Members: your history and mastery",
  "للمسجلين: بياناتك وإعداداتك": "Members: your data and settings",
  "بياناتك ورسوميات جهازك": "Your data and device graphics",
  "الإعدادات": "Settings",
  "اللغة والمظهر وصوت رجل أو بنت": "Language, appearance, man or girl voice",
  "اللغة والمظهر والصوت، بتنحفظ بحسابك وبتتطبق على أي جهاز.": "Language, appearance and voice, saved to your account on any device.",
  "أجوبة سريعة عن المنصة": "Quick answers about the platform",
  "صوت بنت": "Girl's voice",
  "إعداداتك بتنحفظ بحسابك وبتتطبق على أي جهاز بتسجل دخولك منه.":
    "Your settings are saved in your account and apply on any device you log in from.",
  "اللغة والمظهر والصوت": "Language, appearance & voice",
  "غيّر لغة المنصة وصوت نيفاليا والداكن والفاتح": "Change platform language, Nivalia's voice, dark and light",
  // install app, auth details, camera, stage counts (completeness fix)
  "📲 ثبّت تطبيق نيفاليا على جوالك": "📲 Install the Nivalia app on your phone",
  "ثبّت تطبيق نيفاليا": "Install the Nivalia app",
  "ثبّت التطبيق": "Install the app",
  "نزّل نيفاليا كتطبيق على شاشتك الرئيسية: بيفتح بملء الشاشة مثل أي تطبيق، وبيشتغل أسرع.":
    "Get Nivalia as an app on your home screen: it opens full-screen like any app and runs faster.",
  "أو نزّل ملف APK للأندرويد مباشرة": "Or download the Android APK directly",
  "على أندرويد: ادعس قائمة النقاط الثلاث بمتصفح Chrome، بعدين «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، وأكّد التثبيت.":
    "On Android: tap the three-dot menu in Chrome, then Install app or Add to Home screen, and confirm.",
  "على آيفون: ادعس زر المشاركة بمتصفح Safari، بعدين «إضافة إلى الشاشة الرئيسية»، وأكّد.":
    "On iPhone: tap the Share button in Safari, then Add to Home Screen, and confirm.",
  "أنا نيفاليا، مساعدك ومدربك هون.": "I'm Nivalia, your assistant and coach here.",
  "أنا نيفاليا، مساعدتك ومدربتك هون.": "I'm Nivalia, your assistant and coach here.",
  "نسيت كلمة المرور": "Forgot password",
  "ما قدرنا نبعت رمز الاسترجاع، جرّب مرة ثانية": "We could not send the recovery code, try again",
  "انغيّرت كلمة مرورك بنجاح. هسا سجّل دخولك بكلمة المرور الجديدة.":
    "Your password was changed. Now log in with your new password.",
  "اخترت جيميلك": "You chose your Gmail",
  ". ضل خطوة وحدة: عيّن كلمة مرور للمنصة وحط تاريخ ميلادك وتفاصيلك الأساسية عشان تقدر تسترجع حسابك لو نسيت كلمة المرور، وبعدها بيكمل إنشاء حسابك.":
    ". One step left: set a platform password and enter your date of birth and basic details so you can recover your account if you forget your password, then your account creation completes.",
  "استعمال المنصة": "using the platform",
  "فتح جلساتك وتقدمك": "opening your sessions and progress",
  "فتح حسابك وإعداداتك": "opening your account and settings",
  "بدء التدريب": "starting training",
  "بدء أول تدريب": "starting your first training",
  "حفظ تقدمك وجلساتك": "saving your progress and sessions",
  "قوائم منصة نيفاليا": "Nivalia platform menus",
  "الكاميرا أخدت وقت طويل وما ردّت. سكّر أي تطبيق بيستخدمها، وبعدين اضغط «جرّب الكاميرا مرة ثانية»، أو كمّل بالوضع التجريبي بدون كاميرا.":
    "The camera took too long and did not respond. Close any app using it, then tap Try the camera again, or continue in demo mode without a camera.",
  "الكاميرا اشتغلت، بس نموذج تتبع الجسم أخد وقت طويل وما كمّل. تأكد من الإنترنت أول مرة واضغط «جرّب الكاميرا مرة ثانية»، أو كمّل بالوضع التجريبي بدون كاميرا.":
    "The camera started, but the body-tracking model took too long. Check your internet the first time and tap Try the camera again, or continue in demo mode without a camera.",
  "بعيد": "Far",
  "قريب": "Close",
  "أول شي شوف الشبح واتعلّم الحركة": "First watch the ghost and learn the move",
  "تهتز": "shaking",
  "مش منيحة": "not good",
  "قوية زيادة": "too strong",
  "١ · قطّع شمالك قدام يمينك": "1 · Cross your left in front of your right",
  "٢ · خطوة يمينك لبرّا": "2 · Step your right out",
  "٣ · قطّع شمالك قدام يمينك": "3 · Cross your left in front of your right",
  "٤ · خطوة يمينك لبرّا": "4 · Step your right out",
  "٥ · ارفع ركبتك الشمال": "5 · Lift your left knee",
  "٦ · ادقّ شمالك بالأرض": "6 · Stomp your left down",
  "٧ · ارفع يمينك وادقّها": "7 · Lift your right and stomp it",
  "٨ · ارفع يمينك وادقّها": "8 · Lift your right and stomp it",
  "٩ · دقّة يمين قوية": "9 · Strong right stomp",
  "ن": "N",
  "مش شايفك! قرّب من الكاميرا وشغّل ضو عشان أكمل معك":
    "I can't see you! Move closer to the camera and turn on a light so I can continue with you",
  // server messages
  "ما عندك حساب مسجل في نيفاليا بعد. اعمل حسابك أولًا من تسجيل حساب جديد، وبعدها سجل دخولك.":
    "You do not have a Nivalia account yet. Create your account first from Sign up, then log in.",
  "هاد الجيميل مسجل في نيفاليا من قبل. سجّل دخولك فيه من تبويب تسجيل الدخول.":
    "This Gmail is already registered in Nivalia. Log in with it from the Log in tab.",
  "هاد الجيميل مربوط بحساب Google ثاني": "This Gmail is linked to a different Google account",
  "سجّل دخولك بحسابك الرسمي أولًا عشان تستخدم المنصة": "Log in with your official account first to use the platform",
  "الدخول بجيميل لسه بده ربط حساب Google من الإدارة، جرّب التسجيل اليدوي هسا":
    "Gmail sign-in still needs Google account setup by the admin; try manual sign-up for now",
  "ما قدرنا نتحقق من حساب جيميل، جرّب مرة ثانية": "We could not verify your Gmail account, try again",
  "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك بجيميل أو بجيميلك وكلمة المرور من تبويب تسجيل الدخول.":
    "Your Nivalia account was created. Now log in with Gmail, or with your Gmail and password, from the Log in tab.",
  "تأكد من الجيميل وكلمة المرور (6 أحرف على الأقل)": "Check your Gmail and password (at least 6 characters)",
  "تأكد من الاسم وتاريخ الميلاد": "Check your name and date of birth",
  "هاد الجيميل مسجل من قبل، سجّل دخولك فيه": "This Gmail is already registered, log in with it",
  "انعمل حسابك في نيفاليا بنجاح. هسا سجّل دخولك بجيميلك وكلمة المرور.":
    "Your Nivalia account was created. Now log in with your Gmail and password.",
  "ما في حساب بهاد الجيميل، اعمل حساب جديد": "No account with this Gmail, create a new account",
  "هاد الحساب معمول بالدخول بجيميل، ادعس زر جيميل فوق": "This account was created with Gmail sign-in, tap the Gmail button above",
  "كلمة المرور غلط، تأكد منها وجرّب مرة ثانية": "Wrong password, check it and try again",
  "إذا هاد الجيميل مسجل في نيفاليا، وصلته رسالة فيها رمز الاسترجاع ورابط إعادة تعيين كلمة المرور. شيّك على بريدك (والمزعج/Spam كمان).":
    "If this Gmail is registered in Nivalia, it received an email with the recovery code and password reset link. Check your inbox and spam.",
  "خدمة استرجاع كلمة المرور بالبريد لسه مش مفعّلة من الإدارة. تواصل مع الدعم الفني من المنصة.":
    "Password recovery by email is not activated by admin yet. Contact support from the platform.",
  "انغيّرت كلمة مرورك بنجاح، وانسكرت كل الجلسات القديمة. هسا سجّل دخولك بكلمة المرور الجديدة.":
    "Your password was changed and all old sessions were signed out. Log in with your new password.",
  "رابط إعادة التعيين خلصت صلاحيته أو انستعمل من قبل. اطلب رمز جديد من «نسيت كلمة المرور».":
    "The reset link expired or was already used. Request a new code from Forgot password.",
  "حط تاريخ ميلادك الصحيح عشان تقدر تسترجع حسابك بعدين": "Enter your correct date of birth so you can recover your account later",
  "رقم الجوال مش صحيح، تأكد منه أو اتركه فاضي": "Mobile number is not valid, check it or leave it empty",
  "تأكد من الاسم وتاريخ الميلاد الصحيح": "Check your name and correct date of birth",
  "ما قدرنا نوصل لخادم المنصة، تأكد من الإنترنت وجرّب مرة ثانية":
    "We could not reach the platform server, check your internet and try again",
};

const PATTERNS: Array<[RegExp, string]> = [
  [/^أهلًا (.+) 👋$/, "Hello $1 👋"],
  [/^(.+) · (\d+) دقيقة تدريب$/, "$1 · $2 training minutes"],
  [/^أفضل إتقان (\d+)٪$/, "Best mastery $1%"],
  [/^أفضل إتقان إلك: (\d+)٪$/, "Your best mastery: $1%"],
  [/^إتقانك (\d+)٪ — الشبح (.+)$/, "Your mastery $1% — the ghost is $2"],
  [/^ابدأ تدريب (.+)$/, "Start training $1"],
  [/^احذف جلسة (.+)$/, "Delete session $1"],
  [/^رسوميات (.+)$/, "Graphics $1"],
  [/^الهدف (\d+) (.+)$/, "Goal $1 $2"],
  [/^من (\d+) (.+)$/, "of $1 $2"],
  [/^حضور الشبح (\d+)٪ · (.+)$/, "Ghost presence $1% · $2"],
  [/^🔥 سلسلة (\d+)$/, "🔥 Streak $1"],
  [/^🔥 سلسلة الالتزام (\d+) يوم$/, "🔥 Commitment streak: $1 days"],
  [/^🔥 سلسلة الالتزام: (\d+) يوم متتالي$/, "🔥 Commitment streak: $1 days in a row"],
  [/^أفضل يوم هالأسبوع: (.+) · (\d+) تكرار\/خطوة · إتقان (\d+)٪$/, "Best day this week: $1 · $2 reps/steps · $3% mastery"],
  [/^متوسط إتقان الأسبوع (\d+)٪$/, "Weekly average mastery $1%"],
  [/^(\d+) جلسة · (\d+) تكرار\/خطوة · إتقان (\d+)٪ · (.+)$/, "$1 sessions · $2 reps/steps · $3% mastery · $4"],
  [/^(\d+) دقيقة و(\d+) ثانية$/, "$1 min $2 sec"],
  [/^(\d+) دقيقة$/, "$1 min"],
  [/^(\d+) ثانية$/, "$1 sec"],
  [/^مستوى الخطة: (.+)$/, "Plan level: $1"],
  [/^أنجزت (\d+)٪$/, "$1% done"],
  [/^— الهدف (\d+) (.+) · عملت (\d+)$/, "— goal $1 $2 · you did $3"],
  [/^ابدأ (.+)$/, "Start $1"],
  [/^الشبح بيشرحلك ببطء · خطوة (\d+) من (\d+)$/, "The ghost explains slowly · step $1 of $2"],
  [/^(ممتاز!|هيك الصح!|قوي!|كمّل هيك!|وحش!) (\d+)( خطوة صح)?$/, "$1 $2"],
  [/^ثابت! (\d+) ثانية$/, "Holding! $1 seconds"],
  [/^سلسلة (\d+)! الإيقاع صار أسرع، ورجينا قوتك$/, "Streak $1! The beat got faster, show us your strength"],
  [/^وقفت! أنا شايفك، كمّل (.+) مثل الشبح$/, "You stopped! I see you, keep doing $1 like the ghost"],
  [/^أنا شايفك، ابدأ الحركة: (.+) مثل الشبح$/, "I see you, start the move: $1 like the ghost"],
  [/^اللي بتعمله غلط، هاد (.+) والمطلوب (.+)$/, "What you are doing is wrong, that is $1 and the required move is $2"],
  [/^قبل (\d+)٪ ← هسا (\d+)٪\. تقدّمت (\d+) نقطة$/, "Before $1% ← now $2%. You improved $3 points"],
  [/^أفضل نتيجة إلك لسا (\d+)٪\. هاي الجلسة (\d+)٪، عادي، كمّل$/,
    "Your best is still $1%. This session $2%, fine, keep going"],
  [/^(.+) تكرار\/خطوة$/, "$1 reps/steps"],
  [/^· أكثر غلط: (.+)$/, "· most frequent mistake: $1"],
  [/^افتحها بإتقان ٧٠٪ في المرحلة اللي قبلها \(حاليًا (\d+)٪\)$/, "Unlock it with 70% mastery in the previous stage (currently $1%)"],
  [/^هاي المرحلة مقفولة هسا\. اخلص (.+) بإتقان ٧٠٪ على الأقل وبتفتح لحالها\. إتقانك الحالي فيها (\d+)٪\.$/,
    "This stage is locked. Finish $1 with at least 70% mastery and it opens by itself. Your current mastery there is $2%."],
  [/^تقدر تتصفح نيفاليا وتتعرف عليها بدون حساب، بس (.+) بده حساب رسمي\. اعمل حسابك أولًا أو سجّل دخولك، وبعدها كمّل عطول\.$/,
    "You can browse Nivalia without an account, but $1 needs an official account. Create your account first or log in, then continue right away."],
  [/^بدء تدريب (.+) وتشغيل الكاميرا$/, "starting $1 training and turning on the camera"],
  [/^اللي بتعمله غلط، هاد (.+)! اعمل التمرين المطلوب على الشاشة: (.+) مثل الشبح$/,
    "What you are doing is wrong, that is $1! Do the exercise on screen: $2 like the ghost"],
  [/^عمل تمرين غلط بدل (.+)$/, "Did the wrong exercise instead of $1"],
  [/^انحسبت (\d+)، بس صلّح وضعيتك قبل اللي بعدها$/, "Counted $1, but fix your form before the next one"],
  [/^مع نيفاليا NIVALIA حمّلت مهارة بجسمي: (.+) — (\d+) (.+) بإتقان (\d+)٪( وبدون الشبح)?\. الشبح بيعلّمك وبعدين بيختفي\.$/,
    "With NIVALIA I downloaded a skill into my body: $1 — $2 $3 at $4% mastery$5. The ghost teaches you, then disappears."],
  [/^قرب يختفي$/, "almost gone"],
  [/^لسا ظاهر معك$/, "still with you"],
  [/^وبدون الشبح$/, " without the ghost"],
];

const PRAISE_EN: Record<string, string> = {
  "ممتاز!": "Excellent!",
  "هيك الصح!": "That's right!",
  "قوي!": "Strong!",
  "كمّل هيك!": "Keep it up!",
  "وحش!": "Beast!",
};

export function translateText(text: string): string {
  if (prefs.lang !== "en") return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const lead = text.slice(0, text.length - text.trimStart().length);
  const trail = text.slice(text.trimEnd().length);
  let out = EN[trimmed] ?? voiceTextEn(trimmed);
  if (!out) {
    for (const [re, rep] of PATTERNS) {
      if (re.test(trimmed)) {
        out = trimmed.replace(re, rep);
        // translate embedded Arabic fragments (exercise names, praise…)
        for (const [ar, en] of Object.entries({ ...EN, ...PRAISE_EN })) {
          if (ar.length > 2 && out.includes(ar)) out = out.split(ar).join(en);
        }
        break;
      }
    }
  }
  if (!out) {
    // Arabic-Indic digits become Western digits in English.
    const digits = trimmed.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    if (digits !== trimmed && !/[\u0600-\u06FF]/.test(digits)) return lead + digits + trail;
    return text;
  }
  return lead + out + trail;
}

// English voice-clip texts double as display translations for teach/event
// lines. Registered by voiceClips once the manifest is bundled.
let voiceEn: Record<string, string> = {};
export function registerVoiceEn(map: Record<string, string>) {
  voiceEn = map;
}
export function voiceTextEn(ar: string): string | undefined {
  return voiceEn[ar];
}

// Translate the rendered DOM (text nodes + aria-label/placeholder/title)
// whenever English is active. Internal state stays Arabic. The Arabic
// original of every mutated node/attribute is remembered so switching
// back to Arabic restores it exactly (React will not re-render text it
// believes is unchanged, so without this the user is trapped in English).
let observer: MutationObserver | null = null;
let translating = false;
const originalText = new Map<Text, { original: string; translated: string }>();
const originalAttrs = new Map<Element, Map<string, { original: string; translated: string }>>();

function restoreOriginals() {
  translating = true;
  try {
    for (const [node, pair] of originalText) {
      // Only restore nodes still showing our translation; if React has
      // since written new content into the node, leave that content alone.
      if (node.isConnected && node.data === pair.translated) node.data = pair.original;
    }
    for (const [el, attrs] of originalAttrs) {
      if (!el.isConnected) continue;
      for (const [attr, pair] of attrs) {
        if (el.getAttribute(attr) === pair.translated) el.setAttribute(attr, pair.original);
      }
    }
  } finally {
    translating = false;
    originalText.clear();
    originalAttrs.clear();
  }
}

function translateNode(root: Node) {
  if (prefs.lang !== "en" || translating) return;
  translating = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let n: Node | null;
    while ((n = walker.nextNode())) nodes.push(n as Text);
    for (const t of nodes) {
      if (/[\u0600-\u06FF]/.test(t.data)) {
        const out = translateText(t.data);
        if (out !== t.data) {
          originalText.set(t, { original: t.data, translated: out });
          t.data = out;
        }
      }
    }
    const els = (root instanceof Element ? [root, ...root.querySelectorAll("[aria-label],[placeholder],[title]")] : []);
    for (const el of els) {
      for (const attr of ["aria-label", "placeholder", "title"]) {
        const v = el.getAttribute?.(attr);
        if (v && /[\u0600-\u06FF]/.test(v)) {
          const out = translateText(v);
          if (out !== v) {
            if (!originalAttrs.has(el)) originalAttrs.set(el, new Map());
            originalAttrs.get(el)!.set(attr, { original: v, translated: out });
            el.setAttribute(attr, out);
          }
        }
      }
    }
  } finally {
    translating = false;
  }
}

export function startDomTranslation() {
  if (observer) observer.disconnect();
  if (prefs.lang !== "en") {
    restoreOriginals();
    return;
  }
  translateNode(document.body);
  observer = new MutationObserver((mutations) => {
    if (translating) return;
    for (const m of mutations) {
      if (m.type === "characterData") translateNode(m.target);
      else m.addedNodes.forEach((node) => translateNode(node));
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}
