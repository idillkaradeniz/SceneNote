# SceneNote · Veri ve oturum sözleşmesi

Sahibi: Cihad · Son güncelleme: 17 Aralık 2026

Bu belge `movie_entries` tablosunu, erişim kurallarını (RLS), oturum modülünü ve diğer modüllerin kullandığı veri arayüzünü tanımlar. Ekran seçicileri için `docs/ui.md`, form ve öneri kuralları için `docs/features.md` geçerlidir.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `supabase/migrations/20261210000000_create_movie_entries.sql` | Tablo, kısıtlar, izinler ve RLS kuralları |
| `supabase/tests/rls_check.sql` | İki hesapla sahiplik denemesi (yerel Postgres veya Supabase SQL Editor) |
| `supabase/tests/live_rls_check.mjs` | Aynı sahiplik denemesi, gerçek Supabase projesinde iki hesapla (gün 8) |
| `js/config.js` | Supabase proje URL'si ve yayınlanabilir (publishable / anon) anahtar |
| `js/client.js` | Tek Supabase istemcisi (`getClient()`) |
| `js/auth.js` | Kayıt, giriş, çıkış, korunan sayfa kontrolü, üst çubuktaki e-posta |
| `js/entries.js` | Veri arayüzünün beş işlevi. `js/data.js` (İdil) her işlevi aynı adla buraya yönlendirir. `entries-mock.js` yalnız testlerde kullanılır. |

## `movie_entries` tablosu

| Alan | Tip | Kim yazar | Kural |
|---|---|---|---|
| `id` | `uuid` | veritabanı | Birincil anahtar, `gen_random_uuid()` |
| `user_id` | `uuid` | oturum | `auth.users(id)`'ye bağlı, varsayılanı `auth.uid()`. Formdan gönderilmez. Kullanıcı silinince kayıtları da silinir. |
| `title` | `text` | form | Boş olamaz, en fazla 200 karakter |
| `release_year` | `integer` | form | 1888–2100 |
| `genre` | `text` | form | Tek değer: `Action`, `Animation`, `Comedy`, `Documentary`, `Drama`, `Horror`, `Romance`, `Sci-Fi`, `Thriller` |
| `watched_on` | `date` | form | `YYYY-MM-DD` |
| `rating` | `integer` | form | 1–10 tamsayı |
| `note` | `text` | form | İsteğe bağlı (`null` olabilir), en fazla 280 karakter |
| `created_at` | `timestamptz` | veritabanı | Eklemede `now()` |

Formdaki kurallar (`js/form.js`) kullanıcıya mesaj göstermek içindir. Tablodaki `check` kısıtları aynı kuralların son savunmasıdır. Biri değişirse diğeri de güncellenir. Tür listesi değişirse `docs/ui.md`'deki tür listesiyle birlikte yeni bir migration yazılır.

## Erişim kuralları (RLS)

- Tabloda RLS açıktır. Oturumsuz istemci (`anon`) tabloya hiç erişemez, tüm yetkileri geri alınmıştır.
- Oturumlu kullanıcı (`authenticated`) yalnız `user_id = auth.uid()` olan satırları **okur, ekler, günceller ve siler**.
- Güncellemede hem eski satır hem yeni satır oturumla eşleşmelidir. Bir kullanıcı kendi kaydını başkasına devredemez.
- Güncelleme yetkisi yalnız form alanlarındadır (`title`, `release_year`, `genre`, `watched_on`, `rating`, `note`). `id`, `user_id` ve `created_at` sonradan değiştirilemez.
- B kullanıcısı A'nın kaydını kimliğiyle istediğinde hata almaz, **boş sonuç** alır. Güncelleme ve silme de sıfır satırı etkiler. Bu yüzden `entries.js` etkilenen satır yoksa başarı döndürmez (gün 5).

## Veri arayüzü (`js/entries.js`, gün 4–5)

Diğer modüller bu işlevleri `js/data.js` üzerinden içe aktarır. Tümü asenkrondur.

| İşlev | Başarı | Başarısızlık |
|---|---|---|
| `listEntries()` | Oturum sahibinin kayıtları, `created_at`'e göre yeniden eskiye dizi | Hata fırlatır |
| `getEntry(id)` | Kayıt ya da bulunamazsa `null` | Hata fırlatır |
| `createEntry(fields)` | Veritabanının döndürdüğü yeni kayıt | Hata fırlatır |
| `updateEntry(id, fields)` | Güncel kayıt | Kayıt yoksa ya da başkasınınsa hata fırlatır |
| `deleteEntry(id)` | `undefined` | Kayıt yoksa ya da başkasınınsa hata fırlatır |

