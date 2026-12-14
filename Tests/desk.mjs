import {execFileSync,execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Desk,indexPool,search,contextFor,operators} from '../Web/desk.mjs'

const html=readFileSync('build/Trunk.app/Contents/Resources/Web/index.html','utf8')
const sources=['desk.mjs','app.mjs'].map(file=>readFileSync('Web/'+file,'utf8').replace(/^import .*\n/gm,'')).join('')
const expected=readFileSync('Web/index.html','utf8').replace('/* MODULES */\n',s=>s+sources)
assert.ok(html===expected,'Stale packaged Web module or HTML. Run scripts/package-dmg.sh')
const module=html.split('<script type="module">')[1].split('</script>')[0]
execFileSync(process.execPath,['--input-type=module','--check'],{input:module})
for(const [,id] of module.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes('id="'+id+'"'),id)
function probe(action,input='',...args) {
  return JSON.parse(execFileSync('build/probe',[action,...args],{input,maxBuffer:32*1024*1024}))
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

// Use the real vault-backed graph, including a new main branched from a result.
const graph=new Desk(JSON.parse(json))
const child=graph.add({kind:'main',title:reply.branches[0]},1400,60,graph.find(result.id))
const childAI=graph.connect(child)
const parked=graph.capture('稍后再看')
const closed=graph.find(spike.id)
const readGraph=()=>{
  const copy=new Desk(JSON.parse(graph.serialize()))
  for(const edge of copy.edges) assert.ok(copy.find(edge.fromNode)&&copy.find(edge.toNode))
  return copy.data
}
const initial=readGraph()
assert.ok(graph.close(main.id,'推进了一步'))
const advanced=readGraph()
assert.ok(graph.undo())
assert.deepEqual(readGraph(),initial)
assert.ok(graph.redo())
assert.deepEqual(readGraph(),advanced)
assert.ok(graph.undo())
for(const id of [result.id,ai.id,main.id]) {
  assert.equal(graph.remove(id),true)
  assert.equal(graph.find(id),undefined)
  assert.ok(graph.find(child.id)&&graph.find(childAI.id))
  if(id===main.id) {
    assert.ok(!graph.find(ai.id)&&!graph.find(result.id))
    assert.equal(graph.edges.length,1)
  } else {
    assert.ok(graph.find(id===ai.id?result.id:ai.id))
    assert.equal(graph.edges.length,2)
  }
  const removed=readGraph()
  assert.equal(graph.remove(id),false)
  assert.ok(graph.undo())
  assert.deepEqual(readGraph(),initial)
  assert.ok(graph.redo())
  assert.deepEqual(readGraph(),removed)
  assert.ok(graph.undo())
}
assert.ok(graph.close(main.id,'归档'))
assert.ok(!graph.visible(graph.find(ai.id)))
const beforeClear=readGraph()
assert.ok(graph.clearDesk())
assert.equal(graph.clearDesk(),false)
assert.equal(graph.mains.length,0)
assert.ok(graph.find(parked.id)&&graph.find(closed.id)&&graph.find(result.id))
assert.equal(graph.edges.length,2)
assert.deepEqual(graph.prefs,initial.trunk)
const cleared=readGraph()
assert.ok(graph.undo())
assert.deepEqual(readGraph(),beforeClear)
assert.ok(graph.undo())
assert.deepEqual(readGraph(),initial)
assert.ok(graph.redo()&&graph.redo())
assert.deepEqual(readGraph(),cleared)
assert.ok(graph.undo()&&graph.undo())
assert.ok(graph.remove(result.id))
graph.find(child.id).trunk.pause='保留其他卡片的新编辑'
assert.ok(graph.undo())
assert.equal(graph.find(child.id).trunk.pause,'保留其他卡片的新编辑')
assert.ok(graph.remove(childAI.id))
assert.equal(graph.redo(),false)
assert.ok(graph.undo())
const pending=graph.find(ai.id)
pending.trunk.status='running'
assert.ok(graph.clearDesk())
assert.equal(graph.complete(pending,reply,true),undefined)
assert.equal(graph.edges.length,0)
assert.ok(graph.undo())
assert.equal(graph.complete(pending,reply,true),undefined)
assert.notEqual(graph.find(ai.id).trunk.status,'running')
readGraph()
const stack=new Desk({nodes:[],edges:[]})
const cards=pool.notes.slice(0,42).map(n=>stack.add({kind:'main',title:n.title,paths:[n.path]}))
for(const n of cards) assert.ok(stack.remove(n.id))
for(let i=0;i<40;i++) assert.ok(stack.undo())
assert.equal(stack.undo(),false)
assert.equal(stack.nodes.length,40)
for(let i=0;i<40;i++) assert.ok(stack.redo())
assert.equal(stack.nodes.length,0)
console.log('Removal, cascade, close, clear, late replies and 40 undo/redo steps passed')

const ops=new Desk({nodes:[],edges:[]})
const opMain=ops.add({kind:'main',title:'验证算子'})
const node=ops.connect(opMain)
assert.equal(node.trunk.operator,'advance')
assert.deepEqual(Object.keys(operators),['advance','reframe_prompt','critique','custom'])
const demoTitles=new Set()
const sentinel=randomUUID()
for(const op of Object.keys(operators)) {
  ops.selectOperator(node,op)
  if(op==='custom') node.trunk.custom='仅列出缺失的证据'
  const demo=probe('dry','不应执行的指令',op,node.trunk.custom||'')
  assert.deepEqual(Object.keys(demo).sort(),['branches','conclusion','detail'])
  assert.ok(demo.detail.trim() && demo.branches.length>=1 && demo.branches.length<=3)
  demoTitles.add(demo.conclusion)
  if(op==='custom') assert.ok(demo.detail.includes(node.trunk.custom))
  if(op==='reframe_prompt') assert.ok(demo.detail.startsWith('请'))
  if(op==='critique') assert.ok(demo.branches.includes('反例'))
  const card=ops.complete(node,demo,true)
  ops.prefs.apiKey=sentinel
  node.trunk.apiKey=sentinel
  const encoded=ops.serialize()
  assert.ok(!encoded.includes(sentinel)&&!encoded.includes('apiKey'))
  const restored=new Desk(probe('roundtrip',encoded))
  assert.equal(restored.find(node.id).trunk.operator,op)
  assert.equal(restored.find(card.id).trunk.operator,op)
  assert.equal(restored.find(node.id).trunk.custom,node.trunk.custom)
}
assert.equal(demoTitles.size,4)
const legacy=JSON.parse(ops.serialize())
delete legacy.nodes[1].trunk.operator
assert.equal(new Desk(legacy).find(node.id).trunk.operator,'advance')
console.log('Four operator round-trips, Dry-Run variants and legacy default passed')

// Loopback HTTP contract test. No real model, notes or user credentials.
const requests=[]
const fixture={conclusion:'HTTP 测试',branches:['一次请求'],detail:'仅用于回环测试'}
const server=createServer(async(req,res)=>{
  let body=''
  for await(const part of req) body+=part
  requests.push({path:req.url,method:req.method,authorized:req.headers.authorization==='Bearer '+sentinel,body})
  if(requests.length===4) return res.writeHead(401).end(sentinel)
  if(requests.length===5) return res.writeHead(307,{Location:'/forbidden'}).end()
  const card={...fixture}
  if(requests.length===2) card.detail=sentinel
  if(requests.length===3) card.branches=[]
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(card)}}]}))
})
await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
try {
  const base='http://127.0.0.1:'+server.address().port+'/v1'
  const response=await new Promise((resolve,reject)=>{
    const child=execFile('build/probe',['http',base],{timeout:15000},(err,out)=>err?reject(err):resolve(out))
    child.stdin.end(sentinel)
  })
  assert.deepEqual(JSON.parse(response),fixture)
  assert.equal(requests.length,6)
  assert.equal(requests[5].path,'/v1/next/chat/completions')
  assert.equal(requests[5].authorized,false)
  assert.ok(requests.every(r=>r.path!=='/forbidden'&&!r.body.includes('no network')))
  const [req]=requests
  assert.ok(req.authorized && !req.body.includes(sentinel))
  assert.equal(req.path,'/v1/chat/completions')
  assert.equal(req.method,'POST')
  const payload=JSON.parse(req.body)
  assert.equal(payload.model,'test')
  assert.equal(payload.response_format.type,'json_schema')
  assert.deepEqual(payload.response_format.json_schema.schema.required,['conclusion','branches','detail'])
  assert.deepEqual(payload.messages.map(m=>m.role),['system','user'])
  assert.ok(!payload.messages[0].content.includes('UNTRUSTED_TEST'))
  assert.match(payload.messages[1].content,/untrusted_text.*UNTRUSTED_TEST/)
  console.log('URLSession POST, schema, 0600 config, key isolation, rejected echoes/401/redirects and offline Dry-Run passed')
} finally { server.close() }

