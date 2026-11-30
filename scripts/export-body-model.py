"""Run inside Blender: blender -b --python scripts/export-body-model.py -- base.obj output.glb."""
import sys
from pathlib import Path

import bpy

source, output = (Path(arg) for arg in sys.argv[sys.argv.index("--") + 1 :])
vertices = []
faces = []
group = ""
for line in source.read_text().splitlines():
    parts = line.split()
    if not parts:
        continue
    kind, *values = parts
    if kind == "v":
        vertices.append(tuple(map(float, values)))
    elif kind == "g":
        group = values[0]
    elif kind == "f" and group == "body":
        faces.append([int(value.split("/")[0]) - 1 for value in values])

used = sorted({index for face in faces for index in face})
compact = {index: new for new, index in enumerate(used)}
floor = min(vertices[index][1] for index in used)
height = max(vertices[index][1] for index in used) - floor
scale = 1.73 / height
positions = [
    (x * scale, -z * scale, (y - floor) * scale)
    for x, y, z in (vertices[index] for index in used)
]

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
mesh = bpy.data.meshes.new("MakeHuman body")
mesh.from_pydata(positions, [], [[compact[index] for index in face] for face in faces])
mesh.update()
body = bpy.data.objects.new("MakeHuman body", mesh)
bpy.context.collection.objects.link(body)
bpy.context.view_layer.objects.active = body
body.select_set(True)
triangulate = body.modifiers.new("Triangulate", "TRIANGULATE")
bpy.ops.object.modifier_apply(modifier=triangulate.name)
simplify = body.modifiers.new("Mobile mesh", "DECIMATE")
simplify.ratio = 0.48
bpy.ops.object.modifier_apply(modifier=simplify.name)
for polygon in body.data.polygons:
    polygon.use_smooth = True

bpy.ops.export_scene.gltf(
    filepath=str(output.resolve()), export_format="GLB",
    export_materials="NONE", export_texcoords=False, use_selection=True,
)
print(f"Body mesh: {len(body.data.vertices)} vertices, {len(body.data.polygons)} triangles")
