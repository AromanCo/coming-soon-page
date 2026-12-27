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
type Map = ImageBitmap | HTMLImageElement;
type Maps = Record<(typeof MAPS)[number], Map>;

/** A browser says so when it only imitates a graphics card. */
const IMITATED_CARD = /swiftshader|llvmpipe|softpipe|software|basic render/i;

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

export type Surface = HTMLCanvasElement | OffscreenCanvas;
export type Shot = { width: number; height: number; liquid: Liquid; glow: number };

export type Painter = {
  /** The surface belongs to the painter: copy or transfer it before the next shot. */
  paint(shot: Shot): Surface;
  /** False means every frame is costly, so nothing should move by itself. */
  fast: boolean;
  /** True when a bottle can still keep up with a finger. */
  live: boolean;
};

/** Painters work in a worker, and on the page where a worker cannot paint. */
function newSurface(width: number, height: number): Surface {
  if (typeof document === "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const flat = (surface: Surface) => surface.getContext("2d", { willReadFrequently: true }) as Context2D;

async function loadMap(url: string): Promise<Map> {
  try {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
    return await createImageBitmap(await answer.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  } catch (error) {
    if (typeof document === "undefined") throw error;
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }
}

const loadMaps = async (folder: string) =>
  Object.fromEntries(
    await Promise.all(MAPS.map(async (name) => [name, await loadMap(`${folder}/${name}.webp`)] as const)),
  ) as Maps;

/** Lets the browser answer a touch between two pieces of work. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

async function webglPainter(maps: Maps, restored: () => void): Promise<Painter | null> {
  const canvas = newSurface(1, 1);
  const gl = canvas.getContext("webgl", {
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const card = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  // Phones take the context away from a page in the background.
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", restored);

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
  await breathe();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  for (const [unit, name] of MAPS.entries()) {
    await breathe();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, maps[name]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(uniform(name.toUpperCase()), unit);
  }
  gl.uniform3fv(uniform("F"), toLinear(PAGE));
  const layers = ["k0", "k1", "k2"].map(uniform);
  const borders = uniform("B");
  const glowing = uniform("E");

  return {
    fast: !IMITATED_CARD.test(card),
    live: true,
    paint({ width, height, liquid, glow }) {
      if (gl.isContextLost()) throw new Error("The graphics card is away");
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform1f(glowing, glow);
      gl.uniform2f(borders, liquid[9], liquid[10]);
      layers.forEach((layer, index) => gl.uniform3fv(layer, liquid.slice(index * 3, index * 3 + 3)));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return canvas;
    },
  };
}

/** The same sum on the processor, smaller, for a browser without WebGL. */
function plainPainter(maps: Maps): Painter {
  const width = 583;
  const height = 708;
  const pixels = Object.fromEntries(
    MAPS.map((name) => {
      const context = flat(newSurface(width, height));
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
  const buffer = newSurface(width, height);

  const paint = ({ liquid, glow }: Shot) => {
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
    flat(buffer).putImageData(output, 0, 0);
    return buffer;
  };
  return { paint, fast: false, live: false };
}

/** `restored` is called when the card comes back empty and the maps must be sent again. */
export async function openPainter(folder: string, restored: () => void): Promise<Painter> {
  const maps = await loadMaps(folder);
  const painter = (await webglPainter(maps, restored)) ?? plainPainter(maps);
  for (const map of Object.values(maps)) if ("close" in map) map.close();
  return painter;
}
