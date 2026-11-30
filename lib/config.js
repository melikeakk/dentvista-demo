// Klinik ayarları — başka bir klinik için sadece bu dosyayı değiştirmen yeterli.
const CLINIC = {
  name: "Dentvista",
  fullName: "Dentvista Ağız ve Diş Sağlığı Polikliniği",
  phoneDisplay: "0544 438 78 89",
  phoneIntl: "905444387889",
  address: "Aziziye Mah. Hoşdere Cad. No:149/B, Çankaya / Ankara",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=39.8873364,32.8473183",
  website: "https://dentvista.com",
  // 0=Pazar ... 6=Cumartesi → [açılış saati, kapanış saati]; null = kapalı
  hours: { 0: null, 1: [10, 19], 2: [10, 19], 3: [10, 19], 4: [10, 19], 5: [10, 19], 6: [10, 18] },
  // Öğle arası vb. — örn. [{ from: "13:00", to: "14:00" }]
  breaks: [],
  slotStep: 30,        // dakika — randevu başlangıç aralığı
  minLeadMinutes: 60,  // en erken kaç dakika sonrasına randevu verilsin
  maxDaysAhead: 30,    // en fazla kaç gün sonrasına randevu verilsin
};

// dur = randevunun takvimde kaplayacağı süre (dakika)
const TREATMENTS = {
  muayene:    { name: "Muayene / ilk görüşme", dur: 30 },
  implant:    { name: "İmplant", dur: 60 },
  ortodonti:  { name: "Ortodonti (diş teli / şeffaf plak)", dur: 30 },
  estetik:    { name: "Estetik diş hekimliği", dur: 60 },
  beyazlatma: { name: "Diş beyazlatma", dur: 60 },
  kanal:      { name: "Kanal tedavisi", dur: 60 },
  dolgu:      { name: "Dolgu", dur: 45 },
  protez:     { name: "Protez / kuron-köprü", dur: 45 },
  dis_eti:    { name: "Diş eti tedavisi", dur: 45 },
  cocuk:      { name: "Çocuk diş hekimliği", dur: 30 },
  cerrahi:    { name: "Diş çekimi / cerrahi", dur: 45 },
};

module.exports = { CLINIC, TREATMENTS };
