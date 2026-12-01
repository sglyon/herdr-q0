#!/usr/bin/env python3
"""Install only our personal mod; validate before cloning a layout. Never flashes."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from install_sidebar import install_sidebar, sidebar_layout
from q0_layout import HOLIDAY, TREE, find, holiday_layout, owns, q0_keys, q0_layout

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--app-path', type=Path, help='Herdr.app bundle for foreground activation')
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
holiday=home/'layouts'/f'{HOLIDAY}.json'
if holiday.exists() and find(json.loads(holiday.read_text()), TREE)[0] is None:
    print(f'Skipped the holiday layout: an unrelated {HOLIDAY} layout exists')
else:
    (home/'themes').mkdir(exist_ok=True)
    shutil.copy2(root/'holiday/theme.json', home/'themes'/f'{HOLIDAY}.json')
    shutil.copy2(root/'holiday/preview.svg', home/'layouts'/f'{HOLIDAY}.svg')
    text=json.dumps(holiday_layout(decorated),indent=2)+'\n'
    if not holiday.exists() or holiday.read_text() != text:
        holiday.write_text(text)
    if status.get('layout') == HOLIDAY:
        subprocess.run(['herdr-app','do','layout.switch','--name',HOLIDAY],check=True)
keys_path=home/'keys.json'
keys=json.loads(keys_path.read_text()) if keys_path.exists() else {}
if q0_keys(keys) != keys:
    keys_path.write_text(json.dumps(q0_keys(keys),indent=2)+'\n')
print('Installed Q0 controller, Agents sidebar badges, and the q0-holiday layout. Shipped files unchanged. No firmware flashed.')
