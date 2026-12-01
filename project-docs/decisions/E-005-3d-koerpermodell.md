# E-005 · Körperoberfläche für die 3D-Karte

Die 3D-Karte verwendet die Hautoberfläche aus BodyParts3D über open-anatomy-3d (CC BY 4.0). Knochen und Muskeln stammen aus Écorché (CC BY-SA 4.0). In der App wird die Oberfläche entlang der Vorderachse um 21,4 mm verschoben, damit die Ebenen an denselben Körperstellen liegen. Vorhandene Befunde behalten ihre Regions-IDs.

## Reproduktion

Quellen sind der [open-anatomy-3d-Export](https://github.com/MervinR07/open-anatomy-3d/blob/c050aa7b1bc56ceed668199b01ea017341928d7b/packages/open-anatomy-3d/models/anatomy-male.glb) und der [Écorché-Export](https://github.com/Charleeh/ecorche/blob/320805e06aee51e2e6f6b22533eb2a59d43f2d4d/model/ecorche.glb). Die Prüfsummen der beiden Eingabedateien stehen im folgenden Ablauf. Ausführen im Repository-Verzeichnis mit Node.js und npm.

```bash
export_dir=$(mktemp -d)
curl -fL https://raw.githubusercontent.com/MervinR07/open-anatomy-3d/c050aa7b1bc56ceed668199b01ea017341928d7b/packages/open-anatomy-3d/models/anatomy-male.glb -o "$export_dir/anatomy-male.glb"
curl -fL https://raw.githubusercontent.com/Charleeh/ecorche/320805e06aee51e2e6f6b22533eb2a59d43f2d4d/model/ecorche.glb -o "$export_dir/ecorche.glb"
(
  cd "$export_dir"
  sha256sum -c <<'CHECKSUMS'
25248bef02f0ca43eedbd25231f8b6f9681865a57016f9d5e352d407407336c7  anatomy-male.glb
9744d3dffced835961104447d23a781ad469588289ce322d84d000e0d498326c  ecorche.glb
CHECKSUMS
) &&
npm install --prefix "$export_dir" --no-save @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 &&
cp scripts/export-body-model.mjs "$export_dir/" &&
node "$export_dir/export-body-model.mjs" "$export_dir/anatomy-male.glb" "$export_dir/ecorche.glb" src/assets
```

Der Export behält die Dichte der Hautoberfläche. Knochen und Muskeln werden vereinfacht und alle Ebenen mit Meshopt komprimiert. Die App lädt die beiden anatomischen Ebenen bei Bedarf. Im Worker-Build liegen die Modelle als eigene statische Dateien hinter der bestehenden Anmeldung.
