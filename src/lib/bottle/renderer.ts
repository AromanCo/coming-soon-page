import { PAGE, toLinear, type Liquid } from "./colour";

/**
 * The bottle was path traced once, into five maps:
 *   s  light that never meets the liquid
 *   a  light that passes through it
 *   t  how far that light travels inside
 *   m  how high up it travels
 *   d  over what span of heights
 * Here three layers of colour are poured into those maps, live.
 */
const MAPS = ["s", "a", "t", "m", "d"] as const;
type Maps = Record<(typeof MAPS)[number], HTMLImageElement>;

export const BOTTLE_RATIO = 8.5 / 7;
const MAX_WIDTH = 1750;

const VERTEX = `attribute vec2 a;varying vec2 u;
void main(){u=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}`;

const FRAGMENT = `precision highp float;
varying vec2 u;
uniform sampler2D S,A,T,M,D;
uniform vec3 k0,k1,k2,F;
uniform float E;
uniform vec2 B;
vec3 decode(vec3 c){return pow(c,vec3(2.2))*1.8046;}
void main(){
  float t=texture2D(T,u).g,h=texture2D(M,u).g,r=texture2D(D,u).g;
  float w=sqrt(.0121+.75*r*r);
  float a=smoothstep(B.x-w,B.x+w,h),b=smoothstep(B.y-w,B.y+w,h);
  vec3 l=4.*t*t*vec3(b,a-a*b,1.-a);
  vec3 x=F*(decode(texture2D(S,u).rgb)+1.1*E*decode(texture2D(A,u).rgb)*exp(-(k0*l.r+k1*l.g+k2*l.b)));
  // Bright light rolls off softly and keeps its colour.
  float m=max(x.r,max(x.g,x.b)),f=max(F.r,max(F.g,F.b));
  if(m>f)x*=(f+(1.-f)*(1.-exp(-(m-f)/(1.-f))))/m;
  // The floor fades into the page before the picture ends.
  vec2 e=min(u,1.-u);
  x=mix(F,x,smoothstep(0.,.09,e.x)*smoothstep(0.,.04,e.y));
  x=F+(x-F)*smoothstep(.008,.042,length(x-F));
  x=mix(12.92*x,1.055*pow(max(x,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,x));
  // Only what differs from the page is painted, so bottles can stand side by side.
  vec3 P=vec3(.941176,.933333,.937255),v=max((P-x)/P,(x-P)/(1.-P));
  float o=clamp(max(v.r,max(v.g,v.b)),0.,1.);
  gl_FragColor=vec4(max(x-(1.-o)*P,0.),o);
}`;

/** `glow` above 1 lets more light through the liquid for a moment. */
type Paint = (target: HTMLCanvasElement, liquid: Liquid, glow: number) => void;

function loadMaps(folder: string): Promise<Maps> {
  return Promise.all(
    MAPS.map(async (name) => {
      const image = new Image();
      image.src = `${folder}/${name}.webp`;
      await image.decode();
      return [name, image] as const;
    }),
  ).then((entries) => Object.fromEntries(entries) as Maps);
}

