// Живой фон 5.0: шейдерные сцены (как динамические темы PS5) или картинка. Один <canvas> за интерфейсом:
// 30 кадров в секунду, 8 — пока открыто окно поверх, ни одного — пока окно свёрнуто, идёт игра или анимации выключены
class RxBackdrop {
    // ключ → [номер сцены в шейдере, только для «Игрок+»]
    static PRESETS = {
        waves: [0], particles: [5], nebula: [4], aurora: [1], pixels: [7], ocean: [8], sunset: [6], embers: [2], graphite: [3],
        galaxy: [9, true], gold: [10, true], synth: [11, true], holo: [12, true], portal: [13, true], prism: [14, true]
    };
    static CONFIG_KEY = "backdrop5";
    // По умолчанию — обложка выбранной сборки, как обложка игры за интерфейсом PS5
    static ART = "art";
    static DEFAULT = "art";
    // Картинки из 4.x: обои 1–8 и своя
    static IMAGES = ["1", "2", "3", "4", "5", "6", "7", "8"];

    static canvas = null;
    static draw = null;
    static thumbDraw = null;
    static thumbCanvas = null;
    static mode = 0;
    static key = "";
    static t0 = performance.now();
    static trialTimer = 0;
    static trialKey = "";
    static thumbs = new Map();

