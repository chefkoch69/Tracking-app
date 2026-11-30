import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import bodyModelUrl from '../assets/body-makehuman.glb?url';
import type { BodyView } from '../core/body/regions';
import { regionName } from '../core/body/regions';

/**
 * 3D-Körper: weich gezeichnete Figur, mit einem Finger drehen, mit zwei Fingern zoomen,
 * antippen wählt die nächstgelegene Körperstelle. Markierungen (gewählt, eingetragen) als
 * leuchtende Punkte. Die Figur schaut nach vorne (+z); ihre rechte Seite liegt bei x < 0.
 */

type V3 = [number, number, number];

/** Ankerpunkte je Körperstelle – Tippen wählt den nächstgelegenen. */
export const ANCHORS: Record<string, V3> = (() => {
  const a: Record<string, V3> = {
    kopf: [0, 1.63, 0.02],
    hals: [0, 1.47, 0.045],
    nacken: [0, 1.47, -0.045],
    oberbauch: [0, 1.1, 0.12],
    unterbauch: [0, 0.95, 0.12],
    kreuzbein: [0, 0.9, -0.11],
  };
  const pair = (base: string, x: number, y: number, z: number) => {
    a[`${base}-r`] = [-x, y, z];
    a[`${base}-l`] = [x, y, z];
  };
  pair('schulter', 0.2, 1.38, 0);
  pair('brust', 0.085, 1.27, 0.12);
  pair('bauchseite', 0.15, 1.03, 0.03);
  pair('ruecken-oben', 0.085, 1.3, -0.11);
  pair('ruecken-mitte', 0.08, 1.12, -0.11);
  pair('ruecken-unten', 0.08, 0.99, -0.1);
  pair('gesaess', 0.08, 0.82, -0.11);
  pair('huefte', 0.155, 0.88, 0);
  pair('leiste', 0.07, 0.8, 0.09);
  pair('oberarm', 0.25, 1.24, 0);
  pair('ellenbogen', 0.272, 1.1, -0.03);
  pair('unterarm', 0.288, 0.97, 0.01);
  pair('handgelenk', 0.3, 0.85, 0);
  pair('hand', 0.3, 0.81, 0.02);
  pair('finger', 0.302, 0.76, 0.02);
  pair('oberschenkel', 0.095, 0.65, 0.04);
  pair('knie', 0.1, 0.47, 0.065);
  pair('kniekehle', 0.1, 0.47, -0.06);
  pair('schienbein', 0.1, 0.28, 0.05);
  pair('wade', 0.1, 0.3, -0.055);
  pair('knoechel', 0.1, 0.1, 0);
  pair('fuss', 0.1, 0.045, 0.085);
  pair('zehen', 0.1, 0.035, 0.16);
  pair('ferse', 0.1, 0.035, -0.045);
  pair('fusssohle', 0.1, 0.005, 0.05);
  return a;
})();

