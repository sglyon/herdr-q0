#!/usr/bin/env python3
"""Install only our personal mod; validate before cloning a layout. Never flashes."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from install_sidebar import install_sidebar, sidebar_layout
from q0_layout import STYLES, mount, owns, q0_keys, q0_layout, styled_layout

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--app-path', type=Path, help='Herdr.app bundle for foreground activation')
parser.add_argument('--layouts', nargs='+', default=[], metavar='NAME',
                    help='other personal layouts (layouts/NAME.json) to give the Q0 button, e.g. board')
args=parser.parse_args()
root=Path(__file__).resolve().parent
python=root/'.venv/bin/python'
cli=shutil.which('herdr-app')
choices=[Path.home()/'Applications/Herdr.app',Path('/Applications/Herdr.app')]
app=args.app_path.expanduser().resolve() if args.app_path else next((p for p in choices if p.exists()),None)
if not python.exists() or not cli or app is None or not app.exists():
    raise SystemExit('Create .venv, install herdr-app, and supply --app-path if Herdr.app is not in an Applications folder')
home=Path(os.environ.get('HERDR_APP_HOME',str(Path.home()/'.config/herdr-app'))).expanduser()
(root/'backups').mkdir(exist_ok=True)
installed=home/'installed.json'
shipped=json.loads(installed.read_text()) if installed.exists() else {}
for name in args.layouts:
    if f'layout:{name}' in shipped or not (home/'layouts'/f'{name}.json').exists():
        raise SystemExit(f'{name} is not a personal layout; Herdr replaces its own layouts, so clone one first '
                         f'(herdr-app do layout.clone \'{{"name":"{name}","as":"my-{name}"}}\')')
dest=home/'mods/q0-agents'
if dest.exists() and not (dest/'q0-owner.json').exists():
    raise SystemExit('Refusing to replace an existing unrelated q0-agents mod')
dest.mkdir(parents=True,exist_ok=True)
for name in ['main.js','model.js','mod.json']:
    shutil.copy2(root/'mod'/name,dest/name)
config={'python':str(python),'launcher':str(root/'bridge_lifecycle.py'),
        'arguments':[str(python),str(root/'bridge.py'),'--directory',str(dest),
                     '--app-cli',str(cli),'--app-path',str(app)]}
(dest/'.bridge-config.json').write_text(json.dumps(config))
(dest/'.bridge-config.json').chmod(0o600)
runtime=dest/'.state.json'
runtime.touch(mode=0o600,exist_ok=True)
runtime.chmod(0o600)
(dest/'q0-owner.json').write_text(json.dumps({'source':str(root),'version':1}))
subprocess.run(['herdr-app','check',str(dest)],check=True)
install_sidebar(root, home)
status=json.loads(subprocess.check_output(['herdr-app','status']))
name='q0-agents'
layout=home/'layouts'/f'{name}.json'
if layout.exists():
    if not owns(json.loads(layout.read_text())):
        raise SystemExit('Refusing to replace an unrelated q0-agents layout')
    subprocess.run(['herdr-app','do','layout.switch','--name',name],check=True)
else:
    (root/'backups'/'herdr-before-install.json').write_text(json.dumps(status,indent=2)+'\n')
    subprocess.run(['herdr-app','do','layout.clone',json.dumps({'name':'main','as':name})],check=True)
data=json.loads(layout.read_text())
decorated=q0_layout(sidebar_layout(data))
if decorated != data:
    subprocess.run(['herdr-app','do','layout.set',json.dumps({'layout':decorated})],check=True)
for style in STYLES:
    name=f'q0-{style}'
    target=home/'layouts'/f'{name}.json'
    if target.exists() and not owns(json.loads(target.read_text())):
        print(f'Skipped the {name} layout: an unrelated layout has that name')
        continue
    (home/'themes').mkdir(exist_ok=True)
    shutil.copy2(root/'variants'/style/'theme.json', home/'themes'/f'{name}.json')
    shutil.copy2(root/'variants'/style/'preview.svg', home/'layouts'/f'{name}.svg')
    text=json.dumps(styled_layout(decorated,style),indent=2)+'\n'
    if not target.exists() or target.read_text() != text:
        target.write_text(text)
    if status.get('layout') == name:
        subprocess.run(['herdr-app','do','layout.switch','--name',name],check=True)
for name in args.layouts:
    path=home/'layouts'/f'{name}.json'
    current=json.loads(path.read_text())
    if mount(current) != current:
        path.write_text(json.dumps(mount(current),indent=2)+'\n')
keys_path=home/'keys.json'
keys=json.loads(keys_path.read_text()) if keys_path.exists() else {}
if q0_keys(keys,args.layouts) != keys:
    keys_path.write_text(json.dumps(q0_keys(keys,args.layouts),indent=2)+'\n')
print('Installed Q0 controller, Agents sidebar badges, and the q0-holiday/q0-nativity layouts'
      + (f'; added Q0 to {", ".join(args.layouts)}' if args.layouts else '') + '. Shipped files unchanged. No firmware flashed.')