    // h — шум по узлам сетки. Считается только на целых числах до 251³ (float хранит их точно): соседние клетки обязаны
    // получить в общем узле одно и то же значение. Прежний fract(sin(x)*43758) на встроенных Intel давал в них разное —
    // сцена рвалась на прямоугольники
    static FRAG = `
precision highp float;
uniform vec2 R; uniform float T; uniform float M;
float m(float v){return v-251.*floor((v+.5)/251.);}
float q3(float v){v=m(v);return m(m(v*v)*v);}
float h(vec2 p){p=floor(p+.5);float x=m(p.x),y=m(p.y),a=q3(q3(x+17.)+y),b=q3(a+x+91.);return (a+(b+.5)/251.)/251.;}
float grain(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
float stars(vec2 uv,float t,float dens,float sc){vec2 g=uv*vec2(R.x/R.y,1.)*sc;vec2 id=floor(g);vec2 f=fract(g)-.5;float r=h(id);if(r>dens)return 0.;vec2 o=vec2(h(id+3.),h(id+7.))-.5;float d=length(f-o*.6);float tw=.55+.45*sin(t*(.7+r*2.5)+r*40.);return smoothstep(.07,0.,d)*tw;}
void main(){
  vec2 uv=gl_FragCoord.xy/R; vec2 p=(gl_FragCoord.xy-.5*R)/R.y; float t=T; vec3 c;
  if(M<.5){
    c=mix(vec3(.004,.008,.03),vec3(.012,.035,.11),uv.y);
    for(int i=0;i<5;i++){float fi=float(i);
      float y=.11*sin(p.x*1.4+t*.22+fi*1.3)+.06*sin(p.x*2.9-t*.15+fi*2.)+(fi-2.)*.075-.04;
      float d=abs(p.y-y);float w=.0035+.02*fbm(vec2(p.x*1.7+t*.08,fi*4.));
      c+=vec3(.16,.34,1.)*smoothstep(w*9.,0.,d)*(.5/(1.+fi*.6))+vec3(.62,.78,1.)*smoothstep(w,0.,d)*.45;}
    c+=vec3(.7,.8,1.)*stars(uv+vec2(t*.003,0.),t,.07,55.)*.75;
  } else if(M<1.5){
    c=vec3(.0,.008,.016)+vec3(.0,.015,.03)*uv.y;
    for(int i=0;i<3;i++){float fi=float(i);float x=p.x*1.3+fi*.9;
      float cu=fbm(vec2(x*1.8+t*.06,fi*3.+t*.015));float yb=.02+.3*cu+fi*.05;
      float band=smoothstep(yb-.4,yb,p.y)*smoothstep(yb+.22,yb,p.y);
      vec3 col=mix(vec3(.08,.95,.62),vec3(.55,.32,1.),clamp(fi*.45+.25*sin(t*.07+x),0.,1.));
      c+=col*band*(.3+.5*fbm(vec2(x*7.,p.y*1.5-t*.25)))*.5;}
    c+=vec3(1.)*stars(uv,t,.05,70.)*.7*smoothstep(.25,1.,uv.y);
  } else if(M<2.5){
    c=vec3(.016,.006,.004)*(1.-uv.y)+vec3(.32,.06,.015)*pow(1.-uv.y,3.)*(.55+.45*fbm(vec2(p.x*2.,t*.15)));
    for(int i=0;i<3;i++){float fi=float(i);float s=7.+fi*5.;
      vec2 q=vec2(p.x*s+sin(p.y*3.+t*.5+fi)*.4,p.y*s-t*(.5+fi*.25));
      vec2 id=floor(q);vec2 f=fract(q)-.5;float r=h(id+fi*13.);
      if(r<.1){vec2 o=vec2(sin(t*.8+r*50.)*.3,h(id+5.)-.5);float d=length(f-o*.5);
        c+=vec3(1.,.42,.1)*smoothstep(.13,0.,d)*(1.15-uv.y)*(1.3-fi*.3);}}
  } else if(M<3.5){
    c=vec3(.011,.011,.013);
    for(int i=0;i<4;i++){float fi=float(i);vec2 o=vec2(sin(t*.06+fi*2.1)*.6,cos(t*.045+fi*1.3)*.35);
      c+=vec3(.075,.075,.085)*smoothstep(.8,0.,length(p-o));}
  } else if(M<4.5){
    c=vec3(.012,.006,.024);float f=fbm(p*1.5+vec2(t*.02,-t*.01));float g=fbm(p*3.+f*2.2+vec2(0.,t*.025));
    c+=vec3(.42,.12,.62)*pow(f,3.)*1.7+vec3(.12,.3,.75)*pow(g,4.)*1.6+vec3(.9,.4,.6)*pow(g*f,5.)*2.;
    c+=vec3(1.)*stars(uv,t,.07,90.)*.8;
  } else if(M<5.5){
    c=mix(vec3(.008,.014,.04),vec3(.03,.06,.15),uv.y);
    for(int i=0;i<3;i++){float fi=float(i);float s=4.+fi*4.;vec2 q=p*s+vec2(t*.03*(1.+fi),-t*(.06+fi*.05));
      vec2 id=floor(q);float r=h(id+fi*7.);if(r<.22){vec2 o=vec2(h(id+1.),h(id+2.))-.5;float d=length(fract(q)-.5-o*.5);
      float sz=.1+.18*h(id+4.);c+=vec3(.5,.68,1.)*smoothstep(sz,sz*.15,d)*(.12+.12*(2.-fi))*(.6+.4*sin(t+r*30.));}}
  } else if(M<6.5){
    c=mix(vec3(.3,.08,.05),vec3(.03,.02,.07),smoothstep(-.1,.6,p.y));
    c+=vec3(1.,.55,.2)*smoothstep(.5,0.,abs(p.y+.12+.05*sin(p.x*2.+t*.15)))*.25;
    c+=vec3(1.,.7,.4)*smoothstep(.2,.17,length(p-vec2(.38,-.06)))*.55+vec3(1.,.5,.2)*smoothstep(.6,0.,length(p-vec2(.38,-.06)))*.18;
    c+=vec3(.25,.08,.06)*fbm(vec2(p.x*2.-t*.04,p.y*8.))*smoothstep(.3,-.2,p.y);
  } else if(M<7.5){
    float cs=R.y/38.;vec2 cell=floor(gl_FragCoord.xy/cs);vec2 fc=fract(gl_FragCoord.xy/cs);
    float sp=.25+h(vec2(cell.x,3.))*.7;float head=fract(h(vec2(cell.x,7.))-t*sp*.08);float yy=cell.y/(R.y/cs);
    float dy=fract(yy-head);float on=step(h(vec2(cell.x,11.)),.5);
    float m=step(.12,fc.x)*step(fc.x,.88)*step(.12,fc.y)*step(fc.y,.88);
    c=vec3(.008,.012,.009)+vec3(.02,.04,.025)*m;
    c+=vec3(.28,.85,.45)*pow(1.-dy,9.)*on*m*.5+vec3(.85,1.,.9)*pow(1.-dy,80.)*on*m*.7;
    c+=vec3(.3,.9,.5)*step(.995,h(cell+floor(t*2.)))*m*.4;
  } else if(M<8.5){
    c=mix(vec3(.0,.02,.04),vec3(.0,.1,.14),uv.y);
    float v=abs(sin(fbm(p*2.6+vec2(t*.05,t*.03))*14.));
    c+=vec3(.15,.6,.7)*pow(1.-v,10.)*.35*(.3+uv.y);
    c+=vec3(.1,.35,.4)*pow(max(0.,1.-abs(p.x*1.4+sin(p.y*2.+t*.2)*.25)),4.)*uv.y*.35;
    c+=vec3(.6,.9,1.)*stars(uv+vec2(0.,t*.01),t,.03,40.)*.4*(1.-uv.y);
  } else if(M<9.5){
    vec2 q=p-vec2(.18,0.);float r=length(q),a=atan(q.y,q.x)+t*.03;
    float arms=sin(a*2.-log(r+.002)*5.5);float dust=fbm(vec2(cos(a),sin(a))*r*6.+vec2(t*.03,0.));
    float g=pow(max(0.,arms),2.5)*exp(-r*2.4)*(.55+dust);
    c=vec3(.003,.003,.01)+vec3(.5,.42,1.)*g*1.4+vec3(1.,.78,.55)*exp(-r*10.)*1.3+vec3(.25,.45,1.)*exp(-r*3.2)*.22;
    c+=vec3(.95,.9,1.)*stars(uv,t,.1,110.)*.9;
  } else if(M<10.5){
    vec2 q=p*1.3;float f=fbm(q+vec2(t*.05,t*.02));float g=fbm(q*1.7+f*2.6+vec2(0.,t*.035));
    float v=sin(g*13.+t*.25)*.5+.5;
    c=mix(vec3(.02,.012,.0),vec3(.42,.27,.06),g*g)*.75+vec3(1.,.8,.42)*pow(v,22.)*.55+vec3(1.,.95,.8)*pow(v,90.)*.4;
  } else if(M<11.5){
    float hz=-.08;
    if(p.y>hz){
      c=mix(vec3(.95,.28,.55),vec3(.05,.01,.13),smoothstep(hz,.55,p.y));
      float sd=length(p-vec2(0.,.12));float cut=step(.45,fract((p.y-hz)*26.))+step(.13,p.y-hz);
      float sun=smoothstep(.25,.245,sd)*clamp(cut,0.,1.);
      c=mix(c,mix(vec3(1.,.3,.45),vec3(1.,.85,.35),smoothstep(-.05,.33,p.y)),sun);
      c+=vec3(1.,.35,.6)*.22*exp(-sd*4.);
      c+=vec3(1.)*stars(uv,t,.05,80.)*.6*smoothstep(.15,.5,p.y);
    } else {
      float z=.32/(hz-p.y+.003);vec2 g=vec2(p.x*z,z+t*.7);
      vec2 fg=fract(g);float d=min(min(fg.x,1.-fg.x),min(fg.y,1.-fg.y));
      float fade=clamp((hz-p.y)*7.,0.,1.);
      c=vec3(.03,.0,.06)+vec3(1.,.22,.8)*smoothstep(.06,0.,d)*fade*.9+vec3(.7,.12,.55)*exp(-(hz-p.y)*9.)*.45;
    }
  } else if(M<12.5){
    vec2 q=p*.9;float g=fbm(q+vec2(t*.03,0.)+fbm(q*1.5-vec2(t*.02,0.)));
    vec3 iri=.6+.4*cos(6.2831*(g*.6+(p.x+p.y)*.22+vec3(0.,.33,.67)+t*.02));
    c=iri*.5*(.55+.45*g);
    c+=vec3(1.)*pow(max(0.,sin((p.x-p.y)*4.+t*.3+g*3.)),30.)*.16;
    c*=.8;
  } else if(M<13.5){
    float r=length(p),a=atan(p.y,p.x);
    float ang=a+r*3.2-t*.35;float sw=fbm(vec2(cos(ang),sin(ang))*(r*2.2+.3)+vec2(t*.05,-t*.03));
    c=vec3(.01,.0,.03)+vec3(.38,.08,.62)*pow(sw,2.)*exp(-r*1.1)*1.7+vec3(.1,.65,.58)*pow(sw,6.)*exp(-r*1.4)*1.6;
    c*=smoothstep(.0,.14,r)*.92+.08;
    vec2 ru=uv-.5;float ca=cos(t*.04),sa=sin(t*.04);ru=vec2(ru.x*ca-ru.y*sa,ru.x*sa+ru.y*ca)+.5;
    c+=vec3(.75,.55,1.)*stars(ru,t,.08,70.)*.8;
  } else {
    c=vec3(.008,.008,.014);float x=p.x*.8+p.y*.6;float w=.1*fbm(p*2.+t*.05);
    for(int i=0;i<3;i++){float fi=float(i);float b=smoothstep(.07,0.,abs(fract(x*2.6+fi*.02+t*.02+w)-.5));
      vec3 col=vec3(0.);col[i]=1.;c+=col*b*.5*(.4+.6*fbm(vec2(x*3.,t*.1+fi)));}
    c+=vec3(.55,.65,1.)*pow(fbm(p*3.+t*.05),4.)*.35+vec3(1.)*stars(uv,t,.04,60.)*.4;
  }
  c+=(grain(gl_FragCoord.xy+fract(t*7.)*100.)-.5)*.02;
  c*=1.-.38*length(uv-.5);
  gl_FragColor=vec4(c,1.);
}`;

