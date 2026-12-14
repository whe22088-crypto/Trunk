const mainHeight = 252
export const operators=Object.freeze({
  advance:'推进下一步',reframe_prompt:'重构我的 Prompt',critique:'找反例与盲区',custom:'自定义指令'
})
export const nodeChannels=Object.freeze({default:'跟随默认',codex:'Codex',agy:'反重力'})
function setOperator(n,op) {
  if(!Object.hasOwn(operators,op)) throw Error('未知提示词算子')
  n.trunk.operator=op
  n.height=op==='custom'?260:216
}
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2,'0')).join('')

export function search(notes, query) {
  const words = query.trim().toLowerCase().split(/\s+/)
  return notes.filter(note => words.every(w => note.index.includes(w)))
}

export function indexPool(pool) {
  for (const n of pool.notes) n.index = (n.path + '\n' + n.raw).toLowerCase()
  pool.notes.reverse()
  return new Map(pool.notes.map(n => [n.path,n]))
}

export class Desk {
  undoStack=[]
  redoStack=[]
  constructor(data) {
    const ids = new Set()
    for (const n of data.nodes) {
      if (ids.has(n.id) || n.type !== 'text' || !n.trunk || ![n.x,n.y,n.width,n.height].every(Number.isInteger))
        throw Error('无法识别画布节点')
      ids.add(n.id)
      if (n.trunk.kind==='main') n.height=Math.max(mainHeight,n.height)
      if (n.trunk.kind==='ai') setOperator(n,n.trunk.operator??'advance')
      if (n.trunk.status === 'running') n.trunk.status = '上次运行中断，请重试'
    }
    for (const e of data.edges) {
      if (!ids.has(e.fromNode) || !ids.has(e.toNode)) throw Error('连线缺少节点')
    }
    this.data = data
    this.prefs = data.trunk ??= {aliases:{},ignored:[],collapsed:false,theme:'auto',dry:true}
  }
  get nodes() { return this.data.nodes }
  get edges() { return this.data.edges }
  get mains() { return this.nodes.filter(n => n.trunk.kind==='main' && !n.trunk.closed) }
  find(id) { return this.nodes.find(n => n.id === id) }
  parent(n) { return this.find(this.edges.find(e => e.toNode===n.id)?.fromNode) }
  // Keep history local to this session. Snapshot only the affected records:
  // unrelated edits, preferences and concurrent AI replies must survive undo.
  record(change) {
    this.redoStack.length=0
    this.undoStack.push(change)
    if(this.undoStack.length>40) this.undoStack.shift()
    return true
  }
  remove(id) {
    const n=this.find(id)
    if(!n || !this.visible(n)) return false
    const ids=new Set([id])
    if(n.trunk.kind==='main') {
      for(const {id:child,trunk:t} of this.nodes) {
        if(t.root===id && ['ai','result'].includes(t.kind)) ids.add(child)
      }
    }
    return this.drop(ids)
  }
  clearDesk() {
    return this.drop(new Set(this.nodes.filter(n=>this.visible(n)).map(n=>n.id)))
  }
  drop(ids) {
    if(!ids.size) return false
    const nodes=[],edges=[]
    this.nodes.forEach((n,i)=>{if(ids.has(n.id)) nodes.push([i,n])})
    this.edges.forEach((e,i)=>{if(ids.has(e.fromNode)||ids.has(e.toNode)) edges.push([i,e])})
    const snapshot=structuredClone({nodes,edges})
    const redo=()=>{
      this.data.nodes=this.nodes.filter(n=>!ids.has(n.id))
      this.data.edges=this.edges.filter(e=>!ids.has(e.fromNode)&&!ids.has(e.toNode))
    }
    const undo=()=>{
      const saved=structuredClone(snapshot)
      for(const [i,n] of saved.nodes) {
        if(n.trunk.status==='running') n.trunk.status='已移出过，请重新运行'
        this.nodes.splice(i,0,n)
      }
      for(const [i,e] of saved.edges) this.edges.splice(i,0,e)
    }
    redo()
    return this.record({undo,redo})
  }
  close(id,reason) {
    const n=this.find(id)
    if(!n || n.trunk.closed===reason) return false
    const fields=reason==='推进了一步'?['steps','progress']:['closed']
    const before=Object.fromEntries(fields.map(key=>[key,n.trunk[key]]))
    const after=reason==='推进了一步'
      ? {steps:(before.steps||0)+1,progress:[...(before.progress||[]),{at:new Date().toISOString(),pause:n.trunk.pause||''}]}
      : {closed:reason}
    const apply=values=>{
      const t=this.find(id).trunk
      for(const key of fields) {
        if(values[key]===undefined) delete t[key]
        else t[key]=values[key]
      }
    }
    apply(after)
    return this.record({undo:()=>apply(before),redo:()=>apply(after)})
  }
  undo() {
    const change=this.undoStack.pop()
    if(!change) return false
    change.undo()
    this.redoStack.push(change)
    return true
  }
  redo() {
    const change=this.redoStack.pop()
    if(!change) return false
    change.redo()
    this.undoStack.push(change)
    return true
  }
  visible(n) {
    if (n.trunk.closed || n.trunk.kind==='spike') return false
    return n.trunk.kind==='main' || !!this.mains.find(m => m.id===n.trunk.root)
  }
  label(t) { return t.topic ? this.prefs.aliases[t.topic] || t.topic : t.title }
  capture(text) {
    const title=text.trim()
    if (!title) return
    this.prefs.folded=false
    return this.add({kind:'spike',title})
  }
  serialize() {
    for (const n of this.nodes) {
      const t=n.trunk
      n.text = [this.label(t), t.pause, ...(t.branches||[]), t.detail, t.closed, ...(t.paths||[]).map(p=>'[['+p+']]')].filter(Boolean).join('\n\n')
    }
    return JSON.stringify(this.data,(key,value)=>key.toLowerCase()==='apikey'?undefined:value)
  }
  place(n,x,y) {
    n.x=Math.max(24,Math.round(x))
    n.y=Math.max(24,Math.round(y))
    while (this.nodes.some(o => o!==n && this.visible(o) &&
      n.x < o.x+o.width+36 && n.x+n.width+36 > o.x &&
      n.y < o.y+o.height+30 && n.y+n.height+30 > o.y)) n.y+=48
  }
  add(t,x=44,y=54,source=null) {
    if(source && this.find(source.id)!==source) return
    this.redoStack.length=0
    const [width,height] = {main:[284,mainHeight],ai:[216,216],result:[288,240],spike:[284,130]}[t.kind]
    const n={id:uid(),type:'text',x:0,y:0,width,height,text:t.title,trunk:t}
    if(t.kind==='ai') setOperator(n,t.operator??'advance')
    if (source) {
      if (t.kind!=='main') t.root=source.trunk.kind==='main'?source.id:source.trunk.root
      this.data.edges.push({id:uid(),fromNode:source.id,toNode:n.id,fromSide:'right',toSide:'left',toEnd:'arrow',color:'#38BDF8'})
    }
    this.place(n,x,y)
    this.nodes.push(n)
    return n
  }
  merge(n,x,y) {
    this.redoStack.length=0
    n.trunk.kind='main'
    n.height=mainHeight
    delete n.trunk.closed
    this.place(n,x,y)
  }
  selectOperator(n,op) {
    if(n.trunk.kind!=='ai'||n.trunk.status==='running') return
    setOperator(n,op)
    n.trunk.status='ready'
    this.redoStack.length=0
  }
  selectChannel(n,channel) {
    if(n.trunk.kind!=='ai'||n.trunk.status==='running') return
    if(!Object.hasOwn(nodeChannels,channel)) throw Error('未知节点通道')
    n.trunk.nodeChannel=channel
    n.trunk.status='ready'
    this.redoStack.length=0
  }
  connect(n,x=n.x+n.width+72,y=n.y+18) {
    return this.add({kind:'ai',title:'AI 推进',status:'ready'},x,y,n)
  }
  complete(ai,answer,dry,channel) {
    if(this.find(ai.id)!==ai) return
    if (!answer.conclusion?.trim() || !Array.isArray(answer.branches) || typeof answer.detail!=='string') throw Error('结果格式不完整')
    const t={kind:'result',operator:ai.trunk.operator,title:answer.conclusion.trim(),branches:answer.branches.filter(s=>typeof s==='string'&&s.trim()).slice(0,3),detail:answer.detail,dry}
    if(channel && !dry) t.sourceChannel=channel
    ai.trunk.status='done'
    return this.add(t,ai.x+ai.width+72,ai.y-28,ai)
  }
}

export function contextFor(t, label, library) {
  const notes=(t.paths||[]).map(p=>library.get(p)).filter(Boolean)
  if (t.paths?.length && !notes.length) throw Error('未找到来源手记，请检查手记池')
  const limit=Math.floor(12500/Math.max(1,notes.length))
  return [label, '暂停签 / 下一步：'+(t.pause||'请建议下一步'), t.detail||'',
          ...notes.map(n=>n.day+' '+n.title.slice(0,70)+'\n'+n.body.slice(0,limit))].join('\n\n')
}
