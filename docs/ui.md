# SceneNote · Arayüz sözleşmesi

Sahibi: Çağrı · Son güncelleme: 17 Aralık 2026

Bu belge dört ekranın dosyalarını, ekranlar arası geçişleri ve diğer modüllerin bağlanacağı HTML seçicilerini tanımlar. Kural: **seçiciyi Çağrı değiştirir, onu kullanan davranışı modül sahibi yazar.** Bir seçiciye ihtiyaç duyarsan bu belgeye ekleme isteği aç; HTML'i kendin değiştirme.

Arayüz metinleri İngilizcedir. Belgeler Türkçedir.

## Ekranlar ve geçişler

| Dosya | Ekran | Oturum | Yüklenen modüller |
|---|---|---|---|
| `index.html` | Sign in / Create account | Gerekmez | `js/auth.js` |
| `diary.html` | My Diary | Gerekir | `js/auth.js`, `js/diary.js`, `js/diary-actions.js` |
| `movie.html` | Add movie / Edit movie (`?id=<uuid>`) | Gerekir | `js/auth.js`, `js/form.js` |
| `recommendations.html` | Recommendations | Gerekir | `js/auth.js`, `js/recommendations.js` |

```mermaid
flowchart LR
  A["index.html<br/>Sign in / Create account"] -->|giriş başarılı| B["diary.html<br/>My Diary"]
  B -->|Add movie| C["movie.html<br/>Add movie"]
  B -->|karttaki Edit| D["movie.html?id=…<br/>Edit movie"]
  C -->|Save movie · Cancel| B
  D -->|Save movie · Cancel| B
  B <-->|gezinme| E["recommendations.html<br/>Recommendations"]
  E -->|Add movie| C
  B & C & D & E -->|Sign out| A
```

- Oturumu olmayan kullanıcı korunan bir sayfayı açarsa `auth.js` onu `index.html`'e gönderir.
- Oturumu olan kullanıcı `index.html`'i açarsa `auth.js` onu `diary.html`'e gönderir.
- Kayıt ya da düzenleme başarılı olunca `form.js` kullanıcıyı `diary.html`'e döndürür ve aşağıdaki flash mesajını bırakır.

Modüller her sayfanın sonunda, yukarıdaki tablodaki sırayla `type="module"` olarak yüklenir. Bu yüzden sayfaları `file://` ile değil yerel sunucuyla açın (README · Getting started):

```bash
python -m http.server 5500     # Windows
python3 -m http.server 5500    # macOS / Linux
# http://localhost:5500
```

## Ortak işaretler

| Seçici | Nerede | Anlamı | Kullanan |
|---|---|---|---|
| `body[data-page]` | Tüm sayfalar | `auth`, `diary`, `movie`, `recommendations` | Herkes |
| `body[data-auth="required"]` | Korunan üç sayfa | Oturum yoksa yönlendir | Cihad |
| `#nav-user-email` | Üst çubuk | Oturumdaki e-posta (masaüstünde görünür) | Cihad |
| `#sign-out` | Üst çubuk | Çıkış düğmesi | Cihad |

### Durum alanları

Yükleniyor, boş ve hata gibi durumlar ayrı elemanlardır ve `hidden` özniteliğiyle açılıp kapanır. Aynı anda bir ekranda tek durum görünür.

```js
el.hidden = false; // göster
el.hidden = true;  // gizle
```

### Mesaj alanları

Her ekranda bir mesaj alanı vardır: `.sn-message`, başta `hidden`. Mesaj göstermek için:

```js
el.textContent = 'Movie deleted.';
el.dataset.tone = 'success'; // success | error | info
el.hidden = false;
```

Panoda ekran okuyucu duyurusu ayrı bir elemandadır: `#diary-live` (`role="status"`, görünmez, sayfada hep durur). `diary.js`, `#diary-message` değişince metni oraya kopyalar. Sen yalnız `#diary-message`'a yaz, `#diary-live`'a dokunma. Diğer ekranlarda `role="status"` mesaj alanının kendisindedir.

