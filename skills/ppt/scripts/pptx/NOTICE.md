# Notice

The files in this folder come from the `pptx` skill in Anthropic's skills repository (forked at `xyt3588/skills`, `skills/pptx/scripts/`), licensed under the Apache License 2.0 in `LICENSE.txt`.

Changes made here:

- `apply_theme.js` is renamed `apply_theme.cjs`, so it loads as CommonJS inside a package whose `package.json` sets `"type": "module"`.
- Em and en dashes in messages and comments are replaced with plain punctuation.

The skill's instructions for these scripts are rewritten in `../../references/pptx.md`.