// Landmarks in the source mesh coordinates, converted to the GLB scale and origin.
const meshAnchors: Record<string, V3> = (() => {
  const scale = 1.73 / (8.4912 + 8.1683);
  const position = (x: number, y: number, z: number): V3 => [x * scale, (y + 8.1683) * scale, z * scale];
  const anchors: Record<string, V3> = {
    kopf: position(0, 7.5, 1.42),
    hals: position(0, 5.95, 0.72),
    nacken: position(0, 5.95, -0.5),
    oberbauch: position(0, 3.0, 1.22),
    unterbauch: position(0, 1.35, 1.2),
    kreuzbein: position(0, 1.0, -0.78),
  };
  const pair = (key: string, x: number, y: number, z: number) => {
    anchors[`${key}-l`] = position(x, y, z);
    anchors[`${key}-r`] = position(-x, y, z);
  };
  pair('schulter', 1.96, 5.23, 0.32);
  pair('brust', 0.79, 4.63, 1.26);
  pair('bauchseite', 1.4, 2.48, 0.22);
  pair('ruecken-oben', 0.79, 4.75, -0.55);
  pair('ruecken-mitte', 0.7, 3.43, -0.49);
  pair('ruecken-unten', 0.67, 2.31, -0.45);
  pair('gesaess', 0.97, 0.08, -0.92);
  pair('huefte', 1.7, 0.82, 0.21);
  pair('leiste', 0.72, 0.1, 1.07);
  pair('oberarm', 2.56, 4.4, 0.43);
  pair('ellenbogen', 3.13, 3.49, -0.28);
  pair('unterarm', 3.72, 2.93, 0.9);
  pair('handgelenk', 4.19, 2.49, 1.65);
  pair('hand', 4.49, 2.12, 1.98);
  pair('finger', 4.6, 1.65, 2.37);
  pair('oberschenkel', 1.38, -1.68, 1.12);
  pair('knie', 1.59, -3.69, 0.88);
  pair('kniekehle', 1.59, -3.69, -0.34);
  pair('schienbein', 1.89, -5.7, 0.53);
  pair('wade', 1.89, -5.5, -0.66);
  pair('knoechel', 2.27, -7.45, 0.17);
  pair('fuss', 2.16, -7.92, 1.55);
  pair('zehen', 2.1, -8.0, 2.87);
  pair('ferse', 2.24, -8.02, -0.25);
  pair('fusssohle', 2.24, -8.16, 1.1);
  return anchors;
})();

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

const VIEW_ANGLE: Record<BodyView, number> = { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };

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
}

