# BIM Tools (static site)

Home page with two tools, all running in the browser (no backend, no uploads):

- `viewer/`: 3D Model Viewer for IFC, XKT, GLB, GLTF (xeokit + Three.js).
- `converter/`: IFC to XKT or GLB (web-ifc + xeokit-convert / Three.js).

Layout (keep these folders next to `index.html`):
```
index.html  css/home.css
viewer/     index.html css/ js/
converter/  index.html css/ js/
```
Run locally: `python -m http.server 8080` in this folder. Deploy: push to a GitHub repo, enable Pages from the branch root.
Libraries load from jsDelivr (pinned versions in each page's import map), so internet is needed.

Notes: IFC to GLB keeps IFC type, GlobalId and property sets in each node's extras, which the viewer shows in Properties. GLB output has no spatial hierarchy (flat list of elements). Check units in the viewer (Model tab) with a known dimension; use the converter's Scale option if the model is 1000x too large. Neither tool has been tested with real Tekla files yet.
