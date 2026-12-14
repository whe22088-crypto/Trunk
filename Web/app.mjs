import {Desk, indexPool, search, contextFor, operators, nodeChannels} from './desk.mjs'

const $ = id => document.getElementById(id)
const view=$('viewport'), world=$('world')
const bridge=(action,params={})=>window.webkit.messageHandlers.trunk.postMessage({action,...params})
let desk, prefs, pool, library=new Map(), gesture, dragItem, toastTimer, scrollTimer, saveID=0
let selected=null
let provider=null
const channelName=(channel=provider?.channel)=>channel==='compatible'?provider.model:channel==='agy'?'本机反重力':'本机 Codex'
const byId=id=>desk.find(id)
const point=e=>({x:e.clientX-world.getBoundingClientRect().left,y:e.clientY-world.getBoundingClientRect().top})
const system=matchMedia('(prefers-color-scheme: dark)')
function el(tag,cls='',text='') {
  const a=document.createElement(tag)
  a.className=cls
  a.textContent=text
  return a
}
function button(text,fn,cls='',title='') {
  const b=el('button',cls,text)
  b.type='button'
  b.onclick=fn
  if(title) b.title=title
  return b
}
function notify(text,undoable=false) {
  $('message').textContent=text
  if(undoable) $('message').append(' · ',button('撤销',()=>historyStep(false),'undo','⌘Z'))
  $('message').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('message').hidden=true,undoable?6500:4200)
}
function selectCard(id) {
  if(selected) $(selected)?.classList.remove('selected')
  selected=id
  if(id) $(id)?.classList.add('selected')
}
function afterChange(message) {
  desk.undoStack.at(-1).viewport=[view.scrollLeft,view.scrollTop]
  $('drawer').hidden=true
  selectCard(null)
  commit()
  notify(message,true)
}
function removeCard(id) {
  if(!gesture && desk.remove(id)) afterChange('已移出桌面（原手记未受影响）')
}
function historyStep(redo) {
  if(gesture) return
  const entry=(redo?desk.redoStack:desk.undoStack).at(-1)
  if(!(redo?desk.redo():desk.undo())) return
  $('drawer').hidden=true
  selectCard(null)
  commit()
  if(entry.viewport) view.scrollTo(...entry.viewport)
  notify(redo?'已重做':'已撤销',redo)
}
async function save() {
  const id=++saveID
  try {
    await bridge('save',{json:desk.serialize()})
    if(id===saveID) {
      $('saved').textContent=''
      $('saved').className=''
    }
  } catch(e) {
    $('saved').textContent='保存失败 · 重试'
    $('saved').className='error'
    notify(String(e))
  }
}
function appearance() {
  $('pool').hidden=prefs.collapsed
  $('pocket').hidden=!!prefs.folded
  $('fold').textContent=prefs.folded?'展开':'收起'
  document.documentElement.dataset.theme=prefs.theme==='auto'?(system.matches?'dark':'light'):prefs.theme
  $('mode').textContent={auto:'跟随系统',light:'浅瓷',dark:'深炭'}[prefs.theme]
}
function reveal(n) {
  const left=Math.min(n.x-24,Math.max(view.scrollLeft,n.x+n.width+42-view.clientWidth))
  const top=Math.min(n.y-64,Math.max(view.scrollTop,n.y+n.height+32-view.clientHeight))
  view.scrollTo({left,top})
}
function commit(n) {
  render()
  if(n) reveal(n)
  save()
}
function place(t,p) {
  const n=desk.add(t,p?.x??view.scrollLeft+48,p?.y??view.scrollTop+80)
  commit(n)
}
function sourceButton(t,cls) {
  const b=button('',()=>place(t()),cls,'点击或拖到桌面')
  b.draggable=true
  b.ondragstart=e=>{
    dragItem=t()
    e.dataTransfer.effectAllowed='copy'
    e.dataTransfer.setData('text/plain','Trunk')
  }
  b.ondragend=()=>{dragItem=null}
  return b
}
function themes() {
  $('themes').replaceChildren()
  $('restore').hidden=!prefs.ignored.length
  for (const {name,paths,days} of pool.themes) {
    if(prefs.ignored.includes(name)) continue
    const row=el('div','topic')
    const b=sourceButton(()=>({kind:'main',topic:name,title:name,paths}),'')
    b.append(el('span','cut',prefs.aliases[name]||name),el('small','',paths.length))
    b.title=name+' · '+days+' 天复现 · 点击或拖入'
    const rename=button('✎',()=>{
      const input=el('input')
      input.value=prefs.aliases[name]||name
      input.maxLength=48
      input.onkeydown=e=>{
        if(e.isComposing) return
        if(e.key==='Escape') {input.onblur=null;themes()}
        if(e.key==='Enter') input.blur()
      }
      input.onblur=()=>{
        prefs.aliases[name]=input.value.trim()||name
        themes()
        commit()
      }
      row.replaceChildren(input)
      input.select()
      input.focus()
    },'','重命名')
    row.append(b,rename,button('×',()=>{prefs.ignored.push(name);themes();save()},'','忽略此母题'))
    $('themes').append(row)
  }
}
function results() {
  const q=$('search').value
  const matches=search(pool.notes,q)
  $('hits').textContent=q?'搜索结果 · '+matches.length:'最近手记'
  const list=$('notes')
  list.replaceChildren()
  let i=0
  function more() {
    const end=Math.min(matches.length,i+30)
    for(;i<end;i++) {
      const note=matches[i]
      const b=sourceButton(()=>({kind:'main',title:note.title,paths:[note.path]}),'source')
      b.append(document.createTextNode(note.title),el('small','cut',note.day+'  ·  '+note.path.split('/')[0]))
      b.title=note.path
      list.append(b)
    }
    if(i<matches.length) list.append(button('显示更多',e=>{e.target.remove();more()}))
  }
  more()
  list.scrollTop=0
}
function openDrawer(title) {
  $('copy').hidden=true
  $('copy').onclick=null
  $('heading').textContent=title
  $('drawer').hidden=false
  $('detail').replaceChildren()
  $('detail').scrollTop=0
  return $('detail')
}
function inspect(n,branch) {
  const t=n.trunk
  const area=openDrawer(t.kind==='result'?operators[t.operator]||'推进详情':'来源检视')
  const full=t.detail || (t.paths||[]).map(p=>library.get(p)?.raw).filter(Boolean).join('\n\n') || desk.label(t)
  $('copy').hidden=false
  $('copy').onclick=async()=>{
    try { notify(await bridge('copy',{text:full})?'已复制全文':'复制失败') }
    catch { notify('复制失败') }
  }
  area.append(el('h3','',desk.label(t)))
  if(branch) {
    area.append(el('p','',branch),button('从这里展开主干 ↗',()=>{
      const m=desk.add({kind:'main',title:branch,detail:t.title+'\n'+t.detail},n.x+n.width+72,n.y,n)
      $('drawer').hidden=true
      commit(m)
    }),button('暂存到枝叶角',()=>{spike(branch);$('drawer').hidden=true}))
  }
  if(t.detail) area.append(el('p','',t.detail))
  for(const step of (t.progress||[]).slice().reverse()) {
    area.append(el('small','',new Date(step.at).toLocaleString()),el('p','',step.pause||'推进了一步'))
  }
  for(const path of t.paths||[]) {
    const note=library.get(path)
    const fold=el('details')
    fold.open=t.paths.length===1
    fold.append(el('summary','',note?.title||path),el('small','',path),el('p','',note?.raw||'来源暂不可用'))
    area.append(fold)
  }
}
function closeNode(n,reason) {
  if(desk.close(n.id,reason)) afterChange(reason==='推进了一步'?'已记录推进 · 主干保留在桌面':'已收口 · '+reason)
}
function spike(title) {
  if(!desk.capture(title)) return false
  commit()
  $('spikes').scrollTop=0
  return true
}
function renderSpikes() {
  const spikes=desk.nodes.filter(n=>n.trunk.kind==='spike'&&!n.trunk.closed)
  $('spikeCount').textContent=spikes.length||''
  $('spikes').replaceChildren()
  for(const n of spikes.reverse()) {
    const row=el('div','spike')
    row.append(el('p','ideaText',desk.label(n.trunk)))
    const actions=el('div','row')
    actions.append(button('合入主干',()=>{
      desk.merge(n,view.scrollLeft+48,view.scrollTop+80)
      commit(n)
    }),button('收口关闭',()=>closeNode(n,'关闭')))
    row.append(actions)
    $('spikes').append(row)
  }
}
function draw() {
  const svg=$('lines')
  svg.replaceChildren()
  function line(x,y,endX,endY,draft=false) {
    const d=Math.max(35,Math.abs(endX-x)*.44)
    const path=document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('d',`M${x} ${y} C${x+d} ${y} ${endX-d} ${endY} ${endX} ${endY} m-8 -5 l8 5 -8 5`)
    if(draft) path.setAttribute('stroke-dasharray','5 4')
    svg.append(path)
  }
  for(const e of desk.edges) {
    const a=byId(e.fromNode),b=byId(e.toNode)
    if(desk.visible(a)&&desk.visible(b)) line(a.x+a.width,a.y+a.height/2,b.x,b.y+b.height/2)
  }
  if(gesture?.type==='wire') {
    const {n,x,y}=gesture
    line(n.x+n.width,n.y+n.height/2,x,y,true)
  }
}
function begin(e,n,type) {
  if(e.button!==0) return
  e.preventDefault()
  const {x,y}=point(e)
  gesture={type,n,x,y,dx:x-n.x,dy:y-n.y,startX:e.clientX,startY:e.clientY}
  e.currentTarget.setPointerCapture(e.pointerId)
}
function mainCard(a,n,head) {
  const t=n.trunk
  const paths=t.paths||[]
  const first=library.get(paths[0])
  const summary=t.topic ? paths.length+' 篇手记 · '+(first?.title||paths[0]) :
    t.detail||first?.body.replace(/## 原文|!\[\[.*?\]\]/g,'').trim()||(paths.length?'等待来源手记':'来自枝叶暂存角')
  head.append(button('放入枝叶',()=>{desk.redoStack.length=0;t.kind='spike';prefs.folded=false;commit()}))
  const pause=el('input')
  pause.type='text'
  pause.placeholder='暂停签 / 下一步'
  pause.value=t.pause||''
  pause.oninput=()=>{desk.redoStack.length=0;t.pause=pause.value;save()}
  pause.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing) pause.blur()}
  const footer=el('footer')
  const close=el('select')
  close.title='推进 / 收口'
  for(const label of ['收口','推进了一步','已解决','归档']) close.add(new Option(label,label))
  close.options[0].disabled=true
  close.selectedIndex=0
  close.onchange=()=>closeNode(n,close.value)
  footer.append(button(t.steps?'已推进 '+t.steps+' 步':'查看详情',()=>inspect(n)),close)
  const port=button('↗',()=>{},'port','拖线或点击创建 AI 推进节点')
  port.onpointerdown=e=>begin(e,n,'wire')
  port.onclick=e=>{if(e.detail===0) commit(desk.connect(n))}
  a.append(button(desk.label(t),()=>inspect(n),'title',desk.label(t)),button(summary,()=>inspect(n),'preview'),el('div','space'),pause,footer,port)
}
async function run(n) {
  const t=n.trunk, source=desk.parent(n),dry=prefs.dry
  if(t.status==='running') return
  try {
    const input=contextFor(source.trunk,desk.label(source.trunk),library)
    const nodeChannel=t.nodeChannel??'default'
    const sourceChannel=nodeChannel==='default'?provider?.channel:nodeChannel
    t.status='running'
    t.started=Date.now()
    t.dry=dry
    commit()
    const output=await bridge('run',{input,dry,nodeChannel,operator:t.operator,custom:t.operator==='custom'?t.custom||'':''})
    if(byId(n.id)!==n) return
    const result=desk.complete(n,JSON.parse(output),dry,sourceChannel)
    const editing=document.activeElement?.matches('input') || gesture
    commit(!editing && desk.visible(result)?result:null)
    if(editing) notify('推进完成 · 结果已放在节点右侧')
  } catch(e) {
    if(byId(n.id)!==n) return
    t.status=String(e)
    commit()
  }
}
function aiCard(a,n,head) {
  const t=n.trunk,busy=t.status==='running'
  const op=el('select','operator')
  op.setAttribute('aria-label','提示词算子')
  for(const [key,label] of Object.entries(operators)) op.add(new Option(label,key))
  op.value=t.operator
  op.disabled=busy
  op.onchange=()=>{desk.selectOperator(n,op.value);commit(n)}
  a.append(op)
  if(t.operator==='custom') {
    const custom=el('input')
    custom.type='text'
    custom.maxLength=2000
    custom.value=t.custom||''
    custom.placeholder='输入自定义指令…'
    custom.disabled=busy
    custom.oninput=()=>{t.custom=custom.value;desk.redoStack.length=0;save()}
    a.append(custom)
  }
  const field=el('label')
  const toggle=el('input')
  toggle.type='checkbox'
  toggle.checked=busy?t.dry:prefs.dry
  toggle.disabled=busy
  toggle.onchange=()=>{prefs.dry=toggle.checked;commit()}
  field.append(toggle,'Dry-Run')
  const route=el('select','route')
  route.setAttribute('aria-label','此节点的 AI 通道')
  for(const [key,label] of Object.entries(nodeChannels)) route.add(new Option(label,key))
  route.value=t.nodeChannel??'default'
  route.disabled=busy
  route.onchange=()=>{desk.selectChannel(n,route.value);commit()}
  const destination=channelName(route.value==='default'?provider?.channel:route.value)
  route.title='仅此节点 · '+destination
  const controls=el('div','row routes')
  controls.append(route,field)
  field.title='全局开关 · 关闭后将所连卡片资料发送至 '+destination+'，可能消耗额度'
  const state=el('div','state',busy?'正在推进…':t.status==='ready'?'已连接主干':t.status==='done'?'已生成结果':t.status)
  if(busy) a.classList.add('running')
  const start=button(busy?'运行中…':prefs.dry?'▷  运行演练':'▷  '+destination,()=>run(n),'run cut',field.title)
  start.disabled=busy||(!prefs.dry&&!provider)
  a.append(controls,state,start)
}
function resultCard(a,n,head) {
  const t=n.trunk
  head.append(button('详情',()=>inspect(n)))
  a.append(button(t.title,()=>inspect(n),'title'))
  for(const branch of t.branches) a.append(button('↳  '+branch,()=>inspect(n,branch),'branch',branch))
}
function bounds() {
  const active=desk.nodes.filter(n=>desk.visible(n))
  world.style.width=Math.max(0,...active.map(n=>n.x+n.width+330))+'px'
  world.style.height=Math.max(0,...active.map(n=>n.y+n.height+300))+'px'
}
function render() {
  appearance()
  const count=desk.mains.length
  $('empty').hidden=count>0
  $('wip').textContent=count?'主干  '+count+' / 2':''
  $('notice').hidden=count<=2
  $('history').hidden=!desk.nodes.some(n=>n.trunk.closed)
  const active=desk.nodes.filter(n=>desk.visible(n))
  const visibleIDs=new Set(active.map(n=>n.id))
  $('clearDesk').hidden=!active.length
  if(!visibleIDs.has(selected)) selectCard(null)
  for(const card of [...$('cards').children]) {
    if(!visibleIDs.has(card.id)) card.remove()
  }
  for(const n of active) {
    const existing=$(n.id)
    // Never detach an in-progress IME composition when an async reply lands.
    if(existing && (existing.contains(document.activeElement) && document.activeElement.matches('input[type=text]') || gesture?.n===n)) continue
    const t=n.trunk,a=el('article','card '+t.kind)
    a.id=n.id
    a.classList.toggle('selected',selected===n.id)
    a.onpointerdown=e=>{
      if(e.button!==0) return
      if(!e.target.closest('input,select')) document.activeElement?.blur()
      selectCard(n.id)
    }
    Object.assign(a.style,{left:n.x+'px',top:n.y+'px',width:n.width+'px',height:n.height+'px'})
    const origin={codex:'Codex',agy:'反重力',compatible:'API'}[t.sourceChannel]
    const caption={main:t.topic?'常青母题':t.paths?'手记引用':'主干',ai:'AI 推进',result:t.dry?'演练结果':origin?origin+' · 结果':'推进结果'}
    const head=el('div','grip',caption[t.kind])
    head.append(el('span','space'))
    head.onpointerdown=e=>{if(!e.target.closest('button')) begin(e,n,'move')}
    a.append(head)
    ;({main:mainCard,ai:aiCard,result:resultCard})[t.kind](a,n,head)
    const remove=button('×',()=>removeCard(n.id),'remove','移出桌面，不删原手记')
    remove.setAttribute('aria-label','移出桌面，不删原手记')
    head.append(remove)
    if(existing) existing.replaceWith(a)
    else $('cards').append(a)
  }
  bounds()
  draw()
  renderSpikes()
}