function webglPainter(canvas: HTMLCanvasElement, maps: Maps): Paint | null {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  MAPS.forEach((name, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, maps[name]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(uniform(name.toUpperCase()), unit);
  });
  gl.uniform3fv(uniform("F"), toLinear(PAGE));
  const layers = ["k0", "k1", "k2"].map(uniform);
  const borders = uniform("B");
  const glowing = uniform("E");

  return (target, liquid, glow) => {
    const { width, height } = target;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.uniform1f(glowing, glow);
    gl.uniform2f(borders, liquid[9], liquid[10]);
    layers.forEach((layer, index) => gl.uniform3fv(layer, liquid.slice(index * 3, index * 3 + 3)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const context = target.getContext("2d");
    context?.clearRect(0, 0, width, height);
    context?.drawImage(canvas, 0, 0);
  };
}

/** The same sum on the processor, smaller, for a browser without WebGL. */
function plainPainter(maps: Maps): Paint {
  const width = 583;
  const height = 708;
  const pixels = Object.fromEntries(
    MAPS.map((name) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(maps[name], 0, 0, width, height);
      return [name, context.getImageData(0, 0, width, height).data];
    }),
  ) as Record<(typeof MAPS)[number], Uint8ClampedArray>;
  const floor = toLinear(PAGE);
  const page = [0.941176, 0.933333, 0.937255];
  const decode = Float32Array.from({ length: 256 }, (_, value) => (value / 255) ** 2.2 * 1.8046);
  const smooth = (from: number, to: number, value: number) => {
    const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return x * x * (3 - 2 * x);
  };
  const buffer = document.createElement("canvas");
  buffer.width = width;
  buffer.height = height;

  return (target, liquid, glow) => {
    const output = new ImageData(width, height);
    for (let i = 0; i < output.data.length; i += 4) {
      const path = (pixels.t[i] / 255) ** 2 * 4;
      const high = pixels.m[i] / 255;
      const span = Math.sqrt(0.0121 + 0.75 * (pixels.d[i] / 255) ** 2);
      const aboveBase = smooth(liquid[9] - span, liquid[9] + span, high);
      const aboveHeart = smooth(liquid[10] - span, liquid[10] + span, high);
      const inTop = path * aboveHeart;
      const inHeart = path * (aboveBase - aboveBase * aboveHeart);
      const inBase = path * (1 - aboveBase);

      const light = [0, 1, 2].map(
        (c) =>
          floor[c] *
          (decode[pixels.s[i + c]] +
            1.1 * glow * decode[pixels.a[i + c]] *
              Math.exp(-(liquid[c] * inTop + liquid[3 + c] * inHeart + liquid[6 + c] * inBase))),
      );
      const brightest = Math.max(...light);
      const limit = floor[0];
      const roll =
        brightest > limit
          ? (limit + (1 - limit) * (1 - Math.exp(-(brightest - limit) / (1 - limit)))) / brightest
          : 1;
      const colour = light.map((value) => {
        const rolled = value * roll;
        return rolled <= 0.0031308 ? 12.92 * rolled : 1.055 * rolled ** (1 / 2.4) - 0.055;
      });
      const alpha = Math.min(
        1,
        Math.max(...colour.map((value, c) => Math.max((page[c] - value) / page[c], (value - page[c]) / (1 - page[c])))),
      );
      if (alpha <= 0.008) continue;
      for (let c = 0; c < 3; c++) output.data[i + c] = 255 * (page[c] + (colour[c] - page[c]) / alpha);
      output.data[i + 3] = 255 * alpha;
    }
    buffer.getContext("2d")?.putImageData(output, 0, 0);
    const context = target.getContext("2d");
    context?.clearRect(0, 0, target.width, target.height);
    context?.drawImage(buffer, 0, 0, target.width, target.height);
  };
}

type Listener = () => void;

class BottleRenderer {
  /** False means every frame is costly, so nothing should animate. */
  fast = true;
  ready = false;
  private paint: Paint | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private listeners = new Set<Listener>();
  private started: Promise<void> | null = null;

  /** Calls back whenever the bottles on screen should be drawn again. */
  subscribe(listener: Listener) {
    this.listeners.add(listener);
    void this.start();
    if (this.ready) listener();
    return () => void this.listeners.delete(listener);
  }

  /** A light set of maps first, so a slow connection still gets a bottle early. */
  start() {
    this.started ??= (async () => {
      this.use(await loadMaps("/bottle/small"));
      const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (!connection?.saveData) this.use(await loadMaps("/bottle"));
    })().catch(() => {
      this.started = null; // The page works without the picture; the next screen tries again.
    });
    return this.started;
  }

  draw(target: HTMLCanvasElement, liquid: Liquid, glow = 1) {
    this.paint?.(target, liquid, glow);
  }

  private use(maps: Maps) {
    const canvas = document.createElement("canvas");
    const webgl = webglPainter(canvas, maps);
    this.canvas = canvas;
    this.fast = webgl !== null;
    this.paint = webgl ?? plainPainter(maps);

    // Phones take the context away from a page in the background.
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      if (this.canvas === canvas) this.paint = null;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      if (this.canvas === canvas) this.use(maps);
    });

    this.ready = true;
    this.listeners.forEach((listener) => listener());
  }
}

export const bottle = new BottleRenderer();

/** Sharp enough for the screen, never larger than the maps. */
export function fitCanvas(canvas: HTMLCanvasElement) {
  const width = Math.min(
    MAX_WIDTH,
    Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2.5)),
  );
  const height = Math.round(width * BOTTLE_RATIO);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}
