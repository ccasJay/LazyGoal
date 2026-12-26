import { useLayoutEffect, useRef } from "react";

function peak(x: number, center: number, width: number) {
    return Math.exp(-(((x - center) / width) ** 2));
}

const ridges = [
    (x: number) => .32 - .93 * peak(x, -.02, .19) - .4 * peak(x, .23, .13) - .91 * peak(x, .96, .21) + .04 * Math.sin(32 * x),
    (x: number) => .47 - .96 * peak(x, .12, .16) - .82 * peak(x, .84, .21) + .023 * Math.sin(39 * x),
    (x: number) => .52 - 1.04 * peak(x, -.07, .21) - .96 * peak(x, 1.04, .2) + .05 * Math.sin(21 * x),
    (x: number) => .73 - .85 * peak(x, .005, .23) - .96 * peak(x, .92, .17),
];

function draw(canvas: HTMLCanvasElement) {
    const { clientWidth: width, clientHeight: height } = canvas;
    const context = canvas.getContext("2d");
    if (!context || !width || !height) return;
    const scale = Math.min(window.devicePixelRatio, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    context.scale(scale, scale);
    const palette = getComputedStyle(canvas);
    const color = (name: string) => palette.getPropertyValue("--" + name).trim();
    const amplitude = height / 2;
    const surface = color("panel");

    ridges.forEach((profile, layer) => {
        const tint = color("ridge-" + (layer + 1));
        const trace = (t: number) => {
            context.beginPath();
            for (let i = -2; i <= width + 2; i += 2) {
                const x = i / width;
                const offset = profile(x + t * (layer % 2 ? .1 : -.1)) * (1 - t);
                const y = offset + t * .98 + Math.sin(x * 15 + layer + t * 4) * t * .09;
                context.lineTo(i, amplitude * (1 + y));
            }
        };
        trace(0);
        context.lineTo(width, height);
        context.lineTo(0, height);
        const wash = context.createLinearGradient(0, height * .24, 0, height * .925);
        wash.addColorStop(0, tint + "38");
        wash.addColorStop(1, surface);
        context.fillStyle = wash;
        context.fill();
        const line = context.createLinearGradient(0, 0, width, 0);
        line.addColorStop(0, tint);
        line.addColorStop(.52, color("ridge-middle") + "8c");
        line.addColorStop(1, color("ridge-end"));
        context.lineWidth = .65;
        context.strokeStyle = line;
        for (let k = 0; k < 84; k++) {
            const t = (k / 84) ** 1.32;
            trace(t);
            context.globalAlpha = (1 - t) * [.31, .39, .61, .5][layer];
            context.stroke();
        }
        context.globalAlpha = 1;
    });
}

export function Horizon() {
    const ref = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => {
        const canvas = ref.current!;
        const resize = new ResizeObserver(() => draw(canvas));
        resize.observe(canvas);
        return () => resize.disconnect();
    }, []);
    return <canvas ref={ref} className="horizon" aria-hidden="true" />;
}

export function ProgressWave() {
    return <svg aria-hidden="true" className="progress-wave" viewBox="0 0 650 100" preserveAspectRatio="none" fill="none">
        {Array.from({ length: 26 }, (_, i) => {
            const t = i / 26;
            return <path key={i} d={`M-4 ${35 + t * 38} C100 ${98 - t * 62} 165 ${-13 + 109 * t} 302 ${47 + 23 * t} S494 ${4 + 115 * t} 660 ${32 + 21 * t}`} />;
        })}
    </svg>;
}
