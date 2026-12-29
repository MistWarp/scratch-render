# MistWarp renderer

Keep `src/RenderWebGL.js` methods and signatures stable for the VM, GUI and extensions. `Drawable.js` represents drawn items, `*Skin.js` their pixels and `Silhouette.js` CPU collision data.

## Compatibility

- Treat `src/shaders/sprite.vert` and `sprite.frag` as public source text. Extensions patch exact strings in `ShaderManager._buildShader`. Never edit either for MistWarp features. Follow `triangle.vert` and `triangle.frag` outside `_buildShader` and `_shaderCache`. See `test/unit/ShaderSourceTests.js`.
- Changes to silhouettes, bounds or pen must preserve collision and colour sensing results in [scratch-parity](https://git.rotur.dev/Mist/scratch-parity).

## Verify

Run `pnpm run lint`, `pnpm run tap`, `pnpm run build` and `pnpm run check:conventions` once each. No code comments or em dashes. For editor integration place this repo beside scratch-gui and run `pnpm run link` there.

## Pull requests

Open against this fork with `gh pr create -R MistWarp/scratch-render --base develop`. Keep commits and PRs free of tool attribution. Keep READMEs brief and put documentation in [MistWarp/docs](https://mistwarp.org/docs/).
