/** Nền ánh sáng sống sau sản phẩm ở đầu trang: dải lụa sáng và tia sao, đổi màu theo máy và tăng tốc khi vuốt. */
const VERTEX = 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }';
const FRAGMENT = `
precision highp float;
uniform vec2 size, focus, spread, touch;
uniform float time, travel, rush, narrow;
uniform vec3 glow, shade;
const vec3 INK = vec3(0.0275, 0.0431, 0.0941);
void main() {
    vec2 px = gl_FragCoord.xy / size;
    vec2 c = (gl_FragCoord.xy - focus * size) / min(size.x, size.y);
    float d = length((px - focus) / spread);
    vec3 color = mix(glow, shade, smoothstep(0.0, 0.5, d));
    color = mix(color, INK, smoothstep(0.46, 1.0, d));
    // Phía sau chữ luôn tối và lặng để dễ đọc.
    float quiet = narrow > 0.5 ? smoothstep(0.7, 0.5, px.y) : smoothstep(0.3, 0.62, px.x);
    vec2 w = c * 1.5 + touch * 0.5;
    for (float i = 1.0; i < 4.0; i++) {
        w += vec2(sin(w.y * 1.6 * i + time * 0.5 + i), cos(w.x * 1.4 * i - time * 0.4)) / (i * 1.6);
    }
    float silk = 0.0;
    for (float i = 0.0; i < 3.0; i++) {
        silk += 0.016 / (abs(sin(w.x * 1.3 + w.y * 0.9 + i * 1.05 + time * 0.22)) + 0.03);
    }
    color += (glow * 1.3 + 0.2) * silk * (0.12 + 0.88 * quiet) * (1.0 - smoothstep(0.3, 1.35, d));
    float r = length(c);
    float angle = atan(c.y, c.x) * 11.1408;
    float h = fract(sin(floor(angle) * 91.7) * 4375.5);
    float z = fract(h * 5.0 + travel * (0.4 + h));
    float tail = 0.015 + z * (0.07 + rush * 0.7);
    float line = smoothstep(tail, 0.0, abs(r - z * z * 1.9));
    float width = abs(fract(angle) - 0.5) * 0.0898 * r;
    color += vec3(0.78, 0.89, 1.0) * line * smoothstep(0.007, 0.001, width) * z * (0.6 + rush) * (0.25 + 0.75 * quiet);
    color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 255.0;
    gl_FragColor = vec4(color, 1.0);
}`;

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

export function startFlow(hero, track, spots) {
    const canvas = document.createElement('canvas');
    canvas.className = 'spot-flow';
    canvas.setAttribute('aria-hidden', 'true');
    // Máy không có GPU thì giữ nền gradient tĩnh, không cố vẽ bằng CPU.
    const gl = canvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, stencil: false,
        failIfMajorPerformanceCaveat: true, powerPreference: 'low-power',
    });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, 'at');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'at'), 2, gl.FLOAT, false, 0, 0);
    const at = Object.fromEntries(
        ['size', 'focus', 'spread', 'touch', 'time', 'travel', 'rush', 'narrow', 'glow', 'shade'].map((name) => [
            name, gl.getUniformLocation(program, name),
        ]),
    );
    const palette = spots.map((spot) => {
        const style = getComputedStyle(spot);
        return ['--glow', '--shade'].map((name) => rgb(style.getPropertyValue(name).trim()));
    });

    hero.prepend(canvas);
    hero.classList.add('has-flow');
    let quality = 0.75;
    let frame = 0;
    let last = 0;
    let slow = 0;
    let time = 0;
    let travel = 0;
    let rush = 0;
    let position = 0;
    let seen = 0;
    let visible = false;
    const touch = [0, 0];
    const aim = [0, 0];

    const resize = () => {
        canvas.width = Math.max(1, Math.round(hero.clientWidth * quality));
        canvas.height = Math.max(1, Math.round(hero.clientHeight * quality));
        gl.viewport(0, 0, canvas.width, canvas.height);
        const narrow = window.innerWidth <= 760;
        gl.uniform2f(at.size, canvas.width, canvas.height);
        gl.uniform1f(at.narrow, narrow ? 1 : 0);
        gl.uniform2f(at.focus, narrow ? 0.62 : 0.76, narrow ? 0.29 : 0.42);
        gl.uniform2f(at.spread, narrow ? 1.05 : 0.62, narrow ? 0.6 : 0.95);
    };
    const mix = (kind, index, share) => palette[index][kind].map((value, i) => value + (palette[Math.min(index + 1, palette.length - 1)][kind][i] - value) * share);

    function draw(now) {
        frame = 0;
        if (!visible || document.hidden) return;
        const gap = last ? now - last : 16;
        last = now;
        // Máy yếu: hạ độ nét trước, vẫn chậm thì trả lại nền tĩnh.
        slow = gap > 26 && gap < 400 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 45) {
            slow = 0;
            if (quality < 0.45) {
                hero.classList.remove('has-flow');
                canvas.remove();
                gl.getExtension('WEBGL_lose_context')?.loseContext();
                visible = false;
                observer.disconnect();
                return;
            }
            quality *= 0.7;
            resize();
        }
        const step = Math.min(gap, 50) / 1000;
        rush = Math.min(1, rush * Math.pow(0.05, step) + Math.abs(position - seen) * 0.9);
        seen = position;
        time += step * (1 + rush * 2);
        travel += step * (0.16 + rush * 1.6);
        for (const axis of [0, 1]) touch[axis] += (aim[axis] - touch[axis]) * Math.min(1, step * 5);
        const index = Math.min(palette.length - 1, Math.floor(position));
        gl.uniform3fv(at.glow, mix(0, index, position - index));
        gl.uniform3fv(at.shade, mix(1, index, position - index));
        gl.uniform2fv(at.touch, touch);
        gl.uniform1f(at.time, time);
        gl.uniform1f(at.travel, travel);
        gl.uniform1f(at.rush, rush);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        frame = requestAnimationFrame(draw);
    }
    const run = () => {
        if (frame || !visible || document.hidden) return;
        last = 0;
        frame = requestAnimationFrame(draw);
    };

    track.addEventListener('scroll', () => {
        position = Math.max(0, Math.min(palette.length - 1, track.scrollLeft / track.clientWidth));
    }, { passive: true });
    hero.addEventListener('pointermove', (event) => {
        aim[0] = event.offsetX / hero.clientWidth - 0.5;
        aim[1] = 0.5 - event.offsetY / hero.clientHeight;
    }, { passive: true });
    canvas.addEventListener('webglcontextlost', () => {
        visible = false;
        observer.disconnect();
        hero.classList.remove('has-flow');
        canvas.remove();
    });
    document.addEventListener('visibilitychange', run);
    const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        run();
    });
    new ResizeObserver(() => canvas.isConnected && resize()).observe(hero);
    position = seen = track.scrollLeft / track.clientWidth;
    resize();
    observer.observe(hero);
}
