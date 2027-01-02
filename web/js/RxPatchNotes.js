class RxPatchNotes {
    static ITEMS = [
        {
            id: "5.6.0-friends-configs-year",
            version: "5.6.0",
            date: "2027-01-02T09:46:37+01:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ОБНОВЛЕНИЕ", en: "UPDATE", pl: "AKTUALIZACJA"},
            title: {
                ru: "Игра с другом по ссылке, настройки модов и итоги года",
                en: "Play with a friend by link, mod settings and your year",
                pl: "Gra ze znajomym przez link, ustawienia modów i podsumowanie roku"
            },
            summary: {
                ru: "Отправь другу ссылку, и лаунчер сам поставит ему версию и моды. Настройки модов теперь меняются прямо в лаунчере, а год в Minecraft собирается на карточках. Окна, профиль и серверы переделаны.",
                en: "Send a friend a link and the launcher installs the version and mods for them. Mod settings can now be changed right in the launcher, and your year in Minecraft comes as cards. Windows, profiles and servers are redesigned.",
                pl: "Wyślij znajomemu link, a launcher sam zainstaluje mu wersję i mody. Ustawienia modów zmienisz teraz prosto w launcherze, a twój rok w Minecrafcie zobaczysz na kartach. Okna, profile i serwery mają nowy wygląd."
            },
            changes: {
                ru: [
                    "Ссылка для друга: он открывает её, лаунчер ставит нужную версию и моды и заходит в твой мир.",
                    "«Игрок+» за друга: позови нового игрока, и, когда он наиграет нужное время, дни «Игрок+» получите вы оба.",
                    "Настройки модов прямо в лаунчере: поиск, простой режим и текст. Прежняя версия файла сохраняется перед каждой правкой, её можно вернуть.",
                    "Итоги года на карточках: время, серверы, сборки, серии, любимое слово и команда. Слова и команды считаются с версии 5.6 и не уходят с компьютера. Сбор можно отключить в настройках.",
                    "Серверы как на сайте: каталог с IP, онлайном и описанием, поиск, режимы и избранное.",
                    "Новые окна профиля, создания сборки, выбора мира, игры с друзьями и входа через Ely.by.",
                    "Настройки собраны в группы, которые открываются по нажатию, а в меню «Ещё» стало свободнее.",
                    "Перед удалением всех модов лаунчер спросит, а Ctrl+Z вернёт удалённые.",
                    "Окно лаунчера можно перетаскивать за верх на любой странице.",
                    "Исправлено: светлое мигание при переходе между страницами и приветствие, которое мелькало при запуске.",
                    "Фоны «Закат», «Графит», «Жидкое золото», «Голограмма», «Призма» и «Синтвейв» убраны, а своя картинка теперь в разделе «Картинки»."
                ],
                en: [
                    "A link for a friend: they open it, the launcher installs the right version and mods and joins your world.",
                    "Player+ for a friend: invite a new player and, once they have played long enough, you both get days of Player+.",
                    "Mod settings right in the launcher: search, a simple mode and plain text. The previous version of a file is kept before every change, and you can bring it back.",
                    "Your year on cards: time, servers, packs, streaks, favourite word and command. Words and commands are counted from version 5.6 and never leave your computer. You can turn this off in the settings.",
                    "Servers like on the website: a catalog with IPs, players online and descriptions, search, modes and favourites.",
                    "New windows for profiles, creating a pack, choosing a world, playing with friends and signing in with Ely.by.",
                    "Settings are sorted into groups that open with a click, and the More menu is less crowded.",
                    "The launcher asks before deleting all mods, and Ctrl+Z brings deleted ones back.",
                    "You can drag the launcher window by its top on every page.",
                    "Fixed: a light flicker when switching pages and a greeting that flashed at startup.",
                    "The Sunset, Graphite, Liquid gold, Hologram, Prism and Synthwave backgrounds are gone, and your own picture is now under Pictures."
                ],
                pl: [
                    "Link dla znajomego: otwiera go, a launcher instaluje właściwą wersję i mody i dołącza do twojego świata.",
                    "Gracz+ za znajomego: zaproś nowego gracza, a gdy pogra wystarczająco długo, oboje dostaniecie dni Gracz+.",
                    "Ustawienia modów prosto w launcherze: wyszukiwanie, tryb prosty i tekst. Poprzednia wersja pliku jest zapisywana przed każdą zmianą i można ją przywrócić.",
                    "Podsumowanie roku na kartach: czas, serwery, paczki, serie, ulubione słowo i komenda. Słowa i komendy są liczone od wersji 5.6 i nie opuszczają komputera. Można to wyłączyć w ustawieniach.",
                    "Serwery jak na stronie: katalog z IP, liczbą graczy i opisem, wyszukiwanie, tryby i ulubione.",
                    "Nowe okna profilu, tworzenia paczki, wyboru świata, gry ze znajomymi i logowania przez Ely.by.",
                    "Ustawienia są podzielone na grupy otwierane kliknięciem, a w menu „Więcej” jest luźniej.",
                    "Przed usunięciem wszystkich modów launcher zapyta, a Ctrl+Z przywróci usunięte.",
                    "Okno launchera można przeciągać za górę na każdej stronie.",
                    "Naprawiono: jasne mignięcie przy zmianie stron i powitanie, które migało przy starcie.",
                    "Usunięto tła Zachód słońca, Grafit, Płynne złoto, Hologram, Pryzmat i Synthwave, a własny obraz jest teraz w sekcji „Obrazy”."
                ]
            }
        },
        {
            id: "5.5.2-window-after-loading",
            version: "5.5.2",
            date: "2026-12-31T14:36:13+01:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ОБНОВЛЕНИЕ", en: "UPDATE", pl: "AKTUALIZACJA"},
            title: {
                ru: "Minecraft открывается уже загруженным",
                en: "Minecraft opens once it has loaded",
                pl: "Minecraft otwiera się już załadowany"
            },
            summary: {
                ru: "Пока игра загружается, её окна не видно: вместо красного экрана сразу появляется меню. В лаунчере — новый значок загрузки с секундомером.",
                en: "The game window stays out of sight while loading, so you get the menu right away instead of the red screen. The launcher has a new loading icon with a stopwatch.",
                pl: "Podczas ładowania okna gry nie widać: zamiast czerwonego ekranu od razu pojawia się menu. W launcherze jest nowa ikona ładowania ze stoperem."
            },
            changes: {
                ru: [
                    "Окно Minecraft появляется, когда игра загрузилась. До этого лаунчер остаётся на экране и показывает, сколько прошло времени.",
                    "Игра открывается в окне на части экрана и у тех, кто не менял настройки: раньше у них она запускалась на весь экран.",
                    "Кнопка «Показать сейчас» открывает окно игры, не дожидаясь конца загрузки.",
                    "Отключается в настройках: «Открывать Minecraft после загрузки». В полноэкранном режиме и на версиях до 1.13 окно открывается сразу.",
                    "Настройки, которые никто не трогал, работают так, как показаны: консоль больше не открывается сама при запуске, а нужные моду с Modrinth библиотеки скачиваются вместе с ним.",
                    "Новый значок загрузки при запуске и скачивании игры."
                ],
                en: [
                    "The Minecraft window appears once the game has loaded. Until then the launcher stays on screen and shows how much time has passed.",
                    "The game opens in a window on part of the screen even if you never changed the settings: before, it started in full screen.",
                    "The Show now button opens the game window without waiting for loading to finish.",
                    "You can turn it off in the settings: Open Minecraft once it has loaded. In full screen and on versions before 1.13 the window opens right away.",
                    "Settings nobody has touched now work the way they are shown: the console no longer opens by itself at launch, and the libraries a Modrinth mod needs are downloaded with it.",
                    "A new loading icon when launching and downloading the game."
                ],
                pl: [
                    "Okno Minecrafta pojawia się, gdy gra się załaduje. Do tego czasu launcher zostaje na ekranie i pokazuje, ile czasu minęło.",
                    "Gra otwiera się w oknie na części ekranu także u osób, które nie zmieniały ustawień: wcześniej uruchamiała się na pełnym ekranie.",
                    "Przycisk „Pokaż teraz” otwiera okno gry bez czekania na koniec ładowania.",
                    "Można to wyłączyć w ustawieniach: „Otwieraj Minecrafta po załadowaniu”. W trybie pełnoekranowym i w wersjach przed 1.13 okno otwiera się od razu.",
                    "Nietknięte ustawienia działają tak, jak są pokazane: konsola nie otwiera się już sama przy starcie, a biblioteki potrzebne modowi z Modrinth pobierają się razem z nim.",
                    "Nowa ikona ładowania przy uruchamianiu i pobieraniu gry."
                ]
            }
        },
        {
            id: "5.5.1-elyby-curseforge",
            version: "5.5.1",
            date: "2026-12-31T14:10:34+01:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ИСПРАВЛЕНИЕ", en: "FIX", pl: "POPRAWKA"},
            title: {
                ru: "Вход через Ely.by и сборки CurseForge",
                en: "Ely.by sign-in and CurseForge packs",
                pl: "Logowanie przez Ely.by i paczki CurseForge"
            },
            summary: {
                ru: "Вход через Ely.by снова работает при первом запуске, а моды с CurseForge скачиваются с твоим ключом.",
                en: "Signing in with Ely.by works again on the first launch, and mods from CurseForge download with your key.",
                pl: "Logowanie przez Ely.by znów działa przy pierwszym uruchomieniu, a mody z CurseForge pobierają się z twoim kluczem."
            },
            changes: {
                ru: [
                    "Вход через Ely.by при первом запуске: окно больше не прячется под экраном знакомства, поля и кнопка нажимаются.",
                    "Сборки CurseForge и FTB: CurseForge теперь отдаёт файлы только с ключом, и лаунчер использует твой сохранённый ключ при скачивании.",
                    "Если такой же файл есть на Modrinth, лаунчер может взять его оттуда.",
                    "Если для сборки нужен ключ, лаунчер скажет об этом до установки и откроет место, куда его вставить. Ключ бесплатный.",
                    "После обновления один раз появится окно со ссылками на наш Discord, Telegram и GitHub."
                ],
                en: [
                    "Ely.by sign-in on the first launch: the window no longer hides under the welcome screen, so its fields and button can be clicked.",
                    "CurseForge and FTB packs: CurseForge now serves files only with a key, and the launcher uses your saved key for downloads.",
                    "If Modrinth has the same file, the launcher can take it from there.",
                    "If a pack needs a key, the launcher says so before installing and opens the place to add it. The key is free.",
                    "After the update, a window with links to our Discord, Telegram and GitHub appears once."
                ],
                pl: [
                    "Logowanie przez Ely.by przy pierwszym uruchomieniu: okno nie chowa się już pod ekranem powitalnym, pola i przycisk działają.",
                    "Paczki CurseForge i FTB: CurseForge udostępnia teraz pliki tylko z kluczem, a launcher używa twojego zapisanego klucza przy pobieraniu.",
                    "Jeśli ten sam plik jest na Modrinth, launcher może pobrać go stamtąd.",
                    "Jeśli paczka wymaga klucza, launcher powie o tym przed instalacją i otworzy miejsce, w którym można go dodać. Klucz jest darmowy.",
                    "Po aktualizacji raz pojawi się okno z linkami do naszego Discorda, Telegrama i GitHuba."
                ]
            }
        },
        {
            id: "5.5.0-window-report-safe-start",
            version: "5.5.0",
            date: "2026-12-31T10:00:00+01:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ОБНОВЛЕНИЕ", en: "UPDATE", pl: "AKTUALIZACJA"},
            title: {
                ru: "Игра в окне, запуск без модов и связь с разработчиком",
                en: "Windowed game, launch without mods and a line to the developer",
                pl: "Gra w oknie, start bez modów i kontakt z twórcą"
            },
            summary: {
                ru: "Minecraft открывается в окне, а не на весь экран. Можно запустить сборку без модов, найти одинаковые клавиши, освободить место на диске и сообщить о проблеме прямо из лаунчера. Сам лаунчер стал быстрее.",
                en: "Minecraft opens in a window instead of full screen. You can launch an instance without mods, find mods that share keys, free up disk space and report a problem right from the launcher. The launcher itself is faster too.",
                pl: "Minecraft otwiera się w oknie, a nie na pełnym ekranie. Możesz uruchomić paczkę bez modów, znaleźć mody na tych samych klawiszach, zwolnić miejsce na dysku i zgłosić problem prosto z launchera. Sam launcher też działa szybciej."
            },
            changes: {
                ru: [
                    "Minecraft открывается в окне на части экрана, даже если в прошлый раз был включён полный экран. Полный экран включается в настройках лаунчера.",
                    "«Сообщить о проблеме»: напиши пару слов, а версия, данные о компьютере и лог приложатся сами. Перед отправкой их можно посмотреть или отключить. Ответ придёт в лаунчер.",
                    "Запуск без модов: та же версия в отдельной чистой папке, чтобы понять, виноваты ли моды. Сборка и миры не меняются.",
                    "Одинаковые клавиши: видно, какие моды делят одну кнопку, и её можно сменить прямо в лаунчере.",
                    "«Освободить место»: временные файлы, старые логи, лишняя Java и версии, которые не нужны ни одной сборке. Миры, моды и скриншоты не удаляются.",
                    "Окно лаунчера открывается быстрее, а страницы переключаются с меньшими задержками.",
                    "Java проверяется заранее, поэтому первый запуск игры после открытия лаунчера начинается быстрее.",
                    "Меню «Ещё» больше не уходит за край маленького окна."
                ],
                en: [
                    "Minecraft opens in a window on part of the screen, even if you pressed F11 last time. Full screen can be turned on in the launcher settings.",
                    "Report a problem: write a few words, and the version, computer details and log are attached for you. You can look at them or leave them out before sending. The answer arrives in the launcher.",
                    "Launch without mods: the same version in a separate clean folder, to see whether mods are to blame. Your instance and worlds stay unchanged.",
                    "Shared keys: see which mods share one key and change it right in the launcher.",
                    "Free up space: temporary files, old logs, unused Java and versions that no instance needs. Worlds, mods and screenshots are never deleted.",
                    "The launcher window opens faster, and switching pages has shorter delays.",
                    "Java is checked ahead of time, so the first game launch after opening the launcher begins sooner.",
                    "The More menu no longer runs off the edge of a small window."
                ],
                pl: [
                    "Minecraft otwiera się w oknie na części ekranu, nawet jeśli ostatnio użyto F11. Pełny ekran włączysz w ustawieniach launchera.",
                    "„Zgłoś problem”: napisz kilka słów, a wersja, dane komputera i log dołączą się same. Przed wysłaniem możesz je obejrzeć lub wyłączyć. Odpowiedź przyjdzie w launcherze.",
                    "Uruchom bez modów: ta sama wersja w osobnym czystym folderze, żeby sprawdzić, czy winne są mody. Paczka i światy się nie zmieniają.",
                    "Te same klawisze: widać, które mody dzielą jeden klawisz, i można go zmienić od razu w launcherze.",
                    "„Zwolnij miejsce”: pliki tymczasowe, stare logi, zbędna Java i wersje, których nie potrzebuje żadna paczka. Światy, mody i zrzuty ekranu nie są usuwane.",
                    "Okno launchera otwiera się szybciej, a strony przełączają się z mniejszymi opóźnieniami.",
                    "Java jest sprawdzana wcześniej, więc pierwsze uruchomienie gry po otwarciu launchera zaczyna się szybciej.",
                    "Menu „Więcej” nie wychodzi już poza krawędź małego okna."
                ]
            }
        },
        {
            id: "5.4.0-skins-servers-friends",
            version: "5.4.0",
            date: "2026-12-30T22:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ОБНОВЛЕНИЕ", en: "UPDATE", pl: "AKTUALIZACJA"},
            title: {
                ru: "Скины, онлайн серверов, замер FPS и скриншоты друзьям",
                en: "Skins, server status, FPS reports and screenshots for friends",
                pl: "Skórki, status serwerów, pomiar FPS i zrzuty dla znajomych"
            },
            summary: {
                ru: "Скин теперь ставится прямо в лаунчере, у серверов видно онлайн и пинг, а после игры — сколько было FPS. Плюс уведомления Windows, избранное, папки для сборок и перевод описаний модов.",
                en: "Set your skin right in the launcher, see players and ping for your servers, and check your FPS after playing. Plus Windows notifications, favourites, folders for instances and translated mod descriptions.",
                pl: "Skórkę ustawisz teraz w launcherze, przy serwerach widać graczy i ping, a po grze — ile było FPS. Do tego powiadomienia Windows, ulubione, foldery paczek i tłumaczenie opisów modów."
            },
            changes: {
                ru: [
                    "Скины (раздел «Ещё»): загрузи файл или найди скин по нику, посмотри в 3D и надень. С аккаунтом RxLauncher его видят и другие игроки с лаунчером.",
                    "Серверы (раздел «Ещё»): сколько игроков онлайн, пинг и вход одной кнопкой. Серверы с обычным адресом снова сохраняются и открываются.",
                    "После игры лаунчер показывает средний FPS и фризы и сравнивает с прошлым разом: видно, какой мод прибавил или забрал кадры.",
                    "Общие настройки игры: управление, громкость и язык настраиваются один раз и сразу стоят в каждой новой сборке.",
                    "Скриншот можно отправить другу прямо в чат. Через 6 часов он исчезает.",
                    "Уведомления Windows, если лаунчер свёрнут: друг зашёл в игру или написал, сборка докачалась. Отключаются в настройках.",
                    "Избранное в каталоге, поиск и папки для сборок, «Что нового» у мода до обновления и перевод описаний на твой язык.",
                    "Если случайно открыта пустая копия лаунчера, он предложит открыть ту, где лежат твои сборки.",
                    "Иконки есть почти у всех модов, текст в окнах выбора снова читается, а сообщения в чате не сжимаются."
                ],
                en: [
                    "Skins (in the More menu): upload a file or find a skin by nickname, preview it in 3D and put it on. With an RxLauncher account, other launcher players see it too.",
                    "Servers (in the More menu): players online, ping and one-click join. Servers with a regular domain address can be saved and opened again.",
                    "After you play, the launcher shows average FPS and stutters and compares them with last time, so you can see which mod helped or cost you frames.",
                    "Shared game settings: set controls, volume and language once and every new instance starts with them.",
                    "Send a screenshot to a friend right in the chat. It disappears after 6 hours.",
                    "Windows notifications while the launcher is minimized: a friend joined a game or wrote to you, or an instance finished downloading. You can turn them off in settings.",
                    "Favourites in the catalog, search and folders for instances, a list of changes before you update a mod, and descriptions translated into your language.",
                    "If you open an empty copy of the launcher by accident, it offers to open the one with your instances.",
                    "Almost every mod now has its icon, text in choice dialogs is readable again, and chat messages no longer shrink."
                ],
                pl: [
                    "Skórki (menu „Więcej”): wczytaj plik albo znajdź skórkę po nicku, obejrzyj ją w 3D i załóż. Z kontem RxLauncher widzą ją też inni gracze z launcherem.",
                    "Serwery (menu „Więcej”): liczba graczy, ping i wejście jednym przyciskiem. Serwery ze zwykłym adresem znów się zapisują i otwierają.",
                    "Po grze launcher pokazuje średni FPS i przycięcia oraz porównuje je z poprzednim razem, więc widać, który mod dodał lub zabrał klatki.",
                    "Wspólne ustawienia gry: sterowanie, głośność i język ustawiasz raz, a każda nowa paczka już je ma.",
                    "Zrzut ekranu wyślesz znajomemu prosto na czacie. Zniknie po 6 godzinach.",
                    "Powiadomienia Windows, gdy launcher jest zminimalizowany: znajomy wszedł do gry lub napisał, paczka się pobrała. Można je wyłączyć w ustawieniach.",
                    "Ulubione w katalogu, wyszukiwanie i foldery paczek, lista zmian przed aktualizacją moda oraz tłumaczenie opisów na twój język.",
                    "Jeśli przypadkiem otworzysz pustą kopię launchera, zaproponuje otwarcie tej z twoimi paczkami.",
                    "Prawie każdy mod ma teraz ikonę, tekst w oknach wyboru znów jest czytelny, a wiadomości na czacie się nie ściskają."
                ]
            }
        },
        {
            id: "5.3.4-portable-update-fix",
            version: "5.3.4",
            date: "2026-12-25T11:30:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ХОТФИКС", en: "HOTFIX", pl: "HOTFIX"},
            title: {
                ru: "Обновление портативной версии больше не «теряет» вход и настройки",
                en: 'Updating the portable version no longer "loses" your login and settings',
                pl: "Aktualizacja wersji przenośnej nie „gubi” już logowania i ustawień"
            },
            summary: {
                ru: "Автообновление портативной версии ставило рядом вторую, пустую копию лаунчера, и казалось, что всё слетело. Теперь портативная версия обновляется на месте, рядом со своими данными.",
                en: "Automatic updates of the portable version installed a second, empty copy of the launcher, so everything seemed to be gone. The portable version is now updated in place, next to its data.",
                pl: "Automatyczna aktualizacja wersji przenośnej instalowała drugą, pustą kopię launchera i wyglądało to tak, jakby wszystko zniknęło. Teraz wersja przenośna aktualizuje się na miejscu, obok swoich danych."
            },
            changes: {
                ru: [
                    "Если после прошлого обновления портативной версии пропали вход и сборки, они целы: откройте RxLauncher.exe из своей прежней папки, где лежат data и minecraft, и обновитесь оттуда.",
                    "Лишнюю копию можно удалить через «Приложения» Windows. Папку портативной версии это не затронет.",
                    "После следующих обновлений лаунчер будет открываться сам."
                ],
                en: [
                    "If your login and instances disappeared after a portable update, they are safe: open RxLauncher.exe from your previous folder, the one with data and minecraft, and update from there.",
                    "You can remove the extra copy in Windows Apps settings. The portable folder is not affected.",
                    "After future updates the launcher will reopen by itself."
                ],
                pl: [
                    "Jeśli po aktualizacji wersji przenośnej zniknęły logowanie i paczki, są bezpieczne: otwórz RxLauncher.exe z poprzedniego folderu, w którym są data i minecraft, i zaktualizuj stamtąd.",
                    "Zbędną kopię można usunąć w ustawieniach aplikacji Windows. Nie wpłynie to na folder wersji przenośnej.",
                    "Po kolejnych aktualizacjach launcher będzie otwierał się sam."
                ]
            }
        },
        {
            id: "5.3.3-smooth-launcher",
            version: "5.3.3",
            date: "2026-12-25T11:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "СКОРОСТЬ", en: "PERFORMANCE", pl: "WYDAJNOŚĆ"},
            title: {
                ru: "Лаунчер стал плавнее, а иконки — настоящими блоками Minecraft",
                en: "A smoother launcher and real Minecraft block icons",
                pl: "Płynniejszy launcher i prawdziwe bloki Minecrafta jako ikony"
            },
            summary: {
                ru: "Сборки, версии, миры и моды теперь читаются в фоне: лаунчер меньше подвисает при запуске и переходах между разделами. Заодно исправлены десятки ошибок.",
                en: "Instances, versions, worlds and mods are now read in the background, so the launcher freezes less on startup and when switching sections. Dozens of bugs are fixed too.",
                pl: "Paczki, wersje, światy i mody są teraz wczytywane w tle, więc launcher rzadziej się zacina przy starcie i zmianie sekcji. Naprawiono też dziesiątki błędów."
            },
            changes: {
                ru: [
                    "Запуск, возврат на главную, поиск и список миров стали быстрее, особенно если сборок много.",
                    "Иконки на главной и в выборе — настоящие блоки Minecraft. Для старых версий вроде 1.12.2 появились новые.",
                    "При быстрых кликах по меню открывается последний нажатый раздел, а окно, открытое сразу после закрытия, больше не пропадает.",
                    "Повреждённый профиль Fabric или Quilt скачивается заново перед запуском игры.",
                    "Папка игры и Java: отмена выбора не вызывает ошибку, после смены папки не остаются старые версии, а неподходящую папку или файл лаунчер не примет.",
                    "Если импорт своей версии сорвался, его можно сразу повторить.",
                    "В английской и польской версиях переведены тексты, которые оставались на русском."
                ],
                en: [
                    "Startup, returning to the home page, search and the world list are faster, especially with many instances.",
                    "Icons on the home page and in the picker are real Minecraft blocks. Older versions such as 1.12.2 have new ones.",
                    "When you click through the menu quickly, the last section you clicked opens, and a window reopened right after closing no longer disappears.",
                    "A damaged Fabric or Quilt profile is downloaded again before the game starts.",
                    "Game folder and Java: cancelling no longer causes an error, versions from the previous folder no longer remain, and an unsuitable folder or file is not accepted.",
                    "If importing a custom version fails, you can try again right away.",
                    "Texts that were still in Russian are now translated in the English and Polish versions."
                ],
                pl: [
                    "Start, powrót na stronę główną, wyszukiwanie i lista światów działają szybciej, zwłaszcza przy wielu paczkach.",
                    "Ikony na stronie głównej i w oknie wyboru to prawdziwe bloki Minecrafta. Starsze wersje, na przykład 1.12.2, mają nowe.",
                    "Przy szybkim klikaniu w menu otwiera się ostatnio kliknięta sekcja, a okno otwarte tuż po zamknięciu już nie znika.",
                    "Uszkodzony profil Fabric lub Quilt jest pobierany ponownie przed startem gry.",
                    "Folder gry i Java: anulowanie wyboru nie powoduje błędu, po zmianie folderu nie zostają stare wersje, a nieodpowiedni folder lub plik nie zostanie przyjęty.",
                    "Jeśli import własnej wersji się nie uda, można od razu spróbować ponownie.",
                    "W wersji angielskiej i polskiej przetłumaczono teksty, które zostały po rosyjsku."
                ]
            }
        },
        {
            id: "5.3.2-live-background-intel-fix",
            version: "5.3.2",
            date: "2026-12-22T12:45:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ХОТФИКС", en: "HOTFIX", pl: "HOTFIX"},
            title: {
                ru: "Исправлен живой фон, который рвался на прямоугольники",
                en: "Fixed live backgrounds breaking into rectangles",
                pl: "Naprawiono żywe tło rozpadające się na prostokąty"
            },
            summary: {
                ru: "На встроенных видеокартах Intel «Океан», «Золото», «Туманность» и другие живые фоны рисовались с разрывами. Теперь они цельные.",
                en: "On integrated Intel graphics, Ocean, Gold, Nebula and other live backgrounds were drawn with visible tears. They are now seamless.",
                pl: "Na zintegrowanych kartach Intel żywe tła, między innymi ocean, złoto i mgławica, były rysowane z rozdarciami. Teraz są jednolite."
            },
            changes: {
                ru: [
                    "Шум, из которого строятся живые фоны, больше не зависит от точности вычислений видеокарты. Рисунок сцен из-за этого немного изменился.",
                    "Ролик фона запишется заново при первом показе, а испорченные ролики прошлой версии удалятся с диска."
                ],
                en: [
                    "The noise behind live backgrounds no longer depends on the graphics card's rounding. The scenes look slightly different as a result.",
                    "The background video is recorded again the first time it is shown, and broken videos from the previous version are removed from disk."
                ],
                pl: [
                    "Szum tworzący żywe tła nie zależy już od dokładności obliczeń karty graficznej. Sceny wyglądają przez to nieco inaczej.",
                    "Film tła zostanie nagrany ponownie przy pierwszym wyświetleniu, a uszkodzone filmy z poprzedniej wersji zostaną usunięte z dysku."
                ]
            }
        },
        {
            id: "5.3.1-rxcapes-deadlock-fix",
            version: "5.3.1",
            date: "2026-12-17T23:45:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ХОТФИКС", en: "HOTFIX", pl: "HOTFIX"},
            title: {
                ru: "Исправлено зависание запуска Minecraft при включённых значке и статистике",
                en: "Fixed Minecraft startup hang when tab badge and in-game stats are both enabled",
                pl: "Naprawiono zawieszanie startu Minecrafta przy włączonym znaczku i statystykach"
            },
            summary: {
                ru: "Устранён редкий дедлок загрузчика классов в агенте rxcapes.jar, из-за которого игра могла зависать до открытия окна на версиях со значком Rx в табе (1.16.5 / 1.20.x / 1.21.x).",
                en: "Resolved a classloader deadlock inside rxcapes.jar that could freeze JVM startup before the game window opened on versions with the Rx tab badge enabled.",
                pl: "Usunięto zakleszczenie classloadera w agencie rxcapes.jar, które mogło blokować start gry przed otwarciem okna na wersjach ze znaczkiem Rx."
            },
            changes: {
                ru: [
                    "В агенте rxcapes.jar трансформеры и классы поиска теперь инициализируются синхронно до запуска фонового потока значков, IsolatedLoader переведён в parallel-capable режим, а классы JDK и самого агента сразу пропускаются.",
                    "Проверено на реальном запуске Fabric 1.21.4 со 102 модами и ZGC: игра запускается мгновенно, все хуки статистики и значка в табе подключаются без задержек."
                ],
                en: [
                    "In rxcapes.jar, transformers and finders are now initialized synchronously before starting the background badge thread, IsolatedLoader is registered as parallel-capable, and JDK/agent classes are skipped immediately.",
                    "Verified on a live Fabric 1.21.4 + 102 mods ZGC launch: the client boots cleanly with all stats and tab-badge hooks attached."
                ],
                pl: [
                    "W agencie rxcapes.jar transformery są teraz inicjalizowane synchronicznie przed startem wątku w tle, IsolatedLoader działa równolegle, a klasy JDK i agenta są od razu pomijane.",
                    "Zweryfikowano na żywym uruchomieniu Fabric 1.21.4 ze 102 modami."
                ]
            }
        },
        {
            id: "5.3.0-cloud-stats-deps-syncpack",
            version: "5.3.0",
            date: "2026-12-17T21:30:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "КРУПНОЕ", en: "MAJOR", pl: "DUŻA"},
            title: {
                ru: "Облачная статистика, лидерборд друзей, автоустановка зависимостей и автосинхронизация сборок",
                en: "Cloud statistics, friends leaderboard, 1-click mod dependencies & live pack auto-sync",
                pl: "Statystyki w chmurze, ranking znajomych, zależności modów i auto-synchronizacja paczek"
            },
            summary: {
                ru: "Облачный бэкап статистики, настроек и серверов, публичная карточка игрока на rxlauncher.xyz/u/<ник>, таблица лидеров среди друзей, установка недостающих библиотек модов в 1 клик до запуска и живая автосинхронизация сборок по коду RXS в связке с RxTunnel.",
                en: "Cloud backup for stats, settings and servers, public player cards at rxlauncher.xyz/u/<nick>, friends leaderboard, 1-click pre-launch mod dependency installer & conflict disabler, plus live RXS pack auto-sync linked with RxTunnel.",
                pl: "Kopia statystyk, ustawień i serwerów w chmurze, publiczna karta gracza rxlauncher.xyz/u/<nick>, ranking znajomych, instalacja brakujących bibliotek modów w 1 kliknięciu oraz żywa auto-synchronizacja paczek RXS z RxTunnel."
            },
            changes: {
                ru: [
                    "Облачная синхронизация статистики, настроек и servers.dat в аккаунт RxLauncher: автоматическая выгрузка после игровой сессии и восстановление в 1 клик при переустановке Windows без потери прогресса.",
                    "Публичная карточка игрока на https://rxlauncher.xyz/u/<ник> (время в игре, убийства, смерти, K/D, лучшая серия, любимый сервер и достижения) с переключателем приватности и встроенной таблицей лидеров друзей прямо во вкладке «Статистика».",
                    "Предзапускная проверка и автоустановка зависимостей модов в 1 клик: лаунчер находит недостающие библиотеки (Fabric API, Cloth Config, Architectury, GeckoLib, YACL, Curios и др.) и несовместимые моды до старта игры и позволяет докачать зависимости или отключить конфликты прямо из диалога запуска и панели в «Модах».",
                    "Живая автосинхронизация сборок с друзьями по короткому коду RXS-XXXXXX в связке с RxTunnel: хост публикует или обновляет сборку одной кнопкой (при открытии RxTunnel адрес обновляется сам), а у друзей новые моды скачиваются автоматически перед запуском, с проверкой на стилеры и безопасным переносом удалённых файлов."
                ],
                en: [
                    "Cloud sync for statistics, launcher settings and servers.dat via RxLauncher Account: automatic upload after each session and 1-click restore on a fresh Windows install without losing progress.",
                    "Public player profile card at https://rxlauncher.xyz/u/<nick> (playtime, kills, deaths, K/D, best kill streak, top server and achievements) with privacy toggle and a live Friends Leaderboard inside the Statistics tab.",
                    "1-click pre-launch mod dependency installer & conflict checker: detects missing libraries (Fabric API, Cloth Config, Architectury, GeckoLib, YACL, Curios, etc.) and incompatible/conflicting JARs before launch, offering 1-click Modrinth installation or safe disabling both pre-launch and inside the Mods tab.",
                    "Live pack auto-sync for friends & SMP via short RXS-XXXXXX codes linked with RxTunnel: host publishes/updates revisions in 1 click (auto-updating the live RxTunnel address), while friends automatically sync added/removed mods before launch with stealer scanning and recoverable removal."
                ],
                pl: [
                    "Synchronizacja statystyk, ustawień i servers.dat z chmurą RxLauncher: automatyczny zapis po sesji i przywracanie w 1 kliknięciu po reinstalacji systemu.",
                    "Publiczna karta gracza rxlauncher.xyz/u/<nick> (czas gry, zabójstwa, śmierci, K/D, najlepsza seria, serwer i osiągnięcia) z przełącznikiem prywatności oraz rankingiem znajomych w zakładce Statystyki.",
                    "Sprawdzanie zależności i konfliktów modów przed startem z instalacją brakujących bibliotek z Modrinth oraz wyłączaniem niezgodnych modów w 1 kliknięciu.",
                    "Żywa auto-synchronizacja paczek dla znajomych po krótkim kodzie RXS-XXXXXX połączona z RxTunnel: host aktualizuje paczkę jednym przyciskiem, a znajomi dostają nowe mody i adres tunelu automatycznie przed uruchomieniem gry."
                ]
            }
        },
        {
            id: "5.2.1-ingame-stats-agent",
            version: "5.2.1",
            date: "2026-12-17T20:25:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "СТАТИСТИКА", en: "STATS", pl: "STATYSTYKI"},
            title: {
                ru: "Точный подсчёт убийств и смертей прямо через агент rxcapes",
                en: "Accurate in-game kills & deaths tracking via rxcapes Java agent",
                pl: "Dokładne liczenie zabójstw i śmierci przez agenta rxcapes"
            },
            summary: {
                ru: "Подсчёт убийств, смертей, серий (killstreak), K/D и статистики по серверам перенесён прямо внутрь игры через агент rxcapes.jar — работает на любых серверах, языках и загрузчиках без привязки к чату.",
                en: "Kills, deaths, kill streaks, K/D and per-server combat stats are now captured directly inside the Minecraft JVM via rxcapes.jar across all loaders, languages and PvP servers.",
                pl: "Zliczanie zabójstw, śmierci, serii, K/D i statystyk serwerowych zostało przeniesione bezpośrednio do agenta rxcapes.jar w grze — działa na wszystkich serwerach i loaderach."
            },
            changes: {
                ru: [
                    "Внутриигровой модуль статистики в rxcapes.jar (9 точных хуков байткода для Vanilla, Fabric, Forge, NeoForge, Quilt и OptiFine от 1.16 до 26.3+): экран смерти (DeathScreen), переход HP ≤ 0 (SetHealth — мгновенный респавн на PvP-серверах), боевые убийства мобов и игроков (атака + смерть сущности), ванильный StatsCounter, переводы death.attack.* на любом языке, а также Title, Subtitle и ActionBar.",
                    "Починен проброс потока событий игры в RxPlayStats в Tauri-версии: статистика серверов, убийств, смертей и серий теперь обновляется в реальном времени во время игры.",
                    "События агента защищены одноразовым сессионным токеном и скрыты от консоли и отчётов о вылетах — подделать статистику через чат невозможно, а дубликаты от нескольких источников автоматически схлопываются в одно точное событие."
                ],
                en: [
                    "In-game statistics module inside rxcapes.jar (9 bytecode hooks for Vanilla, Fabric, Forge, NeoForge, Quilt & OptiFine 1.16–26.3+): DeathScreen, SetHealth HP ≤ 0 (instant-respawn PvP servers), direct attack + entity death combat tracking, real-time StatsCounter increments, language-independent death.attack.* translatable components, plus Title, Subtitle & ActionBar capture.",
                    "Fixed forwarding of live game stream events into RxPlayStats in Tauri so server stats, kills, deaths and kill streaks update in real time.",
                    "Agent telemetry is authenticated with a per-session random token (immune to chat spoofing), stripped from user console/crash logs, and deduplicated across overlapping event sources."
                ],
                pl: [
                    "Moduł statystyk w agencie rxcapes.jar (9 hooków bajtkodu dla Vanilla, Fabric, Forge, NeoForge, Quilt i OptiFine 1.16–26.3+): DeathScreen, SetHealth HP ≤ 0, walka (atak + śmierć celu), StatsCounter, tłumaczenia death.attack.* oraz Title/Subtitle/ActionBar.",
                    "Naprawiono przekazywanie strumienia gry do RxPlayStats w Tauri — statystyki serwerów, zabójstw, śmierci i serii aktualizują się na żywo.",
                    "Zdarzenia agenta są chronione jednorazowym tokenem sesji, ukryte w konsoli/raportach crashy i deduplikowane."
                ]
            }
        },
        {
            id: "5.2.0-hardlinks-migrate-autofix-portable",
            version: "5.2.0",
            date: "2026-12-17T20:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "КРУПНОЕ", en: "MAJOR", pl: "DUŻA"},
            title: {
                ru: "NTFS Hardlinks, авто-фикс крашей, миграция версий и Portable-режим",
                en: "NTFS Hardlinks, 1-click crash autofix, version migration and Portable mode",
                pl: "NTFS Hardlinks, auto-naprawa crashy, migracja wersji i tryb Portable"
            },
            summary: {
                ru: "Экономия гигабайтов диска через общие жёсткие ссылки модов, лечение вылетов в 1 клик, автоматический переезд сборок на новую версию Minecraft, портативный режим для флешки, импорт из Modrinth App и мгновенный вход без заставки.",
                en: "Save gigabytes via NTFS hardlink mod deduplication, fix crashes in 1 click, migrate instances to newer Minecraft versions with snapshot rollback, run portably from USB, import from Modrinth App and open Home instantly.",
                pl: "Oszczędzaj gigabajty dzięki twardym linkom NTFS dla modów, naprawiaj crashe w 1 kliknięciu, migruj paczki na nowsze wersje Minecrafta z kopią zapasową, uruchamiaj z pendrive'a i importuj profile Modrinth App."
            },
            changes: {
                ru: [
                    "Хранилище модов на NTFS Hardlinks (RxModStore): одинаковые .jar/.zip между сборками больше не дублируют место на диске, клонирование сборок работает мгновенно, а в настройках «Запуск» появилась кнопка «Оптимизировать» для дедупликации уже установленных сборок.",
                    "Авто-фикс вылетов в 1 клик: в окне разбора краша появились прямые кнопки «+2 ГБ ОЗУ и запустить» (при OutOfMemory), «Авто-ОЗУ и запустить» (при reserveMemory), «Java: Авто и запустить», «Отключить OptiFine и запустить» и мгновенный перезапуск после установки недостающей зависимости.",
                    "Умная миграция версий сборок: в меню «⋯» сборки появилась кнопка «Обновить версию MC» — автоматически создаётся снимок отката, одним пакетным запросом к Modrinth обновляются совместимые моды, а несовместимые аккуратно отключаются.",
                    "Портативный режим (Portable ZIP) и WinGet: положите файл portable.txt рядом с RxLauncher.exe — и все настройки, аккаунты и игра будут храниться прямо в папке с лаунчером; в релизе теперь выходит готовый архив RxLauncher-portable-x64.zip и добавлены манифесты WinGet.",
                    "Пресет «Комфорт / PvP» в 1 клик (Zoomify, AppleSkin, ShulkerBoxTooltip, BetterF3, Mod Menu / Configured), быстрый кэш каталога, поддержка шейдеров для Forge (Oculus/OptiFine), копирование последнего скриншота прямо с главной, импорт сборок из Modrinth App и локальных CurseForge .zip без API-ключа.",
                    "Мгновенный повторный запуск сразу на главную (без клика «Далее») и исправлены непереведённые ключи интерфейса на странице «Моды»."
                ],
                en: [
                    "NTFS Hardlink Mod Store (RxModStore): identical .jar/.zip files across instances share disk blocks without breaking isolation, cloning packs is near-instant, and Startup Settings adds an Optimize button to deduplicate existing instances.",
                    "1-click Crash Auto-Fix: crash diagnostics now offer direct buttons for +2 GB RAM & relaunch (OutOfMemory), Auto RAM & relaunch (reserveMemory), Auto Java & relaunch, Disable OptiFine & relaunch, and instant relaunch after installing missing dependencies.",
                    "Smart Instance Version Migration: new 'Update MC version' action in the instance menu creates a rollback snapshot, batch-updates compatible mods from Modrinth in one API call, and safely disables incompatible JARs.",
                    "Portable Mode (Portable ZIP) & WinGet: placing portable.txt next to RxLauncher.exe stores data/ and minecraft/ directly beside the executable; releases now ship RxLauncher-portable-x64.zip alongside ready WinGet manifests.",
                    "1-Click Comfort / PvP preset (Zoomify, AppleSkin, ShulkerBoxTooltip, BetterF3, Mod Menu / Configured), 60-second catalog search caching, Forge shader support (Oculus/OptiFine), 1-click Home screenshot copy, Modrinth App profile auto-import, and keyless CurseForge .zip overrides import.",
                    "Instant repeat launch straight to Home (no repeated splash click) and fixed untranslated template keys on the Mods page."
                ],
                pl: [
                    "Magazyn modów NTFS Hardlinks (RxModStore): identyczne pliki .jar/.zip między paczkami nie zajmują dodatkowego miejsca, klonowanie paczek jest błyskawiczne, a w ustawieniach pojawił się przycisk deduplikacji.",
                    "Auto-naprawa crashy w 1 kliknięciu: bezpośrednie przyciski +2 GB RAM i uruchom, Auto RAM, Auto Java, wyłączenie OptiFine oraz szybki restart po doinstalowaniu zależności.",
                    "Inteligentna migracja wersji paczki: nowa opcja w menu paczki tworzy kopię zapasową, aktualizuje zgodne mody jednym zapytaniem Modrinth i bezpiecznie wyłącza niezgodne.",
                    "Tryb Portable (ZIP) i WinGet: plik portable.txt obok RxLauncher.exe zapisuje dane i grę w folderze launchera; wydania zawierają archiwum portable-x64.zip oraz manifesty WinGet.",
                    "Preset Komfort / PvP w 1 kliknięciu, pamięć podręczna katalogu, shadery Forge (Oculus/OptiFine), szybkie kopiowanie ostatniego zrzutu ekranu z głównego ekranu, import z Modrinth App oraz lokalnych archiwów CurseForge .zip.",
                    "Natychmiastowe uruchamianie prosto na ekran główny i naprawione klucze tłumaczeń na stronie Mody."
                ]
            }
        },
        {
            id: "5.1.1-turbo-performance",
            version: "5.1.1",
            date: "2026-12-17T00:15:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ОПТИМИЗАЦИЯ", en: "PERFORMANCE", pl: "OPTYMALIZACJA"},
            title: {
                ru: "Ускорение запуска, ноль фризов и быстрое ядро",
                en: "2x faster startup, zero UI freezes and faster Rust core",
                pl: "Szybsze uruchamianie, zero zacięć UI i szybszy rdzeń Rust"
            },
            summary: {
                ru: "Полностью переработан путь запуска, файловые операции, живые фоны, список версий и проверка ассетов в Rust — лаунчер открывается и реагирует мгновенно без подтормаживаний.",
                en: "Overhauled startup sequencing, synchronous disk I/O, WebGL backdrops, version list rendering and Rust asset scanning so the launcher opens and responds smoothly with no micro-freezes.",
                pl: "Przebudowano start launchera, operacje dyskowe, tła WebGL, renderowanie listy wersji oraz skanowanie zasobów w Rust — aplikacja uruchamia się i działa płynnie bez przycięć."
            },
            changes: {
                ru: [
                    "Мгновенный старт и кнопка «Играть»: убраны 500 мс паузы перевода DOM, блокировка старта обновлением Ely.by и лишняя перезапись статистики; кэш и установленные версии показываются сразу, а онлайн-список подтягивается в фоне.",
                    "Устранены микрофризы UI-потока: RxConfig больше не пишет на диск при чтении пустых ключей и повторных значениях, ползунки и поля аргументов используют отложенную запись, убран тяжёлый глобальный MutationObserver по всему документу.",
                    "Ленивый WebGL и плавный выбор фона: шейдеры не компилируются при статичных обоях и не крутят таймер в простое, а миниатюры фонов в Центре управления рендерятся по кадрам без зависания окна.",
                    "Быстрый интерфейс версий и сборок: чанкованный рендер списка из 700+ версий, кэш списка сборок, асинхронный подсчёт модов, троттлинг сканера скриншотов и ускоренная генерация 3D-иконок блоков.",
                    "Ускоренное Rust-ядро: пакетное сканирование ассетов по папкам вместо тысяч stat-вызовов, вынос проверки библиотек, распаковки natives и записи файлов на spawn_blocking, 24 потока загрузки с пулом на 32 соединения и 8 потоков сканера модов без лишних перезаписей кэша."
                ],
                en: [
                    "Instant startup and Play button: removed the 500ms DOM translation delay, non-blocking Ely.by profile refresh, skipped redundant stats disk rewrites, and render cached/installed versions immediately while refreshing online lists in the background.",
                    "Eliminated UI-thread freezes: RxConfig no longer writes to disk on unset reads or unchanged values, sliders and JVM argument inputs use deferred flushing, and the heavy document-wide MutationObserver has been removed.",
                    "Lazy WebGL and smooth background picker: shaders stay uninitialized on static wallpapers with zero idle timer, and Control Center background thumbnails render frame-by-frame without freezing the UI.",
                    "Faster versions and packs UI: chunked rendering for 700+ versions, cached pack manifests/lists, async mod counting, throttled screenshot scanning, and 16x lighter offscreen block-icon rendering.",
                    "Faster Rust core: directory-batched asset scanning replacing thousands of stat calls, spawn_blocking for library checks, natives extraction and file saves, 24 concurrent downloads with a 32-connection pool, and 8-thread mod scanning with dirty-only cache writes."
                ],
                pl: [
                    "Błyskawiczny start i przycisk Graj: usunięto opóźnienie 500 ms tłumaczenia DOM, odblokowano start od odświeżania Ely.by, pominięto zbędny zapis statystyk i włączono natychmiastowe wyświetlanie wersji z pamięci podręcznej.",
                    "Koniec przycięć interfejsu: RxConfig nie zapisuje na dysk przy pustych odczytach i niezmienionych wartościach, suwaki i pola argumentów używają zapisu opóźnionego, a ciężki globalny MutationObserver został usunięty.",
                    "Leniwy WebGL i płynny wybór tła: shadery nie kompilują się przy statycznych tapetach i nie obciążają CPU w spoczynku, a miniatury teł renderują się klatka po klatce bez zamrażania okna.",
                    "Szybsze listy wersji i paczek: renderowanie porcjami dla 700+ wersji, cache listy paczek, asynchroniczne zliczanie modów, ograniczony skaner zrzutów ekranu i lżejsze generowanie ikon bloków.",
                    "Szybszy rdzeń Rust: grupowe skanowanie folderów zasobów zamiast tysięcy wywołań stat, spawn_blocking dla bibliotek, natywnych DLL i zapisu plików, 24 równoległe pobrania z pulą 32 połączeń oraz 8-wątkowe skanowanie modów."
                ]
            }
        },
        {
            id: "5.1.0-rxtunnel-quickplay-fps-bisect",
            version: "5.1.0",
            date: "2026-12-16T23:30:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "КРУПНОЕ", en: "MAJOR", pl: "DUŻA"},
            title: {
                ru: "RxTunnel, Quick Play, Auto-GPU, FPS Boost и поиск сломанных модов",
                en: "RxTunnel, Quick Play, Auto-GPU, 1-click FPS Boost and 50/50 Mod Bisect",
                pl: "RxTunnel, Quick Play, Auto-GPU, FPS Boost i wyszukiwanie uszkodzonych modów"
            },
            summary: {
                ru: "Открывайте локальный мир друзьям в 1 клик без Hamachi и Radmin, заходите в миры и на серверы прямо с главного экрана, собирайте FPS-сборки одной галочкой и находите крашащий мод за пару запусков.",
                en: "Share your local Minecraft world with friends in 1 click without Hamachi or Radmin, jump straight into worlds and servers from Home, add FPS Boost mods with one toggle, and isolate crashing mods via 50/50 bisect.",
                pl: "Udostępniaj lokalny świat znajomym jednym kliknięciem bez Hamachi i Radmina, wchodź od razu do światów i na serwery z ekranu głównego, instaluj pakiet FPS Boost jednym przełącznikiem i znajduj psujące mody metodą 50/50."
            },
            changes: {
                ru: [
                    "RxTunnel (Играть вместе): встроенный ретранслятор миров без Hamachi, Radmin и модов. Автоматически ловит LAN-порт Minecraft, выдаёт адрес rxlauncher.xyz:255xx, показывает друзей онлайн и позволяет звать их в 1 клик (до 3 игроков бесплатно, до 10 и 12 часов с Игрок+).",
                    "Quick Play с главного экрана и вкладки «Миры»: быстрые чипы последних миров (Minecraft 1.20+) и сохранённых серверов прямо под кнопкой «Играть».",
                    "Windows Auto-GPU + Generational ZGC: автоматическая привязка дискретной видеокарты (NVIDIA/AMD) к java.exe/javaw.exe без прав администратора и опциональный профиль ZGC на Java 21+ для плавного фреймтайма.",
                    "Пресет «FPS Boost в 1 клик» при создании сборки: автоматическая установка Sodium/Embeddium, Lithium, FerriteCore, EntityCulling, ImmediatelyFast и опционально Iris/Oculus с проверкой хешей и сканером стилеров.",
                    "Мастер «Найти виновника (50/50)» в разделе «Моды» и в окне вылета: бинарный поиск конфликтного JAR-мода с автоматическим сохранением исходного списка и полным откатом.",
                    "Протокол rxlauncher:// и ярлыки на рабочий стол: запуск сборок (rxlauncher://launch/), вход на сервер (rxlauncher://play/), установка сборок по ссылке (rxlauncher://pack/RX1-…) и создание .lnk-ярлыков в 1 клик."
                ],
                en: [
                    "RxTunnel (Play Together): built-in LAN world relay with no Hamachi, Radmin or mods required. Auto-detects Minecraft's LAN port, allocates an rxlauncher.xyz:255xx address, syncs to Friends presence and lets friends join in 1 click (up to 3 players free, up to 10 players & 12h with Player+).",
                    "Quick Play on Home & Worlds: 1-click chips under Play to launch straight into recent singleplayer worlds (Minecraft 1.20+) or saved servers.",
                    "Windows Auto-GPU & Generational ZGC: automatically assigns High Performance discrete GPU to java.exe/javaw.exe without admin rights, plus optional ZGC mode on Java 21+ for smoother frame times.",
                    "1-Click FPS Boost preset in Create Instance: automatically installs Sodium/Embeddium, Lithium, FerriteCore, EntityCulling, ImmediatelyFast and optional Iris/Oculus with hash verification and stealer scanning.",
                    "50/50 Mod Crash Bisect wizard in Mods and the Crash dialog: binary-searches conflicting JAR mods while keeping a safe snapshot to restore everything anytime.",
                    "rxlauncher:// protocol & Desktop shortcuts: handle pack, server and launch deep links and create Windows .lnk desktop shortcuts for any instance or version."
                ],
                pl: [
                    "RxTunnel (Graj razem): wbudowany przekaźnik światów LAN bez Hamachi, Radmina i modów. Automatycznie wykrywa port LAN, przydziela adres rxlauncher.xyz:255xx i synchronizuje się z listą znajomych (do 3 graczy za darmo, do 10 graczy i 12 godz. z Gracz+).",
                    "Quick Play na ekranie głównym i w Światach: szybkie wejście jednym kliknięciem do ostatnich światów (Minecraft 1.20+) oraz zapisanych serwerów.",
                    "Windows Auto-GPU i Generational ZGC: automatyczne przypisanie dedykowanej karty graficznej dla java.exe/javaw.exe bez uprawnień administratora oraz opcjonalny profil ZGC dla Java 21+.",
                    "Pakiet „FPS Boost w 1 klik” przy tworzeniu paczki: automatyczna instalacja Sodium/Embeddium, Lithium, FerriteCore, EntityCulling, ImmediatelyFast i opcjonalnie Iris/Oculus z weryfikacją skrótów.",
                    "Kreator „Znajdź winowajcę (50/50)” w Modach i oknie błędu: wyszukiwanie binarne psującego moda JAR z bezpiecznym przywracaniem wszystkich modów.",
                    "Protokół rxlauncher:// i skróty na pulpicie: obsługa linków paczek, serwerów i uruchamiania oraz tworzenie skrótów .lnk na pulpicie Windows."
                ]
            }
        },
        {
            id: "5.0.1-plus-backups-badges",
            version: "5.0.1",
            date: "2026-12-16T21:30:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ПАТЧ", en: "PATCH", pl: "POPRAWKA"},
            title: {ru: "Облачные бэкапы миров, Игрок+ и значок Rx в табе", en: "Cloud world backups, Player+ page and expanded Rx tab badge", pl: "Kopie światów w chmurze, Gracz+ i szersze wsparcie odznaki Rx"},
            summary: {
                ru: "Облачные копии теперь сохраняют миры (saves), кнопка «Оформить» открывает страницу тарифов Игрок+ с подставленным ником, а значок Rx в табе работает на 1.20.x и 1.21.x.",
                en: "Cloud backups now include worlds (saves), the Player+ button opens the checkout page with your nickname pre-filled, and the in-game Rx tab badge now works across 1.20.x and 1.21.x.",
                pl: "Kopie w chmurze obsługują teraz światy (saves), przycisk Gracz+ otwiera stronę planów z wpisanym nickiem, a odznaka Rx na liście graczy działa w 1.20.x i 1.21.x."
            },
            changes: {
                ru: [
                    "Облачные бэкапы (Игрок+): добавлен раздел «Миры» (папка saves до 100 МБ) и кнопка быстрого перехода к оформлению Игрок+.",
                    "Кнопка «Оформить» в окне Игрок+ теперь ведёт на rxlauncher.xyz/plus/ с автоматической подстановкой вашего ника.",
                    "Значок Rx в табе расширен на популярные версии 1.20.1, 1.20.4, 1.20.6, 1.21, 1.21.1, 1.21.3, 1.21.5 и 1.21.8 (в дополнение к 1.16.5, 1.21.4 и 1.21.11).",
                    "В «Настройки → О лаунчере» добавлены быстрые ссылки на Игрок+, соглашение, политику конфиденциальности и контакты поддержки.",
                    "Исправлено: пропущенная форма множественного числа в английской локализации и строгая проверка переводов в CI."
                ],
                en: [
                    "Cloud backups (Player+): added Worlds (saves folder up to 100 MB) and a quick button to open the Player+ page.",
                    "The Player+ upgrade button now opens rxlauncher.xyz/plus/ with your account nickname pre-filled.",
                    "Expanded the in-game Rx tab badge to 1.20.1, 1.20.4, 1.20.6, 1.21, 1.21.1, 1.21.3, 1.21.5 and 1.21.8 (in addition to 1.16.5, 1.21.4 and 1.21.11).",
                    "Added quick links to Player+, Terms, Privacy Policy and support contacts in Settings → About.",
                    "Fixed a missing plural form in the English locale and enforced strict translation checks in CI."
                ],
                pl: [
                    "Kopie w chmurze (Gracz+): dodano Światy (folder saves do 100 MB) oraz przycisk szybkiego przejścia do strony Gracz+.",
                    "Przycisk zakupu Gracz+ otwiera teraz rxlauncher.xyz/plus/ z automatycznie wpisanym nickiem konta.",
                    "Rozszerzono odznakę Rx na liście graczy o wersje 1.20.1, 1.20.4, 1.20.6, 1.21, 1.21.1, 1.21.3, 1.21.5 i 1.21.8.",
                    "W Ustawienia → O programie dodano szybkie linki do Gracz+, regulaminu, polityki prywatności i kontaktów.",
                    "Naprawiono brakującą formę liczby mnogiej w angielskim tłumaczeniu i wymuszono ścisłą walidację tłumaczeń w CI."
                ]
            }
        },
        {
            id: "5.0.0-redesign",
            version: "5.0.0",
            date: "2026-12-06T22:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW", pl: "NOWOŚĆ"},
            title: {ru: "RxLauncher 5.0 — переделан с нуля", en: "RxLauncher 5.0 — rebuilt from scratch", pl: "RxLauncher 5.0 — zbudowany od nowa"},
            summary: {
                ru: "Новый интерфейс в стиле игровой консоли: крупная обложка сборки, живые фоны, знакомство при первом запуске, текст песни прямо на главной, трофеи, окно «Кто играет?» и полностью новые настройки, сборки, версии, консоль и друзья.",
                en: "A new console-style interface: a big instance cover, live backgrounds, a first-run welcome, song lyrics right on the home screen, trophies, a “Who's playing?” screen and brand-new settings, instances, versions, console and friends.",
                pl: "Nowy interfejs w stylu konsoli: duża okładka instancji, żywe tła, powitanie przy pierwszym uruchomieniu, tekst piosenki na ekranie głównym, trofea, ekran „Kto gra?” i zupełnie nowe ustawienia, instancje, wersje, konsola i znajomi."
            },
            changes: {
                ru: [
                    "Весь лаунчер переделан в стиле PlayStation 5 и Steam Deck: главная с крупной обложкой и рядом сборок, новые верхняя панель, окна и анимации.",
                    "Знакомство при первом запуске и после обновления: выбор языка, вход или регистрация прямо в лаунчере, фон, ник (можно завести сразу несколько) и оптимизация под ваш компьютер. При каждом запуске — заставка «hello».",
                    "Живые фоны теперь видео в высоком качестве и не тормозят; выбор фона — листанием, как в карусели.",
                    "Текст песни на главной: строки появляются по свободному месту экрана и загораются по словам, как в Apple Music. Новый раздел настроек «Музыка» — любой шрифт с русскими и английскими буквами, размер, изгиб строк и подсветка слов.",
                    "Остров с музыкой переехал на главную, значки Spotify, SoundCloud, YouTube Music и Яндекс Музыки стали чёткими.",
                    "Сборки: список как у миров, порядок меняется перетаскиванием (его видит и главная), большое окно «Новая сборка» и иконка сборки из любого блока.",
                    "Новые окна: настройки с разделами на весь экран, версии с группами «Установлены» и «Доступны», консоль, «Кто играет?» для переключения ников, люди, профиль и админка.",
                    "Друзья: трофеи вместо плиток — кольцо прогресса, шкала часов в игре, медали за годы аккаунта и награды.",
                    "Иконки блоков объёмные и чёткие, мелкие иконки модов больше не размываются.",
                    "Новая аватарка лаунчера, новый 3D-значок в Discord и новый установщик.",
                    "Исправлено: ложное «Нет связи с серверами версий» — параллельные запросы больше не отменяют друг друга.",
                    "Исправлено: моды, перетащенные с рабочего стола или из «Загрузок», больше не считаются «не JAR-модами».",
                    "Исправлено: белый текст на белом в «Кто может копировать мою сборку», неровные головы скинов, обрезанные кнопки и карточки при наведении."
                ],
                en: [
                    "The whole launcher is redesigned in a PlayStation 5 and Steam Deck style: a home screen with a big cover and a row of instances, a new top bar, windows and animations.",
                    "A welcome on first launch and after updating: language, sign-in or sign-up right in the launcher, background, nick (you can add several at once) and optimization for your PC. Every launch opens with a “hello” splash.",
                    "Live backgrounds are now high-quality video without lag; backgrounds are picked by swiping through a carousel.",
                    "Song lyrics on the home screen: lines appear in free space and light up word by word, like Apple Music. A new Music section in settings — any font with Russian and English letters, size, curved lines and word highlighting.",
                    "The music island moved to the home screen, and the Spotify, SoundCloud, YouTube Music and Yandex Music icons are now crisp.",
                    "Instances: a list like worlds, order changed by dragging (the home screen uses it too), a big “New instance” window and an instance icon from any block.",
                    "New windows: full-screen settings with sections, versions grouped into Installed and Available, the console, “Who's playing?” for switching nicks, people, profile and admin.",
                    "Friends: trophies instead of tiles — a progress ring, a playtime track, medals for account years and awards.",
                    "Block icons are 3D and sharp, and small mod icons are no longer blurry.",
                    "A new launcher avatar, a new 3D Discord icon and a new installer.",
                    "Fixed: a false “No connection to version servers” — parallel requests no longer cancel each other.",
                    "Fixed: mods dragged from the desktop or Downloads are no longer rejected as “not JAR mods”.",
                    "Fixed: white text on white in “Who can copy my instance”, uneven skin heads, buttons and cards cut off on hover."
                ],
                pl: [
                    "Cały launcher ma nowy wygląd w stylu PlayStation 5 i Steam Deck: ekran główny z dużą okładką i rzędem instancji, nowy górny pasek, okna i animacje.",
                    "Powitanie przy pierwszym uruchomieniu i po aktualizacji: język, logowanie lub rejestracja w launcherze, tło, nick (można dodać kilka naraz) i optymalizacja pod twój komputer. Każde uruchomienie zaczyna się od ekranu „hello”.",
                    "Żywe tła to teraz wideo w wysokiej jakości bez przycięć; tło wybiera się przewijając karuzelę.",
                    "Tekst piosenki na ekranie głównym: wersy pojawiają się w wolnym miejscu i zapalają słowo po słowie, jak w Apple Music. Nowa sekcja ustawień „Muzyka” — dowolna czcionka z literami rosyjskimi i angielskimi, rozmiar, wygięcie wersów i podświetlanie słów.",
                    "Wyspa z muzyką przeniosła się na ekran główny, a ikony Spotify, SoundCloud, YouTube Music i Yandex Music są teraz ostre.",
                    "Instancje: lista jak przy światach, kolejność zmieniana przeciąganiem (używa jej też ekran główny), duże okno „Nowa instancja” i ikona instancji z dowolnego bloku.",
                    "Nowe okna: ustawienia z sekcjami na cały ekran, wersje w grupach „Zainstalowane” i „Dostępne”, konsola, „Kto gra?” do przełączania nicków, ludzie, profil i panel admina.",
                    "Znajomi: trofea zamiast kafelków — pierścień postępu, oś czasu gry, medale za lata konta i nagrody.",
                    "Ikony bloków są trójwymiarowe i ostre, a małe ikony modów nie są już rozmyte.",
                    "Nowy awatar launchera, nowa ikona 3D w Discordzie i nowy instalator.",
                    "Poprawiono: fałszywe „Brak połączenia z serwerami wersji” — równoległe zapytania już się nie anulują.",
                    "Poprawiono: mody przeciągnięte z pulpitu lub z „Pobranych” nie są już odrzucane jako „nie mody JAR”.",
                    "Poprawiono: biały tekst na białym w „Kto może kopiować moją instancję”, nierówne głowy skinów, przycięte przyciski i karty po najechaniu."
                ]
            }
        },
        {
            id: "4.11.0-instances",
            version: "4.11.0",
            date: "2026-12-02T12:00:00+03:00",
            image: "assets/version-heroes/1.20.webp",
            tag: {ru: "НОВОЕ", en: "NEW", pl: "NOWOŚĆ"},
            title: {ru: "Сборки как у профи", en: "Pro-level instances", pl: "Instancje jak u profesjonalistów"},
            summary: {
                ru: "Сборки с FTB, Technic и CurseForge, своя Java и команды запуска для каждой сборки, шаблоны, блокировка и откат обновлений модов, менеджер миров, логи на mclo.gs с диагностикой — и лаунчер больше не зависает, пока грузится игра.",
                en: "Modpacks from FTB, Technic and CurseForge, per-instance Java and launch commands, templates, mod update locks and rollback, a world manager, mclo.gs logs with diagnostics — and no more launcher freezes while the game loads.",
                pl: "Paczki z FTB, Technic i CurseForge, własna Java i polecenia uruchamiania dla każdej instancji, szablony, blokada i cofanie aktualizacji modów, menedżer światów, logi na mclo.gs z diagnostyką — i launcher nie zawiesza się już podczas ładowania gry."
            },
            changes: {
                ru: [
                    "«Сборки → Платформы»: поиск и установка модпаков FTB, Technic и CurseForge (для CurseForge нужен свой бесплатный ключ API). Кнопка «Импорт сборки» принимает и .mrpack, и .zip с CurseForge.",
                    "В настройках сборки — «Java и команды запуска»: своя версия Java или свой java.exe, без общих аргументов, без оптимизаций лаунчера, переменные окружения.",
                    "Команды перед запуском и после выхода из игры для каждой сборки (бэкап, синхронизация, свой скрипт). Каждую новую команду нужно подтвердить в системном окне.",
                    "Шаблоны: «Сохранить как шаблон» в настройках сборки, затем выберите шаблон при создании новой. Дублирование спрашивает, что копировать: всё, без миров или только моды и настройки.",
                    "Замок у мода в окне «Моды» — его больше не предлагают обновить, и обновление сборки его не трогает.",
                    "Откат: перед обновлением модов или сборки старые файлы откладываются. Кнопка «Откатить» в окне модов и в настройках сборки возвращает всё как было (и сам откат тоже можно отменить).",
                    "«Миры и копии»: поиск и фильтр по сборкам, экспорт мира в .zip, копирование в другую сборку, удаление с копией, управление копиями, импорт мира и выбор числа автокопий.",
                    "Консоль: «mclo.gs» загружает лог и копирует ссылку, а mclo.gs сразу подсказывает найденные проблемы. «Диагностика» собирает отчёт о системе, Java, сборке, модах и сбоях. Токены и пароли из логов вырезаются.",
                    "Исправлено: обновлённый в окне «Моды» мод сборки с Modrinth больше не скачивается заново старой версией при запуске.",
                    "Лаунчер больше не зависает, пока грузится игра: лог игры приходит пачками, а не построчно. Раньше модовый клиент мог «повесить» лаунчер на минуты, теперь интерфейс остаётся плавным.",
                    "Быстрее перед запуском и в больших сборках: окно «Моды» на сотнях модов, раздел «Сборки» и консоль во время загрузки игры больше не подтормаживают.",
                    "Если нет доступа к папке игры или места на диске, лаунчер сразу говорит об этом, а не пишет, что «обрывается интернет»."
                ],
                en: [
                    "Instances → Platforms: search and install FTB, Technic and CurseForge modpacks (CurseForge needs your own free API key). “Import pack” takes both .mrpack and CurseForge .zip files.",
                    "Instance settings → Java and launch commands: a specific Java version or your own java executable, skip global arguments or launcher optimizations, environment variables.",
                    "Pre-launch and post-exit commands per instance (backups, sync, your own script). Every new command has to be confirmed in a system dialog.",
                    "Templates: “Save as template” in instance settings, then pick it when creating a new instance. Duplicate now asks what to copy: everything, without worlds, or mods and configs only.",
                    "Lock a mod in the Mods window — it's no longer offered for updates and modpack updates leave it alone.",
                    "Rollback: old files are set aside before mod or modpack updates. “Roll back” in the Mods window and in instance settings puts everything back (and the rollback itself can be undone).",
                    "Worlds and copies: search and filter by instance, export a world to .zip, copy it to another instance, delete with a safety copy, manage copies, import a world and choose how many auto copies to keep.",
                    "Console: “mclo.gs” uploads the log and copies the link, and mclo.gs points out known problems right away. “Diagnostics” builds a report on your system, Java, instance, mods and crashes. Tokens and passwords are stripped from logs.",
                    "Fixed: a mod updated in the Mods window of a Modrinth modpack no longer gets its old version downloaded again on launch.",
                    "The launcher no longer freezes while the game loads: the game log arrives in batches instead of line by line. A modded client used to hang the launcher for minutes; now the UI stays smooth.",
                    "Faster before launch and in big instances: the Mods window with hundreds of mods, the Instances section and the console during game loading no longer stutter.",
                    "If the game folder is not writable or the disk is full, the launcher now says so instead of blaming the internet connection."
                ],
                pl: [
                    "„Instancje → Platformy”: wyszukiwanie i instalacja paczek FTB, Technic i CurseForge (CurseForge wymaga własnego darmowego klucza API). „Importuj paczkę” przyjmuje i .mrpack, i .zip z CurseForge.",
                    "Ustawienia instancji → Java i polecenia uruchamiania: konkretna wersja Javy lub własny plik java, bez globalnych argumentów, bez optymalizacji launchera, zmienne środowiskowe.",
                    "Polecenia przed uruchomieniem i po wyjściu z gry dla każdej instancji (kopia, synchronizacja, własny skrypt). Każde nowe polecenie trzeba potwierdzić w oknie systemowym.",
                    "Szablony: „Zapisz jako szablon” w ustawieniach instancji, potem wybierz go przy tworzeniu nowej. Duplikowanie pyta, co skopiować: wszystko, bez światów lub tylko mody i konfigurację.",
                    "Kłódka przy modzie w oknie „Mody” — nie jest już proponowany do aktualizacji, a aktualizacja paczki go nie rusza.",
                    "Cofanie: przed aktualizacją modów lub paczki stare pliki są odkładane. „Cofnij” w oknie modów i w ustawieniach instancji przywraca wszystko (samo cofnięcie też można odwrócić).",
                    "„Światy i kopie”: wyszukiwanie i filtr po instancjach, eksport świata do .zip, kopiowanie do innej instancji, usuwanie z kopią, zarządzanie kopiami, import świata i wybór liczby autokopii.",
                    "Konsola: „mclo.gs” wysyła log i kopiuje link, a mclo.gs od razu wskazuje znane problemy. „Diagnostyka” tworzy raport o systemie, Javie, instancji, modach i awariach. Tokeny i hasła są usuwane z logów.",
                    "Poprawiono: mod zaktualizowany w oknie „Mody” w paczce z Modrinth nie jest już ponownie pobierany w starej wersji przy uruchomieniu.",
                    "Launcher nie zawiesza się już podczas ładowania gry: log gry przychodzi paczkami, a nie linia po linii. Klient z modami potrafił zawiesić launcher na minuty, teraz interfejs pozostaje płynny.",
                    "Szybciej przed uruchomieniem i w dużych instancjach: okno „Mody” z setkami modów, sekcja „Instancje” i konsola podczas ładowania gry już nie przycinają.",
                    "Gdy brakuje dostępu do folderu gry lub miejsca na dysku, launcher mówi o tym od razu, zamiast winić połączenie z internetem."
                ]
            }
        },
        {
            id: "4.10.0-badge",
            version: "4.10.0",
            date: "2026-11-29T12:00:00+03:00",
            image: "assets/version-heroes/1.18.webp",
            tag: {ru: "НОВОЕ", en: "NEW", pl: "NOWOŚĆ"},
            title: {ru: "Значок Rx в табе", en: "Rx badge in the player list", pl: "Znaczek Rx na liście graczy"},
            summary: {
                ru: "В списке игроков (Tab) рядом с ником теперь виден значок Rx у всех, кто играет с RxLauncher, — на любом сервере в версиях 1.16.5, 1.21.4 и 1.21.11.",
                en: "The player list (Tab) now shows an Rx badge next to the nick of everyone playing with RxLauncher — on any server in 1.16.5, 1.21.4 and 1.21.11.",
                pl: "Na liście graczy (Tab) obok nicku widać teraz znaczek Rx u każdego, kto gra z RxLauncherem — na dowolnym serwerze w wersjach 1.16.5, 1.21.4 i 1.21.11."
            },
            changes: {
                ru: [
                    "Значок Rx в табе: видно, кто из игроков на сервере тоже играет с RxLauncher. Работает в 1.16.5, 1.21.4 и 1.21.11 — в vanilla и с Fabric, Forge, NeoForge, Quilt; аккаунт RxLauncher не нужен.",
                    "Ваш значок видят другие игроки RxLauncher, пока игра запущена. Выключить — «Настройки → Игровой процесс → Значок Rx в табе»."
                ],
                en: [
                    "Rx badge in the player list: see which players on the server also play with RxLauncher. Works in 1.16.5, 1.21.4 and 1.21.11 — vanilla and with Fabric, Forge, NeoForge, Quilt; no RxLauncher account needed.",
                    "Other RxLauncher players see your badge while the game is running. Turn it off in Settings → Gameplay → Rx badge in the player list."
                ],
                pl: [
                    "Znaczek Rx na liście graczy: widać, kto na serwerze też gra z RxLauncherem. Działa w 1.16.5, 1.21.4 i 1.21.11 — w vanilla oraz z Fabric, Forge, NeoForge, Quilt; konto RxLaunchera nie jest potrzebne.",
                    "Inni gracze RxLaunchera widzą twój znaczek, gdy gra jest uruchomiona. Wyłączysz go w „Ustawienia → Rozgrywka → Znaczek Rx na liście graczy”."
                ]
            }
        },
        {
            id: "4.9.0-smooth",
            version: "4.9.0",
            date: "2026-11-29T21:00:00+03:00",
            image: "assets/version-heroes/1.19.webp",
            tag: {ru: "ФИКСЫ", en: "FIXES", pl: "POPRAWKI"},
            title: {ru: "Плавная прокрутка на частоте монитора", en: "Smooth scrolling at your monitor's refresh rate", pl: "Płynne przewijanie z częstotliwością monitora"},
            summary: {
                ru: "Каталог и списки снова прокручиваются с частотой вашего монитора — 60, 144 Гц или больше. Раньше при масштабе Windows ниже 150 % прокрутка каталога проседала примерно до 30 кадров.",
                en: "The catalog and lists scroll at your monitor's refresh rate again — 60, 144 Hz or more. Before, with Windows scaling below 150%, catalog scrolling dropped to about 30 frames.",
                pl: "Katalog i listy znów przewijają się z częstotliwością twojego monitora — 60, 144 Hz lub więcej. Wcześniej przy skalowaniu Windows poniżej 150% przewijanie katalogu spadało do około 30 klatek."
            },
            changes: {
                ru: [
                    "Прокрутка каталога, модов, друзей, настроек и других списков идёт на видеокарте: на мониторе 144 Гц — 144 кадра вместо примерно 30.",
                    "Открытый каталог больше не нагружает компьютер: индикатор «Загружаем ещё» крутился всё время и перерисовывал окно 144 раза в секунду. Теперь он виден только во время догрузки."
                ],
                en: [
                    "The catalog, mods, friends, settings and other lists now scroll on the GPU: 144 frames on a 144 Hz monitor instead of about 30.",
                    "An open catalog no longer loads your PC: the \"Loading more\" indicator kept spinning and redrew the window 144 times a second. Now it shows only while more results load."
                ],
                pl: [
                    "Katalog, mody, znajomi, ustawienia i inne listy przewijają się na karcie graficznej: na monitorze 144 Hz — 144 klatki zamiast około 30.",
                    "Otwarty katalog nie obciąża już komputera: wskaźnik „Ładujemy więcej” kręcił się cały czas i przerysowywał okno 144 razy na sekundę. Teraz widać go tylko podczas doładowywania."
                ]
            }
        },
        {
            id: "4.8.0-together",
            version: "4.8.0",
            date: "2026-11-29T18:00:00+03:00",
            image: "assets/version-heroes/1.20.webp",
            tag: {ru: "НОВОЕ", en: "NEW", pl: "NOWOŚĆ"},
            title: {ru: "Переписка с друзьями, зеркала и польский язык", en: "Friend chat, download mirrors and Polish", pl: "Czat ze znajomymi, mirrory pobierania i język polski"},
            summary: {
                ru: "Пишите друзьям прямо из лаунчера, сохраняйте конфиги и моды на сайт, а файлы игры теперь качаются через самое быстрое из трёх зеркал — даже там, где Mojang не открывается. Плюс остров с Яндекс Музыкой, YouTube Music и SoundCloud, польский язык и обновлённый интерфейс.",
                en: "Message friends right from the launcher, back up configs and mods to the site, and game files now download through the fastest of three mirrors — even where Mojang does not open. Plus Yandex Music, YouTube Music and SoundCloud in the island, Polish and a refreshed interface.",
                pl: "Pisz do znajomych prosto z launchera, zapisuj konfiguracje i mody na stronie, a pliki gry pobierają się teraz przez najszybszy z trzech mirrorów — nawet tam, gdzie Mojang się nie otwiera. Do tego Yandex Music, YouTube Music i SoundCloud na wyspie, język polski i odświeżony interfejs."
            },
            changes: {
                ru: [
                    "Переписка с друзьями: кнопка «Написать» у друга. Сообщения исчезают через 6 часов, хранятся 7 последних. Друга можно заглушить. Адрес сервера из каталога сайта приходит карточкой с кнопкой «Играть».",
                    "Зеркала загрузки: серверы Mojang, зеркало RxLauncher и BMCLAPI. «Авто» само проверяет их и берёт самое быстрое рабочее — версии, библиотеки, ассеты, Fabric, Forge, NeoForge и Quilt качаются даже там, где Mojang заблокирован.",
                    "Бэкапы на сайте для Игрок+: конфиги до 50 МБ, моды до 100 МБ, ресурспаки до 30 МБ. Сохранить и вернуть — одной кнопкой («Друзья» → «Бэкапы»).",
                    "Остров с музыкой: кроме Spotify — SoundCloud, YouTube Music и Яндекс Музыка, со значком сервиса. Если открыто несколько — Spotify, затем SoundCloud, затем YouTube Music и Яндекс.",
                    "Польский язык в лаунчере.",
                    "Discord: новый текст статуса без лишнего и значок роли — Developer, Admin, Tester+, Tester, Plus или Player.",
                    "Интерфейс: окно «Люди» — аккуратный список, в шапке понятная кнопка «Указать ник», карточка ника подсказывает правила сразу, меню всегда с подписями (переключатель — в «Оформлении»), анимации быстрее.",
                    "Новые роли Developer и Tester+."
                ],
                en: [
                    "Friend chat: a Message button next to each friend. Messages disappear after 6 hours, the last 7 are kept. A friend can be muted. A server address from the site catalog arrives as a card with a Play button.",
                    "Download mirrors: Mojang servers, the RxLauncher mirror and BMCLAPI. \"Auto\" checks them and picks the fastest working one — versions, libraries, assets, Fabric, Forge, NeoForge and Quilt download even where Mojang is blocked.",
                    "Backups on the site for Player+: configs up to 50 MB, mods up to 100 MB, resource packs up to 30 MB. Save and restore with one button (Friends → Backups).",
                    "Music island: besides Spotify — SoundCloud, YouTube Music and Yandex Music, with the service icon. If several are open: Spotify, then SoundCloud, then YouTube Music and Yandex.",
                    "Polish language in the launcher.",
                    "Discord: a cleaner status text and a role badge — Developer, Admin, Tester+, Tester, Plus or Player.",
                    "Interface: the People window is a tidy list, a clear \"Set nickname\" button in the title bar, the nickname card shows the rules right away, the menu always has labels (toggle in Appearance), faster animations.",
                    "New Developer and Tester+ roles."
                ],
                pl: [
                    "Czat ze znajomymi: przycisk „Napisz” przy znajomym. Wiadomości znikają po 6 godzinach, zostaje 7 ostatnich. Znajomego można wyciszyć. Adres serwera z katalogu strony przychodzi jako karta z przyciskiem „Graj”.",
                    "Mirrory pobierania: serwery Mojang, mirror RxLauncher i BMCLAPI. „Auto” sam je sprawdza i wybiera najszybszy działający — wersje, biblioteki, zasoby, Fabric, Forge, NeoForge i Quilt pobierają się nawet tam, gdzie Mojang jest zablokowany.",
                    "Kopie na stronie dla Player+: konfiguracje do 50 MB, mody do 100 MB, paczki zasobów do 30 MB. Zapisz i przywróć jednym przyciskiem (Znajomi → Kopie).",
                    "Wyspa z muzyką: oprócz Spotify — SoundCloud, YouTube Music i Yandex Music, z ikoną serwisu. Gdy otwartych jest kilka: Spotify, potem SoundCloud, potem YouTube Music i Yandex.",
                    "Język polski w launcherze.",
                    "Discord: czytelniejszy status i ikona roli — Developer, Admin, Tester+, Tester, Plus lub Player.",
                    "Interfejs: okno „Ludzie” to schludna lista, w nagłówku jasny przycisk „Ustaw nick”, karta nicku od razu pokazuje zasady, menu zawsze z podpisami (przełącznik w „Wyglądzie”), szybsze animacje.",
                    "Nowe role Developer i Tester+."
                ]
            }
        },
        {
            id: "4.7.0-horizon",
            version: "4.7.0",
            date: "2026-11-24T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Minecraft на Rust: Horizon в лаунчере", en: "Minecraft in Rust: Horizon in the launcher"},
            summary: {
                ru: "В лаунчере можно играть в Horizon — Minecraft 26.3, переписанный на Rust. Включите его в настройках, выберите «Horizon 26.3» в списке версий и нажмите «Играть»: всё нужное скачается и подготовится само.",
                en: "You can play Horizon in the launcher: Minecraft 26.3 rewritten in Rust. Turn it on in the settings, pick \"Horizon 26.3\" in the version list and press Play: everything it needs is downloaded and prepared for you."
            },
            changes: {
                ru: [
                    "Настройки → Игровой процесс → «Rust-клиент Horizon»: после включения в списке версий появляется «Horizon 26.3» и вкладка Horizon (Rust).",
                    "Первый запуск скачивает клиент Horizon (~80 МБ), файлы Minecraft 26.3 (~0,5 ГБ) и Java 25 и за несколько минут готовит ресурсы игры. Следующие запуски — сразу.",
                    "Сборка Horizon проверяется по подписи проекта и SHA-256, новые сборки скачиваются сами. Без интернета запускается уже скачанная.",
                    "Работает с любым аккаунтом лаунчера. Миры и настройки Horizon хранятся отдельно, в папке horizon.",
                    "Это ранняя версия проекта: моды Fabric/Forge не поддерживаются, на серверы 1.20.2–26.3 заходит, но возможны отличия от обычного Minecraft."
                ],
                en: [
                    "Settings → Gameplay → \"Horizon Rust client\": once it is on, the version list shows \"Horizon 26.3\" and a Horizon (Rust) tab.",
                    "The first launch downloads the Horizon client (~80 MB), the Minecraft 26.3 files (~0.5 GB) and Java 25, and prepares the game resources in a few minutes. Later launches start right away.",
                    "The Horizon build is checked against the project's signature and SHA-256, and new builds download by themselves. Offline, the build you already have starts.",
                    "Works with any launcher account. Horizon worlds and settings are kept separately in the horizon folder.",
                    "The project is at an early stage: Fabric/Forge mods are not supported, and it joins 1.20.2–26.3 servers, but it may still differ from regular Minecraft."
                ]
            }
        },
        {
            id: "4.6.0-fixes",
            version: "4.6.0",
            date: "2026-11-19T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ИСПРАВЛЕНИЯ", en: "FIXES"},
            title: {ru: "Исправлены баги, оптимизация лучше", en: "Bug fixes and better performance"},
            summary: {
                ru: "Лаунчер стал стабильнее и быстрее: исправлены ошибки с модами и сборками, закрытием окна, обновлениями и островом Spotify, а работа с файлами стала надёжнее.",
                en: "The launcher is more stable and faster: fixes for mods and packs, closing the window, updates and the Spotify island, and safer file handling."
            },
            changes: {
                ru: [
                    "Удаление модов в сборках: мод убирается и из папки, и из списка сборки, поэтому при запуске он больше не скачивается заново. Отключённые моды (.disabled и .dis) видны везде.",
                    "Проверка модов на стилеры: если мод не удалось проверить, лаунчер предупредит, а не пропустит его молча.",
                    "Крестик закрывает лаунчер сразу, даже во время загрузок. Во время игры он, как и раньше, прячет лаунчер в трей, а после игры окно возвращается само.",
                    "Обновления лаунчера: скачанный установщик проверяется ещё раз прямо перед запуском.",
                    "Распаковка архивов, Java и библиотек: файл появляется только после полной проверки, оборванная загрузка больше не оставляет битых файлов.",
                    "Остров Spotify работает в отдельном потоке и не подвешивает лаунчер, если служба мультимедиа Windows зависла.",
                    "Вход через Discord не теряется, если браузер вернул ответ раньше времени.",
                    "Ядро собрано на новых версиях библиотек: распаковка быстрее, установщик модов-загрузчиков закрывается вместе с лаунчером."
                ],
                en: [
                    "Deleting mods in packs: the mod is removed from both the folder and the pack list, so it is no longer downloaded again on launch. Disabled mods (.disabled and .dis) show up everywhere.",
                    "Stealer scan: if a mod could not be checked, the launcher warns you instead of silently letting it through.",
                    "The close button closes the launcher right away, even during downloads. While playing it still hides the launcher to the tray, and the window comes back by itself after the game.",
                    "Launcher updates: the downloaded installer is verified again right before it runs.",
                    "Unpacking archives, Java and libraries: a file appears only after a full check, and an interrupted download no longer leaves broken files.",
                    "The Spotify island runs on its own thread and no longer freezes the launcher when the Windows media service hangs.",
                    "Discord sign-in is no longer lost when the browser answers too early.",
                    "The core is built on newer libraries: faster unpacking, and the mod loader installer closes together with the launcher."
                ]
            }
        },
        {
            id: "4.5.0-lighter",
            version: "4.5.0",
            date: "2026-11-11T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Лёгкий установщик, защита файлов и горячие клавиши", en: "A lighter installer, file protection and hotkeys"},
            summary: {
                ru: "Установщик и обновления стали намного меньше, большие папки модов и скриншотов открываются быстрее, интерфейс лаунчера видит только папки игры, а в трее появилось меню с быстрым запуском.",
                en: "The installer and updates are much smaller, large mod and screenshot folders open faster, the launcher interface only sees game folders, and the tray icon got a quick-launch menu."
            },
            changes: {
                ru: [
                    "Установщик и обновления стали намного меньше: убран Rx Client с его модами, обложки версий и шрифт значков сжаты, удалены неиспользуемые файлы.",
                    "Моды, скриншоты и копии миров открываются быстрее на больших папках: список файлов читается одним обращением к диску, окно не замирает.",
                    "Защита файлов: интерфейс лаунчера работает только с папками лаунчера и игры и с тем, что вы сами выбрали или перетащили. Остальной диск для него закрыт.",
                    "Значок в трее во время игры: можно закрыть игру или запустить ещё одну версию, не открывая лаунчер.",
                    "Горячие клавиши: Ctrl+1…9 — разделы меню, Ctrl+, — настройки, Ctrl+F — поиск в открытом окне, Ctrl+Enter — «Играть».",
                    "При первом запуске лаунчер показывает пользовательское соглашение и политику конфиденциальности.",
                    "Описания версий в ленте патчей можно исправлять без обновления лаунчера.",
                    "Свои версии с пробелами в имени (как «Fabric 1.21.4» из TLauncher) снова запускаются. Сборки с закреплённым загрузчиком берут его с диска и не ждут сервер Fabric, а если запуск невозможен — лаунчер объясняет почему.",
                    "Остров Spotify переключает треки сразу и больше не тормозит лаунчер при быстром листании."
                ],
                en: [
                    "The installer and updates are much smaller: Rx Client and its mods are gone, version covers and the icon font are compressed, unused files were removed.",
                    "Mods, screenshots and world backups open faster in large folders: the file list is read in a single disk request and the window no longer freezes.",
                    "File protection: the launcher interface only works with launcher and game folders and with what you picked or dropped yourself. The rest of the disk is closed to it.",
                    "Tray icon while playing: close the game or launch another version without opening the launcher.",
                    "Hotkeys: Ctrl+1…9 — menu sections, Ctrl+, — settings, Ctrl+F — search in the open window, Ctrl+Enter — Play.",
                    "On first launch the launcher shows the user agreement and the privacy policy.",
                    "Version descriptions in the patch feed can be corrected without updating the launcher.",
                    "Custom versions with spaces in the name (like TLauncher's \"Fabric 1.21.4\") launch again. Packs with a pinned loader take it from disk instead of waiting for the Fabric server, and when a launch is impossible the launcher explains why.",
                    "The Spotify island switches tracks instantly and no longer slows the launcher down when you skip quickly."
                ]
            }
        },
        {
            id: "4.4.0-profiles",
            version: "4.4.0",
            date: "2026-11-10T03:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Профили, остров Spotify и несколько клиентов", en: "Profiles, Spotify island and multiple clients"},
            summary: {
                ru: "Профили игроков с аватарками и баннерами, поиск людей, достижения, остров Spotify в шапке, сколько угодно клиентов одновременно и новая консоль с логами игры.",
                en: "Player profiles with avatars and banners, people search, achievements, a Spotify island in the title bar, any number of clients at once and a new console with game logs."
            },
            changes: {
                ru: [
                    "Профили: своя аватарка, баннер для Игрок+, описание и достижения. Профиль можно открыть у любого игрока — лупа в шапке показывает всех людей в RxLauncher. Профиль можно скрыть от всех, кроме друзей.",
                    "Достижения: 10, 100 и 1000 часов в игре, возраст аккаунта от 1 до 8 лет и награды от администрации — «Благодарность от админа», «Тестер+» и «Тестер».",
                    "Остров Spotify: если в Spotify играет музыка, сверху лаунчера появляется капсула с текстом песни. Выключается в настройках оформления.",
                    "Можно запускать сколько угодно клиентов Minecraft одновременно. Второму клиенту лаунчер выделяет не больше памяти, чем свободно.",
                    "Консоль показывает лог самой игры: выберите любой из запущенных клиентов, лог лаунчера или прошлые запуски с сортировкой.",
                    "Экономия оперативной памяти: Java отдаёт системе неиспользуемую память, игра стартует с 512 МБ.",
                    "Плохой интернет: обновления и файлы игры докачиваются с места обрыва, до 6 повторов и запасное зеркало, если GitHub или Mojang не открываются.",
                    "При первом запуске лаунчер предлагает перенести всё из TLauncher или TL Legacy.",
                    "Скины, плащи и каталог серверов переехали на сайт rxlauncher.xyz. Плащи в игре по-прежнему видны (переключатель — в настройках игры).",
                    "Лаунчер стал легче: удалён старый код и лишние файлы."
                ],
                en: [
                    "Profiles: your own avatar, a banner for Player+, a bio and achievements. Open anyone's profile — the magnifier in the title bar shows everyone in RxLauncher. A profile can be hidden from everyone except friends.",
                    "Achievements: 10, 100 and 1000 hours played, account age from 1 to 8 years and staff awards — Thanks from the admin, Tester+ and Tester.",
                    "Spotify island: when music plays in Spotify, a capsule with the lyrics appears at the top of the launcher. Turn it off in appearance settings.",
                    "Run as many Minecraft clients at once as you like. An extra client never gets more memory than is free.",
                    "The console shows the game's own log: pick any running client, the launcher log or past launches with sorting.",
                    "RAM saver: Java returns unused memory to the system and the game starts with 512 MB.",
                    "Bad internet: updates and game files resume where they stopped, up to 6 retries and a backup mirror when GitHub or Mojang won't load.",
                    "On first launch the launcher offers to move everything from TLauncher or TL Legacy.",
                    "Skins, capes and the server catalog moved to rxlauncher.xyz. Capes still show in game (toggle in game settings).",
                    "The launcher got lighter: old code and unused files were removed."
                ]
            }
        },
        {
            id: "4.3.0-capes",
            version: "4.3.0",
            date: "2026-11-08T19:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Свои плащи", en: "Custom capes"},
            summary: {
                ru: "Новая вкладка «Плащи»: нарисуйте плащ прямо в лаунчере или загрузите PNG. Его видят все, кто играет через RxLauncher, — на любых серверах и версиях.",
                en: "New Capes tab: draw a cape right in the launcher or upload a PNG. Everyone playing through RxLauncher sees it — on any server and version."
            },
            changes: {
                ru: [
                    "Редактор плаща: кисть, ластик, заливка, пипетка, отмена, заготовка и 3D-просмотр плаща и элитр. Поддерживаются PNG 64×32 и HD до 512×256, старый формат 22×17 тоже подойдёт.",
                    "Сохранить свой плащ может группа Игрок+. Плащ виден на нике аккаунта и на игровом нике, с которым вы заходите в игру.",
                    "В игре ничего ставить не нужно: лаунчер сам подключает модуль плащей к vanilla, Fabric, Forge и NeoForge. Отключить его можно во вкладке «Плащи».",
                    "Администраторы видят плащ в карточке игрока и могут удалить неподходящий."
                ],
                en: [
                    "Cape editor: brush, eraser, fill, color picker, undo, a starter template and a 3D preview of the cape and elytra. 64×32 PNGs and HD up to 512×256 are supported, the old 22×17 format works too.",
                    "Saving your own cape is available to Player+. The cape shows on your account nickname and on the game nickname you play with.",
                    "Nothing to install in game: the launcher attaches the cape module to vanilla, Fabric, Forge and NeoForge by itself. It can be turned off in the Capes tab.",
                    "Admins see the cape on the player card and can remove an inappropriate one."
                ]
            }
        },
        {
            id: "4.2.3-assets",
            version: "4.2.3",
            date: "2026-11-08T17:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ИСПРАВЛЕНИЕ", en: "FIX"},
            title: {ru: "Вернулись языки, звуки и фон меню", en: "Languages, sounds and menu background are back"},
            summary: {
                ru: "Версии, скачанные старым лаунчером, снова запускаются с русским языком, звуками и фоном главного меню.",
                en: "Versions downloaded by the old launcher start with all languages, sounds and the main menu background again."
            },
            changes: {
                ru: [
                    "Лаунчер на Electron сохранял индекс ресурсов под именем сборки (например, fabric-1.21.4.json), а игра ищет его по номеру (19.json). Из-за этого Minecraft запускался только с английским языком, без звуков и без панорамы в меню.",
                    "Теперь лаунчер сам кладёт индекс под нужным именем — ничего перекачивать не нужно."
                ],
                en: [
                    "The Electron launcher saved the asset index under the build name (e.g. fabric-1.21.4.json), while the game looks it up by number (19.json). Minecraft therefore started with English only, no sounds and no menu panorama.",
                    "The launcher now places the index under the expected name — nothing needs to be re-downloaded."
                ]
            }
        },
        {
            id: "4.2.2-java",
            version: "4.2.2",
            date: "2026-11-08T16:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ИСПРАВЛЕНИЕ", en: "FIX"},
            title: {ru: "Java больше не качается заново", en: "Java is no longer downloaded again"},
            summary: {
                ru: "Установленная Java используется сразу: лаунчер больше не скачивает её целиком при каждой новой патч-сборке, а проверка перед запуском стала в 5 раз быстрее.",
                en: "Installed Java is used right away: the launcher no longer re-downloads it for every new patch build, and the pre-launch check is 5 times faster."
            },
            changes: {
                ru: [
                    "Если нужная Java уже установлена и цела, лаунчер берёт её и не ходит в интернет. Раньше при выходе новой патч-сборки Java (например, 21.0.13 вместо 21.0.12) он скачивал её заново — около 190 МБ.",
                    "Проверка файлов Java перед запуском: ~4 секунды вместо ~20 — контрольные суммы считает ядро на Rust, и за один запуск игры проверка не повторяется.",
                    "Подмена файлов Java по-прежнему ловится: изменённая Java не запустится и будет переустановлена."
                ],
                en: [
                    "If the required Java is already installed and intact, the launcher uses it without going online. It used to re-download Java (~190 MB) whenever a new patch build came out (e.g. 21.0.13 instead of 21.0.12).",
                    "Java file check before launch: ~4 seconds instead of ~20 — checksums are computed by the Rust core and the check isn't repeated within one launch.",
                    "Tampered Java files are still detected: modified Java won't start and is reinstalled."
                ]
            }
        },
        {
            id: "4.2.1-security",
            version: "4.2.1",
            date: "2026-11-08T14:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "БЕЗОПАСНОСТЬ", en: "SECURITY"},
            title: {ru: "Исправления безопасности", en: "Security fixes"},
            summary: {
                ru: "Лаунчер больше не обращается к старым адресам rxlauncher.ru, а при первом запуске показывает понятное окно правил.",
                en: "The launcher no longer contacts the old rxlauncher.ru addresses and shows a clear terms window on first start."
            },
            changes: {
                ru: [
                    "Убраны старые адреса rxlauncher.ru (сбор статистики и старая система скинов): этот домен нам больше не принадлежит, поэтому туда не уходят ни данные, ни пароли.",
                    "Окно правил при первом запуске показывает текст прямо в лаунчере со ссылками на соглашение и политику конфиденциальности — раньше оно было пустым.",
                    "Старые аккаунты скинов RxLauncher отключены: для скинов используйте вкладку «Скины»."
                ],
                en: [
                    "Removed the old rxlauncher.ru addresses (statistics and the old skin system): we no longer own that domain, so no data or passwords go there.",
                    "The first-start terms window now shows its text inside the launcher with links to the terms and privacy policy — it used to be empty.",
                    "Old RxLauncher skin accounts are disabled: use the Skins tab for skins."
                ]
            }
        },
        {
            id: "4.2.0-updates-import",
            version: "4.2.0",
            date: "2026-11-08T12:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "УДОБСТВО", en: "CONVENIENCE"},
            title: {ru: "Обновления сами, импорт сборок и офлайн", en: "Self-updating, pack import and offline mode"},
            summary: {
                ru: "Лаунчер сам сообщает о новой версии и качает её в фоне, переносит сборки из Prism, MultiMC и CurseForge, работает без интернета, а сборки и моды можно отправить другу.",
                en: "The launcher tells you about new versions and downloads them in the background, imports packs from Prism, MultiMC and CurseForge, works offline, and you can send packs and mods to a friend."
            },
            changes: {
                ru: [
                    "Обновления лаунчера: после каждого запуска — окно «Вышла версия», загрузка в фоне с докачкой при обрывах и кнопка «Перезапустить и обновить». Автозагрузку можно выключить в настройках.",
                    "Импорт сборок из Prism Launcher, MultiMC, PolyMC и CurseForge: переносятся отдельной сборкой с тем же Minecraft и загрузчиком, моды сразу проверяются на стилеры. TLauncher и Legacy Launcher — как раньше.",
                    "Офлайн-режим: без интернета лаунчер не ждёт серверов и сразу запускает уже скачанные версии и сборки.",
                    "Ник прямо на главной: новым игрокам — заметная карточка «Как тебя зовут в игре?» с подсказкой, какой ник подойдёт.",
                    "Друзья: «Отправить сборку или мод» — даже если друг не в сети. Присланное появляется в разделе «Прислали друзья».",
                    "Сборки от друзей и файлы .mrpack сразу после установки проверяются на стилеры.",
                    "Аккаунт под защитой: на сайте видны последние входы (устройство и страна) и есть «Выйти на других устройствах», сервер защищён от флуда запросами.",
                    "Вёрстка: кнопки модов, вкладки версий и карточки истории обновлений больше не вылезают за край в маленьком окне."
                ],
                en: [
                    "Launcher updates: after every start — a “Version is out” window, background download that resumes after drops, and a “Restart and update” button. Auto-download can be turned off in settings.",
                    "Pack import from Prism Launcher, MultiMC, PolyMC and CurseForge: each becomes a separate pack with the same Minecraft and loader, and mods are scanned for stealers right away. TLauncher and Legacy Launcher work as before.",
                    "Offline mode: without internet the launcher doesn't wait for servers and starts already downloaded versions and packs right away.",
                    "Nickname right on the home screen: new players get a clear “What's your in-game name?” card with a hint about valid names.",
                    "Friends: “Send a pack or a mod” — even if your friend is offline. Received items show up under “From friends”.",
                    "Packs from friends and .mrpack files are scanned for stealers right after installation.",
                    "Account protection: the website shows recent sign-ins (device and country) and has “Sign out on other devices”; the server is protected against request floods.",
                    "Layout: mod buttons, version tabs and changelog cards no longer overflow in a small window."
                ]
            }
        },
        {
            id: "4.1.0-safer-mods",
            version: "4.1.0",
            date: "2026-11-06T22:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "БЕЗОПАСНОСТЬ", en: "SECURITY"},
            title: {ru: "Моды под защитой и приглашения друзей", en: "Safer mods and friend invites"},
            summary: {
                ru: "Моды сверяются с Modrinth и проверяются на стилеры ещё до установки, вылеты указывают на виновный мод, а друга можно позвать на свой сервер.",
                en: "Mods are checked against Modrinth and scanned for stealers before they are installed, crashes point to the guilty mod, and you can invite a friend to your server."
            },
            changes: {
                ru: [
                    "«Проверено Modrinth»: моды, которые совпадают с файлами на Modrinth, отмечены значком. Для файлов не с Modrinth проверка на стилеры строже — о подозрительных находках лаунчер спросит перед игрой.",
                    "Проверка до установки: моды из каталога, обновления и добавленные вручную файлы сначала проверяются на стилеры и только потом попадают в папку модов.",
                    "Обновления модов: проверка запускается сама при открытии окна модов, а новые обязательные зависимости ставятся вместе с обновлением.",
                    "Разбор вылета находит мод по трассировке ошибки и предлагает «Отключить и запустить снова».",
                    "Друзья: кнопка «Позвать на сервер» — друг получит приглашение и зайдёт к вам одной кнопкой.",
                    "Окно лаунчера появляется, когда интерфейс уже готов: без пустого тёмного окна при запуске.",
                    "Java, скачанная старыми версиями лаунчера, больше не скачивается заново — её проверяют и принимают."
                ],
                en: [
                    "“Verified by Modrinth”: mods that match files on Modrinth get a badge. Files not from Modrinth get a stricter stealer check — the launcher asks about suspicious findings before you play.",
                    "Check before install: mods from the catalog, updates and manually added files are scanned for stealers before they reach the mods folder.",
                    "Mod updates: the check runs by itself when you open the mods window, and new required dependencies are installed with the update.",
                    "The crash report finds the mod from the error stack trace and offers “Disable and start again”.",
                    "Friends: an “Invite to server” button — your friend gets an invite and joins you in one click.",
                    "The launcher window appears once the interface is ready: no empty dark window on startup.",
                    "Java downloaded by older launcher versions is no longer downloaded again — it is checked and kept."
                ]
            }
        },
        {
            id: "4.0.0-tauri",
            version: "4.0.0",
            date: "2026-11-06T15:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВЫЙ ДВИЖОК", en: "NEW ENGINE"},
            title: {ru: "RxLauncher на Tauri и Rust", en: "RxLauncher on Tauri and Rust"},
            summary: {
                ru: "Лаунчер переехал с Electron на Tauri: ядро на Rust, интерфейс прежний. Установщик в разы меньше, памяти уходит меньше, обновления подписаны.",
                en: "The launcher moved from Electron to Tauri: a Rust core with the same interface. A far smaller installer, less memory, and signed updates."
            },
            changes: {
                ru: [
                    "Ядро переписано на Rust: запуск игры, загрузка файлов, Java, Fabric/Quilt/Forge/NeoForge, архивы, проверка модов на стилеры и шифрование данных.",
                    "Интерфейс остался тем же — все вкладки, настройки, друзья и сборки на месте. Данные, аккаунты и статистика подхватываются от прошлой версии.",
                    "Установщик весит в несколько раз меньше, лаунчер быстрее запускается и меньше занимает памяти: вместо своего Chromium используется встроенный в Windows WebView2.",
                    "Автообновление с подписью Ed25519: лаунчер ставит только обновления, подписанные ключом RxLauncher.",
                    "Логи игры в консоли — обычным текстом, а защитный конфиг логов (Log4Shell) включён для всех версий."
                ],
                en: [
                    "The core was rewritten in Rust: game launch, downloads, Java, Fabric/Quilt/Forge/NeoForge, archives, the stealer scan and data encryption.",
                    "The interface is the same — every tab, setting, friend and pack is in place. Data, accounts and statistics carry over from the previous version.",
                    "The installer is several times smaller, the launcher starts faster and uses less memory: Windows' built-in WebView2 replaces a bundled Chromium.",
                    "Auto-update signed with Ed25519: the launcher installs only updates signed with the RxLauncher key.",
                    "Game logs in the console are plain text, and the protective logging config (Log4Shell) is on for every version."
                ]
            }
        },
        {
            id: "3.13.0-security",
            version: "3.13.0",
            date: "2026-11-06T12:00:00+03:00",
            image: "assets/version-heroes/1.20.webp",
            tag: {ru: "БЕЗОПАСНОСТЬ", en: "SECURITY"},
            title: {ru: "Защита от стилеров и режим слабого ПК", en: "Stealer protection and low-end PC mode"},
            summary: {
                ru: "Лаунчер проверяет моды на стилеры перед каждой игрой, появился режим для слабых ПК, а вход через Discord больше нельзя увести чужой ссылкой.",
                en: "The launcher scans mods for stealers before every game, there's a mode for weak PCs, and Discord sign-in can no longer be hijacked with a stranger's link."
            },
            changes: {
                ru: [
                    "Проверка модов на стилеры: перед запуском лаунчер ищет в модах (и во вложенных jar) Discord-вебхуки, ботов Discord и Telegram, кражу токенов Discord, паролей браузеров, сессии Minecraft и кошельков, автозагрузку и скрытые команды — даже если адрес спрятан в base64, hex, задом наперёд или собран из байтов. Опасный мод можно отключить одной кнопкой.",
                    "Полный отчёт — кнопка «Проверить на стилеры» в окне модов. Результаты запоминаются, поэтому повторная проверка мгновенная.",
                    "Режим слабого ПК (Настройки → Запуск): лаунчер без анимаций и эффектов, игра с облегчённой графикой и бережными настройками Java. Графика только понижается — то, что у вас и так ниже, не меняется.",
                    "Вход через Discord: после входа браузер возвращает одноразовый код прямо в лаунчер на этом ПК, а токен выдаётся только вместе с секретом, который знает лишь ваш лаунчер. Ссылка «войти через Discord» от постороннего больше ничего не даёт.",
                    "В старых версиях вход через Discord в лаунчере отключён — обновитесь. Вход по паролю работает как раньше.",
                    "Миры (level.dat), моды, ресурспаки и архивы читаются с ограничениями по размеру, глубине и времени в отдельном потоке — «бомба» из файла больше не подвесит лаунчер.",
                    "Java проверяется по SHA-256 и ставится через временную папку с откатом; authlib закреплён по хешу. Откат импорта не идёт по ссылкам и обходам пути."
                ],
                en: [
                    "Stealer scan: before launch, the launcher looks in mods (and nested jars) for Discord webhooks, Discord and Telegram bots, theft of Discord tokens, browser passwords, the Minecraft session and wallets, startup entries and hidden commands — even when the address is hidden in base64, hex, reversed or built from bytes. A dangerous mod can be disabled with one click.",
                    "The full report is the \"Scan for stealers\" button in the mods window. Results are remembered, so a repeat scan is instant.",
                    "Low-end PC mode (Settings → Launch): the launcher without animations and effects, the game with lighter graphics and gentle Java settings. Graphics are only lowered — anything you already have lower stays as is.",
                    "Discord sign-in: after signing in, the browser hands a one-time code straight to the launcher on this PC, and a token is issued only together with a secret that only your launcher knows. A \"sign in with Discord\" link from a stranger no longer gives them anything.",
                    "Older versions can no longer sign in with Discord in the launcher — please update. Password sign-in works as before.",
                    "Worlds (level.dat), mods, resource packs and archives are read with size, depth and time limits in a separate thread, so a malicious file can't freeze the launcher.",
                    "Java is verified by SHA-256 and installed through a staging folder with rollback; authlib is pinned by hash. Import rollback no longer follows links or path traversal."
                ]
            }
        },
        {
            id: "3.12.0-reliability",
            version: "3.12.0",
            date: "2026-10-29T22:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НАДЁЖНОСТЬ", en: "RELIABILITY"},
            title: {ru: "Отключённые моды и безопасный откат", en: "Disabled mods and safe rollback"},
            summary: {
                ru: "Отключённые моды больше не включаются сами при запуске, а откат импорта не портит файлы при обрыве.",
                en: "Disabled mods no longer turn themselves back on at launch, and import rollback can't corrupt files if interrupted."
            },
            changes: {
                ru: [
                    "Отключённый мод (foo.jar → foo.jar.disabled) больше не считается пропавшим и не скачивается заново — он остаётся выключенным и не задваивается.",
                    "Откат импорта восстанавливает файлы атомарно: даже если копирование оборвётся, текущий файл игрока не пострадает.",
                    "Пройден чек-лист безопасности Electron: изоляция страницы, проверка отправителя у всех IPC, запрет навигации и внешнего кода — всё на месте."
                ],
                en: [
                    "A disabled mod (foo.jar → foo.jar.disabled) is no longer treated as missing and re-downloaded — it stays off and isn't duplicated.",
                    "Import rollback restores files atomically: even if the copy is interrupted, the player's current file is kept intact.",
                    "Passed the Electron security checklist: page isolation, sender checks on every IPC, blocked navigation and external code — all in place."
                ]
            }
        },
        {
            id: "3.11.0-security-audit",
            version: "3.11.0",
            date: "2026-10-29T18:00:00+03:00",
            image: "assets/version-heroes/1.20.webp",
            tag: {ru: "БЕЗОПАСНОСТЬ", en: "SECURITY"},
            title: {ru: "Исправления по аудиту безопасности", en: "Security audit fixes"},
            summary: {
                ru: "Токены Ely.by больше не попадают в журнал, загрузки сборок не ходят в локальную сеть и не превышают заявленный размер.",
                en: "Ely.by tokens no longer reach the log, modpack downloads never reach the local network or exceed their declared size."
            },
            changes: {
                ru: [
                    "Токены сессии Ely.by не попадают в журнал и архив отладки ни под каким именем аргумента.",
                    "Файлы сборок не скачиваются с адресов локальной сети, даже если на неё указывает обычное доменное имя.",
                    "Размер каждого скачанного файла сверяется с заявленным; у загрузки есть общий лимит и проверка свободного места.",
                    "Импорт из других лаунчеров сравнивает большие файлы по содержимому — изменённые моды больше не пропускаются.",
                    "Импорт CurseForge: папка overrides только из архива, точная версия Forge/NeoForge/Fabric сохраняется.",
                    "Старое окно сборок удаляет сборку в корзину и только по проверенному имени папки.",
                    "Сервер аккаунтов: одновременные попытки входа больше не обходят лимит."
                ],
                en: [
                    "Ely.by session tokens never reach the log or the debug archive under any argument name.",
                    "Modpack files are never downloaded from local network addresses, even through a normal domain name.",
                    "Every downloaded file is checked against its declared size; downloads have a total limit and a free space check.",
                    "Import from other launchers compares large files by content, so changed mods are no longer skipped.",
                    "CurseForge import: the overrides folder only from the archive, the exact Forge/NeoForge/Fabric version is kept.",
                    "The old modpack window moves a modpack to the Recycle Bin and only by its verified folder name.",
                    "Account server: simultaneous login attempts no longer bypass the limit."
                ]
            }
        },
        {
            id: "3.10.0-announcements-recommended",
            version: "3.10.0",
            date: "2026-10-29T12:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОСТИ", en: "NEWS"},
            title: {ru: "Объявления и рекомендации", en: "Announcements and picks"},
            summary: {
                ru: "Новости RxLauncher теперь появляются прямо на главной, а в «Серверах» и каталоге — серверы и сборки, которые мы рекомендуем.",
                en: "RxLauncher news now shows right on the home screen, and Servers and the catalog highlight servers and modpacks we recommend."
            },
            changes: {
                ru: [
                    "Объявления на главной над списком патчей: обновления, ивенты, важное. Новое приходит уведомлением, ненужное можно скрыть.",
                    "«Серверы»: рекомендуемые серверы первыми, со значком «Рекомендуем» и правильной версией для входа.",
                    "Каталог сборок: блок «Рекомендуем» в начале списка.",
                    "Админка: всё об игроке — время в игре, последняя игра, активность за 30 дней, друзья, устройства и «Выйти на всех устройствах».",
                    "Админка: статистика — аккаунты, онлайн, графики регистраций и активности, популярные версии, загрузчики и серверы.",
                    "На сайте в админке — объявления и рекомендации: публикация, срок показа, порядок."
                ],
                en: [
                    "Announcements on the home screen above the patch list: updates, events, important notes. New ones arrive as a notification and can be hidden.",
                    "Servers: recommended servers come first with a Recommended badge and the right version to join.",
                    "Modpack catalog: a Recommended block at the top.",
                    "Admin panel: player details — play time, last game, 30-day activity, friends, devices and Log out everywhere.",
                    "Admin panel: statistics — accounts, online, sign-up and activity charts, popular versions, loaders and servers.",
                    "The website admin panel manages announcements and picks: publishing, expiry date, order."
                ]
            }
        },
        {
            id: "3.9.0-friends-tab-menu-login",
            version: "3.9.0",
            date: "2026-10-29T01:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ИНТЕРФЕЙС", en: "INTERFACE"},
            title: {ru: "Вкладка «Друзья», новое меню и вход", en: "Friends tab, new menu and login"},
            summary: {
                ru: "Друзья переехали в свою вкладку, боковое меню разворачивается с подписями, окно входа стало удобнее — а вход через Discord заработал.",
                en: "Friends moved to their own tab, the side menu expands with labels, the login window is easier to use — and Discord login now works."
            },
            changes: {
                ru: [
                    "Отдельная вкладка «Друзья»: «В игре», «В лаунчере», «Не в сети», заявки, профиль и настройки приватности справа.",
                    "Кнопки «Зайти» и «Сборка» с подписями, значок с числом заявок или друзей в сети прямо на вкладке меню.",
                    "Боковое меню разворачивается кнопкой сверху: значки с подписями и группами «Вместе» и «Инструменты». Панель «Ещё» убрана.",
                    "Новое окно входа: вход через Discord сверху, поля с подписями.",
                    "Вход и регистрация через Discord включены.",
                    "Защита установленного лаунчера: без DevTools и отладки, проверка целостности файлов."
                ],
                en: [
                    "A separate Friends tab: Playing, In the launcher, Offline, requests, and your profile and privacy settings on the right.",
                    "Labelled Join and Setup buttons, and a badge with requests or online friends right on the menu tab.",
                    "The side menu expands with the button at the top: icons with labels and Together/Tools groups. The More panel is gone.",
                    "A new login window: Discord login at the top, labelled fields.",
                    "Discord login and sign-up are enabled.",
                    "The installed launcher is protected: no DevTools or debugging, file integrity check."
                ]
            }
        },
        {
            id: "3.8.0-friends-copy-discord",
            version: "3.8.0",
            date: "2026-10-28T23:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ДРУЗЬЯ", en: "FRIENDS"},
            title: {ru: "Сборки друзей, Discord и новое меню", en: "Friends' setups, Discord and a new menu"},
            summary: {
                ru: "Копируйте сборку друга в один клик, смотрите, во что он играл последний раз, входите через Discord — а боковое меню стало аккуратнее.",
                en: "Copy a friend's setup in one click, see what they played last, log in with Discord — and the side menu is tidier."
            },
            changes: {
                ru: [
                    "«Кто может копировать мою сборку»: никто, все друзья или выбранные — в лаунчере и на сайте. Друг ставит ваши моды, ресурспаки и шейдеры одной кнопкой.",
                    "Друг не в сети — видно, когда он был и во что играл последний раз: версия, сборка и сервер.",
                    "Статус друзей стал нагляднее: «Играет» с пульсом, значки загрузчика, сборки и сервера.",
                    "Значки групп с иконками: Админ, Тестер, Игрок+.",
                    "Вход и регистрация через Discord — на сайте и в лаунчере.",
                    "Боковое меню: не больше четырёх вкладок в ряд, остальные — в аккуратной панели «Ещё». Настройки переехали вниз."
                ],
                en: [
                    "\"Who can copy my setup\": nobody, all friends or selected friends — in the launcher and on the website. A friend installs your mods, resource packs and shaders in one click.",
                    "When a friend is offline you see when they were online and what they played last: version, setup and server.",
                    "Friend status is clearer: a pulsing \"Playing\", loader, setup and server chips.",
                    "Group badges with icons: Admin, Tester, Player+.",
                    "Log in and sign up with Discord — on the website and in the launcher.",
                    "Side menu: at most four tabs in a row, the rest in a neat \"More\" panel. Settings moved to the bottom."
                ]
            }
        },
        {
            id: "3.7.0-friends-accounts",
            version: "3.7.0",
            date: "2026-10-28T20:00:00+03:00",
            image: "assets/version-heroes/1.20.webp",
            tag: {ru: "ДРУЗЬЯ", en: "FRIENDS"},
            title: {ru: "Друзья и аккаунт RxLauncher", en: "Friends and RxLauncher account"},
            summary: {
                ru: "Зарегистрируйтесь на rxlauncher.xyz, войдите в лаунчере, добавляйте друзей и смотрите, кто где играет — и заходите к ним на сервер в один клик.",
                en: "Sign up on rxlauncher.xyz, log in to the launcher, add friends, see who plays where and join their server in one click."
            },
            changes: {
                ru: [
                    "Аккаунт RxLauncher: регистрация на сайте rxlauncher.xyz/account, в лаунчере — новое окно входа («Играть вместе» → «Друзья»).",
                    "Ник можно сменить в любой момент (в лаунчере или на сайте): друзья сразу видят новый, игровой профиль переименовывается вместе с ним.",
                    "Группы игроков: Админ, Тестер, Игрок+ и Игрок. Админка в лаунчере и на сайте: группы, бан, смена ника, сброс пароля.",
                    "Друзья по нику: заявки, принятие, удаление. Видно, кто в лаунчере, кто играет, на какой версии и сервере, и сколько времени.",
                    "«Зайти к другу» запускает игру сразу на его сервер.",
                    "Невидимка и «Показывать друзьям мой сервер». В режиме паранойи друзья выключены.",
                    "Пароль хранится на сервере только как стойкий хеш, сессия на ПК зашифрована средствами Windows."
                ],
                en: [
                    "RxLauncher account: sign up on rxlauncher.xyz/account, and log in through the new window in the launcher (\"Play together\" → \"Friends\").",
                    "Change your nickname any time (in the launcher or on the website): friends see the new one right away and your game profile is renamed with it.",
                    "Player groups: Admin, Tester, Player+ and Player. Admin panel in the launcher and on the website: groups, bans, nickname changes, password resets.",
                    "Friends by nickname: requests, accepting, removing. See who is in the launcher, who is playing, on which version and server, and for how long.",
                    "\"Join friend\" starts the game straight on their server.",
                    "Invisible mode and \"Show my server to friends\". Friends are off in paranoid mode.",
                    "The server stores only a strong password hash, and the session on your PC is encrypted by Windows."
                ]
            }
        },
        {
            id: "3.6.0-command-history-anti-theft",
            version: "3.6.0",
            date: "2026-10-28T00:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ЗАЩИТА", en: "PROTECTION"},
            title: {ru: "Анти-кража истории команд", en: "Command history anti-theft"},
            summary: {
                ru: "Пароли от серверов больше не лежат в command_history.txt: файл прячется, пока вы не играете, а команды входа в него не попадают.",
                en: "Server passwords no longer sit in command_history.txt: the file is hidden while you are not playing, and login commands never stay in it."
            },
            changes: {
                ru: [
                    "Настройки → Игровой процесс → «Анти-кража истории команд» (включена сразу).",
                    "После выхода из игры command_history.txt уезжает в зашифрованное хранилище лаунчера — каждый раз под новым случайным именем в новой случайной папке.",
                    "Перед запуском история возвращается на место: стрелка ↑ в чате работает как обычно.",
                    "«Не сохранять пароли в истории»: команды /l, /login, /reg, /register, /changepassword убираются из файла сразу, даже пока игра запущена.",
                    "Выключили функцию — история возвращается в папки игры."
                ],
                en: [
                    "Settings → Gameplay → \"Command history anti-theft\" (on by default).",
                    "After you quit, command_history.txt moves to the launcher's encrypted storage under a new random name in a new random folder each time.",
                    "It comes back before launch, so the ↑ key in chat works as usual.",
                    "\"Do not keep passwords in history\": /l, /login, /reg, /register and /changepassword are removed from the file right away, even while the game is running.",
                    "Turn the feature off and the history returns to the game folders."
                ]
            }
        },
        {
            id: "3.5.0-import-fast-downloads",
            version: "3.5.0",
            date: "2026-10-27T12:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ИМПОРТ", en: "IMPORT"},
            title: {ru: "Импорт из других лаунчеров", en: "Import from other launchers"},
            summary: {
                ru: "Переезжайте из Legacy Launcher и TLauncher за минуту, а версии игры теперь скачиваются в несколько раз быстрее.",
                en: "Move over from Legacy Launcher and TLauncher in a minute, and game versions now download several times faster."
            },
            changes: {
                ru: [
                    "Настройки → Импорт: лаунчер сам находит Legacy Launcher, TLauncher и папку .minecraft, а любую другую папку можно выбрать вручную.",
                    "Галочками выбирается, что перенести: миры, моды, конфиги, настройки игры, ресурспаки, шейдеры, скриншоты, серверы, ники и уже скачанные файлы игры.",
                    "Резервная копия перед импортом: если что-то пойдёт не так, импорт отменяется тоже по галочкам — добавленное удаляется, заменённые файлы возвращаются.",
                    "Свои миры никогда не перезаписываются: мир с таким же именем переносится как «(импорт)».",
                    "Файлы игры качаются в 16 потоков вместо одного: новые версии загружаются в несколько раз быстрее.",
                    "Если серверы Mojang не отвечают, загрузка сама переключается на зеркало. Источник можно выбрать в Настройки → Параметры запуска."
                ],
                en: [
                    "Settings → Import: the launcher finds Legacy Launcher, TLauncher and the .minecraft folder by itself, and any other folder can be chosen manually.",
                    "Pick what to bring over with checkboxes: worlds, mods, configs, game settings, resource packs, shaders, screenshots, servers, nicknames and already downloaded game files.",
                    "A backup before importing: if something goes wrong, the import can be undone, also with checkboxes. Added files are removed and replaced ones come back.",
                    "Your own worlds are never overwritten: a world with the same name is imported as \"(import)\".",
                    "Game files download over 16 connections instead of one, so new versions install several times faster.",
                    "If Mojang servers do not respond, downloads switch to a mirror automatically. The source can be chosen in Settings → Startup."
                ]
            }
        },
        {
            id: "3.4.0-rpc-avatar",
            version: "3.4.0",
            date: "2026-10-26T19:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "DISCORD", en: "DISCORD"},
            title: {ru: "Новая аватарка в Discord", en: "A new Discord avatar"},
            summary: {
                ru: "В статусе Discord теперь новая 3D-анимация логотипа: стеклянная плитка, красное свечение и скользящие блики.",
                en: "Your Discord status now shows a new animated 3D logo: a glass tile, a red glow and gliding highlights."
            },
            changes: {
                ru: [
                    "Новая анимированная аватарка RxLauncher в Discord: объёмный логотип, читаемый даже в маленьком размере.",
                    "Картинка хранится на сайте rxlauncher.xyz, поэтому её можно обновлять без новой версии лаунчера."
                ],
                en: [
                    "A new animated RxLauncher avatar in Discord: a 3D logo that stays readable even at small sizes.",
                    "The image is hosted on rxlauncher.xyz, so it can be refreshed without a new launcher version."
                ]
            }
        },
        {
            id: "3.3.0-hardening",
            version: "3.3.0",
            date: "2026-10-26T10:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "БЕЗОПАСНОСТЬ", en: "SECURITY"},
            title: {ru: "Безопасность и надёжность", en: "Security and reliability"},
            summary: {
                ru: "Лаунчер стал защищённее: изолированный интерфейс, зашифрованные токены Ely.by и проверка архивов и модпаков перед установкой.",
                en: "The launcher is more secure: an isolated interface, encrypted Ely.by tokens and checks for archives and modpacks before installing."
            },
            changes: {
                ru: [
                    "Интерфейс лаунчера работает в изолированном окружении без прямого доступа к системе.",
                    "Токены аккаунтов Ely.by шифруются средствами Windows.",
                    "ZIP-архивы и модпаки Modrinth проверяются перед распаковкой: опасные пути и слишком большие архивы отклоняются.",
                    "Внешние ссылки и папки открываются только после проверки.",
                    "Техническая статистика отправляется только по желанию: переключатель в Настройки → Игра, по умолчанию выключен.",
                    "Окно лаунчера можно уменьшить до 1024×680.",
                    "Обновлены зависимости, добавлены новые автотесты."
                ],
                en: [
                    "The launcher interface runs in an isolated environment without direct system access.",
                    "Ely.by account tokens are encrypted with Windows' built-in protection.",
                    "ZIP archives and Modrinth modpacks are checked before extraction: unsafe paths and oversized archives are rejected.",
                    "External links and folders open only after validation.",
                    "Technical statistics are opt-in: a toggle in Settings → Game, off by default.",
                    "The launcher window can be shrunk down to 1024×680.",
                    "Dependencies updated, new automated tests added."
                ]
            }
        },
        {
            id: "3.2.0-community",
            version: "3.2.0",
            date: "2026-10-26T01:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "СООБЩЕСТВО", en: "COMMUNITY"},
            title: {ru: "Новые Discord, Telegram и сайт", en: "New Discord, Telegram and website"},
            summary: {
                ru: "У RxLauncher новый Discord-сервер, Telegram-канал и сайт rxlauncher.xyz. Все ссылки собраны в разделе «О лаунчере».",
                en: "RxLauncher has a new Discord server, Telegram channel and the rxlauncher.xyz website. All links are in the About section."
            },
            changes: {
                ru: [
                    "Настройки → «О лаунчере»: новый блок «Сообщество» с Discord, Telegram, GitHub и сайтом.",
                    "Новый Discord: discord.gg/eDF6cUmAfN, новый Telegram: t.me/rxlauncher.",
                    "Исходный код лаунчера теперь на GitHub: ReflexerFTP/RxLauncher.",
                    "Сайт лаунчера: rxlauncher.xyz.",
                    "В статусе Discord две кнопки — Discord и Telegram RxLaunch.",
                    "Ссылки на главном экране RxClient в игре тоже обновлены."
                ],
                en: [
                    "Settings → About: a new Community block with Discord, Telegram, GitHub and the website.",
                    "New Discord: discord.gg/eDF6cUmAfN, new Telegram: t.me/rxlauncher.",
                    "The launcher source code now lives on GitHub: ReflexerFTP/RxLauncher.",
                    "Launcher website: rxlauncher.xyz.",
                    "Discord status shows two buttons — RxLaunch Discord and Telegram.",
                    "Links on the in-game RxClient title screen are updated too."
                ]
            }
        },
        {
            id: "3.1.0-pale-garden",
            version: "3.1.0",
            date: "2026-10-26T00:45:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ДИЗАЙН", en: "DESIGN"},
            title: {ru: "Скрипун — новый фон по умолчанию", en: "The Creaking is the new default wallpaper"},
            summary: {
                ru: "Лаунчер встречает новых игроков тёмным Бледным садом — тем же фоном, что на сайте RxLauncher.",
                en: "The launcher greets new players with the dark Pale Garden — the same background as on the RxLauncher website."
            },
            changes: {
                ru: [
                    "Обои по умолчанию — Скрипун в Бледном саду.",
                    "Если вы уже выбрали обои, они не меняются.",
                    "Если свои обои удалили с диска, лаунчер вернёт обои по умолчанию вместо пустого фона."
                ],
                en: [
                    "The default wallpaper is now the Creaking in the Pale Garden.",
                    "Wallpaper you already picked stays as it is.",
                    "If your custom wallpaper was deleted from disk, the launcher falls back to the default instead of an empty background."
                ]
            }
        },
        {
            id: "3.0.0-catalog-together",
            version: "3.0.0",
            date: "2026-10-26T00:30:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "3.0", en: "3.0"},
            title: {ru: "Каталог, игра с друзьями и новая статистика", en: "Catalog, playing together and new statistics"},
            summary: {
                ru: "Готовые сборки ставятся в один клик, сборкой можно поделиться с другом кодом, миры сохраняются сами, а статистика стала понятнее.",
                en: "Modpacks install in one click, instances can be shared with a friend by code, worlds back up by themselves, and statistics are clearer."
            },
            changes: {
                ru: [
                    "Раздел «Каталог»: сборки, моды, ресурспаки, шейдеры и датапаки с Modrinth. Подробности проекта, скриншоты и выбор версии.",
                    "Сборка ставится одной кнопкой: лаунчер создаёт её, скачивает моды и выбирает для игры. Обновления сборок — кнопкой на карточке.",
                    "Раздел «Играть вместе»: код сборки и приглашение на сервер для друга, экспорт в .mrpack.",
                    "Копии миров сохраняются после игры, восстановить мир можно во вкладке «Миры и копии».",
                    "Перед запуском лаунчер проверяет моды и предупреждает о недостающих зависимостях и модах не для той версии.",
                    "В окне вылета появилась кнопка «Установить» для недостающего мода.",
                    "Новая статистика: график со шкалой часов, календарь игры, рейтинги серверов, миров, версий и ников.",
                    "Файлы сборок качаются параллельно и с проверкой хешей; запуск больше не зависает, если файл не скачался.",
                    "Лаунчер переведён на Electron 44, устаревшая библиотека request убрана."
                ],
                en: [
                    "Catalog: modpacks, mods, resource packs, shaders and data packs from Modrinth, with project details, screenshots and version choice.",
                    "A modpack installs with one button: the launcher creates it, downloads the mods and selects it. Modpack updates are one button on the card.",
                    "Play together: share an instance code or a server invite with a friend, export to .mrpack.",
                    "Worlds are backed up after playing; restore them on the Worlds & backups tab.",
                    "Before launch, the launcher checks mods and warns about missing dependencies and mods for another version.",
                    "The crash window got an Install button for a missing mod.",
                    "New statistics: a chart with an hour scale, a play calendar, rankings of servers, worlds, versions and nicknames.",
                    "Instance files download in parallel with hash checks; launching no longer hangs when a file fails to download.",
                    "The launcher moved to Electron 44, the outdated request library is gone."
                ]
            }
        },
        {
            id: "2.12.0-catalog-scroll",
            version: "2.12.0",
            date: "2026-10-26T21:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ФИКСЫ", en: "FIXES"},
            title: {ru: "Каталог Modrinth листается", en: "The Modrinth catalog scrolls"},
            summary: {
                ru: "Каталог модов теперь прокручивается колёсиком, а новые моды подгружаются сами — кнопка «Показать ещё» больше не нужна.",
                en: "The mod catalog now scrolls with the mouse wheel and loads more mods by itself — no more “Show more” button."
            },
            changes: {
                ru: [
                    "Исправлено: список каталога не прокручивался, и новые моды добавлялись в невидимую часть.",
                    "Бесконечная прокрутка: следующая порция модов загружается заранее, пока вы листаете.",
                    "Если Modrinth недоступен, догрузка не повторяет запросы бесконечно."
                ],
                en: [
                    "Fixed: the catalog list did not scroll and new mods were added out of sight.",
                    "Infinite scrolling: the next batch of mods loads ahead while you scroll.",
                    "When Modrinth is unavailable, loading more does not retry endlessly."
                ]
            }
        },
        {
            id: "2.11.0-uninstaller-tabs",
            version: "2.11.0",
            date: "2026-10-26T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Вкладки на выбор и красивое удаление", en: "Pick your tabs and a better uninstaller"},
            summary: {
                ru: "В боковом меню теперь только нужные вкладки, а удаление лаунчера выглядит так же, как установка.",
                en: "The sidebar shows only the tabs you need, and removing the launcher looks just like installing it."
            },
            changes: {
                ru: [
                    "В настройках «Оформление» можно выбрать вкладки бокового меню. По умолчанию включены Главная, Настройки, Статистика и Консоль.",
                    "Вкладки можно выбрать прямо в установщике — кнопка «Настроить» на первом экране.",
                    "Новый установщик стал основным: «RxLauncher Setup».",
                    "Удаление через «Приложения» Windows открывает тёмное окно в том же стиле: с выбором, удалять ли настройки, и прогрессом.",
                    "Миры, моды и сборки в папке игры при удалении никогда не трогаются."
                ],
                en: [
                    "Settings → Appearance lets you choose sidebar tabs. Home, Settings, Statistics and Console are on by default.",
                    "Tabs can be chosen right in the installer with the “Customize” button.",
                    "The new installer is now the main one: “RxLauncher Setup”.",
                    "Uninstalling from Windows Apps opens a dark window in the same style, with an option to delete settings and progress.",
                    "Worlds, mods and instances in the game folder are never touched on uninstall."
                ]
            }
        },
        {
            id: "2.10.0-installer",
            version: "2.10.0",
            date: "2026-10-26T12:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "ДИЗАЙН", en: "DESIGN"},
            title: {ru: "Новый установщик", en: "A new installer"},
            summary: {
                ru: "Установщик полностью переделан: чёрное минималистичное окно со своим артом, понятным прогрессом и без лишних шагов.",
                en: "The installer was rebuilt from scratch: a black minimal window with its own artwork, clear progress and no extra steps."
            },
            changes: {
                ru: [
                    "Своё окно установки: чёрный дизайн, новый арт с парящим островом и светящимся монолитом.",
                    "Один экран вместо мастера: папка, ярлык на рабочем столе и кнопка «Установить».",
                    "Установщик сам находит прошлую установку и обновляет её на месте.",
                    "Плавный прогресс установки, предупреждение, если лаунчер запущен, и кнопка «Запустить» в конце.",
                    "Окна удаления тоже стали тёмными, ссылка на сайт убрана."
                ],
                en: [
                    "Custom setup window: black design and new artwork with a floating island and a glowing monolith.",
                    "One screen instead of a wizard: folder, desktop shortcut and an Install button.",
                    "Setup finds your previous installation and updates it in place.",
                    "Smooth progress, a warning when the launcher is running and a Launch button at the end.",
                    "Uninstall windows are dark too, and the website link is gone."
                ]
            }
        },
        {
            id: "2.9.0-instances-modrinth",
            version: "2.9.0",
            date: "2026-10-25T21:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "БОЛЬШОЕ ОБНОВЛЕНИЕ", en: "MAJOR UPDATE"},
            title: {ru: "Сборки, каталог Modrinth и скриншоты", en: "Instances, Modrinth catalog and screenshots"},
            summary: {
                ru: "Отдельные сборки со своими модами и памятью, каталог модов Modrinth с установкой в один клик, галерея скриншотов и отмена запуска.",
                en: "Separate instances with their own mods and memory, a Modrinth mod catalog with one-click installs, a screenshot gallery and launch cancelling."
            },
            changes: {
                ru: [
                    "Новый раздел «Сборки»: у каждой свои моды, миры, ресурспаки, память и аргументы Java. Можно создать, дублировать, удалить в корзину и импортировать .mrpack.",
                    "В модах появился каталог Modrinth: поиск под вашу версию и загрузчик, категории, установка в один клик вместе с зависимостями.",
                    "Кнопка «Проверить обновления» обновляет моды с Modrinth, а старые версии сохраняет в rx-mod-backups.",
                    "Галерея скриншотов из всех папок и сборок: просмотр, листание стрелками, копирование, удаление в корзину.",
                    "При запуске видны скорость загрузки и оставшееся время, а запуск можно отменить.",
                    "Память можно подбирать автоматически — по числу модов и ОЗУ компьютера.",
                    "Все выпадающие списки заменены на новые, а окно выбора версий закрывается крестиком и клавишей Esc.",
                    "ForgeOptiFine теперь правильно помечается как установленный."
                ],
                en: [
                    "New “Instances” section: each has its own mods, worlds, resource packs, memory and Java arguments. Create, duplicate, move to the Recycle Bin and import .mrpack.",
                    "The mods page now has a Modrinth catalog: search for your version and loader, categories, one-click install with dependencies.",
                    "“Check updates” updates Modrinth mods and keeps old versions in rx-mod-backups.",
                    "Screenshot gallery from every folder and instance: viewer, arrow navigation, copy, move to the Recycle Bin.",
                    "Launching shows download speed and time left, and can be cancelled.",
                    "Memory can be chosen automatically from mod count and computer RAM.",
                    "Every dropdown was replaced with a new one, and the version picker closes with a cross or Esc.",
                    "ForgeOptiFine is now correctly marked as installed."
                ]
            }
        },
        {
            id: "2.8.0-versions-offline-custom",
            version: "2.8.0",
            date: "2026-10-25T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Новый выбор версий и свои версии", en: "New version picker and custom versions"},
            summary: {
                ru: "Окно выбора версий переделано: вкладки загрузчиков, сортировка и свои версии. Установленные версии теперь запускаются и без интернета.",
                en: "The version picker was rebuilt with loader tabs, sorting and custom versions. Installed versions now launch without internet."
            },
            changes: {
                ru: [
                    "Новое окно выбора версий: поиск, вкладки Vanilla / Fabric / Forge / NeoForge / Quilt / OptiFine / Свои с количеством версий.",
                    "Сортировка: сначала новые, сначала старые, по названию, сначала установленные или избранные.",
                    "Свою версию можно добавить кнопкой «Своя версия» или перетащить в окно папку версии, .json или .zip — например, OptiFine или Fabric из официального установщика.",
                    "Свои версии запускаются как обычные, а ненужную можно удалить в корзину.",
                    "Без интернета список показывает установленные версии и последний сохранённый список, а Fabric, Forge и другие загрузчики запускаются с диска.",
                    "Запуск больше не зависает, если серверы загрузчиков не отвечают."
                ],
                en: [
                    "New version picker: search plus Vanilla / Fabric / Forge / NeoForge / Quilt / OptiFine / Custom tabs with counts.",
                    "Sorting: newest, oldest, by name, installed first or favorites first.",
                    "Add your own version with the “Custom version” button or drop a version folder, .json or .zip into the window — e.g. OptiFine or Fabric from the official installer.",
                    "Custom versions launch like regular ones and can be moved to the Recycle Bin.",
                    "Offline, the list shows installed versions and the last saved list, and Fabric, Forge and other loaders launch from disk.",
                    "Launching no longer hangs when loader servers do not respond."
                ]
            }
        },
        {
            id: "2.7.0-crash-analyzer-mods",
            version: "2.7.0",
            date: "2026-10-24T22:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "БОЛЬШОЕ ОБНОВЛЕНИЕ", en: "MAJOR UPDATE"},
            title: {ru: "Разбор вылетов и умный менеджер модов", en: "Crash analysis and a smarter mod manager"},
            summary: {
                ru: "Лаунчер объясняет, почему игра вылетела и как это исправить, а моды можно перетаскивать прямо в окно и проверять их совместимость.",
                en: "The launcher now explains why the game crashed and how to fix it, and mods can be dropped straight into the window with a compatibility check."
            },
            changes: {
                ru: [
                    "После вылета открывается разбор: нехватка зависимостей, конфликты модов, неверная Java, память, видеодрайвер — с шагами решения и кнопкой «Отключить мод».",
                    "Моды можно перетащить прямо в окно лаунчера — они сразу попадут в папку выбранной версии.",
                    "«Подробнее» у каждого мода: версия, авторы, загрузчик и примерная совместимость с выбранной версией.",
                    "Сортировка модов по названию, дате, размеру и «сначала проблемные».",
                    "Серверы показывают иконки и MOTD по мере ответа, а не после загрузки всего списка.",
                    "Режим паранойи: без телеметрии и ID компьютера, без сторонних аватарок, без ника в Discord, с маскировкой имени пользователя в логах.",
                    "Новые уведомления, палитра цветов, меню профилей с перетаскиванием; убраны «Комнаты» и выбор аватарок.",
                    "Во время игры лаунчер выгружает картинки и 3D-просмотр и отдаёт память Minecraft."
                ],
                en: [
                    "After a crash a breakdown opens: missing dependencies, mod conflicts, wrong Java, memory, graphics driver — with fix steps and a “Disable mod” button.",
                    "Drop mods straight into the launcher window — they go to the selected version's folder.",
                    "“More info” for every mod: version, authors, loader and estimated compatibility with the selected version.",
                    "Sort mods by name, date, size or “problems first”.",
                    "Servers show icons and MOTD as soon as each responds instead of after the whole list.",
                    "Paranoia mode: no telemetry or machine ID, no third-party avatars, no nickname in Discord, user name masked in logs.",
                    "New notifications, color palette and drag-to-reorder profiles; LAN rooms and avatar picker removed.",
                    "While the game runs the launcher unloads images and the 3D viewer to leave memory for Minecraft."
                ]
            }
        },
        {
            id: "2.6.0-lan-rooms-performance",
            version: "2.6.0",
            date: "2026-09-24T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {
                ru: "Комнаты друзей и ускорение лаунчера",
                en: "Friends' LAN rooms and launcher performance"
            },
            summary: {
                ru: "Появились комнаты для игры в одной сети: открытие мира, автоматический поиск друзей и подключение по адресу. Лаунчер стал легче, а при запуске игры скрывается из панели задач и доступен через трей.",
                en: "LAN rooms now discover friends' worlds and support direct addresses. The launcher uses fewer effects and hides from the taskbar during play, remaining accessible in the tray."
            },
            changes: {
                ru: [
                    "Новая вкладка «Комнаты» обнаруживает открытые миры RxLaunch в одной сети без отдельной регистрации.",
                    "Можно открыть свою LAN-комнату, добавить комнату друга в Minecraft или запустить игру сразу с нужным адресом.",
                    "Для ручного подключения добавлены адрес и порт; для разных сетей требуется VPN или проброс порта.",
                    "Исправлена задержка скрытия окна после запуска игры: значок пропадает из панели задач и остаётся только в трее.",
                    "Убраны тяжёлые постоянно перерисовываемые эффекты и принудительная сборка мусора; 3D-библиотека скинов загружается только при открытии вкладки.",
                    "Терминал теперь пакетно обновляет строки, а история логов ограничена по размеру."
                ],
                en: [
                    "Added LAN room discovery for friends on the same network without another account.",
                    "Host an opened LAN world, save a friend's room to Minecraft or launch directly to its address.",
                    "Manual address and port are supported; different networks need a VPN or port forwarding.",
                    "The launcher now hides promptly from the taskbar during gameplay and remains available in the tray.",
                    "Removed expensive continuous visual effects and forced garbage collection; the 3D skin library loads on demand.",
                    "The terminal batches line rendering and limits the in-memory log size."
                ]
            }
        },
        {
            id: "2.5.0-interface-mods",
            version: "2.5.0",
            date: "2026-08-24T18:00:00+03:00",
            image: "assets/version-heroes/1.21.webp",
            tag: {ru: "БОЛЬШОЕ ОБНОВЛЕНИЕ", en: "MAJOR UPDATE"},
            title: {ru: "Новый интерфейс и менеджер модов", en: "New interface and mod manager"},
            summary: {
                ru: "Главная страница полностью перестроена: версия меняет кинематографичную обложку, новости получили изображения, а вместо модпаков появился локальный менеджер JAR-модов.",
                en: "The home screen has been rebuilt: versions switch cinematic artwork, news cards now have images, and the modpacks tab is replaced by a local JAR mod manager."
            },
            changes: {
                ru: [
                    "Добавлены локальные реалистичные voxel-обложки для Minecraft 1.18, 1.19, 1.20 и 1.21.",
                    "Выбранная версия моментально меняет сцену, название эпохи, загрузчик и подписи главной страницы.",
                    "Новая вкладка «Моды» показывает JAR-файлы выбранной версии, умеет добавлять, отключать, удалять и сохранять ZIP-копию.",
                    "Локальные профили можно переименовывать без потери UUID, скина и статистики.",
                    "Терминал получил мгновенное добавление строк, поиск, уровни событий и умную автопрокрутку.",
                    "Новости стали визуальными карточками с изображениями и сохранили офлайн-листание."
                ],
                en: [
                    "Added local realistic voxel artwork for Minecraft 1.18, 1.19, 1.20 and 1.21.",
                    "The selected version instantly changes the scene, era title, loader and home metadata.",
                    "The new Mods tab lists JAR files for the selected version and can add, disable, delete and export a ZIP backup.",
                    "Local profiles can be renamed without losing their UUID, skin or statistics.",
                    "The terminal now appends lines instantly and adds search, event levels and smart auto-scroll.",
                    "News is presented as visual cards with images while offline pagination remains available."
                ]
            }
        },
        {
            id: "2.4.0-skins-personalization",
            version: "2.4.0",
            date: "2026-08-20T21:00:00+03:00",
            image: "assets/version-heroes/1.20.webp",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "3D-скины и новая персонализация", en: "3D skins and new personalization"},
            summary: {
                ru: "Появился отдельный поиск Java-скинов с 3D-просмотром, а оформление получило десять новых аватарок, три фона и расширенную палитру.",
                en: "A dedicated Java skin search with a 3D preview is now available, alongside ten new avatars, three wallpapers and an expanded color palette."
            },
            changes: {
                ru: [
                    "Поиск скина работает по нику через официальные сервисы Minecraft и сохраняет проверенный кэш на ПК.",
                    "Модель можно вращать мышью, масштабировать колесом и скачать как исходный PNG.",
                    "Найденный скин можно использовать как локальный аватар выбранного профиля RxLauncher.",
                    "Добавлены текущая классическая и десять новых разных аватарок лаунчера с безопасным обновлением окна и ярлыков Windows.",
                    "Добавлены три новых фона, одиннадцать дополнительных цветов и автоматическое согласование цвета темы с аватаркой."
                ],
                en: [
                    "Nickname search uses official Minecraft services and stores a verified local cache.",
                    "The model can be rotated, zoomed and downloaded as its original PNG texture.",
                    "A found skin can be used as the local avatar of the selected RxLauncher profile.",
                    "The classic icon and ten distinct launcher avatars now safely update the window and Windows shortcuts.",
                    "Added three wallpapers, eleven extra accent colors and optional avatar-to-theme color matching."
                ]
            }
        },
        {
            id: "2.3.2-server-navigation",
            version: "2.3.2",
            date: "2026-08-01T22:00:00+03:00",
            tag: {ru: "ФИКСЫ", en: "FIXES"},
            title: {ru: "Исправлено открытие серверов", en: "Server navigation fixed"},
            summary: {
                ru: "Кнопка «Сервера» теперь всегда открывает вкладку сразу, даже если проверка подключения отвечает медленно или временно завершается ошибкой.",
                en: "The Servers button now opens its tab immediately, even when the connectivity check is slow or temporarily fails."
            },
            changes: {
                ru: [
                    "Убрана блокирующая проверка сети до перехода во вкладку.",
                    "При отсутствии интернета вкладка показывает понятное офлайн-состояние вместо игнорирования клика.",
                    "Добавлен автоматический тест настоящего клика при включённом приватном режиме."
                ],
                en: [
                    "Removed the blocking connectivity check before navigation.",
                    "When offline, the tab now shows a clear offline state instead of ignoring the click.",
                    "Added an automated real-click regression test with privacy mode enabled."
                ]
            }
        },
        {
            id: "2.3.2-network-compatibility",
            version: "2.3.2",
            date: "2026-08-10T12:00:00+03:00",
            tag: {ru: "СЕТЬ", en: "NETWORK"},
            title: {ru: "Безопасный фикс сетевой игры", en: "Safe network-game fix"},
            summary: {
                ru: "Добавлена проверка официальных сервисов Minecraft и восстановлена безопасная настройка совместимости сети.",
                en: "Added an official Minecraft services preflight and restored the safe network compatibility setting."
            },
            changes: {
                ru: [
                    "Режим предпочитает IPv4 и задаёт безопасные тайм-ауты Java.",
                    "Кнопка «Проверить подключение» показывает, доступны ли сервисы Mojang.",
                    "Старая настройка multiplayerFix переносится автоматически без подмены серверов авторизации.",
                    "Зависимости модов по-прежнему скачиваются отдельной настройкой автозагрузки обязательных зависимостей."
                ],
                en: [
                    "The mode prefers IPv4 and applies safe Java network timeouts.",
                    "The Check connection button reports whether Mojang services are reachable.",
                    "The old multiplayerFix setting is migrated without replacing authentication servers.",
                    "Mod dependencies remain controlled by the separate automatic required-dependencies setting."
                ]
            }
        },
        {
            id: "2.3.1-server-status-installer",
            version: "2.3.1",
            date: "2026-08-01T20:00:00+03:00",
            tag: {ru: "ФИКСЫ", en: "FIXES"},
            title: {ru: "Статусы серверов и новый установщик", en: "Server statuses and new installer"},
            summary: {
                ru: "Онлайн, MOTD и иконки снова отображаются при явном открытии каталога, а установщик получил полностью новое фирменное оформление RxLauncher.",
                en: "Player counts, MOTD and icons now appear whenever the catalog is opened, and the installer has a completely new RxLauncher look."
            },
            changes: {
                ru: [
                    "Исправлен конфликт с приватным режимом: он больше не скрывает статусы в открытой вкладке серверов.",
                    "Фоновые проверки по-прежнему отключаются приватным режимом, а прямой запуск сервера остаётся защищённым.",
                    "Добавлены независимая загрузка favicon, понятное состояние ошибки и повтор запроса для отдельного сервера.",
                    "Установщик получил новую боковую иллюстрацию, шапку, фирменные цвета и улучшенные тексты всех шагов."
                ],
                en: [
                    "Fixed the privacy-mode conflict that hid statuses from the open Servers tab.",
                    "Privacy mode still disables background polling and keeps direct server launch protected.",
                    "Added independent favicon loading, a clear error state and per-server retry.",
                    "The installer now has new sidebar art, header artwork, brand colors and improved step text."
                ]
            }
        },
        {
            id: "2.3.0-server-catalog",
            version: "2.3.0",
            date: "2026-08-01T18:00:00+03:00",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Живой каталог серверов", en: "Live server catalog"},
            summary: {
                ru: "Категории Anarchy, Grief и BoxPvP получили живой онлайн, MOTD, иконки, графики и добавление прямо в Minecraft.",
                en: "Anarchy, Grief and BoxPvP categories now have live player counts, MOTD, icons, charts and one-click Minecraft sync."
            },
            changes: {
                ru: [
                    "Добавлены FunTime, HolyWorld, ReallyWorld и все указанные BoxPvP/Grief серверы.",
                    "Появились поиск, фильтры категорий и сортировка по текущему онлайну.",
                    "Пик, средний онлайн и график сохраняются локально за 30 дней.",
                    "Свои серверы безопасно добавляются в servers.dat с резервной копией и без дублей.",
                    "Без подключения вкладка серверов не открывается; статусы имеют резервный API.",
                    "Discord показывает ник только после реального запуска игры.",
                    "ForgeOptiFine получил официальный источник и локальный список из 34 версий."
                ],
                en: [
                    "Added FunTime, HolyWorld, ReallyWorld and every requested BoxPvP/Grief server.",
                    "Added search, category filters and live-player sorting.",
                    "Peak, average and chart history are stored locally for 30 days.",
                    "Custom servers are safely merged into servers.dat with backup and deduplication.",
                    "The Servers tab stays closed without connectivity and status queries have a fallback API.",
                    "Discord shows the nickname only after the game process actually starts.",
                    "ForgeOptiFine now uses the official source and a local 34-version fallback list."
                ]
            }
        },
        {
            id: "2.2.0-player-statistics",
            version: "2.2.0",
            date: "2026-07-29T18:00:00+03:00",
            tag: {ru: "НОВОЕ", en: "NEW"},
            title: {ru: "Статистика игрока", en: "Player statistics"},
            summary: {
                ru: "Новый красивый центр статистики с часами, киллами, смертями, сериями, любимыми серверами, никами и мирами.",
                en: "A new statistics hub with playtime, kills, deaths, streaks, favorite servers, nicknames and worlds."
            },
            changes: {
                ru: [
                    "Добавлена отдельная категория «Статистика» в боковом меню.",
                    "Статистика сохраняется на ПК в отдельный файл с резервной копией и восстановлением после сбоя.",
                    "Добавлены фильтры за всё время, 30 дней, 7 дней, сегодня и по игровому нику.",
                    "Добавлены топ-3 серверов, ников и миров, график активности и листаемая история сессий.",
                    "Исправлен запуск счётчика: неудачный запуск Java больше не считается игровой сессией.",
                    "Лента патчей теперь работает без интернета и листается кнопками."
                ],
                en: [
                    "Added a dedicated Statistics category to the sidebar.",
                    "Statistics are stored locally with a backup and crash recovery.",
                    "Added all-time, 30-day, 7-day, today and nickname filters.",
                    "Added top servers, nicknames and worlds, an activity chart and paged session history.",
                    "Failed Java launches are no longer counted as game sessions.",
                    "The patch feed now works offline and has explicit pagination."
                ]
            }
        },
        {
            id: "2.1.17-discord-rpc",
            version: "2.1.17",
            date: "2026-07-29T16:30:00+03:00",
            tag: {ru: "ПАТЧ", en: "PATCH"},
            title: {ru: "Обновлённый Discord RPC", en: "Improved Discord RPC"},
            summary: {
                ru: "Ник теперь заметен в основной строке игрового статуса, а красивая анимированная аватарка RxLaunch сохранена.",
                en: "The nickname is now visible in the primary game status line while the animated RxLaunch artwork stays in place."
            },
            changes: {
                ru: ["Ник показывается и обновляется надёжнее.", "Сервер вынесен в отдельную строку.", "Добавлена кнопка Telegram и сохранена GIF-аватарка."],
                en: ["Nickname display and updates are more reliable.", "Server information has its own line.", "Added the Telegram button and kept the animated artwork."]
            }
        },
        {
            id: "2.1.16-catalog-network",
            version: "2.1.16",
            date: "2026-07-28T20:00:00+03:00",
            tag: {ru: "ПАТЧ", en: "PATCH"},
            title: {ru: "CurseForge и совместимость сети", en: "CurseForge and network compatibility"},
            summary: {
                ru: "Добавлен каталог CurseForge и безопасный режим сетевой совместимости для проблемных подключений.",
                en: "Added the CurseForge catalog and a safe network compatibility mode for problematic connections."
            },
            changes: {
                ru: ["Поиск и установка контента CurseForge.", "Защищённое хранение API-ключа.", "Настраиваемое предпочтение IPv4 и безопасные таймауты."],
                en: ["CurseForge content search and installation.", "Protected API-key storage.", "Optional IPv4 preference and safe timeouts."]
            }
        },
        {
            id: "2.1.15-redesign",
            version: "2.1.15",
            date: "2026-07-27T19:00:00+03:00",
            tag: {ru: "ДИЗАЙН", en: "DESIGN"},
            title: {ru: "Новый визуальный стиль", en: "New visual style"},
            summary: {
                ru: "Интерфейс получил стеклянные панели, мягкие анимации, обновлённые карточки и более удобную компоновку.",
                en: "The interface received glass panels, smoother motion, refreshed cards and a cleaner layout."
            },
            changes: {
                ru: ["Обновлена боковая панель и главный экран.", "Улучшены состояния кнопок и окон.", "Эффекты подстраиваются под выбранную тему."],
                en: ["Updated sidebar and home screen.", "Improved button and modal states.", "Effects adapt to the selected theme."]
            }
        },
        {
            id: "2.1.14-launch-stability",
            version: "2.1.14",
            date: "2026-07-26T18:00:00+03:00",
            tag: {ru: "ФИКСЫ", en: "FIXES"},
            title: {ru: "Стабильность запуска", en: "Launch stability"},
            summary: {
                ru: "Исправлены зависания интерфейса после ошибок запуска и восстановление кнопки «Играть».",
                en: "Fixed interface lockups after launch errors and restored the Play button state correctly."
            },
            changes: {
                ru: ["Единое восстановление интерфейса после ошибки.", "Безопасная проверка выбранной версии.", "Улучшены диагностические сообщения."],
                en: ["Unified UI recovery after errors.", "Safer selected-version validation.", "Improved diagnostic messages."]
            }
        },
        {
            id: "2.1.13-profile-safety",
            version: "2.1.13",
            date: "2026-07-25T18:00:00+03:00",
            tag: {ru: "ФИКСЫ", en: "FIXES"},
            title: {ru: "Профили и приватность", en: "Profiles and privacy"},
            summary: {
                ru: "Улучшено локальное хранение профилей, проверка ников и режим приватности серверов.",
                en: "Improved local profile storage, nickname validation and server privacy controls."
            },
            changes: {
                ru: ["Повреждённые файлы профилей сохраняются в резервную копию.", "Добавлена строгая проверка ника.", "Сетевые запросы отключаются режимом приватности."],
                en: ["Corrupted profile files are backed up.", "Added strict nickname validation.", "Privacy mode disables background network requests."]
            }
        }
    ];

    static language = () => {
        const language = String(typeof RxTranslator !== "undefined" ? RxTranslator.getCurrentLanguage() : "ru").toLowerCase();
        return ["ru", "pl"].includes(language) ? language : "en";
    };

    static localized = (value) => {
        if (typeof value === "string") return value;
        const language = RxPatchNotes.language();
        // Старые заметки только на ru/en: польскому — английский текст
        return value?.[language] || value?.en || value?.ru || "";
    };

    static locale = () => {
        return {ru: "ru-RU", pl: "pl-PL"}[RxPatchNotes.language()] || "en-US";
    };

    // ---------- заметки с сайта ----------
    // rxlauncher.xyz/patchnotes.json: исправленный текст уже выпущенной версии доходит до игроков без нового релиза.
    // Встроенный список остаётся основой и работает без сети; с сайта берутся только версии не новее установленной
    static REMOTE_URL = "https://rxlauncher.xyz/patchnotes.json";
    static remote = [];

    static cacheFile = () => path.join(USERDATA_PATH, "cache", "patchnotes.json");

    static versionParts = (value) => String(value || "").split(".").map(part => parseInt(part, 10) || 0);

    static isNewer = (version, than) => {
        const a = RxPatchNotes.versionParts(version), b = RxPatchNotes.versionParts(than);
        for (let index = 0; index < 3; index++) {
            if ((a[index] || 0) !== (b[index] || 0)) return (a[index] || 0) > (b[index] || 0);
        }
        return false;
    };

    static cleanText = (value, max) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "";

    // Только ожидаемые поля и разумные размеры: файл приходит из сети
    static normalizeRemote = (raw, currentVersion) => {
        const text = (value, max) => ({ru: RxPatchNotes.cleanText(value?.ru, max), en: RxPatchNotes.cleanText(value?.en, max)});
        const list = (value) => (Array.isArray(value) ? value : []).slice(0, 30).map(line => RxPatchNotes.cleanText(line, 600)).filter(Boolean);
        return (Array.isArray(raw?.items) ? raw.items : []).slice(0, 200).map(item => {
            const id = RxPatchNotes.cleanText(item?.id, 80), version = RxPatchNotes.cleanText(item?.version, 20), date = RxPatchNotes.cleanText(item?.date, 40);
            if (!/^[A-Za-z0-9._-]+$/.test(id) || !/^\d+\.\d+\.\d+$/.test(version) || Number.isNaN(Date.parse(date))) return null;
            if (RxPatchNotes.isNewer(version, currentVersion)) return null;
            const title = text(item.title, 160);
            if (!title.ru && !title.en) return null;
            return {id, version, date, tag: text(item.tag, 24), title, summary: text(item.summary, 800), changes: {ru: list(item.changes?.ru), en: list(item.changes?.en)}};
        }).filter(Boolean);
    };

    // Встроенные заметки с правками с сайта; заметки, которых в лаунчере нет, встают на своё место по версии
    static merged = () => {
        if (!RxPatchNotes.remote.length) return RxPatchNotes.ITEMS;
        const byId = new Map(RxPatchNotes.remote.map(item => [item.id, item]));
        const known = new Set(RxPatchNotes.ITEMS.map(item => item.id));
        const items = RxPatchNotes.ITEMS.map(item => byId.has(item.id) ? {...item, ...byId.get(item.id)} : item);
        const extra = RxPatchNotes.remote.filter(item => !known.has(item.id));
        if (!extra.length) return items;
        return [...items, ...extra].sort((a, b) => RxPatchNotes.isNewer(b.version, a.version) ? 1 : RxPatchNotes.isNewer(a.version, b.version) ? -1 : 0);
    };

    // Сохранённая копия — сразу при запуске, без ожидания сети
    static initRemote = () => {
        try {
            RxPatchNotes.remote = RxPatchNotes.normalizeRemote(JSON.parse(fs.readFileSync(RxPatchNotes.cacheFile(), "utf8")), LAUNCHER_VERSION);
        } catch (_) {
            RxPatchNotes.remote = [];
        }
    };

    // true — заметки изменились (лента на главной перерисовывается по событию rxPatchNotesChanged)
    static refreshRemote = async () => {
        try {
            const items = RxPatchNotes.normalizeRemote(await RxHttp.json(RxPatchNotes.REMOTE_URL, {timeout: 10000, maxBytes: 512 * 1024}), LAUNCHER_VERSION);
            if (JSON.stringify(items) === JSON.stringify(RxPatchNotes.remote)) return false;
            RxPatchNotes.remote = items;
            fs.mkdirSync(path.dirname(RxPatchNotes.cacheFile()), {recursive: true});
            fs.writeFileSync(RxPatchNotes.cacheFile(), JSON.stringify({items}));
            document.dispatchEvent(new CustomEvent("rxPatchNotesChanged"));
            return true;
        } catch (error) {
            RxCollector.writeLog(`PatchNotes: Site notes not loaded [error=${error?.message || error}]`);
            return false;
        }
    };

    static getAll = () => RxPatchNotes.merged().map(item => ({
        id: item.id,
        version: item.version,
        date: item.date,
        image: item.image || "assets/version-heroes/1.18.webp",
        tag: RxPatchNotes.localized(item.tag),
        title: RxPatchNotes.localized(item.title),
        summary: RxPatchNotes.localized(item.summary),
        changes: RxPatchNotes.localized(item.changes)
    }));

    static formatDate = (value) => RxUtils.intl(
        "DateTimeFormat",
        RxPatchNotes.locale(),
        {day: "numeric", month: "long", year: "numeric"}
    ).format(new Date(value));
}
