"""Собирает src/ в один файл dist/index.html (+ файлы PWA)."""
import pathlib, shutil
S, D = pathlib.Path('src'), pathlib.Path('dist'); D.mkdir(exist_ok=True)
t = (S/'index.html').read_text()
t = t.replace('/*CSS*/', (S/'style.css').read_text()).replace('/*CORE*/', (S/'core.js').read_text()).replace('/*APP*/', (S/'app.js').read_text())
(D/'index.html').write_text(t.replace('<!--PWA-->', '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg"><link rel="apple-touch-icon" href="icon.svg">'))
(D/'standalone.html').write_text(t.replace('<!--PWA-->', ''))
for f in ['manifest.webmanifest', 'sw.js', 'icon.svg']: shutil.copy(S/f, D/f)
print('ok')