`fields` yalnız `title`, `release_year`, `genre`, `watched_on`, `rating`, `note` içerir. Fazladan gelen alanlar (örneğin `user_id`, `id`) atılır. `user_id` her zaman etkin oturumdan eklenir. Boş not `null` olarak kaydedilir. `release_year` ve `rating` sayıdır.

Hatalar `DataError` olarak fırlatılır. Asıl Supabase hatası `error.cause`, kodu `error.code` içindedir. Oturum yoksa `code` değeri `not_signed_in` olur ve sorgu hiç gönderilmez. Kimlik geçerli bir uuid değilse (`movie.html?id=abc`) `getEntry` sorgu göndermeden `null` döner.

`updateEntry` ve `deleteEntry` hiçbir satırı etkilemezse `code: "not_found"` ile hata fırlatır. B kullanıcısı A'nın kaydını değiştirmeye ya da silmeye çalıştığında veritabanı hata vermez, sıfır satır döner. Bu yüzden arayüz bunu asla başarılı kayıt olarak göstermez. `updateEntry`'ye form alanı içermeyen bir nesne verilirse `code: "no_changes"` ile hata fırlatır.

Sorgular RLS'ye ek olarak `user_id = oturumdaki kullanıcı` filtresiyle gönderilir. Böylece `(user_id, created_at)` indeksi kullanılır ve kod tek başına RLS'ye güvenmez.

## Oturum modülü (`js/auth.js`)

Her sayfa `<script type="module" src="js/auth.js">` ile yükler.

| Sayfa | Davranış |
|---|---|
| `index.html` (`data-page="auth"`) | Oturum varsa `diary.html`'e gönderir. Giriş başarılıysa `diary.html`'e gider. Kayıtta e-posta onayı gerekiyorsa onay mesajını gösterir, gerekmiyorsa doğrudan panoya gider. |
| `data-auth="required"` olan sayfalar | Oturum yoksa `index.html`'e gönderir. `#nav-user-email`'e e-postayı yazar. `#sign-out` oturumu kapatıp `index.html`'e döner. Başka sekmede çıkış yapılırsa ya da sayfa geri tuşuyla önbellekten açılırsa yeniden kontrol eder. Sayfa A için çizilmişken tarayıcıda B oturumu varsa (başka sekmede hesap değişti ya da hesap değiştikten sonra geri tuşuna basıldı) `sn:signed-out` gönderip sayfayı yeniden yükler. Böylece A'nın formu, kartları ya da önerileri B'ye görünmez. |

Oturum sinyalleri (`docs/ui.md` → Oturum sinyalleri): Korunan sayfada oturum doğrulanınca `body[data-session="ready"]` yazılır ve `sn:session-ready` olayı gönderilir. Çıkışta (bu sekmede ya da başka sekmede) yönlendirmeden önce `sn:signed-out` gönderilir. Oturum yoksa sinyal gönderilmez, yalnız yönlendirilir. Önizleme modunda da `sn:session-ready` gönderilir. Böylece pano sonsuza kadar beklemez, veri çağrısı "not configured" hatasıyla hata durumunu gösterir.

Kullanıcıya gösterilen mesajlar `docs/ui.md`'deki tabloyla aynıdır. Ek olarak, onaylanmamış hesapla giriş denenirse "Confirm your account from your email, then sign in." gösterilir. Onay e-postası gönderilemezse sebebi yazılır: saatlik sınır dolduysa "The hourly limit for confirmation emails is reached…", adrese izin yoksa "SceneNote can't send a confirmation email to this address…". Supabase ayarları yapılmamışsa (`js/config.js` boş) formlar "SceneNote isn't connected to its database yet…" hatasını gösterir.

## Kurulum

Ekip üyesiysen yalnız **A** bölümü yeterli: Supabase projesi hazır, ayarları repoda. **B** bölümü projeyi sıfırdan yeni bir Supabase hesabında kurmak içindir.

### A. Hazır projeyle başlatma

Gerekenler: Git, Python 3 ve internet bağlantısı. Testler için Node 22.12 veya üstü.

1. Repoyu indir ve güncel dala geç:

   ```bash
   git clone https://github.com/idillkaradeniz/SceneNote.git
   cd SceneNote
   git switch development
   ```