    static VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

    static renderer = (canvas, keep) => {
        const gl = canvas.getContext("webgl", {antialias: false, preserveDrawingBuffer: !!keep, powerPreference: "low-power"});
        if (!gl) return null;
        const shader = (type, source) => {
            const item = gl.createShader(type);
            gl.shaderSource(item, source);
            gl.compileShader(item);
            if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) RxCollector.writeLog(`Backdrop: shader error ${gl.getShaderInfoLog(item)}`);
            return item;
        };
        const program = gl.createProgram();
        gl.attachShader(program, shader(gl.VERTEX_SHADER, RxBackdrop.VERT));
        gl.attachShader(program, shader(gl.FRAGMENT_SHADER, RxBackdrop.FRAG));
        gl.linkProgram(program);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const attribute = gl.getAttribLocation(program, "a");
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
        const uR = gl.getUniformLocation(program, "R"), uT = gl.getUniformLocation(program, "T"), uM = gl.getUniformLocation(program, "M");
        const draw = (mode, time) => {
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(uR, canvas.width, canvas.height);
            gl.uniform1f(uT, time);
            gl.uniform1f(uM, mode);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        // Контекстов WebGL на страницу — около 16: разовые (запись ролика) отдаём сразу, иначе браузер отберёт контекст у самого фона
        draw.release = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
        return draw;
    };

    // Живая перерисовка холста каждый кадр в WebView2 под Tauri стоила ~140% CPU (хост + WebView), хотя самой
    // видеокарте сцена обходится в 0.3 мс. Поэтому сцена рисуется кадром раз в несколько секунд, кадры плавно
    // перетекают друг в друга, а между ними слой медленно дрейфует CSS-анимацией — это делает только видеокарта
    static PERIOD = 7000;
    static scale = () => Rx5.animLevel() === "full" ? 1 : .6;
    static layers = [];
    static front = 0;
    static urls = [null, null];
    static sceneTime = 30;
    static lastPaint = 0;
    static painting = false;

    static resize = () => {
        if (!RxBackdrop.canvas) return;
        clearTimeout(RxBackdrop.resizeTimer);
        RxBackdrop.resizeTimer = setTimeout(() => {
            const canvas = RxBackdrop.canvas;
            const width = Math.round(innerWidth * RxBackdrop.scale());
            const height = Math.round(innerHeight * RxBackdrop.scale());
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            if (!document.hidden && !RxBackdrop.video?.classList.contains("on")) RxBackdrop.paint(true);
        }, 250);
    };

    static isPremium = (key) => Boolean(RxBackdrop.PRESETS[key]?.[1]);
    static hasPlus = () => typeof RxAccount !== "undefined" && RxCapes.isAllowedGroup(RxAccount.user?.group);
    static label = (key) => key.startsWith("image:")
        ? (key === "image:custom" ? MESSAGES.rx5.bg.custom : `${MESSAGES.rx5.bg.picture} ${key.slice(6)}`)
        : (MESSAGES.rx5.bg[key] || key);

    static current = () => {
        const saved = String(RxConfig.read(RxBackdrop.CONFIG_KEY, RxBackdrop.DEFAULT) || RxBackdrop.DEFAULT);
        if (saved === RxBackdrop.ART || saved === "image:custom" || RxBackdrop.IMAGES.includes(saved.slice(6)) && saved.startsWith("image:")) return saved;
        if (!RxBackdrop.PRESETS[saved] || (RxBackdrop.isPremium(saved) && !RxBackdrop.hasPlus())) return RxBackdrop.DEFAULT;
        return saved;
    };

    // Сцена стоит на месте: окно не в фокусе или свёрнуто, идёт игра, слабый ПК или анимации выключены
    static still = () => document.hidden || !document.hasFocus()
        || RxConfig.read("lowEndMode", false) === true
        || Rx5.animLevel() === "off"
        || RxStarter.isRunning();
    static stillVideo = () => document.hidden
        || RxConfig.read("lowEndMode", false) === true
        || Rx5.animLevel() === "off"
        || RxStarter.isRunning();

    // ---------- обложка сборки: официальный арт обновления Minecraft под версию игры ----------
    static artEl = null;
    static artUrl = "";

    // Номер игры выбранной версии или сборки: «1.21.4», «1.16.5», «26.3»
    static gameNumber = (id = null) => {
        const versionId = id || RxVersionsManager.getActiveVersion();
        if (!versionId || versionId === "none") return "1.21";
        try {
            const parsed = RxVersionsManager.parseVersionID(versionId);
            if (parsed.type === "pack") return String(RxPacks.getPackInfo(parsed.name)?.baseVersion?.number || "1.21");
            return String(parsed.name || "1.21");
        } catch (_) {
            return "1.21";
        }
    };

