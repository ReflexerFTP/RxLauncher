// После обновления лаунчера — окно со ссылками на Discord, Telegram и GitHub. Показывается один раз и само закрывается
class RxCommunity {
    static SECONDS = 5;
    static VERSION_KEY = "lastRunVersion";
    static SHOWN_KEY = "communityShown";
    static LINKS = [
        {id: "discord", name: "Discord", url: "https://discord.gg/eDF6cUmAfN"},
        {id: "telegram", name: "Telegram", url: "https://t.me/rxlauncher"},
        {id: "github", name: "GitHub", url: "https://github.com/ReflexerFTP/RxLauncher"}
    ];

    // Запускали ли до этого другую версию. До 5.5.1 версия не записывалась: такой игрок узнаётся по пройденному знакомству
    static wasUpdated = () => {
        const previous = RxConfig.read(RxCommunity.VERSION_KEY, "");
        if (previous !== LAUNCHER_VERSION) RxConfig.write(RxCommunity.VERSION_KEY, LAUNCHER_VERSION);
        return previous ? previous !== LAUNCHER_VERSION : RxConfig.read(Rx5.Onboarding.DONE_KEY, false) === true;
    };

    // Окно видно и ничем не занято: пять секунд не должны пройти в трее или под другим окном
    static isFree = () => !document.hidden && !RxDialog.current && !RxModals.shownOverlays().length
        && !["rx5-onboarding", "rx5-touring"].some(name => document.body.classList.contains(name));

    static afterUpdate = async () => {
        if (!RxCommunity.wasUpdated() || RxConfig.read(RxCommunity.SHOWN_KEY, false) === true) return false;
        do await new Promise(resolve => setTimeout(resolve, 2500)); while (!RxCommunity.isFree());
        RxConfig.write(RxCommunity.SHOWN_KEY, true);
        return RxCommunity.show();
    };

    static show = async () => {
        const text = MESSAGES.community;
        const closeText = (left) => text.close.replace("{0}", left);
        const answer = RxDialog.open({
            icon: "waving_hand", title: text.title, text: text.text.replace("{0}", LAUNCHER_VERSION),
            choices: RxCommunity.LINKS.map(link => ({value: link.id, image: `assets/community/${link.id}.svg`, plain: true, title: link.name, text: text[link.id]})),
            buttons: [{id: "close", text: closeText(RxCommunity.SECONDS)}]
        });
        const dialog = RxDialog.current;
        let left = RxCommunity.SECONDS;
        const timer = setInterval(() => {
            left--;
            if (left > 0) dialog.root.find('[data-dialog-button="close"] span').text(closeText(left));
            else dialog.finish(null);
        }, 1000);
        const result = await answer;
        clearInterval(timer);
        const link = RxCommunity.LINKS.find(item => item.id === result.value);
        if (link) openExternal(link.url);
        return true;
    };
}
