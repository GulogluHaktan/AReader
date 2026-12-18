🇬🇧 [English](README.md) · 🇹🇷 Türkçe

# aReader

**Bilimsel makaleler için telefon odaklı okuyucu: tüm bilimde ara, herhangi bir makale bağlantısını yapıştır, temiz ve akışkan metin olarak oku, bitirince benzer makaleler öner.**

[LNReader](https://github.com/lnreader/lnreader)'dan esinlenildi; ancak hafif romanlar yerine araştırma makaleleri için. Makaleler roman sitelerinden değil, açık kaynaklardan (arXiv, Semantic Scholar, OpenAlex, açık erişimli PDF'ler) gelir. PDF'ler **telefonunuzda**, sunucu olmadan okunabilir biçime dönüştürülür.

![aReader ekranları: kütüphane, arama, okuyucu, istatistik](assets/demo.png)

*Kütüphane, genel arama, bir makalede okuyucu ve okuma istatistikleri.*

## Özet

| Problem | Yöntem | Platform | Makale |
|---|---|---|---|
| Makaleler telefonda okunması zor PDF'lerdir; bulmak için arXiv veya yayıncı sitelerine girmek gerekir | Genel arama + bağlantı yapıştırarak bulma, arXiv HTML okuyucu, cihaz üstünde PDF→metin dönüştürme (pdf.js), kütüphaneye dayalı öneriler | Android (Expo / React Native, minSdk 24); iOS derlenmeli ama test edilmedi | — (yazılım projesi) |

Özellikler:

- **Genel arama**: tüm alanlarda (Semantic Scholar, yedek olarak OpenAlex); yalnızca ücretsiz tam metni olan makaleler listelenir.
- **Bağlantı yapıştır**: arXiv, ar5iv, DOI, Semantic Scholar veya düz PDF bağlantısını arama kutusuna yapıştırın, makale doğrudan açılır.
- **Okuyucu**: tek sütun serif metin, temalar (açık / sepya / koyu), yazı boyutu, kaldığınız yeri hatırlama, çevrimdışı önbellek, şekiller, satır içi matematik (MathML) ve Özet / Yöntem / Sonuçlar / … bölümlerine atlamak için **yan panel**.
- **PDF → okunabilir dönüştürücü**: HTML sürümü olmayan makaleler ve kendi PDF'leriniz için (*Kütüphane → +*). İki sütunlu düzeni, kelime bölmelerini, üst/alt bilgileri, başlıkları ve kaynakçayı işler. Yalnızca metin: dönüştürülen PDF'lerde şekil yok.
- **Öneriler**: bir makaleyi bitirince benzerlerini önerir; *Sana Özel* sekmesi tüm kütüphanenizden öğrenir (✕ bir makaleyi gizler).
- **İstatistik**: okuma süresi, bitirilen makale sayısı, seri, 7 günlük grafik ve en çok okunanlar.

### Sistem mimarisi

```mermaid
flowchart LR
  subgraph App["aReader (Expo / React Native)"]
    UI["Ekranlar: Kütüphane · Arama · Sana Özel · İstatistik · Okuyucu"]
    DB[("SQLite: kütüphane, ilerleme,<br/>önbellek metin, okuma kaydı")]
    RD["Okuyucu WebView<br/>(stil + içindekiler + ilerleme)"]
    CV["Gizli WebView<br/>pdf.js + dönüştürücü"]
  end
  UI --> DB
  UI --> RD
  RD --> CV
  UI -->|arama, sorgu, öneri| S2["Semantic Scholar API"]
  UI -->|yedek arama / ilgili işler| OA["OpenAlex"]
  RD -->|HTML tam metin| AX["arxiv.org/html · ar5iv"]
  CV -->|ücretsiz PDF| PDF["arXiv / açık erişim PDF sunucuları"]
```

*Uygulama herkese açık API'lerle doğrudan konuşur; arka uç yoktur. pdf.js gizli bir WebView içinde çalışır, bu yüzden PDF indirildikten sonra dönüştürme çevrimdışı çalışır.*

### Akış şeması (nasıl çalışır)

```mermaid
flowchart TD
  A["Konu yaz veya bağlantı yapıştır"] --> B{"Bağlantı / DOI / arXiv no mu?"}
  B -- "hayır" --> C["Semantic Scholar'da ara<br/>(yalnızca açık erişim; yedek: OpenAlex)"]
  B -- "evet" --> D["Makaleyi bul<br/>(Semantic Scholar, yedek: arXiv API)"]
  C --> E["Makale sayfası → Oku"]
  D --> E
  E --> F{"Önbellekte metin var mı?"}
  F -- "evet" --> L["Okuyucuda aç"]
  F -- "hayır" --> G{"arXiv HTML var mı?"}
  G -- "evet" --> H["Makale HTML'ini indir,<br/>SQLite'a önbelleğe al"]
  G -- "hayır" --> I["Ücretsiz PDF bul<br/>(arXiv, Semantic Scholar, OpenAlex)"]
  I --> J["pdf.js ile cihazda dönüştür"]
  J --> H
  H --> L
  L --> M["Kaydırma konumunu ve aktif okuma süresini izle"]
  M --> N{"Sona ulaştı mı?"}
  N -- "hayır" --> M
  N -- "evet" --> O["Bitti olarak işaretle → benzer makaleler"]
  O --> P["Sana Özel ve İstatistik güncellenir"]
```

## Seçilmiş sonuçlar

### Sonuç 1: Yan panelden herhangi bir bölüme atlama

![İçindekiler yan paneli](assets/screenshots/contents.png)

Liste düğmesi tek dokunuşla atlama (Özet, Yöntem, Sonuçlar, … yalnızca makalede bulunan bölümler) ve tüm bölüm ağacını içeren, bulunduğunuz yeri vurgulayan bir panel açar.

### Sonuç 2: Makale sayfası ve genel arama

| Arama | Makale sayfası |
|---|---|
| ![Arama](assets/screenshots/search.png) | ![Makale sayfası](assets/screenshots/paper.png) |

### Sonuç 3: Öneriler ve istatistik

| Sana Özel | İstatistik |
|---|---|
| ![Sana Özel](assets/screenshots/for-you.png) | ![İstatistik](assets/screenshots/stats.png) |

*Tüm ekran görüntüleri `assets/screenshots/` klasöründedir. Okuyucu ve içindekiler görüntüleri, Albert Gu ve Tri Dao'nun "Mamba: Linear-Time Sequence Modeling with Selective State Spaces" makalesini ([arXiv:2312.00752](https://arxiv.org/abs/2312.00752), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) lisanslı) gösterir.*

## Kurulum

**Uygulamayı kullanmak (Android):** [Releases](../../releases) sayfasından `aReader-v1.0.0.apk` dosyasını indirip telefonda açın. Android bu kaynaktan yükleme izni isteyecektir. APK debug anahtarıyla imzalıdır — kişisel kullanım için uygundur, Play Store için değildir.

**Kaynaktan derleme** — gereksinimler: Linux/macOS, Node 20+, JDK 17+, Android SDK (platform 37, build-tools 37, NDK 27.1.12297006, CMake 3.22.1).

```bash
git clone https://github.com/GulogluHaktan/AReader.git
cd AReader
npm install
npx tsc --noEmit            # kontrol
```

## Kullanım

```bash
npx expo start                                   # geliştirme sunucusu (Expo Go / emülatör)
npx expo prebuild --platform android             # android/ üretir (repoda yok)
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

Uygulamada: **Arama**'da bir konu arayın veya bağlantı yapıştırın → makaleyi açın → **Oku**. Bitirilen makaleler **Sana Özel**'i besler.
İsteğe bağlı: hız sınırından kaçınmak için *Ayarlar*'a ücretsiz bir [Semantic Scholar API anahtarı](https://www.semanticscholar.org/product/api#api-key-form) ekleyin. Anahtar yalnızca cihazınızda saklanır.

Beklenen çıktı: uygulama **Kütüphane** sekmesinde açılır; Arama'ya `https://arxiv.org/abs/2312.00752` yapıştırmak Mamba makale sayfasını açar.

## Sonuçları yeniden üret

| Çıktı | Komut |
|---|---|
| Tip denetimi | `npx tsc --noEmit` |
| Release APK | `npx expo prebuild --platform android && cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` |
| PDF dönüştürücüyü bir dosyada çalıştır | `npm i --no-save pdfjs-dist@3.11.174 && node scripts/test-convert.cjs paper.pdf` |
| `src/pdf/convert.js` düzenlendikten sonra gömülü pdf.js paketini yeniden üret | `python3 scripts/gen-pdfjs.py <node_modules/pdfjs-dist@3.11.174 içeren klasör>` |
| Ekran görüntüleri | Release sürümü çalışan cihazda `adb exec-out screencap -p > shot.png` |

## Proje yapısı

```
AReader/
├── App.tsx               # gezinme (sekmeler + yığın)
├── app.json              # Expo ayarları (ad, paket kimliği)
├── assets/               # README görselleri ve uygulama simgeleri
│   └── screenshots/
├── scripts/              # dönüştürücü testi + pdf.js paket üreticisi
├── src/
│   ├── api/              # Semantic Scholar / OpenAlex / arXiv istemcileri, bağlantı ayrıştırıcı
│   ├── components/       # kapak, makale kartı, ortak arayüz, öneri listesi
│   ├── pdf/              # PDF → HTML dönüştürücü (convert.js) ve WebView
│   ├── screens/          # Kütüphane, Arama, Makale, Okuyucu, Sana Özel, İstatistik, Ayarlar
│   ├── db.ts             # SQLite: kütüphane, ilerleme, çevrimdışı metin, okuma istatistiği
│   ├── importPdf.ts      # PDF dosyası veya bağlantısı içe aktarma
│   └── settings.tsx      # temalar, yazı boyutu, API anahtarı
├── LICENSE
├── THIRD_PARTY_NOTICES.md
└── README.md / README.tr.md
```

## Hukuki notlar

- aReader bir **istemcidir**: hiçbir sunucuda makale saklamaz. İsteğiniz üzerine açık kaynaklardan tam metni çeker ve kendi cihazınızda önbellekte tutar. Arama yalnızca ücretsiz tam metni olan makaleleri listeler; ücret duvarlarını aşmaz.
- Her makale, yazarlarının veya yayıncısının seçtiği lisansı korur. Okuduğunuz bir şeyi yeniden dağıtırsanız buna uyun.
- Herkese açık API'lere (arXiv, Semantic Scholar, OpenAlex) saygılı davranın. Uygulama yalnızca kullanıcı eylemiyle istek yapar.
- arXiv, Semantic Scholar, OpenAlex veya LNReader ile bağlantılı değildir. Bkz. [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Atıf, lisans, iletişim

```bibtex
@misc{areader2026,
  title  = {aReader: a phone-first reader for scientific papers},
  author = {GulogluHaktan},
  year   = {2026},
  url    = {https://github.com/GulogluHaktan/AReader}
}
```

[MIT Lisansı](LICENSE) ile yayımlanmıştır. Soru ve hata bildirimleri için bir [GitHub issue](../../issues) açın.