Metin kuralları: eylem ile sonucu aynı kelimeyi kullanır (Save movie → "Movie saved.", Delete movie → "Movie deleted."). Hata mesajı ne olduğunu ve ne yapılacağını söyler, özür dilemez.

### Sayfalar arası flash mesajı

`form.js` kayıttan sonra yönlendirmeden önce şunu yazar; `diary.js` panoyu açınca okur, `#diary-message`'da gösterir ve siler:

```js
sessionStorage.setItem('sn:flash', JSON.stringify({ text: 'Movie saved.', tone: 'success' }));
```

### Oturum sinyalleri (Cihad · `auth.js`)

Korunan sayfalardaki modüller oturumu bu sinyallerle öğrenir. Böylece kimse `auth.js`'i doğrudan içe aktarmak zorunda kalmaz.

| Ne zaman | `auth.js` ne yapar |
|---|---|
| Korunan sayfada oturum doğrulanınca | Önce `document.body.dataset.session = 'ready'`, sonra `document.dispatchEvent(new Event('sn:session-ready'))` |
| Çıkış başarılı olunca, yönlendirmeden önce | `document.dispatchEvent(new Event('sn:signed-out'))` |
| Sayfa geri tuşuyla önbellekten açılınca (`pageshow` olayında `event.persisted`) | Oturumu yeniden kontrol eder, oturum yoksa `index.html`'e gönderir |

Öznitelik, olay diğer modüller dinlemeye başlamadan gelirse kaybolmasın diye vardır. Oturum yoksa ikisini de yapma, doğrudan yönlendir.

## Ekran seçicileri

### `index.html` · Sign in / Create account (Cihad)

| Seçici | Eleman |
|---|---|
| `#signin-form` | Giriş formu (`email`, `password`) |
| `#signin-email`, `#signin-password` | Giriş alanları |
| `#signup-form` | Kayıt formu (`email`, `password`) |
| `#signup-email`, `#signup-password` | Kayıt alanları (şifre en az 6 karakter) |
| `#signin-submit`, `#signup-submit` | Gönder düğmeleri |
| `#auth-message` | Mesaj alanı (iki sekme için ortak) |

Sekme geçişini Bootstrap yapar. Gönderim sırasında formun `fieldset`'ini `disabled` yap. Düğme bu sürede kendiliğinden "Signing in…" / "Creating account…" yazar ve dönen simge gösterir. Düğme metnini koddan değiştirme. İş bitince `disabled`'ı kaldır.

```js
const fieldset = form.querySelector('fieldset');
fieldset.disabled = true;
try { /* Supabase çağrısı */ } finally { fieldset.disabled = false; }
```

Sekme değişince eski mesaj diğer forma ait görünmesin diye `#auth-message`'ı gizle:

```js
document.querySelectorAll('[data-bs-toggle="pill"]').forEach((tab) =>
  tab.addEventListener('shown.bs.tab', () => { message.hidden = true; }));
```

Önerilen mesajlar (yukarıdaki metin kurallarına uyar):

| Durum | `data-tone` | Metin |
|---|---|---|
| E-posta ya da şifre yanlış | `error` | Email or password is incorrect. Check both and try again. |
| Bu e-postayla hesap var | `error` | This email already has an account. Sign in instead. |
| Bağlantı yok | `error` | Couldn't reach SceneNote. Check your connection and try again. |
| Kayıt oldu, e-posta onayı gerekiyor | `success` | Account created. Confirm it from your email, then sign in. |

Giriş başarılıysa mesaj gösterme, doğrudan `diary.html`'e yönlendir.

### `diary.html` · My Diary (Çağrı, İdil, Cihad)