function providerDrawer() {
  const area=openDrawer('AI 通道')
  const form=el('form','providerForm')
  area.append(form)
  const status=provider.channel==='compatible'
    ? provider.model+' · '+(provider.hasKey?'已保存密钥':'未设置密钥')+' · 未测试连接'
    : channelName()+' · '+(provider.channel==='agy'?provider.effort+' · ':'')+
      ((provider.channel==='agy'?provider.agyInstalled:provider.installed)?'已检测到 CLI':'未找到 CLI')
  form.append(el('small','', '当前：'+status))
  function field(container,label,control) {
    const wrap=el('label','',label)
    wrap.append(control)
    container.append(wrap)
    return control
  }
  const channel=field(form,'模型服务',el('select'))
  channel.add(new Option('本机 Codex（默认）','codex'))
  channel.add(new Option('本机反重力（agy）','agy'))
  channel.add(new Option('Ollama 或 OpenAI 兼容 API','compatible'))
  channel.value=provider.channel
  const effort=field(form,'思考强度 · Effort',el('select'))
  for(const level of ['low','medium','high']) effort.add(new Option(level,level))
  effort.value=provider.effort??'medium'
  const missing=el('small','','未找到 agy，请检查本机安装路径或 PATH。')
  form.append(missing)
  const settings=el('fieldset')
  form.append(settings)
  const base=field(settings,'Base URL',el('input'))
  base.value=provider.baseURL
  base.placeholder='http://127.0.0.1:11434/v1'
  base.type='url'
  const model=field(settings,'Model',el('input'))
  model.value=provider.model
  model.placeholder='模型名称，如 qwen3:8b'
  base.required=model.required=true
  const key=field(settings,'API Key（可选）',el('input'))
  key.type='password'
  key.autocomplete='new-password'
  const clear=el('input')
  clear.type='checkbox'
  const wipe=el('label','row')
  wipe.append(clear,'清除已保存密钥')
  settings.append(wipe,el('small','','远程服务使用 HTTPS。更换地址后请重新填写密钥。密钥仅存于本机 provider.json。'))
  function update() {
    settings.hidden=settings.disabled=channel.value!=='compatible'
    effort.parentElement.hidden=channel.value!=='agy'
    missing.hidden=channel.value!=='agy'||provider.agyInstalled
    const keep=provider.hasKey && base.value.trim()===provider.baseURL
    wipe.hidden=!keep
    if(!keep) clear.checked=false
    key.disabled=clear.checked
    key.placeholder=keep?'留空保留现有密钥':'本机 Ollama 通常可留空'
  }
  channel.onchange=clear.onchange=update
  base.oninput=()=>{key.value='';update()}
  update()
  const submit=el('button','apply','保存通道')
  submit.type='submit'
  form.append(el('small','','关闭 Dry-Run 后，运行节点会把上游资料片段发送至所选服务。保存设置不会发起推理。'),submit)
  form.onsubmit=async e=>{
    e.preventDefault()
    submit.disabled=true
    try {
      provider=await bridge('configure',{channel:channel.value,effort:effort.value,baseURL:base.value,model:model.value,
        apiKey:settings.disabled?'':key.value,clear:clear.checked})
      key.value=''
      if(form.isConnected) $('dismiss').click()
      render()
      notify('已保存 · '+channelName())
    } catch(err) {notify(String(err))}
    finally {submit.disabled=false}
  }
}