    static artFor = (id = null) => {
        const match = RxBackdrop.gameNumber(id).match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
        const wall = (n) => `assets/backgrounds/${n}.${n >= 6 ? "jpg" : "webp"}`;
        if (!match) return RxVersionArtwork.RELEASES["1.21"].image;
        const [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
        // 26.x и 1.21.6+ — «Небесные выси», 1.21.5 — «Весна», 1.21.4 — «Бледный сад»
        if (major !== 1) return wall(2);
        if (minor === 21) return patch >= 6 ? wall(2) : patch === 5 ? wall(3) : patch === 4 ? wall(8) : RxVersionArtwork.RELEASES["1.21"].image;
        if (minor > 21) return wall(2);
        if (RxVersionArtwork.RELEASES[`1.${minor}`]) return RxVersionArtwork.RELEASES[`1.${minor}`].image;
        return wall(({13: 5, 15: 4, 16: 7, 17: 6})[minor] || 1);
    };

    // Плавно сменить обложку: новая проявляется поверх старой, когда картинка уже декодирована
    static setArt = (url) => {
        if (!RxBackdrop.artEl || !url || url === RxBackdrop.artUrl) return;
        RxBackdrop.artUrl = url;
        const [first, second] = RxBackdrop.artEl.children;
        const next = first.classList.contains("on") ? second : first;
        const prev = next === first ? second : first;
        const image = new Image();
        image.src = url;
        image.decode().catch(() => {}).then(() => {
            if (RxBackdrop.artUrl !== url) return;
            next.style.backgroundImage = `url('${url}')`;
            next.classList.add("on");
            prev.classList.remove("on");
        });
    };

    // Выбрали другую сборку или версию — обложка следует за ней
    static art = (id = null) => {
        if (RxBackdrop.key === RxBackdrop.ART) RxBackdrop.setArt(RxBackdrop.artFor(id));
    };

    // ---------- видео: сцена записывается один раз и крутится по кругу ----------
    // Видео H.264 декодирует видеокарта: плавные 30 кадров в полном разрешении за ~10% одного ядра
    // (живой холст стоил ~140%). Петля бесшовная: в первые FADE секунд кадр перетекает из сцены (t + LOOP) в сцену t,
    // поэтому последний кадр совпадает с первым
    static VIDEO_VERSION = 5;
    // Квантователь H.264 (0 — без потерь, 51 — хуже всего): 16 сохраняет звёзды и плавные тёмные переходы
    static QUALITY = 16;
    // Петля 30 с, склейка 2,5 с: две сцены просвечивают друг через друга лишь 8% времени (было 25% — выглядело как просадка качества)
    static LOOP = 30;
    static FADE = 2.5;
    static FPS = 30;
    static video = null;
    static recording = null;
    static queuedVideo = null;

    static videoMime = () => typeof MediaRecorder === "undefined" ? "" : ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1", "video/mp4"].find(mime => MediaRecorder.isTypeSupported(mime)) || "";
    static videoSize = () => {
        // Под экран, а не под окно: развернув лаунчер, картинка не мылится
        const w = Math.min(2560, Math.max(innerWidth, Math.round(screen.width * devicePixelRatio)));
        const h = Math.min(1440, Math.max(innerHeight, Math.round(screen.height * devicePixelRatio)));
        return {w: w - (w % 2), h: h - (h % 2)};
    };
    static videoFile = (key, {w, h} = RxBackdrop.videoSize()) => {
        return path.join(USERDATA_PATH, "backdrop-video", `${key}-v${RxBackdrop.VIDEO_VERSION}-${w}x${h}.mp4`);
    };

    static playVideo = (key) => {
        const file = RxBackdrop.videoFile(key);
        const video = RxBackdrop.video;
        if (video.dataset.key === key) return true;
        if (!fs.existsSync(file)) return false;
        video.classList.remove("on");
        video.dataset.key = key;
        video.oncanplay = () => {
            if (video.dataset.key !== RxBackdrop.key) return;
            video.classList.add("on");
            document.body.classList.add("rx5-bg-video");
            if (!RxBackdrop.stillVideo()) video.play().catch(() => {});
        };
        video.onerror = () => {
            RxCollector.writeLog(`Backdrop: video failed, back to frames [file=${path.basename(file)}]`);
            RxBackdrop.stopVideo();
            // Битый ролик сам не починится: удаляем и один раз за запуск записываем заново
            fsPromises.unlink(file).catch(() => {}).then(() => {
                if (RxBackdrop.brokenVideos.has(key) || RxBackdrop.key !== key) return;
                RxBackdrop.brokenVideos.add(key);
                RxBackdrop.ensureVideo(key);
            });
        };
        video.src = pathToFileURL(file).href;
        return true;
    };

    static brokenVideos = new Set();

    // Ролик пишется во временный файл и появляется под своим именем целиком: закрыли лаунчер посреди записи — битого файла не останется
    static saving = ""; // ролик, который пишется прямо сейчас: уборка его не трогает
    static saveVideo = async (file, bytes) => {
        const temp = RxBackdrop.saving = `${file}.tmp`;
        await fsPromises.mkdir(path.dirname(file), {recursive: true});
        try {
            await fsPromises.writeFile(temp, bytes);
            await fsPromises.rename(temp, file);
        } catch (error) {
            await fsPromises.unlink(temp).catch(() => {});
            throw error;
        } finally {
            if (RxBackdrop.saving === temp) RxBackdrop.saving = "";
        }
        RxBackdrop.pruneVideos(file);
    };

    // Запись ролика уступает интерфейсу: пока игрок двигает мышью или печатает, она почти стоит, иначе идёт в простое
    static lastInput = 0;
    static breathe = async () => {
        const busy = performance.now() - RxBackdrop.lastInput < 350;
        await new Promise(resolve => busy ? setTimeout(resolve, 60)
            : typeof requestIdleCallback === "function" ? requestIdleCallback(resolve, {timeout: 50}) : setTimeout(resolve, 0));
    };

    static stopVideo = () => {
        const video = RxBackdrop.video;
        if (!video) return;
        video.pause();
        video.classList.remove("on");
        video.dataset.key = "";
        video.oncanplay = video.onerror = null;
        if (video.hasAttribute("src")) {
            video.removeAttribute("src");
            video.load();
        }
        document.body.classList.remove("rx5-bg-video");
    };

    // Вне склейки текущий кадр полностью непрозрачен: достаточно одного прохода шейдера.
    static drawLoopFrame = (ctx, scene, draw, mode, start, t, loop) => {
        const blend = Math.min(1, t / RxBackdrop.FADE);
        ctx.globalAlpha = 1;
        if (blend < 1) {
            draw(mode, start + t + loop);
            ctx.drawImage(scene, 0, 0);
            if (blend === 0) return;
            ctx.globalAlpha = blend * blend * (3 - 2 * blend);
        }
        draw(mode, start + t);
        ctx.drawImage(scene, 0, 0);
    };

    // Кодировать петлю сцены кадр за кадром быстрее реального времени, с постоянным качеством (WebCodecs → MP4).
    // null — кодировщика нет или запись прервали
    static encodeVideo = async (key, w, h) => {
        if (typeof VideoEncoder === "undefined" || typeof RxMp4 === "undefined") return null;
        const fps = RxBackdrop.FPS, total = Math.round(RxBackdrop.LOOP * fps);
        const config = {codec: w * h > 1920 * 1088 ? "avc1.640033" : "avc1.640028", width: w, height: h, framerate: fps,
            avc: {format: "avc"}, bitrateMode: "quantizer", latencyMode: "quality"};
        if (!(await VideoEncoder.isConfigSupported(config).catch(() => ({})))?.supported) return null;
        const scene = document.createElement("canvas");
        scene.width = w;
        scene.height = h;
        const draw = RxBackdrop.renderer(scene, false);
        if (!draw) return null;
        const out = document.createElement("canvas");
        out.width = w;
        out.height = h;
        const ctx = out.getContext("2d");
        const samples = [];
        let description = null, failed = null, lastTime = -1, ordered = true;
        const encoder = new VideoEncoder({
            output: (chunk, meta) => {
                if (meta?.decoderConfig?.description) description = meta.decoderConfig.description;
                if (chunk.timestamp <= lastTime) ordered = false;
                lastTime = chunk.timestamp;
                const data = new Uint8Array(chunk.byteLength);
                chunk.copyTo(data);
                samples.push({data, key: chunk.type === "key"});
            },
            error: (error) => { failed = error; }
        });
        const mode = RxBackdrop.PRESETS[key][0], start = 30, loop = RxBackdrop.LOOP;
        let slice = performance.now();
        try {
            encoder.configure(config);
            for (let i = 0; i < total; i++) {
                if (failed || RxBackdrop.key !== key || RxBackdrop.stillVideo()) return null;
                // Бесшовно: первые FADE секунд кадр перетекает из сцены (t + LOOP) в сцену t
                const t = i / fps;
                RxBackdrop.drawLoopFrame(ctx, scene, draw, mode, start, t, loop);
                const frame = new VideoFrame(out, {timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps)});
                try {
                    encoder.encode(frame, {keyFrame: i % (fps * 2) === 0, avc: {quantizer: RxBackdrop.QUALITY}});
                } finally {
                    frame.close();
                }
                // Очередь кодировщика не копится, интерфейс между кадрами отвечает
                while (encoder.encodeQueueSize > 3 && !failed) {
                    if (RxBackdrop.key !== key || RxBackdrop.stillVideo()) return null;
                    await new Promise(resolve => setTimeout(resolve, 4));
                }
                if (performance.now() - slice > 6 || performance.now() - RxBackdrop.lastInput < 350) {
                    await RxBackdrop.breathe();
                    slice = performance.now();
                }
            }
            await encoder.flush();
        } finally {
            if (encoder.state !== "closed") encoder.close();
            draw.release();
        }
        // Кадры с перестановкой (B-кадры) этот простой MP4 не описывает — тогда запись потоком
        if (failed || !description || !ordered || samples.length !== total) return null;
        return RxMp4.build({width: w, height: h, fps, samples, description});
    };

