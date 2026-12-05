# Monta index.html colando o SVG da Mari (mari.svg) no template.
import pathlib
d=pathlib.Path(__file__).parent
(d/'index.html').write_text((d/'mari-template.tpl').read_text().replace('{{MARI}}',(d/'mari.svg').read_text()))
