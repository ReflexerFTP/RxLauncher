# RxLauncher

[Русский](README.md) · **Polski**

Darmowy launcher Minecrafta z otwartym kodem źródłowym. Dowolne wersje gry, gotowe paczki jednym kliknięciem, mody bez szukania po stronach, sprawdzanie modów pod kątem stealerów, czat i gra ze znajomymi, a nawet Minecraft w Rust (Horizon).

![Ekran główny RxLauncher](.github/home.webp)

## Pobierz

- **[RxLauncher dla Windows — najnowsze wydanie](https://github.com/ReflexerFTP/RxLauncher/releases/latest)** (instalator `RxLauncher Setup …exe`, ~10 MB, Windows 10 i 11)
- [Strona launchera](https://rxlauncher.xyz/pl/) · [Konto, znajomi i peleryny](https://rxlauncher.xyz/account/) · [Serwery](https://rxlauncher.xyz/servers/) · [Skiny](https://rxlauncher.xyz/skins/)
- Jeśli GitHub się nie otwiera — [mirror na stronie](https://rxlauncher.xyz/pl/#download)
- [Discord](https://discord.gg/eDF6cUmAfN) · [Telegram](https://t.me/rxlauncher)

Potem launcher aktualizuje się sam: pokazuje, co nowego, pobiera aktualizację w tle (ze wznawianiem po zerwaniu połączenia) i instaluje ją po ponownym uruchomieniu. Każda aktualizacja jest podpisana kluczem RxLauncher — podrobionej launcher nie zainstaluje.

## Możliwości

- **Dowolne wersje Minecrafta**: wydania, snapshoty, beta i alfa; Fabric, Forge, NeoForge, Quilt i Forge z OptiFine; własne wersje.
- **Mirrory pobierania**: serwery Mojang, mirror RxLauncher i BMCLAPI. „Auto” sam je sprawdza i wybiera najszybszy działający — gra pobiera się nawet tam, gdzie Mojang jest zablokowany.
- **Horizon** — Minecraft 26.3 przepisany w Rust: włącza się w ustawieniach, klient, pliki gry i Java 25 instalują się same, wersja jest sprawdzana podpisem projektu.
- **Katalog Modrinth**: paczki, mody, paczki zasobów, shadery i paczki danych. Mod instaluje się razem z zależnościami, paczka — w całości, jednym przyciskiem. Aktualizacje modów są sprawdzane same.
- **Ochrona przed stealerami**: mody są sprawdzane jeszcze przed instalacją i przed każdym uruchomieniem — webhooki i boty Discorda, boty Telegrama, kradzież tokenów, haseł i sesji. Pliki zgodne z Modrinth mają znaczek „Zweryfikowano przez Modrinth”.
- **Paczki**: osobne gry z własnymi modami, światami, ustawieniami i pamięcią. Import z Prism Launcher, MultiMC, PolyMC, CurseForge, TLauncher i Legacy Launcher.
- **Platformy**: paczki FTB, Technic i CurseForge (dla CurseForge — własny darmowy klucz API) instalują się prosto z sekcji „Paczki”; import `.mrpack` i `.zip` z CurseForge.
- **Ustawienia instancji jak u profesjonalistów**: własna Java (wersja lub własny `java.exe`), własne argumenty i zmienne środowiskowe, polecenia przed uruchomieniem i po wyjściu z gry, szablony i klonowanie „wszystko / bez światów / tylko mody”.
- **Aktualizacje modów pod kontrolą**: kłódka na modzie blokuje jego aktualizację, a każdą aktualizację modów lub paczki można cofnąć jednym przyciskiem.
- **Światy i kopie**: wyszukiwanie we wszystkich światach, eksport do `.zip`, kopiowanie między paczkami, usuwanie z kopią, import i wybór liczby autokopii.
- **Logi na mclo.gs i diagnostyka**: link do logu jednym kliknięciem (tokeny i hasła są usuwane) i raport o systemie, Javie, modach i awariach.
- **Znajomi, czat i profil**: kto gdzie gra, „Dołącz do znajomego”, „Zaproś na serwer”, krótki czat (wiadomości znikają po 6 godzinach, adres serwera staje się kartą „Graj”), wysyłanie paczek i modów. Profil z awatarem, banerem i osiągnięciami.
- **Kopie na stronie (Player+)**: konfiguracje, mody i paczki zasobów — zapis i przywracanie jednym przyciskiem.
- **Własne peleryny**: rysowane lub wgrywane na stronie, widzą je wszyscy gracze RxLauncher na dowolnych serwerach — w grze nic nie trzeba instalować (vanilla, Fabric, Forge, NeoForge).
- **Grajmy razem**: kod paczki i zaproszenie na serwer, eksport do `.mrpack`.
- **Analiza awarii**: przyczyna prostymi słowami, winny mod ze śladu błędu i przycisk „Wyłącz i uruchom ponownie”.
- **Kilka klientów naraz** i konsola z logiem każdego klienta; oszczędzanie pamięci dla kolejnego klienta. Launcher nie przycina podczas ładowania gry, nawet z paczkami na setki modów.
- **Tryb offline**: bez internetu uruchamia się wszystko, co już pobrano.
- **Ochrona kont**: ochrona historii poleceń (hasła `/login` nie zostają w plikach gry), historia logowań do konta RxLauncher na stronie.
- **Kopie światów, statystyki, zrzuty ekranu, Discord Rich Presence z rolą**, wyspa z muzyką (Spotify, SoundCloud, YouTube Music, Yandex Music) z tekstem piosenki, menu w zasobniku, skróty klawiszowe, język rosyjski, angielski i polski oraz szerokie ustawienia wyglądu.

| | |
|---|---|
| ![Mody i sprawdzanie stealerów](.github/mods.webp) | ![Znajomi i profil](.github/friends.webp) |
| ![Katalog paczek](.github/catalog.webp) | ![Statystyki](.github/statistics.webp) |

## Jak to działa

RxLauncher 4 jest napisany w [Tauri 2](https://tauri.app): rdzeń w **Rust** (uruchamianie gry, pobieranie, Java i loadery, archiwa, sprawdzanie modów, szyfrowanie danych), interfejs — HTML/CSS/JS w systemowym WebView2. Dlatego instalator jest kilka razy mniejszy, a launcher szybszy i lżejszy niż poprzednia wersja na Electronie.

- `src-tauri/` — rdzeń w Rust
- `web/` — interfejs (tłumaczenia w `web/languages/`)
- `tauri/` — budowanie interfejsu, warstwa API dla interfejsu, podpisywanie aktualizacji, instalator
- `resources/installer/` — instalator i okno odinstalowania (C#)

## Budowanie ze źródeł

Potrzebne są Node.js 22+ i Rust (stable) z Visual Studio Build Tools.

```bash
git clone https://github.com/ReflexerFTP/RxLauncher.git
cd RxLauncher
npm ci
node tauri/build-ui.cjs
node node_modules/@tauri-apps/cli/tauri.js build
```

Testy: `node tests/run.cjs` (interfejs i moduły) oraz `cargo test --manifest-path src-tauri/Cargo.toml` (rdzeń). Wydania są budowane w GitHub Actions (`.github/workflows/tauri.yml`). Rozwój toczy się w gałęzi `tauri`, `main` powtarza ją po każdym wydaniu.

## Bezpieczeństwo i prywatność

- Tokeny kont są szyfrowane środkami Windows (DPAPI + AES-GCM), historia poleceń z hasłami między sesjami jest przechowywana w zaszyfrowanym magazynie.
- Interfejs launchera widzi tylko foldery launchera i gry oraz to, co sam wybierzesz w oknie Windows lub przeciągniesz; reszta dysku jest dla niego zamknięta.
- Sieć dla modów i paczek — tylko HTTPS, bez odwołań do sieci lokalnej; archiwa są sprawdzane pod kątem niebezpiecznych ścieżek i dowiązań; pliki są porównywane po hashach.
- Statystyki gry zostają na twoim komputerze. Konto RxLauncher (znajomi, czat) — opcjonalne.
- Znalazłeś lukę — napisz w [Issues](https://github.com/ReflexerFTP/RxLauncher/issues) lub na Discordzie.

## Licencja

Projekt jest rozpowszechniany na licencji GPL-3.0. Szczegóły — w pliku [LICENSE](LICENSE).

RxLauncher nie jest oficjalnym produktem Minecraft i nie jest powiązany z Mojang ani Microsoft.