    // Записать ролик фона: сначала кодировщиком кадр за кадром, если его нет — потоком в реальном времени
    static recordVideo = async (key) => {
        const {w, h} = RxBackdrop.videoSize();
        const began = performance.now();
        let bytes = null;
        try {
            bytes = await RxBackdrop.encodeVideo(key, w, h);
        } catch (error) {
            RxCollector.writeLog(`Backdrop: encoder failed [error=${error?.message || error}]`);
        }
        if (RxBackdrop.key !== key || RxBackdrop.stillVideo()) return false;
        if (!bytes) return RxBackdrop.recordStream(key);
        try {
            await RxBackdrop.saveVideo(RxBackdrop.videoFile(key, {w, h}), Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
            RxCollector.writeLog(`Backdrop: video encoded [key=${key}] [${w}x${h}] [${Math.round(bytes.length / 1048576)} MB] [${Math.round(performance.now() - began)} ms]`);
            return true;
        } catch (error) {
            RxCollector.writeLog(`Backdrop: could not save video [error=${error?.message || error}]`);
            return false;
        }
    };

    // Запасной путь: записываем петлю через MediaRecorder на холсте вне документа
    static recordStream = async (key) => {
        const mime = RxBackdrop.videoMime();
        if (!mime || RxBackdrop.stillVideo()) return false;
        const {w, h} = RxBackdrop.videoSize();
        const scene = document.createElement("canvas");
        scene.width = w;
        scene.height = h;
        const draw = RxBackdrop.renderer(scene, false);
        if (!draw) return false;
        const out = document.createElement("canvas");
        out.width = w;
        out.height = h;
        const ctx = out.getContext("2d");
        const mode = RxBackdrop.PRESETS[key][0], start = 30, total = RxBackdrop.LOOP;
        const stream = out.captureStream(RxBackdrop.FPS);
        const chunks = [];
        RxCollector.writeLog(`Backdrop: recording video [key=${key}] [${w}x${h}]`);
        let frameId = 0;
        let onVisibility;
        try {
            const recorder = new MediaRecorder(stream, {mimeType: mime, videoBitsPerSecond: Math.round(w * h * 9)});
            recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
            const ok = await new Promise((resolve) => {
                const began = performance.now();
                let lastFrame = -1;
                recorder.onerror = (event) => {
                    RxCollector.writeLog(`Backdrop: MediaRecorder error [error=${event.error?.message || "unknown"}]`);
                    resolve(false);
                };
                recorder.start(1000);
                onVisibility = () => { if (document.hidden) resolve(false); };
                document.addEventListener("visibilitychange", onVisibility);
                const frame = () => {
                    if (RxBackdrop.key !== key || RxBackdrop.stillVideo()) return resolve(false);
                    const t = Math.min(total, (performance.now() - began) / 1000);
                    const sample = Math.floor(t * RxBackdrop.FPS);
                    if (sample !== lastFrame) {
                        lastFrame = sample;
                        RxBackdrop.drawLoopFrame(ctx, scene, draw, mode, start, t, total);
                    }
                    if (t < total) frameId = requestAnimationFrame(frame);
                    else resolve(true);
                };
                frameId = requestAnimationFrame(frame);
            });
            if (recorder.state !== "inactive") await new Promise(resolve => { recorder.onstop = resolve; recorder.stop(); });
            if (!ok || !chunks.length) return false;
            const bytes = Buffer.from(await new Blob(chunks, {type: "video/mp4"}).arrayBuffer());
            await RxBackdrop.saveVideo(RxBackdrop.videoFile(key, {w, h}), bytes);
            RxCollector.writeLog(`Backdrop: video saved [key=${key}] [${Math.round(bytes.length / 1048576)} MB]`);
            return true;
        } catch (error) {
            RxCollector.writeLog(`Backdrop: video recording failed [error=${error?.message || error}]`);
            return false;
        } finally {
            cancelAnimationFrame(frameId);
            if (onVisibility) document.removeEventListener("visibilitychange", onVisibility);
            stream.getTracks().forEach(track => track.stop());
            draw.release();
        }
    };

    // На диске — только три последних фона (ролик в полном качестве весит десятки мегабайт)
    static pruneVideos = async (keep) => {
        try {
            const dir = path.dirname(keep);
            // Недописанные ролики от закрытого посреди записи лаунчера
            for (const name of await fsPromises.readdir(dir)) if (name.endsWith(".tmp") && path.join(dir, name) !== RxBackdrop.saving) await fsPromises.unlink(path.join(dir, name)).catch(() => {});
            const files = await Promise.all((await fsPromises.readdir(dir)).filter(name => name.endsWith(".mp4")).map(async (name) => {
                const file = path.join(dir, name);
                return {file, time: (await fsPromises.stat(file)).mtimeMs};
            }));
            files.sort((a, b) => b.time - a.time);
            // Ролики прошлых версий сцены больше не проигрываются — удаляем сразу
            const current = `-v${RxBackdrop.VIDEO_VERSION}-`;
            const extra = files.filter(item => item.file !== keep);
            const stale = extra.filter(item => !path.basename(item.file).includes(current));
            for (const {file} of [...stale, ...extra.filter(item => !stale.includes(item)).slice(2)]) await fsPromises.unlink(file).catch(() => {});
        } catch (_) {}
    };

    // Пока готовится ролик, интерфейс показывает кадр. При смене сцены готовим последний выбранный фон.
    static ensureVideo = async (key) => {
        if (!RxBackdrop.PRESETS[key] || !RxBackdrop.video || !RxBackdrop.draw || RxBackdrop.stillVideo()) return;
        if (RxBackdrop.playVideo(key)) return;
        if (RxBackdrop.recording) {
            RxBackdrop.queuedVideo = key;
            return;
        }
        RxBackdrop.recording = key;
        try {
            if (await RxBackdrop.recordVideo(key) && RxBackdrop.key === key) RxBackdrop.playVideo(key);
        } catch (error) {
            RxCollector.writeLog(`Backdrop: video preparation failed [error=${error?.message || error}]`);
        } finally {
            const queued = RxBackdrop.queuedVideo;
            RxBackdrop.recording = null;
            RxBackdrop.queuedVideo = null;
            if (queued === RxBackdrop.key && queued !== key) RxBackdrop.ensureVideo(queued);
        }
    };

    // Нарисовать сцену в момент sceneTime и плавно сменить ею текущий кадр
    static paint = (instant = false) => {
        const key = RxBackdrop.key;
        if (!RxBackdrop.draw || !RxBackdrop.PRESETS[key] || RxBackdrop.painting) return;
        RxBackdrop.painting = true;
        RxBackdrop.lastPaint = performance.now();
        RxBackdrop.draw(RxBackdrop.mode, RxBackdrop.sceneTime);
        RxBackdrop.canvas.toBlob((blob) => {
            RxBackdrop.painting = false;
            if (key !== RxBackdrop.key) {
                if (!document.hidden && !RxBackdrop.video?.classList.contains("on")) RxBackdrop.paint(true);
                return;
            }
            if (!blob) return;
            const next = 1 - RxBackdrop.front;
            const url = URL.createObjectURL(blob);
            const layer = RxBackdrop.layers[next];
            const image = new Image();
            image.onerror = () => URL.revokeObjectURL(url);
            image.onload = () => {
                if (key !== RxBackdrop.key) return URL.revokeObjectURL(url);
                layer.style.backgroundImage = `url("${url}")`;
                layer.classList.toggle("instant", instant);
                RxBackdrop.layers[RxBackdrop.front].classList.remove("on");
                layer.classList.add("on");
                const old = RxBackdrop.urls[next];
                RxBackdrop.urls[next] = url;
                if (old) setTimeout(() => URL.revokeObjectURL(old), 100);
                RxBackdrop.front = next;
            };
            image.src = url;
        }, "image/jpeg", .95);
    };

    // Раз в PERIOD мс — следующий кадр сцены, если окно активно
    static tick = () => {
        const still = RxBackdrop.still();
        const video = RxBackdrop.video;
        // Обложка и ролик дёшевы — их движение останавливается только в свёрнутом окне, во время игры и т. п.
        const cheap = RxBackdrop.key === RxBackdrop.ART || Boolean(video?.classList.contains("on"));
        document.body.classList.toggle("rx5-bg-still", cheap ? RxBackdrop.stillVideo() : still);
        if (video && video.classList.contains("on")) {
            // Ролик дёшев: играет и без фокуса окна — останавливается, только когда окно свёрнуто, идёт игра или анимации выключены
            const stop = RxBackdrop.stillVideo();
            if (stop && !video.paused) video.pause();
            else if (!stop && video.paused) video.play().catch(() => {});
            return;
        }
        if (still || RxBackdrop.key.startsWith("image:") || RxBackdrop.key === RxBackdrop.ART) return;
        if (performance.now() - RxBackdrop.lastPaint < RxBackdrop.PERIOD - 50) return;
        RxBackdrop.sceneTime += RxBackdrop.PERIOD / 1000;
        RxBackdrop.paint();
    };

    static kick = () => {
        RxBackdrop.tick();
        if (!RxBackdrop.video?.dataset.key) RxBackdrop.ensureVideo(RxBackdrop.key);
    };

    static ensureDraw = () => {
        if (RxBackdrop.draw || !RxBackdrop.canvas || RxBackdrop.webglFailed || RxBackdrop.contextLost) return RxBackdrop.draw;
        try {
            RxBackdrop.draw = RxBackdrop.renderer(RxBackdrop.canvas, false);
            if (!RxBackdrop.draw) RxBackdrop.webglFailed = true;
        } catch (error) {
            RxBackdrop.webglFailed = true;
            RxCollector.writeLog(`Backdrop: WebGL unavailable [error=${error?.message || error}]`);
        }
        return RxBackdrop.draw;
    };

    static ensureThumbDraw = () => {
        if (RxBackdrop.thumbDraw || RxBackdrop.webglFailed) return RxBackdrop.thumbDraw;
        try {
            RxBackdrop.thumbCanvas = document.createElement("canvas");
            RxBackdrop.thumbCanvas.width = 320;
            RxBackdrop.thumbCanvas.height = 200;
            RxBackdrop.thumbDraw = RxBackdrop.renderer(RxBackdrop.thumbCanvas, true);
            if (!RxBackdrop.thumbDraw) RxBackdrop.webglFailed = true;
        } catch (error) {
            RxBackdrop.webglFailed = true;
            RxCollector.writeLog(`Backdrop: WebGL thumb unavailable [error=${error?.message || error}]`);
        }
        return RxBackdrop.thumbDraw;
    };

    static webglFailed = false;
    static contextLost = false;

    // Драйвер видеокарты перезапустился (обновление, сон, перегрузка): без этого фон оставался чёрным до перезапуска лаунчера
    static bindContextLoss = () => {
        RxBackdrop.canvas.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            RxBackdrop.contextLost = true;
            RxBackdrop.draw = null;
            RxCollector.writeLog("Backdrop: WebGL context lost");
        });
        RxBackdrop.canvas.addEventListener("webglcontextrestored", () => {
            RxBackdrop.contextLost = false;
            // Вспомогательные холсты потеряли контекст вместе с основным — создадутся заново при следующей миниатюре
            RxBackdrop.thumbDraw = RxBackdrop.bigDraw = null;
            RxCollector.writeLog("Backdrop: WebGL context restored");
            if (RxBackdrop.PRESETS[RxBackdrop.key]) RxBackdrop.show(RxBackdrop.key);
        });
    };

    static syncActivity = () => {
        clearInterval(RxBackdrop.tickTimer);
        RxBackdrop.tickTimer = 0;
        RxBackdrop.kick();
        // Статичный фон (обложка или картинка) не требует секундного таймера — 0% фоновой нагрузки
        const needsTimer = !document.hidden && RxBackdrop.PRESETS[RxBackdrop.key];
        if (needsTimer) RxBackdrop.tickTimer = setInterval(RxBackdrop.tick, 1000);
    };

    // Показать фон, не сохраняя (примерка)
    static show = (key) => {
        RxBackdrop.key = key;
        document.body.classList.toggle("rx5-bg-art", key === RxBackdrop.ART);
        if (key === RxBackdrop.ART) {
            RxBackdrop.stopVideo();
            document.body.classList.remove("rx5-bg-image");
            RxBackdrop.setArt(RxBackdrop.artFor());
            RxBackdrop.syncActivity();
            return true;
        }
        if (key.startsWith("image:")) {
            RxBackdrop.stopVideo();
            if (!RxThemes.changeWallpaper(key.slice(6))) return key === RxBackdrop.DEFAULT ? false : RxBackdrop.show(RxBackdrop.DEFAULT);
            document.body.classList.add("rx5-bg-image");
            RxBackdrop.syncActivity();
            return true;
        }
        document.body.classList.remove("rx5-bg-image");
        if (!RxBackdrop.ensureDraw()) return false;
        RxBackdrop.mode = RxBackdrop.PRESETS[key][0];
        if (RxBackdrop.video?.dataset.key !== key) RxBackdrop.stopVideo();
        RxBackdrop.paint(true);
        RxBackdrop.ensureVideo(key);
        RxBackdrop.syncActivity();
        return true;
    };

    static set = (key) => {
        const isImage = key === "image:custom" || (key.startsWith("image:") && RxBackdrop.IMAGES.includes(key.slice(6)));
        if (!isImage && !RxBackdrop.PRESETS[key] && key !== RxBackdrop.ART) return false;
        if (RxBackdrop.isPremium(key) && !RxBackdrop.hasPlus()) return false;
        RxBackdrop.endTrial(false);
        RxConfig.write(RxBackdrop.CONFIG_KEY, key);
        RxBackdrop.show(key);
        document.dispatchEvent(new CustomEvent("rx5BackdropChanged", {detail: {key}}));
        return true;
    };

    // Премиальный фон на 30 секунд, потом — обратно к сохранённому
    static tryOn = (key, seconds = 30) => {
        RxBackdrop.endTrial(false);
        RxBackdrop.trialKey = key;
        RxBackdrop.show(key);
        RxBackdrop.trialTimer = setTimeout(() => RxBackdrop.endTrial(true), seconds * 1000);
        document.dispatchEvent(new CustomEvent("rx5BackdropChanged", {detail: {key, trial: true}}));
    };

    static endTrial = (restore) => {
        clearTimeout(RxBackdrop.trialTimer);
        RxBackdrop.trialTimer = 0;
        if (!RxBackdrop.trialKey) return;
        RxBackdrop.trialKey = "";
        if (restore) {
            RxBackdrop.show(RxBackdrop.current());
            document.dispatchEvent(new CustomEvent("rx5BackdropChanged", {detail: {key: RxBackdrop.current()}}));
        }
    };

    static chooseImage = async () => {
        const file = await RxThemes.selectCustomWallpaper();
        if (!file) return false;
        RxBackdrop.thumbs.delete("image:custom");
        return RxBackdrop.set("image:custom");
    };

    // Быстро вернуть уже готовую миниатюру (не запуская WebGL синхронно на главном потоке)
    static peekThumb = (key) => {
        if (key === RxBackdrop.ART) return RxBackdrop.artFor();
        if (key === "image:custom") {
            if (RxBackdrop.thumbs.has("image:custom")) return RxBackdrop.thumbs.get("image:custom");
            const file = RxConfig.read("customWallpaperPath", "");
            const url = typeof file === "string" && file && fs.existsSync(file) ? pathToFileURL(file).href : "";
            RxBackdrop.thumbs.set("image:custom", url);
            return url;
        }
        if (key.startsWith("image:")) return `assets/backgrounds/${key.slice(6)}.${Number(key.slice(6)) >= 6 ? "jpg" : "webp"}`;
        return RxBackdrop.thumbs.get(key) || RxBackdrop.bigThumbs.get(key) || "";
    };

    // Пошаговая отрисовка превью шейдерных сцен (по 1 штуке за кадр — открытие настроек и ЦУ без фриза)
    static thumbQueueGen = 0;
    static renderThumbsAsync = (keys, onReady) => {
        const missing = (keys || []).filter(k => RxBackdrop.PRESETS[k] && !RxBackdrop.thumbs.has(k));
        if (!missing.length) return;
        const gen = ++RxBackdrop.thumbQueueGen;
        let idx = 0;
        const step = () => {
            if (gen !== RxBackdrop.thumbQueueGen || idx >= missing.length) return;
            const key = missing[idx++];
            const url = RxBackdrop.thumb(key);
            if (url && typeof onReady === "function") onReady(key, url);
            if (idx < missing.length) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };

    // Миниатюра для карточек выбора фона
    static thumb = (key, time = 30) => {
        if (key === RxBackdrop.ART) return RxBackdrop.artFor();
        if (key === "image:custom") return RxBackdrop.peekThumb(key);
        if (key.startsWith("image:")) return `assets/backgrounds/${key.slice(6)}.${Number(key.slice(6)) >= 6 ? "jpg" : "webp"}`;
        if (RxBackdrop.thumbs.has(key)) return RxBackdrop.thumbs.get(key);
        if (!RxBackdrop.ensureThumbDraw()) return "";
        RxBackdrop.thumbDraw(RxBackdrop.PRESETS[key][0], time);
        const url = RxBackdrop.thumbCanvas.toDataURL("image/jpeg", .84);
        RxBackdrop.thumbs.set(key, url);
        return url;
    };

    // Крупная картинка сцены для карусели выбора фона (маленькая 320×200 там пикселится)
    static bigThumbs = new Map();
    static bigDraw = null;
    static bigCanvas = null;
    static bigThumb = (key) => {
        if (key === RxBackdrop.ART || key.startsWith("image:")) return RxBackdrop.thumb(key);
        if (RxBackdrop.bigThumbs.has(key)) return RxBackdrop.bigThumbs.get(key);
        if (!RxBackdrop.bigDraw) {
            RxBackdrop.bigCanvas = document.createElement("canvas");
            RxBackdrop.bigCanvas.width = 960;
            RxBackdrop.bigCanvas.height = 540;
            RxBackdrop.bigDraw = RxBackdrop.renderer(RxBackdrop.bigCanvas, true);
            if (!RxBackdrop.bigDraw) return RxBackdrop.thumb(key);
        }
        RxBackdrop.bigDraw(RxBackdrop.PRESETS[key][0], 30);
        const url = RxBackdrop.bigCanvas.toDataURL("image/jpeg", .88);
        RxBackdrop.bigThumbs.set(key, url);
        return url;
    };

    static init = () => {
        RxBackdrop.canvas = document.getElementById("rx5Backdrop");
        if (!RxBackdrop.canvas) return;
        // Холст только рисует кадры, на экране — два слоя-картинки, между которыми идёт плавная смена
        const holder = document.createElement("div");
        holder.id = "rx5BgLayers";
        holder.innerHTML = "<i></i><i></i>";
        RxBackdrop.canvas.after(holder);
        RxBackdrop.layers = [...holder.children];
        RxBackdrop.video = document.createElement("video");
        RxBackdrop.video.id = "rx5BgVideo";
        Object.assign(RxBackdrop.video, {muted: true, loop: true, playsInline: true, preload: "auto"});
        RxBackdrop.video.setAttribute("aria-hidden", "true");
        holder.after(RxBackdrop.video);
        RxBackdrop.artEl = document.createElement("div");
        RxBackdrop.artEl.id = "rx5Art";
        RxBackdrop.artEl.innerHTML = "<i></i><i></i>";
        RxBackdrop.video.after(RxBackdrop.artEl);
        // WebGL-контексты НЕ создаются на старте при обычной обложке/картинке — экономим 150–400 мс запуска и GPU RAM
        RxBackdrop.canvas.width = Math.round(innerWidth * RxBackdrop.scale());
        RxBackdrop.canvas.height = Math.round(innerHeight * RxBackdrop.scale());
        RxBackdrop.bindContextLoss();
        for (const type of ["pointermove", "pointerdown", "wheel", "keydown"]) {
            addEventListener(type, () => { RxBackdrop.lastInput = performance.now(); }, {passive: true, capture: true});
        }
        addEventListener("resize", RxBackdrop.resize);
        document.addEventListener("visibilitychange", RxBackdrop.syncActivity);
        addEventListener("focus", RxBackdrop.tick);
        addEventListener("blur", RxBackdrop.tick);
        RxBackdrop.show(RxBackdrop.current());
        // Подписка «Игрок+» закончилась или аккаунт сменился — премиальный фон уступает обычному
        document.addEventListener("rxAccountChanged", () => {
            if (!RxBackdrop.trialKey && RxBackdrop.key !== RxBackdrop.current()) RxBackdrop.show(RxBackdrop.current());
        });
    };
}