function bind() {
  $('provider').onclick=async()=>{
    try { provider=await bridge('provider');providerDrawer() }
    catch(e) { notify(String(e)) }
  }
  $('clearDesk').onclick=()=>{
    if(!gesture && desk.clearDesk()) afterChange('已清空桌面（原手记未受影响）')
  }
  $('saved').onclick=save
  $('collapse').onclick=()=>{prefs.collapsed=!prefs.collapsed;appearance();save()}
  $('mode').onclick=()=>{prefs.theme={auto:'light',light:'dark',dark:'auto'}[prefs.theme];appearance();save()}
  system.onchange=appearance
  $('fold').onclick=()=>{prefs.folded=!prefs.folded;appearance();save()}
  $('dismiss').onclick=()=>{
    $('drawer').hidden=true
    $('detail').replaceChildren()
    $('copy').onclick=null
  }
  $('history').onclick=()=>{
    const area=openDrawer('已收口')
    for(const n of desk.nodes.filter(n=>n.trunk.closed).reverse()) {
      const row=el('div','spike',desk.label(n.trunk)+' · '+n.trunk.closed)
      row.append(button('恢复',()=>{
        prefs.folded=false
        if(desk.close(n.id,undefined)) {
          afterChange('已恢复')
          if(n.trunk.kind==='main') reveal(n)
        }
      }))
      area.append(row)
    }
  }
  $('capture').onsubmit=e=>{
    e.preventDefault()
    const input=$('idea')
    if(spike(input.value)) input.value=''
    input.focus()
  }
  $('restore').onclick=()=>{prefs.ignored=[];themes();save()}
  const editing=()=>document.activeElement?.matches('input,textarea,select,[contenteditable]')
  window.trunkHistory=redo=>{
    if(editing()) document.execCommand(redo?'redo':'undo')
    else historyStep(redo)
  }
  window.onkeydown=e=>{
    if(e.isComposing || e.defaultPrevented) return
    if(e.key==='Escape') {
      $('dismiss').click()
      selectCard(null)
      return
    }
    if(!editing() && e.metaKey && e.key.toLowerCase()==='z') {
      e.preventDefault()
      historyStep(e.shiftKey)
      return
    }
    if(!editing() && selected && ['Backspace','Delete'].includes(e.key)) {
      e.preventDefault()
      removeCard(selected)
      return
    }
    if(e.metaKey&&e.key==='f') {
      e.preventDefault()
      prefs.collapsed=false
      appearance()
      $('search').focus()
      save()
    }
  }
  document.ondragover=e=>e.preventDefault()
  document.ondrop=e=>e.preventDefault()
  view.onscroll=()=>{
    prefs.viewport=[view.scrollLeft,view.scrollTop]
    clearTimeout(scrollTimer)
    scrollTimer=setTimeout(save,160)
  }
  view.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect=dragItem?'copy':'none'}
  view.ondrop=e=>{
    e.preventDefault()
    if(!dragItem) return
    const p=point(e)
    place(dragItem,{x:p.x-50,y:p.y-22})
    dragItem=null
  }
  world.onpointerdown=e=>{
    if(e.target!==world||e.button!==0) return
    selectCard(null)
    gesture={type:'pan',x:view.scrollLeft+e.clientX,y:view.scrollTop+e.clientY}
    world.setPointerCapture(e.pointerId)
  }
  window.onpointermove=e=>{
    if(!gesture) return
    const {n,type,dx,dy}=gesture
    const p=point(e)
    if(type==='pan') view.scrollTo(gesture.x-e.clientX,gesture.y-e.clientY)
    if(type==='move') {
      n.x=Math.max(20,Math.round(p.x-dx))
      n.y=Math.max(20,Math.round(p.y-dy))
      Object.assign($(n.id).style,{left:n.x+'px',top:n.y+'px',zIndex:'2'})
      draw()
    }
    if(type==='wire') {
      Object.assign(gesture,p)
      draw()
    }
  }
  window.onpointerup=e=>{
    if(!gesture) return
    const {type,n,startX,startY}=gesture
    gesture=null
    if(type==='wire') {
      const p=point(e)
      const click=Math.hypot(e.clientX-startX,e.clientY-startY)<7
      commit(click?desk.connect(n):desk.connect(n,p.x,p.y-80))
    } else if(type==='move') {bounds();save()}
  }
  window.onpointercancel=()=>{gesture=null;draw();save()}
  setInterval(()=>{
    for(const a of document.querySelectorAll('.running')) {
      const t=byId(a.id).trunk
      a.querySelector('.state').textContent=(t.dry?'演练中':'模型运行中')+' · '+Math.floor((Date.now()-t.started)/1000)+' 秒'
    }
  },400)
}

async function boot() {
  try {
    desk=new Desk(JSON.parse(await bridge('load')))
    prefs=desk.prefs
    try { provider=await bridge('provider') }
    catch(e) { notify(String(e)) }
    bind()
    render()
    if(prefs.viewport) view.scrollTo(...prefs.viewport)
    else if(desk.mains.length) reveal(desk.mains[0])
  } catch(e) {
    $('message').hidden=false
    $('message').textContent='画布加载失败，已停止写入。'+String(e)
    return
  }
  try {
    pool=JSON.parse(await bridge('pool'))
    library=indexPool(pool)
    $('count').textContent=pool.notes.length+' 篇 · 只读'
    $('search').oninput=results
    themes()
    results()
    render()
  } catch(e) {
    $('count').textContent='读取失败'
    notify(String(e))
  }
}
boot()
