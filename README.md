# حمّل مهارة بجسمك

منصة مدرب شفاف للجيم والدبكة الشامية: كاميرا وتتبع جسم على الجهاز، شرح وتصحيح وتشجيع بصوت عربي مسجل، شبح يختفي تدريجيًا حسب الإتقان، دخول بجيميل بزر Google أو تسجيل يدوي بالجيميل وكلمة المرور، وإعدادات رسوميات سلس/متوسط/قوي.

## النشر
- GitHub Pages: رابط عام للتجربة والفهرسة، والحسابات محفوظة محليًا على جهاز المستخدم إذا لم يتوفر API.
- Vercel: اربط `DATABASE_URL` لقاعدة Postgres منفصلة خاصة بهذه المنصة فقط، فتعمل الحسابات والجلسات مركزيًا عبر `/api/actions`.
- لا تستخدم قاعدة مدار ولا مساحتها ولا مشروع اللعبة.

## SEO
`robots.txt` و`sitemap.xml` وcanonical وOpen Graph وJSON-LD موجودة. بعد النشر أضف الرابط في Google Search Console واطلب فهرسة الصفحة الرئيسية.


## الدخول بجيميل (Google Identity Services)
الواجهة تعرض زر Google الرسمي؛ عند اختيار الحساب ترسل ID Token إلى `/api/actions`، والخادم يتحقق من التوقيع عبر Google JWKS ومن `iss` و`aud` و`exp` و`email_verified`، ثم يربط الحساب بـ`google_sub` الفريد ويصدر جلسة المنصة. التسجيل اليدوي يبقى متاحًا.

للتفعيل أنشئ في Google Cloud مشروعًا/عميل OAuth من نوع **Web application**، وأضف Authorized JavaScript origins:
- `https://hmbab2007-hash.github.io`
- أصل رابط Vercel النهائي (بدون مسار)، مثل `https://ghost-coach-husam.vercel.app`

ثم ضع نفس Client ID في `VITE_GOOGLE_CLIENT_ID` وقت بناء الواجهة وفي `GOOGLE_CLIENT_ID` على خادم Vercel. إذا بقيت الواجهة على GitHub Pages، ضع `VITE_API_URL` على رابط `/api/actions` في Vercel وقت البناء حتى يتحقق الخادم من التوكن؛ لا تتحقق الواجهة وحدها أبدًا.