| Seçici | Eleman | Kullanan |
|---|---|---|
| `#diary-count` | "3 films logged" sayacı | Çağrı |
| `#diary-filters` | Arama formu (`role="search"`) | İdil |
| `#search-input` | Başlık araması | İdil |
| `#genre-filter` | Tür seçimi; `""` = tüm türler | İdil |
| `[data-action="clear-filters"]` | Araç çubuğundaki ve boş sonuçtaki temizleme düğmeleri | İdil |
| `#diary-loading` | Yükleniyor durumu | Çağrı |
| `#diary-error`, `#diary-retry` | Yükleme hatası ve yeniden deneme | Çağrı |
| `#diary-empty` | Günlük boş | Çağrı |
| `#diary-no-results`, `#no-results-text` | Arama eşleşmedi | Çağrı, İdil |
| `#diary-list` | Kart listesi | Çağrı |
| `#entry-card-template` | Kart şablonu (`<template>`) | Çağrı |
| `#diary-message` | Mesaj alanı | Herkes |
| `#diary-live` | Mesajın ekran okuyucu kopyası | Yalnız Çağrı |
| `#delete-modal` | Silme onayı (Bootstrap modal) | İdil |
| `#delete-modal-title` | Onayda gösterilen film adı | İdil |
| `#delete-confirm` | Onay düğmesi | İdil |

Durumları `diary.js` yönetir. Sayfa `#diary-loading` açık olarak gelir. Kayıtlar gelince ya kartlar (`#diary-list`) ya da `#diary-empty` görünür. Okuma başarısız olursa `#diary-error` görünür, `#diary-retry` yeniden dener. Arama çubuğu (`#diary-filters`) yalnız kartlar ya da `#diary-no-results` görünürken açıktır. Yükleniyor, hata ve boş günlük durumlarında gizlidir.

Arama ve tür filtresini `diary.js`, İdil'in `search.js` modülüyle bağlar (`attachDiaryFilters`, `filterEntries`, `noResultsText`). `search.js` için ayrı `<script>` etiketi gerekmez. Filtre yalnız hangi kartların çizildiğini değiştirir, kart çizimi aynıdır:

| Günlük | Filtreye uyan | Görünen | Metin |
|---|---|---|---|
| Boş | – | `#diary-empty`, arama çubuğu gizli | "No films yet" |
| Dolu | Var | `#diary-list` | – |
| Dolu | Yok | `#diary-no-results`, arama çubuğu açık | "No matches" ve `noResultsText()` |

`#diary-count` filtreden etkilenmez, günlüğün tamamını sayar. Bulunan film sayısı `#diary-live` ile ekran okuyucuya duyurulur. Çıkışta arama alanları da temizlenir.

`diary.js` önce `sn:session-ready` sinyalini bekler, sonra `listEntries()`'i çağırır. Kayıtları izleme tarihine göre yeniden eskiye sıralar, aynı gün eklenenlerde son ekleneni öne alır. Bu yüzden `listEntries()`'in sırası önemli değil. `sn:signed-out` gelince kartları, sayacı ve mesajı siler. Geri tuşuyla önbellekten açılan pano listeyi yeniden ister. Geç gelen bir yanıt, çıkıştan sonra kart çizmez.

Örnek kayıt modu yalnız geliştirme içindir: `js/auth.js` sayfada değilken ve `js/entries.js` yüklenemezken pano örnek kayıtları gösterir, durumlar da adresle tek tek açılır (`diary.html?preview=loading`, `?preview=empty`, `?preview=error`). Teslim edilen sürümde iki modül de yüklü olduğu için bu mod kapalıdır. `entries.js` yüklenemezse örnek veri değil hata durumu görünür.

Kart yapısı (`#entry-card-template` içinden çoğaltılır):

| Seçici | İçerik |
|---|---|
| `article.ticket[data-entry-id][data-genre]` | Kartın kendisi. `data-genre` koçan rengini seçer. |
| `[data-field="rating"]` | Puan (1–10) |
| `[data-field="genre"]` | Tür adı |
| `[data-field="watched_on"]` | İzleme tarihi (`time[datetime]`) |
| `[data-field="title"]` | Başlık |
| `[data-field="release_year"]` | Çıkış yılı |
| `[data-field="note"]` | Not; metni boş bırakılırsa CSS elemanı gizler |
| `a[data-action="edit"]` | `movie.html?id=<id>` bağlantısı |
| `button[data-action="delete"]` | Silme düğmesi |

Aynı `data-field` bir kartta birden fazla yerde olabilir. Örneğin başlık, Edit ve Delete düğmelerinde ekran okuyucu için tekrar yazılır. Bu yüzden `querySelectorAll` ile hepsini doldur.

