import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import skeletonUrl from '../assets/skeleton-ecorche.glb?url';
import muscleUrl from '../assets/muscles-ecorche.glb?url';
import { skeletonRegion } from '../core/body/skeletonRegions';
import bodyModelUrl from '../assets/body-aligned.glb?url';
import type { BodyView } from '../core/body/regions';
import { FOOT_DETAILS, regionBaseName, regionName } from '../core/body/regions';
import { ANCHORS, CAMERA_3D, fitCamera, meshAnchors, type V3 } from '../core/body/anchors3d';
import { isBodyRegionVisible, pickBodyRegion } from '../core/body/pickRegion';
import { atlasStructureName, structureLabel } from '../core/body/atlasNames';
import type { BodyFill } from './Body3DFallback';

/**
 * 3D-Körper (K3: Aussehen „digitaler Zwilling“): mit einem Finger drehen, mit zwei Fingern zoomen,
 * antippen wählt die nächstgelegene Körperstelle. Markierungen (gewählt, eingetragen) als
 * leuchtende Punkte. Die Figur schaut nach vorne (+z); ihre rechte Seite liegt bei x < 0.
 */

type AtlasLayer = 'skeleton' | 'muscles';
type Layer = 'surface' | AtlasLayer | 'combined';
type AtlasStatus = 'loading' | 'ready' | 'error';

const atlas = { skeleton: skeletonUrl, muscles: muscleUrl };
const layers: Record<Layer, AtlasLayer[]> = {
  surface: [],
  skeleton: ['skeleton'],
  muscles: ['muscles'],
  combined: ['skeleton', 'muscles'],
};

/** Nächster Punkt der Oberfläche je Ankerpunkt – ohne für jeden Eckpunkt ein Objekt anzulegen. */
function markersOnMesh(model: THREE.Object3D): Record<string, V3> {
  model.updateMatrixWorld(true);
  const chunks: Float32Array[] = [];
  const v = new THREE.Vector3();
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const positions = object.geometry.getAttribute('position');
    const out = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
      out[i * 3] = v.x;
      out[i * 3 + 1] = v.y;
      out[i * 3 + 2] = v.z;
    }
    chunks.push(out);
  });
  return Object.fromEntries(Object.entries(meshAnchors).map(([id, [tx, ty, tz]]) => {
    let best: V3 = [tx, ty, tz];
    let distance = Infinity;
    for (const p of chunks) {
      for (let i = 0; i < p.length; i += 3) {
        const d = (p[i] - tx) ** 2 + (p[i + 1] - ty) ** 2 + (p[i + 2] - tz) ** 2;
        if (d < distance) {
          distance = d;
          best = [p[i], p[i + 1], p[i + 2]];
        }
      }
    }
    return [id, best];
  }));
}

/**
 * Modelle nur einmal laden und entpacken (Smooth: früher bei jedem Öffnen 300–400 ms).
 * Jede Ansicht bekommt eine Kopie (gleiche Geometrie, eigene Objekte); Fortschritt für die Anzeige „… 45 %“.
 */
interface CachedModel {
  promise: Promise<THREE.Group>;
  /** 0 … 1, unbekannt ohne Größenangabe des Servers */
  progress?: number;
  listeners: Set<(progress: number) => void>;
}
const modelCache = new Map<string, CachedModel>();
function loadModel(url: string): CachedModel {
  let entry = modelCache.get(url);
  if (entry) return entry;
  const created: CachedModel = { listeners: new Set(), promise: Promise.resolve(new THREE.Group()) };
  created.promise = new Promise<THREE.Group>((resolve, reject) => {
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
      url,
      ({ scene }) => resolve(scene),
      (e) => {
        if (!e.total) return;
        const progress = Math.min(1, e.loaded / e.total);
        created.progress = progress;
        created.listeners.forEach((listener) => listener(progress));
      },
      (err) => {
        // beim nächsten Öffnen neu versuchen
        modelCache.delete(url);
        reject(err);
      },
    );
  });
  entry = created;
  modelCache.set(url, entry);
  return entry;
}

let bodyModel: Promise<{ scene: THREE.Group; anchors: Record<string, V3> }> | undefined;
/** Oberfläche laden und die Ankerpunkte einmal suchen. Auch zum Vorladen (Verlauf › Am Körper). */
export function preloadBodyModel() {
  bodyModel ??= loadModel(bodyModelUrl).promise.then((scene) => {
    // BodyParts3D 4.0 export origins differ by 21.4 mm along the front axis.
    scene.position.z = 0.0214;
    return { scene, anchors: markersOnMesh(scene) };
  });
  bodyModel.catch(() => {
    bodyModel = undefined;
  });
  return bodyModel;
}

/**
 * K3 – „digitaler Zwilling“: dunkles Indigo mit hellem Lavendel-Rand (Fresnel); Farbe passend zum hellen Design (Wunsch 02.12.: nicht Türkis).
 * Beleuchtung im Blickraum, damit die Figur beim Drehen gleichmäßig plastisch bleibt.
 */
function twinMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color('#2b2e72') },
      uRim: { value: new THREE.Color('#b6baff') },
      uLight: { value: new THREE.Vector3(0.35, 0.75, 0.55).normalize() },
    },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vY = (modelMatrix * vec4(position, 1.0)).y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uBase; uniform vec3 uRim; uniform vec3 uLight;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.6);
        float lam = clamp(dot(n, uLight), 0.0, 1.0);
        vec3 c = uBase * (0.38 + 0.8 * lam) + uRim * fres * 1.15;
        // feine waagrechte Linien wie bei einem Scan
        c += uRim * 0.035 * smoothstep(0.92, 1.0, sin(vY * 380.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const VIEW_ANGLE: Record<BodyView, number> = { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };

/** Welche Ansicht (Vorne/Hinten/Rechts/Links) liegt einem frei gedrehten Winkel am nächsten? */
function nearestView(angle: number): BodyView {
  const gap = (a: number) => Math.abs((((angle - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
  return (Object.keys(VIEW_ANGLE) as BodyView[]).reduce((best, v) => (gap(VIEW_ANGLE[v]) < gap(VIEW_ANGLE[best]) ? v : best));
}

/** Weiche, menschliche Figur: Rumpf als ein fließender Körper (Drehkörper), verjüngte Glieder. */
function buildFigure(material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const mesh = (geo: THREE.BufferGeometry, pos: V3, scale: V3 = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(...pos);
    m.scale.set(...scale);
    g.add(m);
    return m;
  };
  /** Drehkörper aus Profil [Radius, Höhe] – glatter Übergang ohne Nähte */
  const lathe = (profile: [number, number][], pos: V3, scale: V3) => {
    const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
    const curve = new THREE.SplineCurve(pts);
    return mesh(new THREE.LatheGeometry(curve.getPoints(60), 48), pos, scale);
  };
  /** Glied zwischen zwei Punkten, von r1 auf r2 verjüngt, mit runden Enden */
  const limb = (from: V3, to: V3, r1: number, r2: number) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    const prof: [number, number][] = [[0.001, -r1 * 0.9], [r1 * 0.75, -r1 * 0.55], [r1, 0], [(r1 + r2) / 2 * 1.04, len * 0.45], [r2, len], [r2 * 0.75, len + r2 * 0.55], [0.001, len + r2 * 0.9]];
    const m = lathe(prof, [0, 0, 0], [1, 1, 1]);
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.scale.set(1, 1, 0.9);
  };
  const sphere = (r: number) => new THREE.SphereGeometry(r, 40, 28);
  // Kopf (leicht eiförmig, Kinn) und Ohren
  mesh(sphere(0.1), [0, 1.615, 0.005], [0.9, 1.17, 1.02]); // Kopf
  mesh(sphere(0.022), [-0.093, 1.6, -0.005], [0.5, 1.2, 0.9]);
  mesh(sphere(0.022), [0.093, 1.6, -0.005], [0.5, 1.2, 0.9]);
  // Hals
  lathe([[0.047, 1.4], [0.044, 1.46], [0.046, 1.52]], [0, 0, 0], [1, 1, 0.95]);
  // Rumpf: Becken → Taille → Brust → Schultern
  lathe(
    [[0.001, 0.76], [0.1, 0.77], [0.16, 0.82], [0.172, 0.88], [0.155, 0.96], [0.135, 1.04], [0.145, 1.13], [0.168, 1.24], [0.18, 1.32], [0.17, 1.37], [0.12, 1.41], [0.06, 1.43], [0.001, 1.435]],
    [0, 0, 0],
    [1, 1, 0.62],
  );
  // Schultern (weiche Kugeln an den Armansätzen)
  mesh(sphere(0.06), [-0.185, 1.355, 0], [1, 0.85, 0.9]);
  mesh(sphere(0.06), [0.185, 1.355, 0], [1, 0.85, 0.9]);
  // Gesäß angedeutet
  mesh(sphere(0.075), [-0.07, 0.85, -0.03], [1, 0.95, 0.8]);
  mesh(sphere(0.075), [0.07, 0.85, -0.03], [1, 0.95, 0.8]);
  for (const s of [-1, 1]) {
    limb([0.205 * s, 1.35, 0], [0.265 * s, 1.1, -0.015], 0.05, 0.038); // Oberarm
    limb([0.265 * s, 1.1, -0.015], [0.295 * s, 0.86, 0.015], 0.037, 0.027); // Unterarm
    mesh(sphere(0.04), [0.3 * s, 0.81, 0.02], [0.6, 1.35, 0.95]); // Hand
    mesh(sphere(0.037), [0.265 * s, 1.1, -0.015]); // Ellenbogen (fugenlos)
    limb([0.085 * s, 0.86, 0], [0.1 * s, 0.48, 0.012], 0.086, 0.052); // Oberschenkel
    mesh(sphere(0.052), [0.1 * s, 0.475, 0.012], [1, 1.1, 1]); // Knie (fugenlos)
    limb([0.1 * s, 0.475, 0.012], [0.1 * s, 0.1, -0.008], 0.052, 0.032); // Unterschenkel
    mesh(sphere(0.033), [0.1 * s, 0.09, -0.006]); // Knöchel
    mesh(sphere(0.045), [0.1 * s, 0.05, 0.04], [0.85, 0.75, 2.0]); // Fuß
  }
  return g;
}

export interface Body3DProps {
  /** Leuchtflecken je Region – mehrere je Region möglich (eine je Art) */
  fills?: Record<string, BodyFill | BodyFill[]>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  /** Ansicht zum Hindrehen (Knöpfe Vorne/Hinten/…) */
  view?: BodyView;
  /** K3: Knöpfe Vorne/Hinten/Rechts/Links im Bild – meldet die gewählte Ansicht */
  onView?: (view: BodyView) => void;
  /** Wechsel zur flachen Figur – letzter Knopf in der Zeile unter der Bühne */
  onFlat?: () => void;
  /** D-028: kleine Vorschau (Verlauf › Am Körper) – nur die Figur mit den Stellen, ohne Bedienung und ohne Gesten */
  preview?: boolean;
  /** Rand der Figur tönen, z. B. Eisblau bei „ganzer Körper kalt“ */
  rimTint?: string;
  /** Zeile direkt unter der Bühne (Legende der Arten) */
  legend?: ReactNode;
}

const VIEW_TABS: [BodyView, string][] = [
  ['front', 'Vorne'],
  ['back', 'Hinten'],
  ['right', 'Rechts'],
  ['left', 'Links'],
];

const LAYER_TABS: [Layer, string][] = [
  ['surface', 'Körper'],
  ['muscles', 'Muskeln'],
  ['skeleton', 'Knochen'],
  ['combined', 'Beides'],
];
const LAYER_NAME: Record<AtlasLayer, string> = { muscles: 'Muskeln', skeleton: 'Knochen' };

type Closeup = 'legs' | 'left-foot' | 'right-foot' | 'spine';

const HINT_KEY = 'byot:body3d-hint-seen';
const RIM = '#b6baff';

/** Ring der gewählten Stelle (Weltmaß bei ganzer Figur) */
const RING_OUTER = 0.034;

/** Für Tests und Fehlersuche: zuletzt gemessene Zeit bis zur fertigen Figur (ms) */
declare global {
  interface Window {
    __body3dReadyMs?: number;
  }
}

export default function Body3D({ fills = {}, selected, onPick, view = 'front', onView, onFlat, preview = false, rimTint, legend }: Body3DProps) {
  const labelRef = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState<Layer>('surface');
  const [status, setStatus] = useState<Partial<Record<AtlasLayer, AtlasStatus>>>({});
  const [progress, setProgress] = useState<Partial<Record<AtlasLayer, number>>>({});
  const [failedLayer, setFailedLayer] = useState<AtlasLayer>();
  /** Grund, falls die 3D-Oberfläche nicht lädt – sichtbar statt stiller Rückfall auf die alte Figur */
  const [surfaceError, setSurfaceError] = useState<string>();
  const pendingParts = layers[layer].filter((part) => status[part] !== 'ready' && status[part] !== 'error');
  const [closeup, setCloseup] = useState<Closeup | null>(null);
  // Gesten-Hinweis nur beim ersten Mal auf diesem Gerät – als Zeile unter der Bühne, bis der Finger die Figur berührt
  const [showHint] = useState(() => {
    if (preview) return false;
    try {
      return !localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!showHint) return;
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* privater Modus: Hinweis erscheint dann eben wieder */
    }
  }, [showHint]);
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    setMarkers: (f: Body3DProps['fills'], s: string[]) => void;
    turnTo: (a: number) => void;
    zoom: (direction: -1 | 1) => void;
    reset: () => void;
    closeup: (area: Closeup) => void;
    tilt: (direction: -1 | 1) => void;
    setLayer: (layer: Layer) => void;
    setRim: (color?: string) => void;
  } | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const viewRef = useRef({ view, onView });
  viewRef.current = { view, onView };
  /** Ansicht, die die Figur nach dem Drehen mit dem Finger selbst gemeldet hat – dafür nicht noch einmal hindrehen */
  const reportedView = useRef<BodyView | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const started = performance.now();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      el.dataset.failed = 'true';
      return;
    }

    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(CAMERA_3D.fov, 1, 0.1, 20);
    let FAR: number = CAMERA_3D.far;
    const NEAR = CAMERA_3D.near;
    let dist: number = FAR;
    const center = new THREE.Vector3(0, fitCamera(1).centerY, 0);
    const target = center.clone();
    const focus = center.clone();
    const pan = new THREE.Vector3();
    let renderedPixelRatio = 0;
    let pitch = 0;
    let fixedFocus = false;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8794b0, 1.2));
    const key = new THREE.DirectionalLight(0xfff8ef, 1.65);
    key.position.set(2.4, 3.2, 1.9);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.42);
    fill.position.set(-2.2, 0.8, 2.4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xe0edff, 1.05);
    rim.position.set(-2, 1.5, -2);
    scene.add(rim);

    const skin = twinMaterial();
    /** Figur: leer, bis das Modell da ist (keine grobe Ersatzfigur, die dann umspringt); bei Fehler die Ersatzfigur */
    let body: THREE.Object3D = new THREE.Group();
    /** eigene Geometrie (nur die Ersatzfigur) – die geladenen Modelle teilen ihre Geometrie mit dem Zwischenspeicher */
    let ownBody = false;
    let ready = false;
    let anchors = ANCHORS;
    let activeLayer: Layer = 'surface';
    const models: Partial<Record<AtlasLayer, THREE.Object3D>> = {};
    const loading = new Set<AtlasLayer>();
    const activeModels = () => layers[activeLayer].flatMap((part) => {
      const model = models[part];
      return model ? [model] : [];
    });
    /** angetippter Knochen/Muskel und die Stelle, für die er gewählt wurde */
    let highlighted: THREE.Mesh | undefined;
    let highlightedRegion: string | undefined;
    /** genauer Treffpunkt auf Knochen/Muskel: Ring und Namensschild sitzen dort statt am Ankerpunkt der Stelle */
    let picked: { region: string; point: V3; label: string } | undefined;
    const highlight = new THREE.MeshStandardMaterial({ color: 0x9aa0ff, emissive: 0x2b2e72, roughness: 0.5 });
    const clearHighlight = () => {
      if (highlighted) highlighted.material = highlighted.userData.atlasMaterial;
      highlighted = undefined;
      highlightedRegion = undefined;
    };
    const root = new THREE.Group();
    root.add(body);
    scene.add(root);
    // Boden: dezenter Schatten und Ring – darf nicht wie eine Markierung an den Füßen wirken (Rückmeldung 02.12.)
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.005;
    scene.add(shadow);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.292, 0.3, 64), new THREE.MeshBasicMaterial({ color: 0x8a8fd6, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.004;
    scene.add(ring);

    // runde, weich auslaufende Textur für die Leuchtflecken
    const glowTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const markers = new THREE.Group();
    root.add(markers);
    let raf = 0;
    const invalidate = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    let currentFills: Body3DProps['fills'];
    let currentSelection: string[] = [];
    let zoomSelected = false;
    const clearMarkers = () => {
      for (const marker of markers.children) {
        if (marker instanceof THREE.Mesh) marker.geometry.dispose();
        if (marker instanceof THREE.Mesh || marker instanceof THREE.Sprite) marker.material.dispose();
      }
      markers.clear();
    };
    /** Stelle der Auswahl: genauer Treffpunkt (Knochen/Muskel) oder Ankerpunkt */
    const selectionPoint = (id: string): V3 | undefined => (picked?.region === id ? picked.point : anchors[id]);
    const setMarkers = (f: Body3DProps['fills'] = {}, sel: string[] = []) => {
      currentFills = f;
      // für Tests und Fehlersuche: welche Stellen gerade leuchten (eingetragen) bzw. gewählt sind
      el.dataset.marked = Object.keys(f ?? {}).sort().join(',');
      el.dataset.selected = sel.join(',');
      if (sel.at(-1) !== currentSelection.at(-1)) zoomSelected = true;
      currentSelection = sel;
      if (picked && !sel.includes(picked.region)) picked = undefined;
      // Stelle geschlossen oder abgewählt: auch der markierte Knochen/Muskel wird wieder normal
      if (highlightedRegion && !sel.includes(highlightedRegion)) clearHighlight();
      clearMarkers();
      const depthTest = anchors !== ANCHORS;
      const add = (object: THREE.Object3D, id: string, kind: string, size: number, opacity: number, at: V3) => {
        object.position.set(...at);
        object.userData = { region: id, kind, size, opacity };
        markers.add(object);
      };
      const dot = (id: string, color: string, r: number, at: V3) => {
        add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest })), id, 'dot', r, 0.95, at);
        markers.children.at(-1)!.renderOrder = 2;
      };
      /** weicher Leuchtfleck in der Farbe der Art – Größe und Deckkraft zeigen die Stärke (D-029) */
      const glow = (id: string, color: string, strength: number, at: V3) => {
        const size = 0.12 + strength * 0.11;
        // dunkler Rand dahinter: auf roten Muskeln bleiben Magenta und Orange lesbar (nur in den Muskel-Ebenen sichtbar)
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#05060f', transparent: true, opacity: 0.6, depthTest, depthWrite: false }));
        halo.renderOrder = 0;
        add(halo, id, 'halo', size * 1.3, 0.6, at);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: Math.min(1, 0.5 + strength * 0.5), depthTest, depthWrite: false }));
        sp.renderOrder = 1;
        add(sp, id, 'glow', size, Math.min(1, 0.5 + strength * 0.5), at);
      };
      for (const [id, value] of Object.entries(f ?? {})) {
        const base = anchors[id];
        if (!base) continue;
        const list = Array.isArray(value) ? value : [value];
        list.forEach((v, i) => {
          // mehrere Arten an einer Stelle: Flecken leicht versetzt nebeneinander
          const a = (i / list.length) * Math.PI * 2 + Math.PI / 2;
          const off = list.length > 1 ? 0.024 : 0;
          const at: V3 = [base[0] + Math.cos(a) * off, base[1] + Math.sin(a) * off, base[2]];
          glow(id, v.color, v.opacity, at);
          dot(id, v.color, 0.012, at);
        });
      }
      for (const id of sel) {
        const at = selectionPoint(id);
        if (!at) continue;
        // Auswahl: weißer Ring mit dunklem Rand – kein heller Fleck, der die Stelle überdeckt
        const outline = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.12, 48), new THREE.MeshBasicMaterial({ color: '#0b0d24', transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }));
        outline.renderOrder = 3;
        add(outline, id, 'ring', RING_OUTER, 0.55, at);
        const white = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1, depthTest: false, depthWrite: false }));
        white.renderOrder = 4;
        add(white, id, 'ring', RING_OUTER, 1, at);
      }
      invalidate();
    };
    const setRim = (color?: string) => {
      el.dataset.rim = color ?? '';
      skin.uniforms.uRim.value.set(color ?? RIM);
      invalidate();
    };

    let disposed = false;
    const markReady = (model: 'aligned' | 'fallback') => {
      ready = true;
      el.dataset.model = model;
      if (model === 'aligned') window.__body3dReadyMs = Math.round(performance.now() - started);
    };
    preloadBodyModel().then(({ scene: cached, anchors: found }) => {
      if (disposed) return;
      const model = cached.clone(true);
      anchors = found;
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) object.material = skin;
      });
      root.remove(body);
      body = model;
      root.add(body);
      body.visible = activeModels().length === 0;
      setMarkers(currentFills, currentSelection);
      markReady('aligned');
    }, (err) => {
      if (disposed) return;
      // Ersatzfigur nur, wenn das Modell nicht lädt – mit sichtbarem Hinweis
      root.remove(body);
      body = buildFigure(skin);
      ownBody = true;
      root.add(body);
      body.visible = activeModels().length === 0;
      setMarkers(currentFills, currentSelection);
      markReady('fallback');
      const msg = err instanceof Error ? err.message : String(err ?? '');
      setSurfaceError(msg.slice(0, 160) || 'unbekannter Fehler');
    });

    const refreshLayer = () => {
      const visibleModels = activeModels();
      body.visible = visibleModels.length === 0;
      // Markierungen bleiben in jeder Ebene sichtbar – sie sitzen auf der (dann unsichtbaren) Oberfläche.
      for (const model of Object.values(models)) model.visible = visibleModels.includes(model);
      el.dataset.layer = visibleModels.length === layers[activeLayer].length ? activeLayer : 'surface';
      invalidate();
    };

    const loadAtlas = (next: AtlasLayer) => {
      if (models[next] || loading.has(next)) return;
      loading.add(next);
      setStatus((previous) => ({ ...previous, [next]: 'loading' }));
      const entry = loadModel(atlas[next]);
      const onProgress = (p: number) => setProgress((previous) => ({ ...previous, [next]: p }));
      entry.listeners.add(onProgress);
      if (entry.progress !== undefined) onProgress(entry.progress);
      entry.promise.then((cached) => {
        entry.listeners.delete(onProgress);
        if (disposed) return;
        const model = cached.clone(true);
        model.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.userData.atlasMaterial = object.material;
          object.userData.atlasLayer = next;
        });
        models[next] = model;
        root.add(model);
        loading.delete(next);
        setStatus((previous) => ({ ...previous, [next]: 'ready' }));
        refreshLayer();
      }, () => {
        entry.listeners.delete(onProgress);
        if (disposed) return;
        loading.delete(next);
        setStatus((previous) => ({ ...previous, [next]: 'error' }));
        if (layers[activeLayer].includes(next)) {
          activeLayer = 'surface';
          setFailedLayer(next);
          setLayer('surface');
        }
        refreshLayer();
      });
    };

    const setModelLayer = (next: Layer) => {
      activeLayer = next;
      setFailedLayer(undefined);
      layers[next].forEach(loadAtlas);
      refreshLayer();
    };

    let angle = 0;
    let goal = 0;
    const turnTo = (a: number) => {
      // kürzester Weg
      let d = a - (angle % (2 * Math.PI));
      d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      goal = angle + d;
      invalidate();
    };

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // ganze Figur zwischen den Knöpfen oben (Ansicht) und unten (Ebene)
      const box = el.getBoundingClientRect();
      const stage = el.parentElement;
      const views = stage?.querySelector('.body3d-views')?.getBoundingClientRect();
      const layerBar = stage?.querySelector('.body3d-layers')?.getBoundingClientRect();
      const fit = fitCamera(h, views ? views.bottom - box.top + 4 : 0, layerBar ? box.bottom - layerBar.top + 4 : 0);
      const whole = dist === FAR && !fixedFocus;
      FAR = fit.far;
      center.y = fit.centerY;
      if (whole) {
        dist = FAR;
        focus.copy(center);
      } else dist = Math.min(dist, FAR);
      el.dataset.camera = `${FAR.toFixed(4)} ${center.y.toFixed(4)}`;
      invalidate();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // --- Gesten: ziehen = drehen, zwei Finger/Mausrad = zoomen, tippen = wählen
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt: { x: number; y: number; t: number } | null = null;
    let pinch: { separation: number; anchor: THREE.Vector3 } | null = null;
    let pinchPending = false;
    let multiTouch = false;
    /** mit dem Finger gedreht, seit er aufgesetzt wurde */
    let rotated = false;
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    const raycaster = new THREE.Raycaster();
    const updateCamera = () => {
      root.rotation.y = angle;
      const zoom = (FAR - dist) / (FAR - NEAR);
      target.copy(center).lerp(root.localToWorld(focus.clone()), fixedFocus ? 1 : zoom);
      target.add(pan);
      camera.position.set(target.x, target.y + Math.sin(pitch) * dist + CAMERA_3D.lift, target.z + Math.cos(pitch) * dist);
      camera.lookAt(target);
      root.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
    };
    const screenPoint = (x: number, y: number) => {
      const rect = canvas.getBoundingClientRect();
      return new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    };
    const hitBody = (x: number, y: number) => {
      raycaster.setFromCamera(screenPoint(x, y), camera);
      const visibleModels = activeModels();
      return raycaster.intersectObjects(visibleModels.length ? visibleModels : [body], true)[0];
    };
    const zoomAnchor = (x: number, y: number) => {
      updateCamera();
      const hit = hitBody(x, y);
      if (hit) return root.worldToLocal(hit.point);
      // A pinch can start in empty space, such as between the legs.
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()), target,
      );
      const point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      return point && root.worldToLocal(point);
    };
    const zoomAround = (distance: number, anchor: THREE.Vector3, x: number, y: number) => {
      dist = THREE.MathUtils.clamp(distance, NEAR, FAR);
      updateCamera();
      const worldAnchor = root.localToWorld(anchor.clone());
      const projected = worldAnchor.clone().applyMatrix4(camera.matrixWorldInverse);
      const screen = screenPoint(x, y);
      const halfHeight = -projected.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      if (halfHeight <= 0) return;
      const shift = new THREE.Vector3(
        projected.x - screen.x * halfHeight * camera.aspect,
        projected.y - screen.y * halfHeight,
        0,
      );
      // Keep the new zoom point as the rotation pivot without moving it on screen.
      focus.copy(anchor);
      zoomSelected = false;
      fixedFocus = true;
      pan.copy(target).sub(worldAnchor).add(shift.applyQuaternion(camera.quaternion));
    };
    const resetCamera = () => {
      dist = FAR;
      focus.copy(center);
      pan.set(0, 0, 0);
      pitch = 0;
      fixedFocus = false;
    };
    const zoomTo = (distance: number) => {
      dist = THREE.MathUtils.clamp(distance, NEAR, FAR);
      if (dist === FAR) resetCamera();
    };
    api.current = {
      setMarkers,
      setRim,
      turnTo,
      setLayer: setModelLayer,
      zoom(direction) {
        const selectedAnchor = selectionPoint(currentSelection.at(-1) ?? '');
        if (zoomSelected && selectedAnchor && direction > 0) {
          focus.set(...selectedAnchor);
          pan.set(0, 0, 0);
          fixedFocus = true;
        }
        zoomTo(dist * (direction > 0 ? 0.72 : 1 / 0.72));
        invalidate();
      },
      closeup(area) {
        zoomSelected = false;
        const foot = area === 'left-foot' || area === 'right-foot';
        const spine = area === 'spine';
        const footX = 0.11;
        if (foot) focus.set(area === 'left-foot' ? footX : -footX, 0.075, 0.07);
        else focus.set(0, spine ? 1.22 : 0.47, spine ? -0.05 : 0.02);
        pan.set(0, 0, 0);
        pitch = foot ? 0.52 : 0;
        fixedFocus = true;
        zoomTo(foot ? 0.68 : spine ? 1.48 : 2.05);
        invalidate();
      },
      tilt(direction) {
        pitch = THREE.MathUtils.clamp(pitch + direction * 0.32, -1.32, 1.32);
        invalidate();
      },
      reset() {
        zoomTo(FAR);
        invalidate();
      },
    };
    const onDown = (e: PointerEvent) => {
      setTouched(true);
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) downAt = { x: e.clientX, y: e.clientY, t: Date.now() };
      if (pointers.size >= 2) {
        multiTouch = true;
        downAt = null;
        beginPinch();
      }
    };
    const beginPinch = () => {
      pinchPending = false;
      if (pointers.size !== 2) {
        pinch = null;
        return;
      }
      goal = angle;
      const [p, q] = [...pointers.values()];
      const anchor = zoomAnchor((p.x + q.x) / 2, (p.y + q.y) / 2);
      pinch = anchor && { anchor, separation: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)) };
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1 && !multiTouch) {
        const start = downAt;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
        downAt = null;
        rotated = true;
        goal += (e.clientX - (start?.x ?? prev.x)) * 0.012;
        angle = goal;
        pitch = THREE.MathUtils.clamp(pitch + (e.clientY - (start?.y ?? prev.y)) * 0.009, -1.32, 1.32);
      } else if (pointers.size === 2 && pinch) {
        pinchPending = true;
      }
      invalidate();
    };
    const applyPinch = () => {
      if (!pinchPending || !pinch || pointers.size !== 2) return;
      pinchPending = false;
      // Both touch pointers can move in the same frame.
      const [p, q] = [...pointers.values()];
      const separation = Math.max(1, Math.hypot(p.x - q.x, p.y - q.y));
      zoomAround(dist * pinch.separation / separation, pinch.anchor, (p.x + q.x) / 2, (p.y + q.y) / 2);
      pinch.separation = separation;
    };
    const endPointer = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      applyPinch();
      pointers.delete(e.pointerId);
      if (pointers.size === 0) multiTouch = false;
      beginPinch();
      if (pointers.size === 0 && rotated) {
        rotated = false;
        // Knopf Vorne/Hinten/Rechts/Links folgt der Drehung – ohne die Figur einrasten zu lassen
        const next = nearestView(goal);
        const { view: shown, onView: report } = viewRef.current;
        if (report && next !== shown) {
          reportedView.current = next;
          report(next);
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      endPointer(e);
      const d = downAt;
      downAt = null;
      if (!ready || Math.abs(goal - angle) > 0.01) return;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || Date.now() - d.t > 600 || !pickRef.current) return;
      updateCamera();
      let hit = hitBody(e.clientX, e.clientY);
      if (!hit && e.pointerType === 'touch') {
        // Wenige Bildpunkte Spielraum an schmalen Konturen, etwa bei Fingern oder Zehen.
        for (const [dx, dy] of [[0, -4], [-4, 0], [4, 0], [0, 4], [0, -8], [-8, 0], [8, 0], [0, 8]]) {
          hit = hitBody(e.clientX + dx, e.clientY + dy);
          if (hit) break;
        }
      }
      if (!hit) return;
      const local = root.worldToLocal(hit.point.clone());
      const eye: V3 = [-Math.sin(angle), Math.sin(pitch), Math.cos(angle)];
      const part = hit.object.userData.atlasLayer;
      const name = hit.object.userData.name ?? hit.object.name;
      const boneRegion = part === 'skeleton' ? skeletonRegion(name, local.x < 0, eye[2] < 0) : undefined;
      const region = boneRegion ?? pickBodyRegion(part ? meshAnchors : anchors, local.toArray(), eye, anchors !== ANCHORS && dist <= 0.95);
      if (!region) return;
      clearHighlight();
      picked = undefined;
      if (part && hit.object instanceof THREE.Mesh) {
        highlighted = hit.object;
        highlightedRegion = region;
        highlighted.material = highlight;
        // Ring und Namensschild am angetippten Knochen/Muskel, mit seinem Namen (gespeichert wird die Region, D-003)
        picked = { region, point: local.toArray() as V3, label: structureLabel(atlasStructureName(name), regionName(region)) };
        el.dataset.structure = picked.label;
        invalidate();
      } else delete el.dataset.structure;
      if (currentSelection.at(-1) === region) setMarkers(currentFills, currentSelection);
      pickRef.current(region);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const pixels = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1);
      const distance = THREE.MathUtils.clamp(dist * Math.exp(THREE.MathUtils.clamp(pixels, -240, 240) * 0.00085), NEAR, FAR);
      if (distance === dist) return;
      const anchor = zoomAnchor(e.clientX, e.clientY);
      if (anchor) zoomAround(distance, anchor, e.clientX, e.clientY);
      invalidate();
    };
    const onCancel = (e: PointerEvent) => {
      downAt = null;
      endPointer(e);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const camInverse = new THREE.Quaternion();
    const tmp = new THREE.Vector3();
    const up = new THREE.Vector3();
    function loop() {
      raf = 0;
      applyPinch();
      const turning = !reduceMotion.matches && Math.abs(goal - angle) > 0.001;
      angle = turning ? angle + (goal - angle) * 0.18 : goal;
      updateCamera();
      const maxPixels = 1_800_000;
      const ratio = Math.min(window.devicePixelRatio, dist < 1.6 ? 2.5 : 2, Math.sqrt(maxPixels / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
      if (ratio !== renderedPixelRatio) {
        renderer.setPixelRatio(ratio);
        renderedPixelRatio = ratio;
      }
      const eye: V3 = [-Math.sin(angle), Math.sin(pitch), Math.cos(angle)];
      // Flecken und Ring schrumpfen beim Hineinzoomen mit – in der Fuß-Nahaufnahme bleibt der Zeh sichtbar
      const k = THREE.MathUtils.clamp(dist / FAR, 0.18, 1);
      const close = dist < 1.2;
      const muscles = layers[activeLayer].includes('muscles') && !!models.muscles;
      camInverse.copy(root.quaternion).invert().multiply(camera.quaternion);
      for (const marker of markers.children) {
        const { region, kind, size, opacity } = marker.userData as { region: string; kind: string; size: number; opacity: number };
        // angetippter Knochen/Muskel: der Ring bleibt sichtbar, auch wenn die Stelle sonst zur Rückseite gehört (Wirbel von vorne)
        const shown = kind === 'ring' && picked?.region === region ? true : isBodyRegionVisible(region, eye);
        marker.visible = ready && shown && (kind !== 'halo' || muscles);
        const s = size * k;
        marker.scale.set(s, s, kind === 'glow' || kind === 'halo' ? 1 : s);
        if (kind === 'ring') marker.quaternion.copy(camInverse);
        if (kind === 'glow' && marker instanceof THREE.Sprite) marker.material.opacity = close ? Math.min(opacity, 0.55) : opacity;
      }
      renderer.render(scene, camera);
      // Namensschild über dem Ring der gewählten Stelle – wandert beim Drehen mit und liegt nie auf der Stelle
      const lab = labelRef.current;
      const last = currentSelection.at(-1);
      const at = last ? selectionPoint(last) : undefined;
      if (lab) {
        if (ready && last && at && (picked?.region === last || isBodyRegionVisible(last, eye))) {
          const world = root.localToWorld(tmp.set(...at));
          const v = world.clone().project(camera);
          up.set(0, RING_OUTER * k * 1.15, 0).applyQuaternion(camera.quaternion).add(world).project(camera);
          const radius = Math.abs(up.y - v.y) / 2 * canvas.clientHeight;
          lab.style.transform = `translate(${((v.x + 1) / 2) * canvas.clientWidth}px, ${((1 - v.y) / 2) * canvas.clientHeight - radius - 6}px)`;
          lab.textContent = picked?.region === last ? picked.label : regionName(last);
          lab.hidden = false;
        } else lab.hidden = true;
      }
      if (turning) invalidate();
    }
    invalidate();

    return () => {
      disposed = true;
      clearMarkers();
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('wheel', onWheel);
      api.current = null;
      clearHighlight();
      // Geometrie und Materialien der geladenen Modelle gehören dem Zwischenspeicher (nächstes Öffnen ohne Laden)
      if (ownBody) body.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      highlight.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      shadow.geometry.dispose();
      ring.geometry.dispose();
      skin.dispose();
      shadow.material.dispose();
      ring.material.dispose();
      glowTex.dispose();
      el.removeChild(canvas);
    };
  }, []);

  const sel = Array.isArray(selected) ? selected : selected ? [selected] : [];
  useEffect(() => {
    api.current?.setMarkers(fills, sel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(fills), sel.join('|')]);
  useEffect(() => {
    api.current?.setRim(rimTint);
  }, [rimTint]);
  useEffect(() => {
    const own = reportedView.current === view;
    reportedView.current = null;
    if (!own) api.current?.turnTo(VIEW_ANGLE[view]);
  }, [view]);

  const selectLayer = (value: Layer) => {
    setLayer(value);
    api.current?.setLayer(value);
  };

  const footSide = closeup === 'left-foot' ? 'l' : closeup === 'right-foot' ? 'r' : undefined;
  const chooseCloseup = (area: Closeup) => {
    setCloseup(area);
    api.current?.closeup(area);
  };
  const known = pendingParts.every((part) => progress[part] !== undefined);
  const percent = pendingParts.length && known ? Math.round((pendingParts.reduce((sum, part) => sum + (progress[part] ?? 0), 0) / pendingParts.length) * 100) : undefined;
  const pendingText = pendingParts.length ? `${pendingParts.map((part) => LAYER_NAME[part]).join(' und ')} laden …${percent !== undefined ? ` ${percent} %` : ''}` : '';
  const wait = <p className="body3d-wait" role="status"><i aria-hidden className="body3d-spinner" /> 3D-Figur wird geladen …</p>;

  if (preview)
    return (
      <div className="body3d-panel is-preview">
        <div className="body3d-stage">
          <div className="body3d" ref={host} role="img" aria-label="3D-Körper mit den eingetragenen Stellen" />
          {wait}
        </div>
        {surfaceError && <p role="alert" className="body3d-error">Das 3D-Modell konnte nicht geladen werden. Grund: {surfaceError}.</p>}
      </div>
    );
  return (
    <div className="body3d-panel">
      <div className={`body3d-stage ${pendingParts.length ? 'is-pending' : ''}`}>
        <div className="body3d" ref={host} role="img" aria-label={`3D-Körper${sel.length ? ` – gewählt: ${sel.map(regionName).join(', ')}` : ''}`} />
        {wait}
        <div className="body3d-label" ref={labelRef} hidden aria-hidden />
        {onView && (
          <div className="body3d-views" role="tablist" aria-label="Ansicht">
            {VIEW_TABS.map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => {
                  reportedView.current = null;
                  api.current?.turnTo(VIEW_ANGLE[v]);
                  onView(v);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {/* Ebenen im Bild unten links – spart eine eigene Zeile über der Figur */}
        <div className="body3d-controls body3d-layers" role="group" aria-label="Anatomie-Ebene">
          {LAYER_TABS.map(([value, label]) => (
            <button key={value} type="button" className="body3d-control" aria-pressed={layer === value} onClick={() => selectLayer(value)}>{label}</button>
          ))}
        </div>
        <div className="body3d-controls body3d-zoom" role="group" aria-label="Zoom der 3D-Figur">
          {footSide && (
            <>
              <button type="button" className="body3d-control" aria-label="Mehr von oben" onClick={() => api.current?.tilt(1)}>↑</button>
              <button type="button" className="body3d-control" aria-label="Mehr von unten" onClick={() => api.current?.tilt(-1)}>↓</button>
            </>
          )}
          <button type="button" className="body3d-control" aria-label="Vergrößern" onClick={() => api.current?.zoom(1)}>＋</button>
          <button type="button" className="body3d-control" aria-label="Ganze Figur" onClick={() => { setCloseup(null); api.current?.reset(); }}>⤢</button>
          <button type="button" className="body3d-control" aria-label="Verkleinern" onClick={() => api.current?.zoom(-1)}>−</button>
        </div>
        {/* Laden der Ebene im Bild statt als Zeile darunter: nichts verschiebt sich */}
        {(pendingParts.length > 0 || failedLayer) && (
          <p className="body3d-layer-status" role="status">
            {failedLayer ? `${failedLayer === 'skeleton' ? 'Das Knochenmodell' : 'Das Muskelmodell'} konnte nicht geladen werden.` : pendingText}
          </p>
        )}
      </div>
      {showHint && <p className={`body3d-gesture body3d-hint ${touched ? 'is-done' : ''}`} aria-hidden={touched}>Drehen mit einem Finger · Zoomen mit zwei</p>}
      {legend}
      {surfaceError && (
        <p role="alert" className="body3d-error">
          Das 3D-Modell konnte auf diesem Gerät nicht geladen werden – du siehst die einfache Ersatzfigur. Grund: {surfaceError}.{' '}
          <button type="button" className="btn small" onClick={() => window.location.reload()}>Neu laden</button>
        </p>
      )}
      <div className="body3d-controls body3d-areas" role="group" aria-label="Ausschnitt der 3D-Figur">
        <button type="button" className="body3d-control" aria-pressed={closeup === 'legs'} onClick={() => chooseCloseup('legs')}>Beine</button>
        <button type="button" className="body3d-control" aria-pressed={closeup === 'left-foot'} onClick={() => chooseCloseup('left-foot')}>Linker Fuß</button>
        <button type="button" className="body3d-control" aria-pressed={closeup === 'right-foot'} onClick={() => chooseCloseup('right-foot')}>Rechter Fuß</button>
        {layers[layer].includes('skeleton') && status.skeleton === 'ready' && (
          <button type="button" className="body3d-control" aria-pressed={closeup === 'spine'} onClick={() => chooseCloseup('spine')}>Wirbelsäule</button>
        )}
        {onFlat && <button type="button" className="body3d-control body3d-flat" onClick={onFlat}>Flache Figur</button>}
      </div>
      {footSide && onPick && (
        <details className="body3d-details">
          <summary>Genaue Stelle auswählen</summary>
          <h3 className="body3d-subhead">{footSide === 'l' ? 'Linker Fuß' : 'Rechter Fuß'}</h3>
          <div className="body3d-controls body3d-foot" role="group" aria-label={footSide === 'l' ? 'Linker Fuß' : 'Rechter Fuß'}>
            {['fuss', 'ferse', 'fusssohle', ...FOOT_DETAILS.map(([id]) => id)].map((base) => {
              const id = `${base}-${footSide}`;
              return <button type="button" className="body3d-control" key={id} aria-pressed={sel.includes(id)} onClick={() => onPick(id)}>{regionBaseName(id)}</button>;
            })}
          </div>
        </details>
      )}
    </div>
  );
}
