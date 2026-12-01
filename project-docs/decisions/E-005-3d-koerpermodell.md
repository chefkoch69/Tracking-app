# E-005 · Körperoberfläche für die 3D-Karte

Die 3D-Karte braucht eine neutrale, zusammenhängende Körperoberfläche, auf der Gesicht, Hände, Gelenke und Füße erkennbar sind. Vorhandene Befunde referenzieren Regions-IDs und sollen nach einem Modellwechsel an derselben anatomischen Stelle erscheinen.

## Auswahl

Das MakeHuman-Basismodell liefert eine zusammenhängende Außenfläche in einer Pose mit leicht abgespreizten Armen. Die Quelldatei ist ausdrücklich unter CC0 1.0 freigegeben. Der Export enthält die Körperoberfläche und die beiden Augenflächen. Die übrigen Hilfsgeometrien, Rig, Material und Texturen werden weggelassen. Die neutrale Materialfarbe bestimmt die App. BodyParts3D bleibt eine mögliche Quelle für anatomische Detailansichten. Sein Schwerpunkt sind getrennte anatomische Strukturen, während die Karte eine durchgehende äußere Oberfläche braucht.

Quellen: [MakeHuman-Modell am festen Commit](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) · [MakeHuman Asset-Lizenz](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md#c-the-license-for-the-bundled-assets) · [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html) · [glTF](https://www.khronos.org/gltf/) · [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html)

## Einbau und Reproduktion

Der GLB-Export ist rund 477 KiB groß und hat 27.036 Dreiecke. Three.js lädt ihn beim Öffnen der 3D-Ansicht als lokale App-Datei. Der Export behält die ursprüngliche Oberflächendichte. Der Zoom orientiert sich am Punkt unter dem Mauszeiger oder zwischen den Fingern. Ein Strahl vom Berührungspunkt trifft das Mesh. Der Treffer wird der nächsten kalibrierten Körperregion zugeordnet. Die vorhandenen Regions-IDs und die flache Karte bleiben bestehen. Falls das Modell nicht geladen werden kann, bleibt in 3D die bisherige vereinfachte Figur verfügbar.

Die Ursprungsdatei hat SHA-256 `8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c`. Der Export wurde mit Blender 4.3 erstellt.

```bash
blender -b --factory-startup --python scripts/export-body-model.py -- base.obj src/assets/body-makehuman.glb
```