export default function Body3D({ fills = {}, selected, onPick, view = 'front' }: Body3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setMarkers: (f: Body3DProps['fills'], s: string[]) => void; turnTo: (a: number) => void } | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    const FAR = 4.3;
    const NEAR = 0.75;
    let dist = FAR;
    const center = new THREE.Vector3(0, 0.82, 0);
    const target = center.clone();
    const focus = new THREE.Vector3(0, 1.25, 0);
    let panY = 0;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2c9, 1.05));
    const key = new THREE.DirectionalLight(0xfff4e8, 1.8);
    key.position.set(2.4, 3.2, 1.9);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.7);
    rim.position.set(-2, 1.5, -2);
    scene.add(rim);

    const skin = new THREE.MeshPhysicalMaterial({ color: 0xf0ddd0, roughness: 0.55, metalness: 0, sheen: 0.6, sheenColor: new THREE.Color(0xffe6dc), sheenRoughness: 0.5 });
    let body: THREE.Object3D = buildFigure(skin);
    let anchors = ANCHORS;
    const root = new THREE.Group();
    root.add(body);
    scene.add(root);
    // Bodenschatten
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 40), new THREE.MeshBasicMaterial({ color: 0x1f2b4d, transparent: true, opacity: 0.08 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.005;
    scene.add(shadow);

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
    const clearMarkers = () => {
      for (const marker of markers.children) {
        if (marker instanceof THREE.Mesh) marker.geometry.dispose();
        if (marker instanceof THREE.Mesh || marker instanceof THREE.Sprite) marker.material.dispose();
      }
      markers.clear();
    };
    const setMarkers = (f: Body3DProps['fills'] = {}, sel: string[] = []) => {
      currentFills = f;
      currentSelection = sel;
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
      const glow = (id: string, color: string, strength: number) => {
        const p = anchors[id];
        if (!p) return;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: Math.min(1, 0.45 + strength * 0.55), depthTest: anchors !== ANCHORS, depthWrite: false }));
        const size = 0.13 + strength * 0.09;
        sp.scale.set(size, size, 1);
        sp.position.set(...p);
        sp.renderOrder = 1;
        markers.add(sp);
      };
      for (const [id, v] of Object.entries(f ?? {})) {
        glow(id, v.color, v.opacity);
        dot(id, v.color, 0.016, 0.95);
      }
      for (const id of sel) {
        dot(id, '#ffffff', 0.04, 0.95);
        dot(id, '#e8873a', 0.027, 1);
      }
      invalidate();
    };

    let disposed = false;
    new GLTFLoader().load(bodyModelUrl, ({ scene: model }) => {
      if (disposed) {
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            object.material.dispose();
          }
        });
        return;
      }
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
      setMarkers(currentFills, currentSelection);
      el.dataset.model = 'makehuman';
    }, undefined, () => {
      if (!disposed) el.dataset.model = 'fallback';
    });

    let angle = 0;
    let goal = 0;
    const turnTo = (a: number) => {
      // kürzester Weg
      let d = a - (angle % (2 * Math.PI));
      d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      goal = angle + d;
      invalidate();
    };
    api.current = { setMarkers, turnTo };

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
    let pinch0 = 0;
    let dist0 = dist;
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    const raycaster = new THREE.Raycaster();
    const hitBody = (x: number, y: number) => {
      const rect = canvas.getBoundingClientRect();
      raycaster.setFromCamera(
        new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2),
        camera,
      );
      return raycaster.intersectObject(body, true)[0];
    };
    const focusAt = (x: number, y: number) => {
      const hit = hitBody(x, y);
      if (hit) focus.copy(root.worldToLocal(hit.point));
    };
    const zoomTo = (distance: number) => {
      dist = THREE.MathUtils.clamp(distance, NEAR, FAR);
      if (dist === FAR) {
        focus.set(0, 1.25, 0);
        panY = 0;
      }
    };
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) downAt = { x: e.clientX, y: e.clientY, t: Date.now() };
      if (pointers.size === 2) {
        const [p, q] = [...pointers.values()];
        pinch0 = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist === FAR) focusAt((p.x + q.x) / 2, (p.y + q.y) / 2);
        dist0 = dist;
        downAt = null;
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        goal += (e.clientX - prev.x) * 0.012;
        angle = goal;
        if (dist < FAR) panY = THREE.MathUtils.clamp(panY + (e.clientY - prev.y) * dist * 0.002, -focus.y, 1.73 - focus.y);
      } else if (pointers.size === 2 && pinch0) {
        const [p, q] = [...pointers.values()];
        zoomTo(dist0 * (pinch0 / Math.max(1, Math.hypot(p.x - q.x, p.y - q.y))));
      }
      invalidate();
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      const d = downAt;
      downAt = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || Date.now() - d.t > 600 || !pickRef.current) return;
      const hit = hitBody(e.clientX, e.clientY);
      if (!hit) return;
      const local = root.worldToLocal(hit.point.clone());
      let best = '';
      let bestD = Infinity;
      for (const [id, p] of Object.entries(anchors)) {
        const dd = local.distanceTo(new THREE.Vector3(...p));
        if (dd < bestD) {
          bestD = dd;
          best = id;
        }
      }
      if (best) pickRef.current(best);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (dist === FAR && e.deltaY < 0) focusAt(e.clientX, e.clientY);
      zoomTo(dist * (1 + Math.sign(e.deltaY) * 0.08));
      invalidate();
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
    canvas.addEventListener('wheel', onWheel, { passive: false });

    function loop() {
      raf = 0;
      const turning = Math.abs(goal - angle) > 0.001;
      angle = turning ? angle + (goal - angle) * 0.18 : goal;
      root.rotation.y = angle;
      const zoom = (FAR - dist) / (FAR - NEAR);
      target.copy(center).lerp(root.localToWorld(focus.clone()), zoom);
      target.y = THREE.MathUtils.clamp(target.y + panY, 0, 1.73);
      camera.position.set(target.x, target.y + 0.05, target.z + dist);
      camera.lookAt(target);
      renderer.render(scene, camera);
      if (turning) invalidate();
    }
    invalidate();

    return () => {
      disposed = true;
      clearMarkers();
      cancelAnimationFrame(raf);
      ro.disconnect();
      api.current = null;
      renderer.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      skin.dispose();
      shadow.material.dispose();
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
    api.current?.turnTo(VIEW_ANGLE[view]);
  }, [view]);

  return (
    <div className="body3d" ref={host} role="img" aria-label={`3D-Körper${sel.length ? ` – gewählt: ${sel.map(regionName).join(', ')}` : ''}`}>
      <p className="body3d-hint">Ziehen zum Drehen · zwei Finger zum Zoomen · tippen, wo es ist</p>
    </div>
  );
}
