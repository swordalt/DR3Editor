# viewer3d (vendored DR3Viewer Web)

A vendored copy of the 3D game view from **dr3viewer-web**
(`C:\Users\Phillip\Documents\GitHub\dr3viewer-web`), commit
`3682a3a5f9d7cc5ffcfe0cc69de89ea13d63abb2`.

Copied from `dr3viewer-web/src/`: `chart.js`, `curve.js`, `playfield.js`, `renderer.js`, `hud.js`,
`ui-canvas.js`, `particles.js`, `spectrum.js`. Not copied: `audio.js`, `bundle.js`, `load-log.js`,
`main.js` (the editor owns audio, file loading and the page UI).
Assets: `dr3viewer-web/public/assets` → `public/viewer3d-assets/`.

The `.js` files are untyped (checked only via `allowJs`, not `checkJs`). `embed.ts` is the only
entry point the editor should import.

## Local changes against upstream

- `renderer.js`: `disposeTree(root)` helper; `SceneRenderer.dispose()` frees every scene object and
  calls `WebGLRenderer.dispose()` (the context is not force-lost, so the same canvas can be reused).
- `hud.js`: `Hud.dispose()`; panels keep a reference to their mesh.
- `particles.js`: `HitEffects.dispose()`, `JudgeSprites.dispose()`.
- `ui-canvas.js`: the `document.fonts` `loadingdone` listener is no longer installed at module load;
  it is reference-counted through `retainFontWatch()` / `releaseFontWatch()` (one per live `Hud`).
- `spectrum.js`: unchanged; `embed.ts` feeds it the editor's `AudioBuffer` directly.

`embed.ts` is new: a port of `main.js`'s setup, `loadTier`, `applyPrefs` and frame loop, with no
DOM/window listeners, storage, `document.title` or audio playback.

When updating from upstream, re-apply the changes above.
