// 3D-модель игрока на WebGL без сторонних библиотек. Развёртка — как в самой игре (64×64, руки 4 или 3 пикселя).
// Рисует только пока открыта: stop() останавливает кадры, слабому ПК и отключённым анимациям хватает неподвижной модели
class RxSkinView {
    // [группа, x, y, z, ширина, высота, глубина, u, v, раздувание слоя]; лицом к зрителю (+z), правая рука — слева
    static boxes = (slim) => {
        const arm = slim ? 3 : 4;
        return [
            ["head", -4, 24, -4, 8, 8, 8, 0, 0, 0], ["body", -4, 12, -2, 8, 12, 4, 16, 16, 0],
            ["armR", -4 - arm, 12, -2, arm, 12, 4, 40, 16, 0], ["armL", 4, 12, -2, arm, 12, 4, 32, 48, 0],
            ["legR", -4, 0, -2, 4, 12, 4, 0, 16, 0], ["legL", 0, 0, -2, 4, 12, 4, 16, 48, 0],
            ["head", -4, 24, -4, 8, 8, 8, 32, 0, .5], ["body", -4, 12, -2, 8, 12, 4, 16, 32, .25],
            ["armR", -4 - arm, 12, -2, arm, 12, 4, 40, 32, .25], ["armL", 4, 12, -2, arm, 12, 4, 48, 48, .25],
            ["legR", -4, 0, -2, 4, 12, 4, 0, 32, .25], ["legL", 0, 0, -2, 4, 12, 4, 0, 48, .25]
        ];
    };

    // Вокруг чего поворачивается каждая часть
    static PIVOTS = {head: [0, 24, 0], body: [0, 24, 0], armR: [-5, 22, 0], armL: [5, 22, 0], legR: [-2, 12, 0], legL: [2, 12, 0]};

    static VERTEX = `attribute vec3 p; attribute vec2 t; attribute vec3 n; uniform mat4 m; uniform mat4 v; varying vec2 uv; varying float light;
        void main() { vec3 r = normalize((m * vec4(n, 0.0)).xyz); light = 0.66 + 0.34 * max(dot(r, normalize(vec3(-0.35, 0.75, 0.9))), 0.0);
        uv = t / 64.0; gl_Position = v * m * vec4(p, 1.0); }`;
    static FRAGMENT = `precision mediump float; uniform sampler2D s; uniform float layer; varying vec2 uv; varying float light;
        void main() { vec4 c = texture2D(s, uv); if (layer > 0.5 && c.a < 0.1) discard; gl_FragColor = vec4(c.rgb * light, layer > 0.5 ? c.a : 1.0); }`;

    constructor(canvas) {
        this.canvas = canvas;
        this.yaw = -.45;
        this.pitch = .08;
        this.zoom = 1;
        this.walking = true;
        this.spin = true;
        this.time = 0;
        this.frame = 0;
        this.gl = canvas.getContext("webgl", {alpha: true, antialias: true, premultipliedAlpha: false});
        if (this.gl) this.setup();
        this.bind();
    }

    get ready() { return Boolean(this.gl && this.program); }

