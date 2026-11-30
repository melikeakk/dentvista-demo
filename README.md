# Dentvista — WhatsApp Yapay Zekâ Randevu Asistanı

Hasta **kliniğin kendi WhatsApp numarasına** yazar → yapay zekâ tedaviyi ve günü sorar → **Google Takvim'deki boş saatleri** önerir → onay alıp randevuyu takvime kaydeder → kliniğe bildirim gider → randevudan 1 gün önce hastaya otomatik hatırlatma gider. Hiçbir adımda bir insanın cevap vermesi beklenmez.

**Tek demo linki:** `https://<proje-adın>.vercel.app`
- `/` → web sitesi. Tüm "WhatsApp'tan Randevu" butonları, tedavi kartları ve randevu formu hastayı hazır mesajla WhatsApp'a yönlendirir.
- `/whatsapp` → hastanın WhatsApp ekranı + kliniğin takvim/bildirim paneli (yapay zekâ asistanı).
- Canlıya geçince `index.html` içinde `const DEMO = true` satırını `false` yap: butonlar artık kliniğin gerçek WhatsApp sohbetini açar (`wa.me/905444387889?text=...`).

```
index.html              → Web sitesi (WhatsApp'a yönlendiren butonlarla)
whatsapp.html           → WhatsApp yapay zekâ asistanı demosu (telefon + bilgisayar uyumlu)
api/demo-chat.js        → Demo sayfasındaki sohbeti gerçek yapay zekâ ile yanıtlar (sahte takvim)
api/whatsapp.js         → GERÇEK sistem: WhatsApp webhook'u
api/cron-reminders.js   → GERÇEK sistem: her sabah 10:00'da yarınki hastalara hatırlatma
lib/config.js           → Klinik bilgileri, çalışma saatleri, tedaviler ve süreleri (başka klinik = sadece bu dosya)
lib/agent.js            → Yapay zekâ (Claude) + randevu kuralları
lib/google.js, store.js, wa.js, slots.js, demo-calendar.js → yardımcılar
```

---

## A) Demoyu yayına al ve kliniğe gönder (15 dk)

1. Bu klasörü GitHub'a yükle → **vercel.com → Add New → Project → Deploy**.
   (Ya da terminalde: `npm i -g vercel && vercel --prod`)
2. **Yapay zekâyı aç (önerilir):** console.anthropic.com → API Keys → anahtar oluştur.
   Vercel → Project → Settings → Environment Variables → `ANTHROPIC_API_KEY` = anahtar → **Redeploy**.
   - Anahtar varsa demo **yapay zekâ modunda** çalışır: klinik sahibi "cumartesi öğleden sonra boşluk var mı?" gibi serbestçe yazabilir.
   - Anahtar yoksa demo otomatik olarak **senaryo modu**na geçer (butonlarla ilerler). Yani her durumda açılır.
   - Anthropic konsolunda **aylık harcama limiti** koy (Settings → Limits). Linki bilen herkes deneyebildiği için güvenli olur. Varsayılan model hızlı ve ucuz olan Haiku'dur (`ANTHROPIC_MODEL` ile değiştirilebilir).
3. Vercel → Settings → Domains'ten adresi okunaklı yap: örn. `dentvista-asistan.vercel.app`
4. Linki kendi telefonunda ve bilgisayarında bir kez dene, sonra kliniğe gönder.

**Demo ne gösteriyor?**
- Solda (telefonda "Hasta" sekmesi): hastanın WhatsApp ekranı. Klinik sahibi hasta gibi yazar.
- Sağda (telefonda "Klinik ekranı" sekmesi): kliniğin takvimi (dolu saatler gri) ve bildirimler. Randevu oluşunca takvime yeşil olarak düşer; mesai dışında alındıysa "Mesai dışında alındı" etiketi çıkar.
- Sayfa Google'da görünmez (noindex) ve en altta "tanıtım demosudur" notu var.

---

## B) Klinik "evet" derse: gerçek sistemi kur (~1-2 saat)

### 1. WhatsApp (Meta)
1. developers.facebook.com → **Create App** → Business → **WhatsApp** ürününü ekle.
2. **Kliniğin numarasını bağla.** Numara şu an WhatsApp Business uygulamasında kullanılıyorsa, Meta'nın "uygulama + API birlikte kullanım" (coexistence) seçeneğini kurulum ekranında kontrol et. Bu seçenek, kliniğin telefondan yazışmaya devam ederken aynı numarada botun çalışmasını sağlar. Uygun değilse kliniğe yeni bir numara alınır.
3. Business Manager → **System User** → kalıcı erişim anahtarı (token) oluştur. Geçici token 24 saatte biter.
4. **Mesaj şablonları** (WhatsApp Manager → Message templates, kategori: *Utility*, dil: Türkçe):
   - `randevu_hatirlatma`
     > Merhaba {{1}}, yarın saat {{2}}'de Dentvista'da {{3}} randevunuz bulunuyor. Adres: Hoşdere Cad. No:149/B, Çankaya. Gelemeyecekseniz lütfen bu mesaja yanıt verin.
   - `yeni_randevu` (kliniğe bildirim)
     > Yeni randevu: {{1}} – {{2}}, {{3}}. Hasta telefonu: +{{4}}. WhatsApp asistanı tarafından takvime eklendi.
   - (isteğe bağlı) `yetkili_talebi`
     > {{1}} (+{{2}}) bir yetkiliyle görüşmek istiyor: {{3}}

   Şablon gerekiyor, çünkü WhatsApp son 24 saatte yazışma olmayan bir numaraya serbest mesaj göndermeye izin vermez.

