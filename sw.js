/*
 * عامل الخدمة لتطبيق «الموظفين».
 * الفكرة: التطبيق يفتح من غير نت بشاشة واضحة، وأي نشر جديد يبان على طول.
 * عشان كده التنقل (الصفحة نفسها) بيقرا من الشبكة الأول، والكاش بيبقى خطة احتياطية بس.
 * ملفات الـassets أسماؤها فيها بصمة البيلد، فتنكيشها آمنة ومش بتخفي أي نشر جديد.
 */
const VERSION = 'v1';
const SHELL = `mawzafin-shell-${VERSION}`;
const RUNTIME = `mawzafin-runtime-${VERSION}`;
const OFFLINE_URL = './offline.html';
const PRECACHE = ['./offline.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(SHELL);
        await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key !== SHELL && key !== RUNTIME).map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;   // السيرفر بتاع البيانات: مش بنتدخل فيه

    // التنقل: الشبكة الأول، ولو وقعت النت نعرض شاشة «مفيش اتصال» بدل صفحة بيضا
    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(request);
                const cache = await caches.open(RUNTIME);
                cache.put(request, fresh.clone());
                return fresh;
            } catch (problem) {
                // النت وقع: شاشة واضحة تقول مفيش اتصال — مش صفحة بيضا ومش نسخة قديمة من التطبيق
                return (await caches.match(OFFLINE_URL)) || new Response('مفيش اتصال', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
            }
        })());
        return;
    }

    // ملفات البيلد (اسمها فيه بصمة): من الكاش، ولو مش موجودة نجيبها ونحفظها
    if (url.pathname.includes('/assets/')) {
        event.respondWith((async () => {
            const cached = await caches.match(request);
            if (cached) return cached;
            const fresh = await fetch(request);
            if (fresh.ok) {
                const cache = await caches.open(RUNTIME);
                cache.put(request, fresh.clone());
            }
            return fresh;
        })());
        return;
    }

    // الباقي (الأيقونات وصور الواجهة): كاش الأول وبيتحدّث في الخلفية
    event.respondWith((async () => {
        const cached = await caches.match(request);
        const network = fetch(request).then((fresh) => {
            if (fresh.ok) {
                caches.open(RUNTIME).then((cache) => cache.put(request, fresh.clone())).catch(() => {});
            }
            return fresh;
        }).catch(() => cached);
        return cached || network;
    })());
});