    setup() {
        const gl = this.gl;
        const shader = (type, source) => {
            const item = gl.createShader(type);
            gl.shaderSource(item, source);
            gl.compileShader(item);
            return item;
        };
        const program = gl.createProgram();
        gl.attachShader(program, shader(gl.VERTEX_SHADER, RxSkinView.VERTEX));
        gl.attachShader(program, shader(gl.FRAGMENT_SHADER, RxSkinView.FRAGMENT));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
        gl.useProgram(program);
        this.program = program;
        this.uniforms = Object.fromEntries(["m", "v", "layer"].map(name => [name, gl.getUniformLocation(program, name)]));
        this.buffer = gl.createBuffer();
        this.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
            gl.texParameteri(gl.TEXTURE_2D, name, value);
        }
        gl.enable(gl.DEPTH_TEST);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        // Драйвер сбросил видеопамять (сон, смена видеокарты) — собираем всё заново
        this.canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); this.program = null; });
        this.canvas.addEventListener("webglcontextrestored", () => { this.setup(); if (this.skin) this.setSkin(this.skin, this.slim); });
    }

    // Шесть граней ящика: положение, развёртка и нормаль каждой вершины
    static mesh(slim) {
        const data = [];
        const parts = RxSkinView.boxes(slim).map(([group, x, y, z, w, h, d, u, v, grow]) => {
            const start = data.length / 8;
            const [x0, y0, z0, x1, y1, z1] = [x - grow, y - grow, z - grow, x + w + grow, y + h + grow, z + d + grow];
            // a b c d — верх-лево, верх-право, низ-право, низ-лево, если смотреть на грань снаружи
            const face = (corners, normal, tu, tv, tw, th) => {
                const uv = [[tu, tv], [tu + tw, tv], [tu + tw, tv + th], [tu, tv + th]];
                for (const i of [0, 1, 2, 0, 2, 3]) data.push(...corners[i], ...uv[i], ...normal);
            };
            face([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], [0, 0, 1], u + d, v + d, w, h);
            face([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], [0, 0, -1], u + d + w + d, v + d, w, h);
            face([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], [-1, 0, 0], u, v + d, d, h);
            face([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], [1, 0, 0], u + d + w, v + d, d, h);
            face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], u + d, v, w, d);
            face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], u + d + w, v, w, d);
            return {group, layer: grow > 0, start, count: data.length / 8 - start};
        });
        return {data: new Float32Array(data), parts};
    }

    // skin — canvas или картинка 64×64
    setSkin(skin, slim) {
        this.skin = skin;
        this.slim = Boolean(slim);
        if (!this.ready) return this.draw();
        const gl = this.gl;
        const {data, parts} = RxSkinView.mesh(this.slim);
        this.parts = parts;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        [["p", 3, 0], ["t", 2, 12], ["n", 3, 20]].forEach(([name, size, offset]) => {
            const place = gl.getAttribLocation(this.program, name);
            gl.enableVertexAttribArray(place);
            gl.vertexAttribPointer(place, size, gl.FLOAT, false, 32, offset);
        });
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skin);
        this.draw();
    }

    // ---------- матрицы 4×4 по столбцам ----------
    static multiply = (a, b) => {
        const out = new Float32Array(16);
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
        return out;
    };
    static move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    static turnX = (angle) => { const c = Math.cos(angle), s = Math.sin(angle); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
    static turnY = (angle) => { const c = Math.cos(angle), s = Math.sin(angle); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
    static turnZ = (angle) => { const c = Math.cos(angle), s = Math.sin(angle); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
    static perspective = (aspect) => {
        const near = 1, far = 200, f = 1 / Math.tan(.3);
        return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    };

    pose(group) {
        const swing = this.walking ? Math.sin(this.time * 5) * .55 : 0;
        const breath = Math.sin(this.time * 1.7) * .035;
        const angles = {
            head: [Math.sin(this.time * .8) * .04, 0], body: [0, 0],
            armR: [swing, -.05 - breath], armL: [-swing, .05 + breath], legR: [-swing, 0], legL: [swing, 0]
        }[group];
        const [x, y, z] = RxSkinView.PIVOTS[group];
        const M = RxSkinView.multiply;
        return M(M(M(RxSkinView.move(x, y, z), RxSkinView.turnX(angles[0])), RxSkinView.turnZ(angles[1])), RxSkinView.move(-x, -y, -z));
    }

    draw() {
        const canvas = this.canvas;
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio)), height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        if (!this.skin) return;
        if (!this.ready) return this.gl ? undefined : RxSkinView.flat(canvas, this.skin, this.slim);
        const gl = this.gl, M = RxSkinView.multiply;
        gl.viewport(0, 0, width, height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        // Модель помещается целиком и в узком окне
        const aspect = width / height;
        const distance = 62 / this.zoom * Math.max(1, .62 / aspect);
        const world = M(M(RxSkinView.turnX(this.pitch), RxSkinView.turnY(this.yaw)), RxSkinView.move(0, -16, 0));
        gl.uniformMatrix4fv(this.uniforms.v, false, M(RxSkinView.perspective(aspect), RxSkinView.move(0, 0, -distance)));
        const poses = {};
        for (const layer of [false, true]) {
            gl.uniform1f(this.uniforms.layer, layer ? 1 : 0);
            layer ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND);
            for (const part of this.parts) {
                if (part.layer !== layer) continue;
                poses[part.group] ||= M(world, this.pose(part.group));
                gl.uniformMatrix4fv(this.uniforms.m, false, poses[part.group]);
                gl.drawArrays(gl.TRIANGLES, part.start, part.count);
            }
        }
    }

    // ---------- движение ----------
    start() {
        this.stop();
        if (!this.ready || document.documentElement.classList.contains("noAnimations")) return this.draw();
        let last = performance.now();
        const tick = (now) => {
            const delta = Math.min(.1, (now - last) / 1000);
            last = now;
            this.time += delta;
            if (this.spin && !this.dragging) this.yaw += delta * .45;
            if (!document.hidden) this.draw();
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);
    }

    stop() {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
    }

    bind() {
        const canvas = this.canvas;
        canvas.addEventListener("pointerdown", (event) => {
            this.dragging = {x: event.clientX, y: event.clientY, yaw: this.yaw, pitch: this.pitch};
            this.spin = false;
            canvas.setPointerCapture(event.pointerId);
        });
        canvas.addEventListener("pointermove", (event) => {
            if (!this.dragging) return;
            this.yaw = this.dragging.yaw + (event.clientX - this.dragging.x) * .012;
            this.pitch = Math.max(-.9, Math.min(.9, this.dragging.pitch + (event.clientY - this.dragging.y) * .008));
            if (!this.frame) this.draw();
        });
        for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, () => { this.dragging = null; });
        canvas.addEventListener("wheel", (event) => {
            event.preventDefault();
            this.zoom = Math.max(.7, Math.min(2.2, this.zoom * (event.deltaY < 0 ? 1.08 : .92)));
            if (!this.frame) this.draw();
        }, {passive: false});
    }

    // Плоский вид спереди: миниатюры и запасной вариант, если видеокарта не умеет WebGL
    static flat(canvas, skin, slim) {
        const context = canvas.getContext("2d");
        if (!context) return;
        const arm = slim ? 3 : 4;
        const unit = Math.max(1, Math.floor(Math.min(canvas.width / 17, canvas.height / 33)));
        const left = Math.round((canvas.width - unit * 16) / 2), top = Math.round((canvas.height - unit * 32) / 2);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingEnabled = false;
        for (const [u, v, x, y, w, h] of [
            [8, 8, 4, 0, 8, 8], [20, 20, 4, 8, 8, 12], [44, 20, 4 - arm, 8, arm, 12], [36, 52, 12, 8, arm, 12], [4, 20, 4, 20, 4, 12], [20, 52, 8, 20, 4, 12],
            [40, 8, 4, 0, 8, 8], [20, 36, 4, 8, 8, 12], [44, 36, 4 - arm, 8, arm, 12], [52, 52, 12, 8, arm, 12], [4, 36, 4, 20, 4, 12], [4, 52, 8, 20, 4, 12]
        ]) context.drawImage(skin, u, v, w, h, left + x * unit, top + y * unit, w * unit, h * unit);
    }
}
