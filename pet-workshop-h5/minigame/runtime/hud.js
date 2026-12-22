"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CanvasHUD = void 0;
// A 2D offscreen UI is composited into the on-screen WebGL canvas.
// No DOM, CSS, WebView or second on-screen canvas is needed.
class CanvasHUD {
    constructor(wxApi, host, render) {
        this.wx = wxApi;
        this.host = host;
        this.render = render;
        this.surface = wxApi.createCanvas();
        this.ctx = this.surface.getContext('2d');
        this.buttons = [];
        this.blocks = [];
        this.dirty = true;
        this.last = 0;
        this.gpu = null;
        host.routeTouch((phase, x, y) => this.touch(phase, x, y));
    }
    invalidate() {
        this.dirty = true;
    }
    touch(phase, x, y) {
        const inside = (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
        const button = [...this.buttons].reverse().find(inside);
        if (phase === 'end' && button && !button.disabled) {
            button.run();
            this.invalidate();
        }
        return !!button || this.blocks.some(inside);
    }
    box(x, y, w, h, color = 'rgba(255,253,244,0.95)', radius = 12) {
        const c = this.ctx;
        radius = Math.min(radius, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + radius, y);
        c.lineTo(x + w - radius, y);
        c.quadraticCurveTo(x + w, y, x + w, y + radius);
        c.lineTo(x + w, y + h - radius);
        c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        c.lineTo(x + radius, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - radius);
        c.lineTo(x, y + radius);
        c.quadraticCurveTo(x, y, x + radius, y);
        c.fillStyle = color;
        c.fill();
    }
    text(text, x, y, size = 14, color = '#384c3e', width) {
        const c = this.ctx;
        c.fillStyle = color;
        c.font = `${size}px sans-serif`;
        c.textBaseline = 'middle';
        let value = String(text);
        if (width && c.measureText(value).width > width) {
            while (value && c.measureText(value + '…').width > width)
                value = value.slice(0, -1);
            value += '…';
        }
        c.fillText(value, x, y);
    }
    button(label, x, y, w, h, run, disabled = false, selected = false) {
        this.box(x, y, w, h, disabled ? '#e0e3d8' : selected ? '#607e60' : '#fffdf4', 10);
        this.text(label, x + 9, y + h / 2, 13, disabled ? '#8c9686' : selected ? '#fffdf4' : '#384c3e', w - 18);
        this.buttons.push({ x, y, w, h, run, disabled });
    }
    block(x, y, w, h) {
        this.blocks.push({ x, y, w, h });
    }
    initGL(gl) {
        function shader(type, source) {
            const result = gl.createShader(type);
            if (!result)
                throw Error('UI shader allocation failed');
            gl.shaderSource(result, source);
            gl.compileShader(result);
            if (!gl.getShaderParameter(result, gl.COMPILE_STATUS))
                throw Error('UI shader compilation failed');
            return result;
        }
        const vertex = shader(gl.VERTEX_SHADER, 'attribute vec2 aPosition; attribute vec2 aUV; varying vec2 vUV; void main(){vUV=aUV;gl_Position=vec4(aPosition,0.0,1.0);}');
        const fragment = shader(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 vUV; uniform sampler2D uUI; void main(){gl_FragColor=texture2D(uUI,vUV);}');
        const program = gl.createProgram();
        if (!program)
            throw Error('UI program allocation failed');
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            throw Error('UI shader link failed');
        const buffer = gl.createBuffer();
        if (!buffer)
            throw Error('UI buffer allocation failed');
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, 1, -1, 1, 1, -1, 1, 0, 0, 1, 1, 1, 0]), gl.STATIC_DRAW);
        const texture = gl.createTexture();
        if (!texture)
            throw Error('UI texture allocation failed');
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        this.gpu = {
            program,
            buffer,
            texture,
            position: gl.getAttribLocation(program, 'aPosition'),
            uv: gl.getAttribLocation(program, 'aUV'),
            sampler: gl.getUniformLocation(program, 'uUI'),
        };
    }
    draw(gl, now) {
        if (!this.gpu)
            this.initGL(gl);
        const w = this.host.stage.clientWidth;
        const h = this.host.stage.clientHeight;
        const dpr = Math.min(this.host.info.pixelRatio || 1, 1.75);
        const width = Math.round(w * dpr);
        const height = Math.round(h * dpr);
        const resized = this.surface.width !== width || this.surface.height !== height;
        if (resized) {
            this.surface.width = width;
            this.surface.height = height;
        }
        const gpu = this.gpu;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, gpu.texture);
        if (this.dirty || resized || now - this.last > 250) {
            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.clearRect(0, 0, width, height);
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            this.buttons = [];
            this.blocks = [];
            this.render(this, w, h);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.surface);
            this.dirty = false;
            this.last = now;
        }
        gl.useProgram(gpu.program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer);
        gl.enableVertexAttribArray(gpu.position);
        gl.enableVertexAttribArray(gpu.uv);
        gl.vertexAttribPointer(gpu.position, 2, gl.FLOAT, false, 16, 0);
        gl.vertexAttribPointer(gpu.uv, 2, gl.FLOAT, false, 16, 8);
        gl.uniform1i(gpu.sampler, 0);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);
    }
}
exports.CanvasHUD = CanvasHUD;