### 2. Google Takvim
1. console.cloud.google.com → yeni proje → **Google Calendar API**'yi etkinleştir.
2. IAM → Service Accounts → hesap oluştur → Keys → **JSON anahtar indir**.
3. Kliniğin randevu takvimini (Google Takvim) aç → Ayarlar → **Belirli kişilerle paylaş** → servis hesabının e-postasını ekle → yetki: **"Etkinliklerde değişiklik yapma"**.
4. Takvim ayarlarından **Takvim kimliği**ni kopyala.

> Klinik telefonla aldığı randevuları da bu takvime girerse asistan o saatleri dolu görür ve asla çakışma olmaz. Sistemin doğru çalışmasının tek şartı budur. Klinik zaten bir randevu programı kullanıyorsa (ör. diş hekimi yazılımı) entegrasyonu ayrıca konuşulmalı.

### 3. Konuşma hafızası
Vercel → Project → **Storage → Marketplace → Upstash (Redis)** → ücretsiz planı ekle. Ortam değişkenleri otomatik eklenir.

### 4. Ortam değişkenleri (Vercel → Settings → Environment Variables)
| Değişken | Değer |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API anahtarı |
| `WHATSAPP_TOKEN` | kalıcı Meta token |
| `PHONE_NUMBER_ID` | WhatsApp → API Setup → Phone number ID |
| `VERIFY_TOKEN` | kendi uydurduğun kelime, örn. `dentvista2026` |
| `APP_SECRET` | Meta App → Settings → Basic → App Secret |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | indirdiğin JSON dosyasının **tüm içeriği** |
| `GOOGLE_CALENDAR_ID` | takvim kimliği |
| `STAFF_NUMBER` | bildirimin gideceği klinik cep numarası, örn. `905444387889` |
| `STAFF_TEMPLATE` | `yeni_randevu` |
| `STAFF_HANDOFF_TEMPLATE` | `yetkili_talebi` (isteğe bağlı) |
| `REMINDER_TEMPLATE` | `randevu_hatirlatma` |
| `CRON_SECRET` | rastgele uzun bir metin (hatırlatma görevini korur) |

Kaydettikten sonra **Redeploy**.

### 5. Webhook'u bağla
Meta → WhatsApp → Configuration → Webhook:
- Callback URL: `https://<proje-adın>.vercel.app/api/whatsapp`
- Verify token: `VERIFY_TOKEN` değeri → **Verify and save**
- Webhook fields → **messages** → Subscribe

### 6. Hastaları WhatsApp'a yönlendir
Bu link hastayı doğrudan kliniğin WhatsApp sohbetine, hazır bir mesajla götürür:
```
https://wa.me/905444387889?text=Merhaba%2C%20randevu%20almak%20istiyorum
```
Şu yerlere ekle: dentvista.com'a sabit bir "WhatsApp'tan Randevu Al" butonu, Google İşletme Profili, Instagram biyografisi, klinikteki QR kod.

### 7. Test
Kendi telefonundan kliniğin numarasına "yarın öğleden sonra muayene olmak istiyorum" yaz. Randevunun takvime düştüğünü ve `STAFF_NUMBER`'a bildirim geldiğini kontrol et.

---

## Önemli notlar
- **KVKK:** Hasta adı ve tedavi bilgisi sağlık verisi sayılabilir ve mesajlar yurt dışındaki servislerden (Meta, Anthropic, Google) geçer. Klinik, aydınlatma metnini ve gereken açık rıza akışını kendi hukuk danışmanıyla netleştirmeli. Gerekirse botun ilk mesajına kısa bir bilgilendirme ve link eklenir.
- **Tıbbi sınır:** Asistan teşhis koymaz, ilaç ya da fiyat söylemez. Acil belirtilerde 112'ye ve acil servise yönlendirir (kurallar `lib/agent.js` içinde).
- **İptal/değişiklik:** Asistan bu talepleri kliniğe "yetkili talebi" olarak iletir. İstenirse otomatik iptal ve erteleme de eklenebilir.
- **Çalışma saatleri, öğle arası, tedavi süreleri:** `lib/config.js` dosyasından değiştirilir. Klinikten teyit al (şu anki saatler Google Haritalar profilinden alındı).
