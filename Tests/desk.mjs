import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Desk,indexPool,search,contextFor} from '../Web/desk.mjs'

const html=readFileSync('build/Trunk.app/Contents/Resources/Web/index.html','utf8')
const sources=['desk.mjs','app.mjs'].map(file=>readFileSync('Web/'+file,'utf8').replace(/^import .*\n/gm,'')).join('')
const expected=readFileSync('Web/index.html','utf8').replace('/* MODULES */\n',s=>s+sources)
assert.ok(html===expected,'Stale packaged Web module or HTML. Run scripts/package-dmg.sh')
const module=html.split('<script type="module">')[1].split('</script>')[0]
execFileSync(process.execPath,['--input-type=module','--check'],{input:module})
for(const [,id] of module.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes('id="'+id+'"'),id)
function probe(action,input='') {
  return JSON.parse(execFileSync('build/probe',[action],{input,maxBuffer:32*1024*1024}))
}
const pool=probe('pool'),library=indexPool(pool)
assert.ok(pool.notes.length>450)
assert.equal(pool.themes.length,5)
assert.equal(search(pool.notes,'').length,pool.notes.length)
const query='Claude'
const hits=search(pool.notes,query)
const bodyOnly=hits.filter(n=>n.body.includes(query)&&!n.path.includes(query)&&!n.title.includes(query))
assert.ok(bodyOnly.length)
console.log('notes',pool.notes.length,'themes',pool.themes.length,'Claude hits',hits.length,'body-only',bodyOnly.length)
const desk=new Desk({nodes:[],edges:[]})
assert.equal(desk.mains.length,0)
assert.ok(desk.prefs.dry)
const [first,second]=pool.themes
desk.prefs.ignored.push(first.name)
desk.prefs.aliases[second.name]='我的母题'
const main=desk.add({kind:'main',title:second.name,topic:second.name,paths:second.paths,pause:'先找反例'})
desk.add({kind:'main',title:hits[0].title,paths:[hits[0].path]})
assert.equal(desk.capture('   '),undefined)
const spike=desk.capture('  支线  ')
assert.equal(desk.label(spike.trunk),'支线')
assert.equal(new Desk(JSON.parse(desk.serialize())).find(spike.id).trunk.title,'支线')
assert.equal(desk.mains.length,2)
desk.merge(spike,50,50)
assert.equal(spike.height,main.height)
assert.equal(desk.mains.length,3)
spike.trunk.closed='已解决'
const ai=desk.connect(main)
const input=contextFor(main.trunk,desk.label(main.trunk),library)
assert.ok(input.includes(main.trunk.pause))
const start=Date.now()
const reply=probe('dry',input)
const result=desk.complete(ai,reply,true)
assert.ok(result.x>ai.x&&ai.x>main.x)
assert.equal(result.trunk.branches.length,3)
assert.ok(result.trunk.detail.includes('先找反例'))
console.log('Dry-Run',Date.now()-start,'ms, branches',result.trunk.branches.length)
const json=desk.serialize()
const loaded=probe('roundtrip',json)
assert.deepEqual(loaded,JSON.parse(json))
const reopened=new Desk(loaded)
assert.equal(reopened.label(reopened.find(main.id).trunk),'我的母题')
assert.ok(reopened.prefs.ignored.includes(first.name))
assert.equal(reopened.mains.length,2)
assert.equal(reopened.parent(reopened.parent(reopened.find(result.id))).id,main.id)
assert.equal(new Set([...loaded.nodes,...loaded.edges].map(o=>o.id)).size,loaded.nodes.length+loaded.edges.length)
console.log('Desk.canvas roundtrip',loaded.nodes.length,'nodes',loaded.edges.length,'edges')
const branch=desk.add({kind:'main',title:result.trunk.branches[0]},result.x+350,result.y,result)
const next=desk.connect(branch)
main.trunk.closed='归档'
assert.ok(!desk.visible(ai)&&!desk.visible(result))
assert.ok(desk.visible(branch)&&desk.visible(next))
next.trunk.status='running'
const restart=new Desk(JSON.parse(desk.serialize()))
assert.match(restart.find(next.id).trunk.status,/中断/)