İdil'in `diary-actions.js` dosyası `#diary-list` üzerinde tek bir `click` dinleyicisi kullanır ve kimliği `event.target.closest('.ticket').dataset.entryId` ile okur. Kartlar yeniden çizildiğinde dinleyici çalışmaya devam eder.

Silme akışında iş bölümü: pencereyi açmak, `deleteEntry(id)`'i çağırmak, kartın `<li>`'sini kaldırmak ve mesajı yazmak `diary-actions.js`'in işidir. Odağı ve mesajın görünürlüğünü `diary.js` yönetir:

| Durum | Kartlar | Odak | Mesaj |
|---|---|---|---|
| Keep movie, ×, Esc ya da dışarı tıklama | Hepsi kalır | Aynı kartın Delete düğmesi | Yok |
| Silindi | Yalnız seçilen kart gider | Yerine gelen kartın Edit bağlantısı; son kartsa bir önceki; günlük boşaldıysa Add movie | "Movie deleted." 6 saniye üst çubuğun altında sabit kalır |
| Silinemedi | Hepsi kalır | Aynı kartın Delete düğmesi | Hata, sonraki eyleme kadar sabit kalır |

Bunun çalışması için kart, pencere kapanmadan (`hidden.bs.modal`) önce kaldırılmalıdır.

`#diary-list`'ten bir `<li>` kaldırılınca `diary.js` kaydı kendi listesinden de düşürür, sayacı ve durumu yeniler. Böylece filtre açıkken silinen kart filtre temizlenince geri gelmez. Görünen tek kart silindiyse "No films yet" değil "No matches" görünür ve odak Clear filters düğmesine gider.

### `movie.html` · Add movie / Edit movie (İdil)

| Seçici | Eleman |
|---|---|
| `#form-title` | Başlık: "Add movie" / "Edit movie" |
| `#movie-form` | Form |
| `#movie-fields` | Tüm alanları saran `fieldset`; kayıt sırasında `disabled` |
| `#title` | `name="title"`, zorunlu |
| `#release_year` | `name="release_year"`, 1888–2100 |
| `#genre` | `name="genre"`, tek tür |
| `#watched_on` | `name="watched_on"`, tarih |
| `#rating` | `name="rating"`, 1–10 tamsayı |
| `#note` | `name="note"`, isteğe bağlı, en fazla 280 karakter |
| `#<alan>-error` | Alanın altındaki hata metni (`.invalid-feedback`) |
| `#form-submit` | "Save movie" (ekleme ve düzenlemede aynı) |
| `#form-message` | Mesaj alanı |

Alan adları veritabanı sütunlarıyla birebir aynıdır, bu yüzden `new FormData(form)` doğrudan `createEntry(fields)`'e uyar. `FormData` değerleri metin döner; `release_year` ve `rating`'i sayıya çevir.

Formda `novalidate` var: tarayıcının kendi baloncukları çıkmaz, doğrulamayı `form.js` yapar. HTML'deki `required`, `min`, `max`, `step` ve `maxlength` öznitelikleri `checkValidity()` için duruyor. Hata göstermek için alana `is-invalid` sınıfını ekle ve metni `#<alan>-error`'a yaz; metin varken görünür, boşaltınca kaybolur.

### `recommendations.html` · Recommendations (İdil)

| Seçici | Eleman |
|---|---|
| `#rec-heading` | "Picked for you" ya da varsayılan listede "Start with these". Modül yazana kadar "Your next film" durur. |
| `#rec-reason` | Gerekçe, ör. "Because you rated Sci-Fi highly." Varsayılan listede "You haven’t rated a movie 8 or higher yet." Modül yazana kadar boştur. |
| `#rec-note` | "Suggested movies you have not logged yet." Sabit metindir, CSS yalnız `#rec-list` görünürken gösterir. Koddan dokunma. |
| `#rec-loading`, `#rec-error`, `#rec-empty` | Durumlar |
| `#rec-list` | Öneri kartları |
| `#rec-card-template` | Kart şablonu: `article.ticket.ticket--uncut[data-genre]`, `[data-field="title"]`, `[data-field="release_year"]`, `[data-field="genre"]`. "From starter catalog" satırı şablonda sabittir. |
| `#rec-message` | Mesaj alanı |

