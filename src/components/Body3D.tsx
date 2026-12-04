import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import skeletonUrl from '../assets/skeleton-ecorche.glb?url';
import muscleUrl from '../assets/muscles-ecorche.glb?url';
import { skeletonRegion } from '../core/body/skeletonRegions';
import bodyModelUrl from '../assets/body-aligned.glb?url';
import type { BodyView } from '../core/body/regions';
import { FOOT_DETAILS, regionName } from '../core/body/regions';
import { ANCHORS, meshAnchors, type V3 } from '../core/body/anchors3d';
import { isBodyRegionVisible, pickBodyRegion } from '../core/body/pickRegion';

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

function markersOnMesh(model: THREE.Object3D): Record<string, V3> {
  const points: THREE.Vector3[] = [];
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const positions = object.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      points.push(new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld));
    }
  });
  return Object.fromEntries(Object.entries(meshAnchors).map(([id, anchor]) => {
    const target = new THREE.Vector3(...anchor);
    let point = target;
    let distance = Infinity;
    for (const candidate of points) {
      const current = candidate.distanceToSquared(target);
      if (current < distance) {
        distance = current;
        point = candidate;
      }
    }
    return [id, point.toArray()];
  }));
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
  /** Farbe je Region (z. B. nach Stärke) */
  fills?: Record<string, { color: string; opacity: number }>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  /** Ansicht zum Hindrehen (Knöpfe Vorne/Hinten/…) */
  view?: BodyView;
  /** K3: Knöpfe Vorne/Hinten/Rechts/Links im Bild – meldet die gewählte Ansicht */
  onView?: (view: BodyView) => void;
  /** K3: Umschalter „Flach“ im Bild */
  onFlat?: () => void;
  /** D-028: kleine Vorschau (Verlauf › Am Körper) – nur die Figur mit den Stellen, ohne Bedienung und ohne Gesten */
  preview?: boolean;
}

const VIEW_TABS: [BodyView, string][] = [
  ['front', 'Vorne'],
  ['back', 'Hinten'],
  ['right', 'Rechts'],
  ['left', 'Links'],
];

type Closeup = 'legs' | 'left-foot' | 'right-foot' | 'spine';

const HINT_KEY = 'byot:body3d-hint-seen';

