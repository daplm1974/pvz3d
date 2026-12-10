#!/usr/bin/env python3
"""Deterministic single-file bundler for Forest Lawn PvZ3D (slice 1).

Reads src/ modules in fixed order and writes index.html (LF endings).
--check rebuilds and compares bytes; never hand-edit index.html.
"""
import hashlib
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
ORDER = ['common.js', 'arena.js', 'mesh.js', 'texgen.js', 'sky.js', 'forest.js', 'grass.js', 'audio.js', 'economy.js', 'waves.js', 'house.js', 'plants.js', 'zombies.js', 'combat.js', 'camera.js', 'renderer.js', 'rain3d.js', 'weather.js', 'path.js', 'char.js', 'main.js']


def build() -> bytes:
    parts = [(SRC / 'shell_head.html').read_text(encoding='utf-8').replace('\r\n', '\n').rstrip('\n')]
    for name in ORDER:
        text = (SRC / name).read_text(encoding='utf-8').replace('\r\n', '\n').rstrip('\n')
        parts.append('<script>\n' + text + '\n</script>')
    parts.append((SRC / 'shell_tail.html').read_text(encoding='utf-8').replace('\r\n', '\n').rstrip('\n'))
    return ('\n'.join(parts) + '\n').encode('utf-8')


def main() -> int:
    out = ROOT / 'index.html'
    data = build()
    if '--check' in sys.argv:
        cur = out.read_bytes() if out.exists() else b''
        if cur == data:
            print('BUILD CHECK PASS:', out, len(data), 'B', 'sha256:' + hashlib.sha256(data).hexdigest()[:16])
            return 0
        print('BUILD CHECK FAIL: index.html differs from deterministic build')
        print('  file :', hashlib.sha256(cur).hexdigest()[:16])
        print('  built:', hashlib.sha256(data).hexdigest()[:16])
        return 1
    out.write_bytes(data)
    print('BUILD OK:', out, len(data), 'B', 'sha256:' + hashlib.sha256(data).hexdigest()[:16])
    return 0


if __name__ == '__main__':
    sys.exit(main())