Sayfa `#rec-loading` açık, liste boş ve gizli olarak gelir. Yüklenirken ve hata durumunda ekranda tür gerekçesi görünmez:

| Durum | Başlık | Gerekçe | Görünen |
|---|---|---|---|
| Yükleniyor | Your next film | – | `#rec-loading` |
| 8+ puanlı tür var | Picked for you | Because you rated … highly. | 1–3 kart ve `#rec-note` |
| 8+ puan yok | Start with these | You haven’t rated a movie 8 or higher yet. | 1–3 kart ve `#rec-note` |
| Katalog tükendi | Yukarıdaki ikisinden biri | Yukarıdaki ikisinden biri | `#rec-empty`, "You’ve seen them all" |
| Okuma başarısız | Your next film | – | `#rec-error` ve sayfayı yeniden açan "Try again" |

Gerekçe satırı `role="status"` taşır: modül metni yazınca ekran okuyucu gerekçeyi duyurur.

## Türler

Formdaki, filtredeki ve katalogdaki tür değerleri aynı yazımı kullanır. Veritabanına bu metinler kaydedilir:

`Action` · `Animation` · `Comedy` · `Documentary` · `Drama` · `Horror` · `Romance` · `Sci-Fi` · `Thriller`

Yeni tür eklemek için bu listeyi, iki `<select>`'i ve `css/app.css` içindeki koçan rengini birlikte güncelle.

## Veri arayüzü (Cihad · `js/entries.js`)

Ekip planındaki sözleşme. Tümü asenkron ve adlandırılmış dışa aktarımdır (`export async function listEntries() { … }`). `diary.js` modülü `import('./entries.js')` ile yükler.

| İşlev | Sonuç |
|---|---|
| `listEntries()` | Oturum sahibinin kayıtları, dizi |
| `getEntry(id)` | Kayıt ya da `null` |
| `createEntry(fields)` | Oluşan kayıt; başarısızsa hata fırlatır |
| `updateEntry(id, fields)` | Güncel kayıt; başarısızsa hata fırlatır |
| `deleteEntry(id)` | Başarısızsa hata fırlatır |

Alanlar: `id`, `user_id`, `title`, `release_year`, `genre`, `watched_on`, `rating`, `note`, `created_at`. `user_id` oturumdan gelir, formdan gönderilmez.

## Görsel dil

- Günlük kaydı bir sinema bileti koçanıdır. Koçan rengi türü, koçandaki büyük sayı puanı gösterir.
- Öneri kartı kesilmemiş bilettir ("ADMIT ONE"): henüz izlenmemiş film.
- Yazı tipleri: başlıklar Big Shoulders Display, metin Instrument Sans, tarih ve sayılar DM Mono.
- Ana eylem rengi mor (`--sn-violet`), gezinme koyu lacivert (`--sn-ink`).
- 768 pikselin altında gezinme alt sekme çubuğuna iner ve kartlar tek sütun olur.

## Kabul sonuçları (8. gün · FR-06, FR-07)

Birleşik sürümde, gerçek tarayıcıda ve oturum açmış hesapla denenir. İdil'in [docs/features.md](features.md) 8. bölümündeki listeyle aynı oturumda yürütülebilir. Satır numaraları o listeye atıf yapıyorsa "İdil #" diye yazılır.

- Sürüm: `git rev-parse --short HEAD` → …
- Tarayıcı ve hesap: …
- 390 px: geliştirici araçlarında cihaz araç çubuğu, Responsive 390 × 844. 1280 px: normal pencere.
- "Gözlenen" sütununa "Geçti" ya da "Kaldı: ne oldu → sahibi" yazılır.

### FR-06 · Responsive gezinme

