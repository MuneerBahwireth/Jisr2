# جِسر الموحّدة | JISR Unified Platform

منصة عربية موحّدة لربط الخريجين بسوق العمل عبر **إثبات الكفاءة العملية (Proof of Competence)** بدلاً من شرط الخبرة السابقة: مهام عملية متجددة (30 دقيقة) بضوابط موثوقية، دفاع فوري عن الكود (60 ثانية)، تقييم معياري عبر **Google Gemini (`@google/genai`)**، تأهّل حتمي عند **70 من 100**، مسار علاجي وقفل زمني منظم عند عدم الاجتياز، وسوق فرص حقيقي للشركات على **Supabase PostgreSQL**.

## البنية المعمارية (Monorepo — npm workspaces)

```text
JISR-Unified/
├── backend/                     # Express 5 + Supabase PostgreSQL + Google Gemini (@google/genai) + Zod
│   ├── src/
│   │   ├── app.js               # المسارات المحمية، المصادقة، RBAC، Rate Limiting، والتحقق بـ Zod
│   │   ├── ai.js                # محرك Google Gemini الموحّد (4 عمليات مهيكلة + Fallback حتمي)
│   │   ├── rulesEngine.js       # القواعد الحتمية (عتبة 70، الموثوقية، القفل الزمني، التحقق)
│   │   ├── validators.js        # مخططات Zod لجميع المدخلات
│   │   ├── store.js             # طبقة Supabase وRPCs الذرية
│   │   ├── config.js            # قراءة متغيرات البيئة بأمان
│   │   ├── deployment.js        # تطبيع ALLOWED_HOSTS و ALLOWED_ORIGINS من البيئة فقط
│   │   └── index.js             # نقطة تشغيل خادم Node المستمر
│   ├── index.js                 # نقطة التصدير لبيئات Serverless
│   ├── supabase/migrations/     # الترحيلات العلائقية الموحّدة وبيانات التأسيس (RLS صارم)
│   ├── scripts/                 # migrate.js و check-db.js
│   └── tests/                   # اختبارات الوحدة (rulesEngine, ai, security/validation)
├── frontend/                    # مساحة الواجهة (تُستكمل في المرحلة الثانية)
└── scripts/                     # أدوات التشغيل المحلية
```

## الإعداد والتشغيل السريع

```bash
npm install
cp backend/.env.example backend/.env
# املأ إعدادات Supabase و GEMINI_API_KEY في backend/.env
npm run db:migrate
npm run db:check
npm test
npm run dev:backend
```

## الأمان والضوابط المعتمدة
- **عدم قبول البرومبت من العميل (Zero Prompt Injection):** تُقرأ حقول `system_prompt` و`rubric_criteria` دائماً من جدول `jisr_specializations` في Supabase.
- **RLS صارم:** جميع الجداول والدوال محجوبة عن `public` و`anon` و`authenticated` ولا تُنفّذ إلا عبر الخادم (`service_role`).
- **مصادقة آمنة:** تجزئة كلمات المرور بـ `scrypt` ومقارنة محمية بـ `timingSafeEqual` مع فحص طول البايتات، وجلسات SHA-256 في كوكي `HttpOnly`.
- **أدوار RBAC:** `graduate` و`company` و`admin`.
