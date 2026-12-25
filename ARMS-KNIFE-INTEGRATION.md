# CT/T Arms + Butterfly Knife Integration

This project now uses the supplied first-person arm assets and the supplied animated butterfly-knife GLB.

## Team viewmodels
- CT: `ctop.glb` + `ctglove.glb` + `ctm_sas_rig.glb`
- T: `ttop.glb` + `tglove.glb` + `tforearm.glb` + `tm_phoenix_rig.glb`

The T forearm is loaded as a separate first-person skinned mesh and bound to the Phoenix rig.

## Butterfly knife
- Asset: `public/assets/weapons/skins/printstream_butterfly_knife.glb`
- The GLB's own skeleton and nine animation clips are preserved.
- Its deploy, idle, slash, alternate slash, and inspect clips are driven separately from the hand rig.
- Both team default knives and the butterfly-knife inventory item use this model.

## Run locally
```bash
npm install
npm run dev
```

The JavaScript source files passed `node --check`. A Vite production build could not be completed in this environment because dependency installation did not finish, so please run `npm install` and `npm run build` locally before publishing.