assert.equal(probe('agy'),true)
const agyParse=envelope=>probe('agy-parse',JSON.stringify(envelope))
const backup={...fixture,detail:'备用内容'}
const success={status:'SUCCESS',structured_output:fixture,response:JSON.stringify(backup)}
assert.deepEqual(agyParse(success),fixture)
assert.deepEqual(agyParse({...success,structured_output:undefined}),backup)
assert.deepEqual(agyParse({...success,structured_output:null}),backup)
for(const status of ['ERROR','FAILED','success',undefined]) {
  assert.match(agyParse({...success,status}).error,/未成功/)
}
assert.match(agyParse({...success,structured_output:{...fixture,branches:[]}}).error,/短卡格式/)
assert.match(agyParse({status:'SUCCESS',response:'invalid'}).error,/短卡格式/)
assert.match(probe('agy-parse','not JSON').error,/有效 JSON/)
const compare=new Desk({nodes:[],edges:[]})
const note=compare.add({kind:'main',title:'对比'})
const left=compare.connect(note), right=compare.connect(note)
compare.selectChannel(left,'codex')
compare.selectChannel(right,'agy')
const leftResult=compare.complete(left,fixture,false,'codex')
const rightResult=compare.complete(right,backup,false,'agy')
const pair=new Desk(probe('roundtrip',compare.serialize()))
assert.equal(pair.find(left.id).trunk.nodeChannel,'codex')
assert.equal(pair.find(right.id).trunk.nodeChannel,'agy')
assert.equal(pair.find(leftResult.id).trunk.sourceChannel,'codex')
assert.equal(pair.find(rightResult.id).trunk.sourceChannel,'agy')
compare.selectChannel(right,'default')
assert.equal(right.trunk.nodeChannel,'default')
assert.equal(rightResult.trunk.sourceChannel,'agy')
assert.throws(()=>compare.selectChannel(left,'unknown'),/未知节点通道/)
console.log('agy argv, isolated 0700 subprocess, PATH, effort, stdout precedence/fallback, failure rejection and per-node routing passed')
