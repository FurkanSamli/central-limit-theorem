"""Bundle the modular site into one self-contained HTML file.

The result, dist/central-limit-theorem.html, works offline: download it and double-click.
Usage: python3 tools/build_standalone.py
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMPORT = re.compile(r"^import\s+\{[^}]*\}\s+from\s+'([^']+)';\n?", re.M)


def module_order(entry):
    """Dependencies first, so every name is defined before it is used."""
    order, seen = [], set()

    def visit(path):
        if path in seen:
            return
        seen.add(path)
        for dep in IMPORT.findall(path.read_text()):
            visit((path.parent / dep).resolve())
        order.append(path)

    visit(entry)
    return order


def bundle_js():
    parts, names = [], {}
    for path in module_order(ROOT / 'js' / 'main.js'):
        code = IMPORT.sub('', path.read_text())
        code = re.sub(r'^export\s+', '', code, flags=re.M)
        for name in re.findall(r'^(?:const|let|function)\s+([\w$]+)', code, re.M):
            if name in names:
                raise SystemExit(f'name clash: {name} in {path.name} and {names[name]}')
            names[name] = path.name
        parts.append(f'// ---- {path.relative_to(ROOT)} ----\n{code.strip()}\n')
    return "(() => {\n'use strict';\n" + '\n'.join(parts) + '})();'


def main():
    html = (ROOT / 'index.html').read_text()
    css = (ROOT / 'css' / 'style.css').read_text()
    html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '</style>')
    html = html.replace('<script type="module" src="js/main.js"></script>', '<script>\n' + bundle_js() + '\n</script>')
    out = ROOT / 'dist' / 'central-limit-theorem.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(html)
    print(f'wrote {out.relative_to(ROOT)} ({len(html) // 1024} KB)')


if __name__ == '__main__':
    main()