export default function Body3D({ fills = {}, selected, onPick, view = 'front', onView, onFlat, preview = false }: Body3DProps) {
  const labelRef = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState<Layer>('surface');
  const [status, setStatus] = useState<Partial<Record<AtlasLayer, AtlasStatus>>>({});
  const [failedLayer, setFailedLayer] = useState<AtlasLayer>();
  /** Grund, falls die 3D-Oberfläche nicht lädt – sichtbar statt stiller Rückfall auf die alte Figur */
  const [surfaceError, setSurfaceError] = useState<string>();
  const pending = layers[layer].some((part) => status[part] !== 'ready');
  const [closeup, setCloseup] = useState<Closeup | null>(null);
  // Gesten-Hinweis nur beim ersten Mal auf diesem Gerät – er liegt kurz über dem Kopf der Figur (Anzeige-Durchsicht)
  const [showHint] = useState(() => {
    if (preview) return false;
    try {
      return !localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!showHint) return;
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* privater Modus: Hinweis erscheint dann eben wieder */
    }
  }, [showHint]);
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setMarkers: (f: Body3DProps['fills'], s: string[]) => void; turnTo: (a: number) => void; zoom: (direction: -1 | 1) => void; reset: () => void; closeup: (area: Closeup) => void; tilt: (direction: -1 | 1) => void; setLayer: (layer: Layer) => void } | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const viewRef = useRef({ view, onView });
  viewRef.current = { view, onView };
  /** Ansicht, die die Figur nach dem Drehen mit dem Finger selbst gemeldet hat – dafür nicht noch einmal hindrehen */
  const reportedView = useRef<BodyView | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      el.dataset.failed = 'true';
      return;
    }

    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    const FAR = 4.3;
    const NEAR = 0.39;
    let dist = FAR;
    const center = new THREE.Vector3(0, 0.865, 0);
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
    let body: THREE.Object3D = buildFigure(skin);
    let anchors = ANCHORS;
    let activeLayer: Layer = 'surface';
    const models: Partial<Record<AtlasLayer, THREE.Object3D>> = {};
    const loading = new Set<AtlasLayer>();
    const activeModels = () => layers[activeLayer].flatMap((part) => {
      const model = models[part];
      return model ? [model] : [];
    });
    /** angetippter Knochen/Muskel (türkis) und die Stelle, für die er gewählt wurde */
    let highlighted: THREE.Mesh | undefined;
    let highlightedRegion: string | undefined;
    const highlight = new THREE.MeshStandardMaterial({ color: 0x9aa0ff, emissive: 0x2b2e72, roughness: 0.5 });
    const clearHighlight = () => {
      if (highlighted) highlighted.material = highlighted.userData.atlasMaterial;
      highlighted = undefined;
      highlightedRegion = undefined;
    };
    const root = new THREE.Group();
    root.add(body);
    scene.add(root);
    // Boden: leuchtender Ring statt Schatten (Nacht-Design)
    // dezent: darf nicht wie eine leuchtende Markierung an den Füßen wirken (Rückmeldung 02.12.)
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
    const setMarkers = (f: Body3DProps['fills'] = {}, sel: string[] = []) => {
      currentFills = f;
      // für Tests und Fehlersuche: welche Stellen gerade leuchten (eingetragen) bzw. gewählt sind
      el.dataset.marked = Object.keys(f ?? {}).sort().join(',');
      el.dataset.selected = sel.join(',');
      if (sel.at(-1) !== currentSelection.at(-1)) zoomSelected = true;
      currentSelection = sel;
      // Stelle geschlossen oder abgewählt: auch der türkis markierte Knochen/Muskel wird wieder normal
      if (highlightedRegion && !sel.includes(highlightedRegion)) clearHighlight();
      clearMarkers();
      const dot = (id: string, color: string, r: number, opacity: number) => {
        const p = anchors[id];
        if (!p) return;
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: anchors !== ANCHORS }));
        m.position.set(...p);
        m.renderOrder = 2;
        m.userData.region = id;
        markers.add(m);
      };
      /** weicher Leuchtfleck wie bei einer Wärmekarte – immer zur Kamera gedreht */
      const glow = (id: string, color: string, strength: number, additive = false) => {
        const p = anchors[id];
        if (!p) return;
        // Stärke-Farben normal gemischt (rot bleibt rot); nur die Auswahl leuchtet additiv
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: Math.min(1, 0.55 + strength * 0.45), depthTest: anchors !== ANCHORS, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
        const size = 0.15 + strength * 0.1;
        sp.scale.set(size, size, 1);
        sp.position.set(...p);
        sp.renderOrder = 1;
        sp.userData.region = id;
        markers.add(sp);
      };
      for (const [id, v] of Object.entries(f ?? {})) {
        glow(id, v.color, v.opacity);
        dot(id, v.color, 0.016, 0.95);
      }
      for (const id of sel) {
        glow(id, '#ffffff', 0.9, true);
        dot(id, '#eaf6f9', 0.03, 0.95);
        dot(id, '#8f95ff', 0.02, 1);
      }
      invalidate();
    };

    let disposed = false;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(bodyModelUrl, ({ scene: model }) => {
      if (disposed) {
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            object.material.dispose();
          }
        });
        return;
      }
      // BodyParts3D 4.0 export origins differ by 21.4 mm along the front axis.
      model.position.z = 0.0214;
      anchors = markersOnMesh(model);
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.material.dispose();
          object.material = skin;
        }
      });
      root.remove(body);
      body.traverse((object) => {
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      body = model;
      root.add(body);
      body.visible = activeModels().length === 0;
      setMarkers(currentFills, currentSelection);
      el.dataset.model = 'aligned';
    }, undefined, (err) => {
      if (disposed) return;
      el.dataset.model = 'fallback';
      const msg = err instanceof Error ? err.message : String(err ?? '');
      setSurfaceError(msg.slice(0, 160) || 'unbekannter Fehler');
    });

    const refreshLayer = () => {
      const visibleModels = activeModels();
      body.visible = visibleModels.length === 0;
      // Markierungen bleiben in jeder Ebene sichtbar – „Leuchtet (Zeitraum): …“ gilt auch für Muskeln und Knochen.
      // Sie sitzen auf der (dann unsichtbaren) Oberfläche und damit vor Muskeln und Knochen.
      for (const model of Object.values(models)) model.visible = visibleModels.includes(model);
      el.dataset.layer = visibleModels.length === layers[activeLayer].length ? activeLayer : 'surface';
      invalidate();
    };

    const loadModel = (next: AtlasLayer) => {
      if (models[next] || loading.has(next)) return;
      loading.add(next);
      setStatus((previous) => ({ ...previous, [next]: 'loading' }));
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(atlas[next], ({ scene: model }) => {
        if (disposed) {
          disposeAtlas(model);
          return;
        }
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
      }, undefined, () => {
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
      layers[next].forEach(loadModel);
      refreshLayer();
    };

    function disposeAtlas(model: THREE.Object3D) {
      const materials = new Set<THREE.Material>();
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const material = object.userData.atlasMaterial ?? object.material;
        for (const item of Array.isArray(material) ? material : [material]) materials.add(item);
      });
      materials.forEach((material) => material.dispose());
    }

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
      camera.position.set(target.x, target.y + Math.sin(pitch) * dist + 0.05, target.z + Math.cos(pitch) * dist);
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
      turnTo,
      setLayer: setModelLayer,
      zoom(direction) {
        const selectedAnchor = anchors[currentSelection.at(-1) ?? ''];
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
      if (Math.abs(goal - angle) > 0.01) return;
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
      if (part && hit.object instanceof THREE.Mesh) {
        clearHighlight();
        highlighted = hit.object;
        highlightedRegion = region;
        highlighted.material = highlight;
        invalidate();
      }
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
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', (e) => {
      downAt = null;
      endPointer(e);
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
      for (const marker of markers.children) {
        marker.visible = isBodyRegionVisible(marker.userData.region, eye);
      }
      renderer.render(scene, camera);
      // Namensschild an der gewählten Stelle – wandert beim Drehen mit
      const lab = labelRef.current;
      const last = currentSelection.at(-1);
      const at = last ? anchors[last] : undefined;
      if (lab) {
        if (last && at && isBodyRegionVisible(last, eye)) {
          const v = root.localToWorld(new THREE.Vector3(...at)).project(camera);
          lab.style.transform = `translate(${((v.x + 1) / 2) * canvas.clientWidth}px, ${((1 - v.y) / 2) * canvas.clientHeight}px)`;
          lab.textContent = regionName(last);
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
      api.current = null;
      for (const model of Object.values(models)) {
        root.remove(model);
        disposeAtlas(model);
      }
      highlight.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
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
  if (preview)
    return (
      <div className="body3d-panel is-preview">
        <div className="body3d-stage">
          <div className="body3d" ref={host} role="img" aria-label="3D-Körper mit den eingetragenen Stellen" />
        </div>
        {surfaceError && <p role="alert" className="body3d-error">Das 3D-Modell konnte nicht geladen werden. Grund: {surfaceError}.</p>}
      </div>
    );
  return (
    <div className="body3d-panel">
      <div className="body3d-controls body3d-layers" role="group" aria-label="Anatomie-Ebene">
        <button type="button" className="body3d-control" aria-label="Oberfläche" aria-pressed={layer === 'surface'} onClick={() => selectLayer('surface')}>Körper</button>
        <button type="button" className="body3d-control" aria-label="Muskeln" aria-pressed={layer === 'muscles'} onClick={() => selectLayer('muscles')}>Muskeln</button>
        <button type="button" className="body3d-control" aria-label="Knochen & Gelenke" aria-pressed={layer === 'skeleton'} onClick={() => selectLayer('skeleton')}>Knochen</button>
        <button type="button" className="body3d-control" aria-label="Muskeln + Knochen" aria-pressed={layer === 'combined'} onClick={() => selectLayer('combined')}>Beides</button>
      </div>
      <div className="body3d-stage">
        <div className="body3d" ref={host} role="img" aria-label={`3D-Körper${sel.length ? ` – gewählt: ${sel.map(regionName).join(', ')}` : ''}`} />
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
        {onFlat && (
          <div className="body3d-mode" role="tablist" aria-label="Darstellung">
            <button type="button" role="tab" aria-selected>3D</button>
            <button type="button" role="tab" aria-selected={false} onClick={onFlat}>Flach</button>
          </div>
        )}
        {showHint && <p className="body3d-gesture body3d-hint" aria-hidden>Drehen mit einem Finger · Zoomen mit zwei</p>}
        <div className="body3d-controls body3d-zoom" role="group" aria-label="Zoom der 3D-Figur">
          <button type="button" className="body3d-control" aria-label="Vergrößern" onClick={() => api.current?.zoom(1)}>＋</button>
          <button type="button" className="body3d-control" aria-label="Ganze Figur" onClick={() => { setCloseup(null); api.current?.reset(); }}>⤢</button>
          <button type="button" className="body3d-control" aria-label="Verkleinern" onClick={() => api.current?.zoom(-1)}>−</button>
        </div>
      </div>
      {pending && <p role="status">Anatomiemodell wird geladen …</p>}
      {surfaceError && (
        <p role="alert" className="body3d-error">
          Das 3D-Modell konnte auf diesem Gerät nicht geladen werden – du siehst die einfache Ersatzfigur. Grund: {surfaceError}.{' '}
          <button type="button" className="btn small" onClick={() => window.location.reload()}>Neu laden</button>
        </p>
      )}
      {failedLayer && <p role="status">{failedLayer === 'skeleton' ? 'Das Knochenmodell' : 'Das Muskelmodell'} konnte nicht geladen werden.</p>}
      <div className="body3d-controls body3d-areas" role="group" aria-label="Ausschnitt der 3D-Figur">
        {layers[layer].includes('skeleton') && status.skeleton === 'ready' && (
          <button type="button" className="body3d-control" aria-pressed={closeup === 'spine'} onClick={() => chooseCloseup('spine')}>Wirbelsäule</button>
        )}
        <button type="button" className="body3d-control" aria-pressed={closeup === 'legs'} onClick={() => chooseCloseup('legs')}>Beine</button>
        <button type="button" className="body3d-control" aria-pressed={closeup === 'left-foot'} onClick={() => chooseCloseup('left-foot')}>Linker Fuß</button>
        <button type="button" className="body3d-control" aria-pressed={closeup === 'right-foot'} onClick={() => chooseCloseup('right-foot')}>Rechter Fuß</button>
      </div>
      {footSide && (
        <>
          <div className="body3d-controls" role="group" aria-label="Blickwinkel auf den Fuß">
            <button type="button" className="body3d-control" onClick={() => api.current?.tilt(1)}>Mehr von oben</button>
            <button type="button" className="body3d-control" onClick={() => api.current?.tilt(-1)}>Mehr von unten</button>
          </div>
          {onPick && (
            <details className="body3d-details">
              <summary>Genaue Stelle auswählen</summary>
              <div className="body3d-controls" role="group" aria-label="Stellen am Fuß">
                {['fuss', 'ferse', 'fusssohle', ...FOOT_DETAILS.map(([id]) => id)].map((base) => {
                  const id = `${base}-${footSide}`;
                  return <button type="button" className="body3d-control" key={id} aria-pressed={sel.includes(id)} onClick={() => onPick(id)}>{regionName(id)}</button>;
                })}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