| # | Ekran | Genişlik | Adım | Beklenen | Gözlenen |
|---|---|---|---|---|---|
| 1 | `index.html` | 1280 | Oturum açmadan aç | İki sütun: solda tanıtım, sağda Sign in / Create account. Yatay kaydırma yok. | Geçti · Edge, 17 Ara |
| 2 | `index.html` | 390 | Oturum açmadan aç | Tek sütun: tanıtım üstte, form altta. Sekmeler, alanlar ve Sign in düğmesi kesilmeden sığar. | Geçti · Edge, 17 Ara |
| 3 | `diary.html` | 1280 | A ile giriş yap | Üst çubukta My Diary, Add movie, Recommendations, e-posta ve Sign out. Başlığın yanında Add movie düğmesi. Kartlar yan yana. | |
| 4 | `diary.html` | 390 | Aynı pano | Bağlantılar üç sekmeli alt çubuğa iner. E-posta gizlenir, Sign out üstte kalır. Başlıktaki Add movie gizlenir. Kartlar tek sütundur ve son kart alt çubuğun arkasında kalmaz. Yatay kaydırma yok. | |
| 5 | `diary.html` | 390 | Ekle: "Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb", 1964, Comedy, 280 karakterlik not | Başlık ve not kart içinde alt satıra kayar. Kart ve sayfa taşmaz. | |
| 6 | `movie.html` | 390 | Add movie aç | Year ile Genre yan yana, diğer alanlar tam genişlikte. Save movie ve Cancel görünür. | |
| 7 | `recommendations.html` | 390 | Drama önerilerini aç (İdil #12) | Kartlar tek sütun. "Manchester by the Sea" kart içinde kalır. Her kartta başlık, yıl ve tür var. | |
| 8 | `recommendations.html` | 1280 | Aynı ekran | Kartlar yan yana. Gerekçe ve "Suggested movies you have not logged yet." görünür. | |

### Klavye (1280 px, fare kullanmadan)

| # | Ekran | Adım | Beklenen | Gözlenen |
|---|---|---|---|---|
| 9 | Korunan herhangi bir sayfa | Sayfayı aç, bir kez Tab'a bas | "Skip to content" görünür. Enter odağı ana içeriğe taşır. | |
| 10 | `index.html` | Tab ile Create account sekmesine geç, B hesabını oluştur ya da B ile giriş yap | Sekme klavyeyle değişir. Odak halkası her adımda görünür. Enter formu gönderir. | |
| 11 | `diary.html` → `movie.html` | Tab ile Add movie, formu doldur, Enter | "Movie saved." ile panoya dönülür. | |
| 12 | `diary.html` | Arama alanına `arr` yaz, türü ok tuşlarıyla seç, Clear filters'a Tab ve Enter | Liste süzülür, temizleyince geri gelir. Odak kaybolmaz. | |
| 13 | `diary.html` | Bir kartta Delete'e Tab ve Enter, sonra Esc | Pencere açılır, Esc ile kapanır, odak aynı Delete düğmesine döner. | |
| 14 | Üst çubuk | Tab ile Recommendations'a git, Enter | Öneriler açılır, bulunulan sayfanın bağlantısı vurgulu. | |

### FR-07 · Doğrulama ve mesajlar (arayüz tarafı)

| # | Ekran | Genişlik | Adım | Beklenen | Gözlenen |
|---|---|---|---|---|---|
| 15 | `movie.html` | 390 | Boş başlık ve puan 11 ile kaydet. Sonra puanı 0 ve 7.5 yap. | Hata metni alanın altında kırmızı. Odak ilk hatalı alana gider ve üst çubuğun arkasında kalmaz. Kayıt oluşmaz. | |
| 16 | `diary.html` | 390 | Bir filmi kaydet | Yeşil "Movie saved." mesajı. | |
| 17 | `diary.html` | 390 | Listenin altındaki bir kartı sil, Delete movie | "Movie deleted." 6 saniye üst çubuğun altında sabit kalır, sonra kaybolur. | |
| 18 | `movie.html`, `diary.html` | 390 | Çevrimdışıyken kaydet ve sil (İdil #19–20) | Kırmızı hata mesajı, başarıdan rengi ve metniyle ayrılır, sonraki eyleme kadar kalır. | |
