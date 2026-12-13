const mainHeight = 252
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
  constructor(data) {
    const ids = new Set()
    for (const n of data.nodes) {
      if (ids.has(n.id) || n.type !== 'text' || !n.trunk || ![n.x,n.y,n.width,n.height].every(Number.isInteger))
        throw Error('无法识别画布节点')
      ids.add(n.id)
      if (n.trunk.kind==='main') n.height=Math.max(mainHeight,n.height)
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
    return JSON.stringify(this.data)
  }
  place(n,x,y) {
    n.x=Math.max(24,Math.round(x))
    n.y=Math.max(24,Math.round(y))
    while (this.nodes.some(o => o!==n && this.visible(o) &&
      n.x < o.x+o.width+36 && n.x+n.width+36 > o.x &&
      n.y < o.y+o.height+30 && n.y+n.height+30 > o.y)) n.y+=48
  }
  add(t,x=44,y=54,source=null) {
    const [width,height] = {main:[284,mainHeight],ai:[216,166],result:[288,240],spike:[284,130]}[t.kind]
    const n={id:uid(),type:'text',x:0,y:0,width,height,text:t.title,trunk:t}
    if (source) {
      if (t.kind!=='main') t.root=source.trunk.kind==='main'?source.id:source.trunk.root
      this.data.edges.push({id:uid(),fromNode:source.id,toNode:n.id,fromSide:'right',toSide:'left',toEnd:'arrow',color:'#38BDF8'})
    }
    this.place(n,x,y)
    this.nodes.push(n)
    return n
  }
  merge(n,x,y) {
    n.trunk.kind='main'
    n.height=mainHeight
    delete n.trunk.closed
    this.place(n,x,y)
  }
  connect(n,x=n.x+n.width+72,y=n.y+28) {
    return this.add({kind:'ai',title:'AI 推进',status:'ready'},x,y,n)
  }
  complete(ai,answer,dry) {
    if (!answer.conclusion?.trim() || !Array.isArray(answer.branches) || typeof answer.detail!=='string') throw Error('结果格式不完整')
    const t={kind:'result',title:answer.conclusion.trim(),branches:answer.branches.filter(s=>typeof s==='string'&&s.trim()).slice(0,3),detail:answer.detail,dry}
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
