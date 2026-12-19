# Me'mor — biznesning yuragi

Tadbirkor biznesini o'zbekcha aytib beradi yoki yozadi. Me'mor esa unga ishlaydigan boshqaruv tizimini quradi, tekshiradi, internetga joylaydi va har kuni ishlatib turadi.

**Jonli:** https://memor-seven.vercel.app
**Taqdimot:** https://memor-seven.vercel.app/taqdimot/Memor-taqdimot.html

## Qanday ishlaydi

```
Egasi gapiradi
   │
   ▼
1. Intervyu       — tushunganini aytadi, 2-3 aniqlashtiruvchi savol beradi
2. Arxitektor     — biznesni "DNK"ga aylantiradi: bo'limlar, maydonlar, jarayonlar, KPI, avtomatlar, AI xodimlar
3. Tekshiruvchi   — 20 qoida bilan DNK'ni tekshiradi, xato bo'lsa arxitektorga qaytaradi
4. Joylash        — tizim ~30 soniyada internetda, QR kod bilan telefonda ochiladi
5. Muhandis       — shu biznes uchun alohida ilovani noldan yozadi (~2 daqiqa), ekranda jonli quriladi
   │
   ▼
Har kuni: AI xodimlar ish kuni, ovozli savol ("Kim menga qarzdor?"), Telegram bot, tizimni gap bilan o'zgartirish
```

## Asosiy qismlar

| Fayl | Vazifasi |
|---|---|
| `lib/dna.ts` | Biznes DNK'si: tizimning to'liq tavsifi |
| `lib/validate.ts` | Tekshiruvchi: 20 qoida |
| `lib/engine.ts` | Intervyu, arxitektor, evolyutsiya, bot, AI xodimlar |
| `lib/forge.ts` | Muhandis: har biznesga o'ziga xos ilova, jonli oqim, o'zini tekshirish va tuzatish |
| `public/memor-sdk.js` | Ilovalar uchun SDK: ma'lumot, ovoz, AI xodimlar, jonli yangilanish |
| `lib/theme.ts` | Har biznesga o'z qiyofasi (ustaxona, to'yxona, dorixona, savdo, ta'lim, logistika) |
| `lib/telegram.ts` | Telegram bot: xodim oddiy gap bilan yozadi, tizimga tushadi |
| `lib/compute.ts`, `lib/records.ts` | KPI, muddatlar, yozuvlar |
| `lib/models.ts` | AI dvigateli sozlamasi (almashtiriladi) |

O'zbekiston uchun: nasiya, avans, Click/Payme, o'zbek tili (lotin), 2026 yil qonunchiligiga oid qoidalar.

## Ishga tushirish

```bash
npm install
cp .env.example .env.local   # kalitlarni o'zingiz qo'ying
npm run dev
```

## Jamoa

Behruz, Firdavs, Otabek.
