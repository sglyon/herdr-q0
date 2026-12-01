import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

test('real mod lifecycle: reactive status → atomic snapshot; commands reject stale mappings', async () => {
  let now=Date.now(), launchResult={code:0,stdout:"running",stderr:""};
  const context=vm.createContext({console,Date:{now:()=>now}});
  const saved=new Map(), files=new Map(), calls=[], errors=[], ids=[], launches=[];
  files.set("/herdr/mods/q0-agents/.bridge-config.json", JSON.stringify({python:"/repo/.venv/bin/python",launcher:"/repo/bridge_lifecycle.py"}));
  let deliver;
  const nativeAgents=[{address:'kenya/t1',status:'done',space_name:'API',title:'Fix'}];
  const nativeTerminals=[{address:'kenya/t1',state:'live',status:'done'}];
  const nativeMachines=[{name:'kenya',layout:'ready'}];
  const clicks=new Map();
  function node() {
    let proxy,own;
    proxy=new Proxy({}, {get(_target,name) {
      if(name==='when')return (condition,fn)=>condition?fn(proxy):proxy;
      if(name==='id')return id=>{ids.push(id);own=id;return proxy};
      if(name==='on_click')return fn=>{if(own)clicks.set(own,fn);return proxy};
      return ()=>proxy;
    }});return proxy;
  }
  const host={agents:()=>nativeAgents,terminals:()=>nativeTerminals,machines:()=>nativeMachines,
    focused:()=>({agent:'kenya/t1'}),theme:()=>({}),shared:k=>saved.get(k),setShared:(k,v)=>saved.set(k,v),
    exec:async (...args)=>{assert.ok(files.has("/herdr/mods/q0-agents/.state.json"));launches.push(args);return launchResult},
    appHome:()=>'/herdr',nextCommand:()=>new Promise(resolve=>{deliver=resolve}),run:(...args)=>calls.push(args),notify:()=>{},
    openOverlay:spec=>{calls.push(['openOverlay',spec]);return 'ov1'},closeOverlay:id=>calls.push(['closeOverlay',id]),placement:()=>null,
    readTextFile:async p=>files.get(p)??null,writeTextFile:async(p,text,expected)=>{
      assert.equal(files.get(p)??null,expected);files.set(p,text);
    }};
  let currentProps={},hidden=true,board=false;host.props=()=>currentProps;
  host.layout=()=>board?{id:'root',children:[]}
    :{id:'root',children:[{id:'panel',hidden,children:[{id:'panel-body',active:'q0-agents',children:[{id:'q0-agents'}]}]}]};
  const synthetic=(exports)=>new vm.SyntheticModule(Object.keys(exports),function(){for(const [k,v]of Object.entries(exports))this.setExport(k,v)},{context});
  const model=new vm.SourceTextModule(await readFile(new URL('../mod/model.js',import.meta.url),'utf8'),{context});
  await model.link(()=>{});await model.evaluate();
  const main=new vm.SourceTextModule(await readFile(new URL('../mod/main.js',import.meta.url),'utf8'),{context});
  await main.link(name=>name==='herdr'?synthetic(host):name==='./model.js'?model:
    name==='gpui-kit'?synthetic({View:class{},div:node}):synthetic({v_flex:node,h_flex:node}));
  await main.evaluate();
  let tick;
  const cx={timer:{every(_ms,fn){tick=fn}},spawn(fn){fn(cx).catch(e=>errors.push(e))},notify(){},stop_propagation(){}};
  const mod=new main.namespace.default();mod.init({},cx);mod.render(cx);
  // The panel copy only views: no second heartbeat or command consumer.
  let panelTimers=0;currentProps={view:'panel'};
  const view=new main.namespace.default();view.init({view:'panel'},{...cx,timer:{every(){panelTimers++}},spawn(){panelTimers++}});
  currentProps={};assert.equal(panelTimers,0);
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  tick(cx);await flush();
  let s=JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));
  assert.equal(s.slots[0].address,'kenya/t1');assert.equal(s.slots[0].state,'done');
  assert.equal(launches.length,1);
  assert.equal(launches[0][0],"/repo/.venv/bin/python");
  assert.deepEqual(Array.from(launches[0][1]),["/repo/bridge_lifecycle.py","ensure","--directory","/herdr/mods/q0-agents"]);
  const revision=s.revision;
  mod.render(cx);tick(cx);await flush();
  assert.equal(JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')).revision,revision);
  assert.ok(ids.includes('q0-toggle'));assert.ok(!ids.includes('show-1'));
  ids.length=0;view.render(cx);
  assert.ok(ids.includes('show-1'));assert.ok(!ids.includes('show-2'));assert.ok(!ids.includes('q0-toggle'));
  ids.length=0;nativeMachines[0].layout='unavailable';view.render(cx);
  assert.ok(!ids.includes('show-1'));
  // Seasonal art: a view-only copy whose lit key star/ornament focuses its agent; dark/unavailable ones do nothing.
  let treeTimers=0;currentProps={view:'art',style:'nativity'};
  const tree=new main.namespace.default();tree.init({},{...cx,timer:{every(){treeTimers++}},spawn(){treeTimers++}});
  currentProps={};assert.equal(treeTimers,0);
  clicks.clear();ids.length=0;tree.render(cx);
  assert.ok(ids.includes('ornament-1'));assert.ok(ids.includes('ornament-9'));assert.ok(!clicks.has('ornament-1'));
  nativeMachines[0].layout='ready';clicks.clear();tree.render(cx);
  assert.ok(clicks.has('ornament-1'));assert.ok(!clicks.has('ornament-2'));
  clicks.get('ornament-1')();assert.equal(JSON.stringify(calls),JSON.stringify([['agent.focus',{terminal:'kenya/t1'}]]));
  calls.length=0;view.render(cx);
  // ctrl-q → q0-agents.toggle opens our stack child, then closes the panel.
  deliver('toggle');await flush();
  assert.deepEqual(calls.map(c=>c[0]),['layout.select','layout.show']);assert.equal(calls[0][1].child,'q0-agents');
  hidden=false;calls.length=0;deliver('toggle');await flush();
  assert.equal(JSON.stringify(calls),JSON.stringify([['layout.hide',{id:'panel'}]]));calls.length=0;
  // A layout without the side panel (Board) shows the panel as a dialog; Ctrl-Q closes it again.
  board=true;deliver('toggle');await flush();
  assert.equal(calls[0][0],'openOverlay');assert.equal(calls[0][1].kind,'dialog');assert.equal(calls[0][1].props.view,'panel');
  assert.equal(saved.get('q0-agents.dialog'),'ov1');calls.length=0;deliver('toggle');await flush();
  assert.equal(JSON.stringify(calls),JSON.stringify([['closeOverlay','ov1']]));assert.equal(saved.get('q0-agents.dialog'),null);
  // Closed by Esc or a click beside it: the dialog copy forgets itself, so the next Ctrl-Q reopens.
  calls.length=0;deliver('toggle');await flush();currentProps={view:'panel',overlay:'ov1'};
  const dialog=new main.namespace.default();dialog.init({},cx);currentProps={};await dialog.close();
  assert.equal(saved.get('q0-agents.dialog'),null);calls.length=0;deliver('toggle');await flush();
  assert.equal(calls[0][0],'openOverlay');board=false;calls.length=0;saved.set('q0-agents.dialog',null);
  deliver(`select-${revision-1}-1`);await flush();assert.equal(calls.length,0);
  deliver(`select-${revision}-1`);await flush();assert.equal(calls[0][0],'agent.focus');
  nativeAgents[0].status='idle';mod.render(cx);tick(cx);await flush();
  s=JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));assert.equal(s.slots[0].state,'idle');
  deliver(`mode-${revision}-0`);await flush();
  // Reject before a render can refresh the instance's old cached enabled flag.
  deliver(`select-${revision+1}-1`);await flush();assert.equal(calls.length,1);
  mod.render(cx);tick(cx);await flush();
  s=JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));assert.equal(s.enabled,false);
  assert.equal(s.revision,revision+1);
  deliver(`select-${revision}-1`);await flush();assert.equal(calls.length,1);
  deliver('clear-1');await flush();mod.render(cx);tick(cx);await flush();
  s=JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));assert.equal(s.slots[0].address,'kenya/t1');
  // A new agent is assigned on its first native data update, with no user command.
  nativeAgents.push({address:'kenya/t2',status:'working',title:'New'});
  nativeTerminals.push({address:'kenya/t2',state:'live',status:'working'});
  mod.render(cx);tick(cx);await flush();
  s=JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));assert.equal(s.slots[1].address,'kenya/t2');
  nativeAgents.splice(1,1);nativeTerminals.splice(1,1);
  mod.render(cx);tick(cx);await flush();
  s=JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));assert.equal(s.slots[1].address,null);
  assert.ok([...files.keys()].every(p=>p.split('/').at(-1).startsWith('.')));
  assert.equal(launches.length,1); // Heartbeat ticks do not spawn a launcher each time.
  now+=5001;launchResult={code:1,stdout:"",stderr:"launcher unavailable"};
  tick(cx);await flush();
  assert.match(mod.lifecycleError,/launcher unavailable/);
  now+=5001;launchResult={code:0,stdout:"paused",stderr:""};
  tick(cx);await flush();assert.match(mod.lifecycleError,/paused/);
  assert.match(saved.get('q0-agents.status').text,/paused/); // Shared for the panel copy.
  now+=5001;launchResult={code:0,stdout:"started",stderr:""};
  tick(cx);await flush();assert.equal(mod.lifecycleError,"");
  assert.equal(launches.length,4); // A failed/exited bridge is retried; no overlapping launcher.
  assert.deepEqual(errors,[]);
});