2. Yerel sunucuyu başlat. Terminal açık kalmalı, durdurmak için Ctrl + C.

   ```bash
   python -m http.server 5500 --bind 127.0.0.1
   ```

   macOS ve Linux'ta `python` yerine `python3` yaz.

3. Tarayıcıda `http://localhost:5500` adresini aç. `127.0.0.1` yazma: onay bağlantısı `localhost`'a döner ve oturum adrese göre saklanır. HTML dosyasını çift tıklayarak açmak da çalışmaz.
4. **Create account** ile hesap aç. E-posta onayı kapalı olduğu için doğrudan panoya geçersin.

`js/config.js` doludur, değiştirme.

#### Onay e-postası gelmiyorsa

Ortak projede e-posta onayı 17 Aralık 2026'da kapatıldı, bu yüzden onay e-postası beklenmez. Bu not, onay yeniden açılırsa ya da yeni kurulan bir projede gerekir. Supabase'in yerleşik e-posta servisi yalnız Supabase organizasyonunun üyelerine e-posta gönderir ve bütün proje için saatte 2 e-postayla sınırlıdır ([Supabase belgesi](https://supabase.com/docs/guides/auth/auth-smtp)). Çözüm, proje sahibinin (Cihad) panelde şunlardan birini yapmasıdır:

- Üyeyi **Organization → Team** sayfasından davet etmek.
- **Authentication → Sign In / Providers → Email** altında **Confirm email**'i kapatmak. Kayıt olan hemen giriş yapar, ama e-postanın o kişiye ait olduğu doğrulanmaz. Kayıtların gizliliği RLS ile korunmaya devam eder.

### B. Sıfırdan yeni Supabase projesi

1. [supabase.com](https://supabase.com) üzerinde proje oluştur.
2. **SQL Editor**'da `supabase/migrations/20261210000000_create_movie_entries.sql` dosyasının tamamını **bir kez** çalıştır. "Success. No rows returned" görünmeli. İkinci kez çalıştırılırsa `relation "movie_entries" already exists` hatası verir. Bu hata tablonun zaten kurulu olduğunu gösterir. `supabase/tests/local_auth_stub.sql` yalnız yerel Postgres içindir, Supabase'te çalıştırma.
3. İki değeri `js/config.js`'e yaz:
   - `SUPABASE_URL`: **Integrations → Data API** sayfasındaki Project URL. Yalnız `https://<proje>.supabase.co` kısmı, sonunda `/rest/v1/` olmadan.
   - `SUPABASE_PUBLISHABLE_KEY`: **Project Settings → API Keys** sayfasındaki `sb_publishable_…` anahtarı. **`service_role` / secret anahtarı asla repoya ve istemciye girmez.**
4. **Authentication → Sign In / Providers → Email** açık olmalı. **Authentication → URL Configuration → Site URL** alanına `http://localhost:5500` yaz. E-posta onayı için A bölümündeki nota bak.
5. A bölümündeki gibi sunucuyu başlat, iki deneme hesabı aç ve sahiplik kurallarını doğrula:

   ```bash
   node supabase/tests/live_rls_check.mjs
   ```

   Sonunda `All 16 checks passed.` yazmalı.

Parola, test hesabı bilgisi ve token repoya yazılmaz.

### Temiz kurulum denemesi (gün 9)

A bölümünü daha önce kullanmadığı boş bir klasörde başka bir ekip üyesi uygular. Takılan adım belgede düzeltilir.

| # | Adım | Beklenen | Gözlenen |
|---|---|---|---|
| 1 | Repoyu indirir, `development`'a geçer, `node --test` çalıştırır | Bütün testler geçer | |
| 2 | Sunucuyu başlatır, `http://localhost:5500` adresini açar | Giriş sayfası | |
| 3 | Hesap açar ya da hesabıyla girer | My Diary | |
| 4 | Bir film ekler, sayfayı F5 ile yeniler | Kayıt duruyor | |
| 5 | Çıkış yapar, `http://localhost:5500/diary.html` adresini açar | Giriş sayfası | |

Deneyen: Çağrı · Bildirildiği tarih: 17 Aralık 2026 · Sonuç: kurulum çalıştı, sorun bildirilmedi. Adımların sonuçları, işletim sistemi ve tarayıcı ayrı ayrı bildirilmediği için "Gözlenen" sütunu boş bırakıldı.

## Deneme sonuçları

| Tarih | Deneme | Ortam | Sonuç |
|---|---|---|---|
| 11 Aralık | `node --test`: 20 oturum testi (mesajlar, yönlendirme, form kilidi, çıkış, önizleme modu) ve ekibin 49 testi | Node 24 | 69/69 geçti |
| 11 Aralık | `supabase/tests/rls_check.sql`: A ve B hesapları, oturumsuz istemci, alan kısıtları | Docker `postgres:17` + `supabase/tests/local_auth_stub.sql` | Geçti ("RLS check passed"). RLS kapatılınca ve ekleme kuralı gevşetilince test hatayı yakaladı. |
| 16 Aralık | Dört sayfanın tarayıcıda açılması | Yerel sunucu, gerçek Supabase projesi | Dördü de açıldı. Konsolda kırmızı hata kontrolü **bekliyor**: `docs/features.md` bölüm 8, adım 24. |
| 12 Aralık | `node --test`: 14 veri testi (sorgu biçimi, oturumdan `user_id`, başkasının kaydı için `null`, hata ve boş sonuç) | Node 24 | 83/83 geçti |
| 13 Aralık | Canlı proje: oturumsuz istemciyle `movie_entries` okuma ve ekleme (REST) | Supabase | Reddedildi (`42501 permission denied`), beklenen sonuç. E-posta girişi açık, e-posta onayı açık. |
| 13 Aralık | `node --test`: güncelleme/silme (8 test) ve oturum sinyalleri (5 test) | Node 24 | 99/99 geçti |
| 16 Aralık | A'nın kaydını B ile kimliğinden okuma, değiştirme, silme; A adına ekleme | Gerçek Supabase projesi, `live_rls_check.mjs` | 16/16 geçti, ayrıntı gün 8 bölümünde |
| 17 Aralık | Canlı projenin herkese açık Auth ayarları (`/auth/v1/settings`) | Supabase | E-posta onayı kapalı (`mailer_autoconfirm: true`), yeni kayıt açık |
| 14–16 Aralık | Gerçek Supabase projesinde kayıt, giriş, çıkış | Supabase | A ve B hesapları açıldı, ikisiyle de giriş yapılıyor. Çıkış gün 6 tablosunda denendi. |
| 14 Aralık | `node --test`: hesap değişimi (geri tuşu ve başka sekme, 3 test) | Node 24 | 102/102 geçti |

## Hesap değişimi denemesi (gün 6)

Amaç: Aynı tarayıcıda A çıkıp B girince A'nın hiçbir verisi görünmez. Kişisel bilgi yazılmaz, hesaplar A ve B diye anılır.

Ortam: yerel sunucu (`localhost:5500`), gerçek Supabase projesi, aynı tarayıcıda iki hesap. Deneyen: Cihad.

Örnek veri: A'da Arrival (Sci-Fi, 9, not "A-note") ve Whiplash (Drama, 7). B'de Moonlight (Drama, 10, not "B-note").

| # | Adım | Beklenen | Gözlenen |
|---|---|---|---|
| 1 | A girer, panoda `ARR` arar, Sci-Fi seçer | Yalnız Arrival | Geçti (16 Aralık, arama panoya bağlandıktan sonra tekrarlandı) |
| 2 | A, Arrival'ı düzenleme sayfasında açar, panoya döner, çıkar | Giriş sayfası | Geçti (14 Aralık) |
| 3 | Aynı sekmede B girer | Yalnız Moonlight, arama kutusu boş, "A-note" yok | Geçti (14 Aralık) |
| 4 | B, geri tuşuna birkaç kez basar | A'nın düzenleme formu görünmez; sayfa yenilenir ve "This movie isn't in your diary…" ya da B'nin panosu görünür | Geçti (14 Aralık) |
| 5 | B panoyu F5 ile yeniler | Yalnız Moonlight | Geçti (14 Aralık) |
| 6 | B, öneriler sayfasını açar | Drama önerileri, Arrival/Sci-Fi gerekçesi yok | Geçti (14 Aralık) |
| 7 | B çıkar, adres çubuğuna `localhost:5500/diary.html` yazar | Giriş sayfasına gider | Geçti (14 Aralık) |
| 8 | İki sekme: ilkinde A panoda. İkincide A çıkar, B girer. İlk sekmeye dönülür | İlk sekme yenilenmiş, B'nin panosu | Geçti (14 Aralık) |

## Öneriler ve etkin oturum denemesi (gün 7)

Amaç: Öneriler yalnız oturumu açık hesabın günlüğünden hesaplanır. Öneri kuralı `docs/features.md`'dedir.

Otomatik kontrol: `tests/recommendations-session.test.js` (3 test). Sahte veritabanında iki hesabın satırları birlikte durur ve RLS yoktur. `entries.js` kullanıcı filtresini kaybederse testler başarısız olur.

Ortam: yerel sunucu (`localhost:5500`), gerçek Supabase projesi. Deneyen: Cihad.

Örnek veri: A'da Arrival (Sci-Fi, 9) ve Whiplash (Drama, 7). B'de Moonlight (Drama, 10).

| # | Adım | Beklenen | Gözlenen |
|---|---|---|---|
| 1 | A, öneriler sayfasını açar | "Because you rated Sci-Fi highly." Moon, Contact, Gattaca | Geçti (15 Aralık) |
| 2 | B, öneriler sayfasını açar | "Because you rated Drama highly." Whiplash, The Shawshank Redemption, Manchester by the Sea | Geçti (15 Aralık) |
| 3 | A, Arrival'ın puanını 7 yapar ve önerileri yeniden açar | "Start with these" The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel | Geçti (15 Aralık) |
| 4 | B, önerileri yeniler | 2. adımla aynı | Geçti (15 Aralık) |
| 5 | A, Arrival'ın puanını yeniden 9 yapar | 1. adımla aynı | Geçti (15 Aralık) |

## Canlı projede sahiplik denemesi (gün 8)

Amaç: FR-01 ve FR-03 için oturumsuz istemci, A ve B ile listeleme, okuma, ekleme, güncelleme ve silme gerçek Supabase projesinde denenir. Betik istekleri doğrudan REST API'ye gönderir ve `entries.js`'teki kullanıcı filtresini kullanmaz. Böylece yalnız veritabanı kuralları sınanır.

Çalıştırma (proje klasöründe, kendi terminalinde):

```bash
node supabase/tests/live_rls_check.mjs
```

Betik onaylanmış iki deneme hesabının e-posta ve şifresini sorar, bunları kaydetmez ve yazdırmaz. Yalnız kendi eklediği kayıtlara dokunur ve sonunda onları siler.

Ön deneme (16 Aralık): Docker'da `postgres:17` ve PostgREST ile, aynı migration üzerinde 16 kontrolün hepsi geçti. RLS kapatılınca ve silme kuralı gevşetilince betik hatayı yakaladı.

Canlı proje sonucu: 16 Aralık'ta 16/16 geçti. Çalıştıran: Cihad.

| # | Oturum | İşlem | Beklenen | Gözlenen | Sonuç |
|---|---|---|---|---|---|
| 1 | A | kendi kaydını ekler | 1 satır | 1 satır | Geçti |
| 2 | B | kendi kaydını ekler | 1 satır | 1 satır | Geçti |
| 3 | Oturumsuz | A'nın kaydını okur | Ret | Ret (`42501`) | Geçti |
| 4 | Oturumsuz | kayıt ekler | Ret | Ret (`42501`) | Geçti |
| 5 | Oturumsuz | A'nın kaydını değiştirir | Ret | Ret (`42501`) | Geçti |
| 6 | Oturumsuz | A'nın kaydını siler | Ret | Ret (`42501`) | Geçti |
| 7 | B | kayıtları listeler | Yalnız B'nin satırları | 2 satır, hepsi B'nin | Geçti |
| 8 | B | A'nın kaydını kimliğiyle okur | 0 satır | 0 satır | Geçti |
| 9 | B | A'nın kaydını değiştirir | 0 satır | 0 satır | Geçti |
| 10 | B | A'nın kaydını siler | 0 satır | 0 satır | Geçti |
| 11 | B | A adına kayıt ekler | Ret | Ret (`42501`) | Geçti |
| 12 | A | B'nin denemelerinden sonra kaydını okur | 1 satır, puan hâlâ 9 | 1 satır, puan 9 | Geçti |
| 13 | A | kaydını B'ye devreder | Ret | Ret (`42501`) | Geçti |
| 14 | A | kendi kaydını değiştirir | 1 satır, puan 7 | 1 satır, puan 7 | Geçti |
| 15 | A | kendi kaydını siler | 1 satır | 1 satır | Geçti |
| 16 | A | sildikten sonra okur | 0 satır | 0 satır | Geçti |
