function exportName(prefix,extension){
 const now=new Date()
 const two=n=>String(n).padStart(2,'0')
 return prefix+'-'+now.getFullYear()+'-'+two(now.getMonth()+1)+'-'+two(now.getDate())+'.'+extension
}
const $=s=>document.querySelector(s), tool=$('#tool'), home=$('#home')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const norm=s=>s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const key=(title,artist)=>norm(title)+'|'+norm(artist)
let mode,db,b={},o={},xml,root,tracks=[],lists=[],filter='all',query='',limit=80,selected=new Set(),shown=[],error=''
function parseXML(raw){
 if(/<!DOCTYPE/i.test(raw))throw Error('Please use a Rekordbox export without a document type declaration.')
 const doc=new DOMParser().parseFromString(raw,'application/xml')
 const collection=doc.querySelector('DJ_PLAYLISTS > COLLECTION')
 if(!collection||doc.querySelector('parsererror'))throw Error('Choose an XML collection exported from Rekordbox.')
 const seen=new Set()
 const rows=Array.from(collection.children).filter(n=>n.tagName==='TRACK').map(n=>{
  const a=k=>n.getAttribute(k)||'',id=a('TrackID'),title=a('Name'),artist=a('Artist'),rate=+a('BitRate'),path=a('Location')
  if(!id||seen.has(id))throw Error('The collection needs a unique TrackID for every track.')
  seen.add(id)
  return {id,genre:a('Genre').trim(),tone:camel(a('Tonality')),seconds:+a('TotalTime')||0,added:a('DateAdded'),hasPlays:/^\d+$/.test(a('PlayCount')),plays:+a('PlayCount')||0,cues:n.querySelectorAll('POSITION_MARK').length,kind:a('Kind'),title:title||'Untitled',artist,path,rate,bpm:Math.round(+a('AverageBpm')),key:key(title,artist),low:rate>0&&rate<256&&!/flac|wav|aiff|alac|lossless/i.test(a('Kind')+' '+path.split('.').pop())}
 })
 return {doc,rows}
}
function setup(raw){
 const {doc,rows}=parseXML(raw)
 xml=doc;tracks=rows
 let p=xml.querySelector('DJ_PLAYLISTS > PLAYLISTS')||xml.documentElement.appendChild(xml.createElement('PLAYLISTS'))
 root=p.querySelector(':scope > NODE')
 if(!root){root=p.appendChild(xml.createElement('NODE'));root.setAttribute('Type','0');root.setAttribute('Name','ROOT');root.setAttribute('Count','0')}
 if(root.getAttribute('Type')!=='0')throw Error('The playlist root must be a folder.')
 const counts=new Map()
 for(let r of rows)counts.set(r.key,(counts.get(r.key)||0)+1)
 for(let r of rows)r.dup=r.key!=='|'&&counts.get(r.key)>1
 indexLists()
}
function indexLists(){
 lists=Array.from(root.querySelectorAll('NODE[Type="1"]')).map(node=>{
  let path=node.getAttribute('Name'),p=node.parentNode
  while(p!==root){path=p.getAttribute('Name')+' / '+path;p=p.parentNode}
  return {node,path,location:node.getAttribute('KeyType')==='1',keys:new Set(Array.from(node.children,n=>n.getAttribute('Key')))}
 })
 let used=[new Set(),new Set()]
 for(const l of lists)for(const k of l.keys)used[+l.location].add(k)
 for(const r of tracks)r.free=!used[0].has(r.id)&&!used[1].has(r.path)
}
async function historyRows(files){
 let map=new Map(),valid=false
 for await(const items of spotifyFiles(files)){
 if(!Array.isArray(items))throw Error('Select Spotify streaming history JSON files.')
 for(const item of items){
  const title=item?.master_metadata_track_name||item?.trackName,artist=item?.master_metadata_album_artist_name||item?.artistName
  if(typeof title!=='string'||typeof artist!=='string'||!title||!artist)continue
  valid=true
  if(!((item.ms_played??item.msPlayed)>=30000))continue
  let k=key(title,artist),r=map.get(k)||{title,artist,key:k,plays:0,times:[]}
  const time=streamTime(item)
  if(Number.isFinite(time))r.times.push(time)
  r.plays++;map.set(k,r)
 }}
 if(!valid)throw Error('No music found. Choose a Spotify history ZIP or music history JSON files.')
 for(const r of map.values())r.times.sort((a,b)=>a-b)
 return [...map.values()].sort((a,b)=>b.plays-a.plays)
}
function save(){
 if(mode==='organize'&&o.sample)return
 if(!db){$('#warning').textContent='Browser storage unavailable. This session won’t be saved.';return}
 const tx=db.transaction('data','readwrite')
 tx.objectStore('data').put(mode==='build'?b:o,mode)
 tx.onabort=()=>$('#warning').textContent='Couldn’t save locally. Check your available browser space.'
}
function initial(name,desc){
 return `<div class="row spread"><h2>${name}<i>.</i></h2>${desc||''}</div><p id="warning" role="status">${esc(error)}</p>`
}
function drop(kind,title,hint){
 return `<label class="drop" data-kind="${kind}"><input type="file" accept=".${kind==='history'?'zip,.json':'xml'}" ${kind==='history'?'multiple':''}><span>↓</span>${title}<small>${hint}</small></label>`
}
let pending={}
function buildImports(){
 return `<div class="import-guides">
 <section aria-labelledby="spotify-title">
  <h3 id="spotify-title">Spotify history <small>Required</small></h3>
  <ol>
   <li>Sign in to <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener noreferrer">Spotify privacy settings ↗</a> and find <b>Download your data</b>.</li>
   <li>Request <b>Account data</b> for the past year or <b>Extended streaming history</b> for your full history.</li>
   <li>Follow Spotify’s email instructions. Your download may take several days. Once it’s ready, drop the ZIP below without unzipping it.</li>
  </ol>
  ${drop('history',pending.history?pending.history.length+' tracks found':'Drop Spotify ZIP','Click to browse · ZIP or history JSON files')}
 </section>
 <section aria-labelledby="rekordbox-title">
  <h3 id="rekordbox-title">Rekordbox collection <small>Optional</small></h3>
  <ol>
   <li>Open Rekordbox on your computer with the collection you use for DJing.</li>
   <li>Choose <b>File → Export Collection in xml format</b> and save the file somewhere easy to find, like Downloads.</li>
   <li>Drop the <b>.xml</b> file below to mark matching tracks as owned. You can skip this step and check tracks manually.</li>
  </ol>
  ${drop('xml',pending.xml?'Collection ready':'Drop Rekordbox XML','Click to browse · One XML file')}
 </section>
 </div>`
}
function upload(){
 const build=mode==='build'
 tool.innerHTML=initial(build?'Build your library':'Organize')+`<p>${build?'Import your Spotify history to see your most-played songs. Add a Rekordbox file to see which ones you own.':'Get a playlist structure tailored to your collection, build a set or refine your playlists. Your collection stays on this device.'}</p>
 ${build?buildImports():`<div class="drops">${drop('xml',pending.xml?'Collection ready':'Drop rekordbox.xml','Export your collection from Rekordbox')}</div>`}
 <div class="row"><button class="dark" data-act="open" ${reading.size||(build?!pending.history:!pending.xml)?'disabled':''}>${build?'See tracks':'Open collection'} ↗</button>${(build?b.rows:o.raw)?'<button data-act="back">Cancel</button>':''}${build?'<small>Your files stay in this browser. Only plays of 30 seconds or more count.</small>':''}</div>
 ${build?'':'<button data-act="demo">Try sample collection ↗</button><details><summary>Where do I get my files?</summary>In Rekordbox, use File → Export Collection in xml format.</details>'}`
}
const reading=new Map(), importErrors=new Map()
async function read(kind,files){
 if(!files.length)return
 const token=Symbol()
 files=Array.from(files)
 reading.set(kind,token)
 importErrors.delete(kind)
 delete pending[kind]
 refreshImport()
 try{
 let value
 if(kind==='history'){
  value=await historyRows(files)
  if(!value.length)throw Error('No tracks reached 30 seconds of listening time.')
 }else{
  if(files.length!==1)throw Error('Select one XML file.')
  value=await files[0].text();parseXML(value)
 }
 if(token!==reading.get(kind))return
 pending[kind]=value
 }catch(e){if(token!==reading.get(kind))return;importErrors.set(kind,e instanceof SyntaxError?'Couldn’t parse the music history. Check your Spotify download.':e.message)}
 reading.delete(kind)
 refreshImport()
}
function refreshImport(){
 error=[...importErrors.values(),...(reading.size?['Reading…']:[])].join(' ')
 upload()
}
tool.ondragover=e=>{e.preventDefault();e.target.closest('.drop')?.classList.add('over')}
tool.ondragleave=e=>e.target.closest('.drop')?.classList.remove('over')
tool.ondrop=e=>{e.preventDefault();let d=e.target.closest('.drop');if(d)read(d.dataset.kind,e.dataTransfer.files)}
function openData(){
 if(mode==='build'){
 const owned=new Set(pending.xml?parseXML(pending.xml).rows.map(t=>t.key):[])
 const rows=pending.history
 for(const r of rows)r.inCollection=owned.has(r.key)
 b={rows,...bounds(rows),sort:'plays',min:3,bought:b.bought||[]}
 }else{
 const raw=pending.xml
 fresh();setup(raw);o={raw}
 }
 pending={};reset();render();save()
}
function reset(){filter='all';query='';selected.clear();limit=80;error='';reading.clear();importErrors.clear()}
const alphabet=new Intl.Collator(undefined,{sensitivity:'base',numeric:true})
const day=86400
const dayOf=t=>Math.floor(t/day)
const iso=d=>new Date(d*day*1000).toISOString().slice(0,10)
const dateDay=s=>Date.parse(s+'T00:00:00Z')/86400000
function streamTime(item){
 const s=item.ts||item.endTime
 if(typeof s!=='string')return NaN
 return Math.floor(Date.parse(s.replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/i.test(s)?'':'Z'))/1000)
}
function bounds(rows){
 let first=Infinity,last=-Infinity
 for(const r of rows)if(r.times?.length){
  first=Math.min(first,r.times[0])
  last=Math.max(last,r.times.at(-1))
 }
 return isFinite(first)?{start:dayOf(first),end:dayOf(last),range:'all'}:{}
}
function windowDays(){
 const end=b.range==='custom'?dateDay(b.to):b.end
 const start=b.range==='custom'?dateDay(b.from):b.range==='all'?b.start:end-Number(b.range)+1
 return [start,end]
}
let metricsCache
function metrics(){
 if(!b.range)return b.rows
 const [start,end]=windowDays()
 if(!(start<=end))return []
 if(metricsCache?.source===b.rows&&metricsCache.start===start&&metricsCache.end===end)return metricsCache.rows
 const rows=[]
 for(const r of b.rows){
  let days=0,prev=-Infinity,plays=0,last=-Infinity,trend=0
  for(const t of r.times){
   const d=dayOf(t)
   if(d>end)break
   if(d>end-60)trend+=d>end-30?1:-1
   if(d<start)continue
   if(d!==prev)days++
   prev=d;last=t;plays++
  }
  if(b.range==='all')plays=r.plays
  if(plays)rows.push({key:r.key,title:r.title,artist:r.artist,inCollection:r.inCollection,plays,days,last,first:r.times[0]??-Infinity,trend})
 }
 metricsCache={source:b.rows,start,end,rows}
 return rows
}
function choices(options,value){
 return options.map(([id,label])=>`<option value="${id}" ${value===id?'selected':''}>${label}</option>`).join('')
}
function sortOptions(){
 const options=[['plays','Most played']]
 if(b.range)options.push(['last','Recently played'],['first','Recently discovered'],['trend','Trending'],['days','Most listening days'])
 return choices([...options,['artist','Artist A–Z'],['reverse','Artist Z–A']],b.sort)
}
function rangeControls(){
 if(!b.range)return ''
 const ranges=[['all','All time'],['30','Last 30 days'],['90','Last 90 days'],['365','Last 365 days'],['custom','Custom range']]
 return `<label>Time range <select id="range">${choices(ranges,b.range)}</select></label>`
}
function customDates(){
 if(b.range!=='custom')return ''
 return '<div class="row dates">'+['from','to'].map((id,i)=>`<label>${i?'To':'From'} <input id="${id}" type="date" min="${iso(b.start)}" max="${iso(b.end)}" value="${b[id]}"></label>`).join('')+'</div>'
}
function rangeNote(){
 if(!b.range)return 'This library has no listening dates. Import dated Spotify history to unlock time ranges and listening trends. Include your Rekordbox XML to match owned tracks.'
 const [start,end]=windowDays()
 if(!(start<=end))return 'Choose a start date on or before the end date.'
 const notes=[iso(start)+' – '+iso(end)+' UTC']
 if(b.sort==='trend'){
  notes.push('Change in plays over the 30 days ending '+iso(end)+' compared with the preceding 30 days.')
  if(end-59<b.start)notes.push('The export covers only part of this comparison.')
 }
 if(b.sort==='first')notes.push('First qualifying play in your entire import.')
 if(b.sort==='days')notes.push('Each UTC date counts once per track.')
 if(b.range!=='all')notes.push('Latest imported play on '+iso(b.end)+'.')
 return notes.join(' · ')
}
function metricLabel(r){
 if(b.sort==='days')return ' · '+r.days+(r.days===1?' day':' days')
 if(b.sort==='trend')return ' · '+(r.trend>0?'+':'')+r.trend+' plays vs prior 30 days'
 if(['first','last'].includes(b.sort)&&isFinite(r[b.sort]))return (b.sort==='first'?' · First played ':' · Last played ')+iso(dayOf(r[b.sort]))
 return ''
}
function render(){
 const build=mode==='build'
 if(build?!b.rows:!o.raw)return upload()
 if(!build&&view!=='browse')return studio()
 tool.innerHTML=initial(build?'Build your library':'Organize',`<div class="row"><button data-act="import">New import</button>${build?'':'<button data-do="overview">← Overview</button><button class="dark" data-do="review">Review & export</button>'}</div>`)+
 `${build&&b.skipped?`<p>Your previous import excluded ${b.skipped} Rekordbox matches. Use New import with both files to include them.</p>`:''}<div id="filters"></div><div class="row bar"><input type="search" value="${esc(query)}" placeholder="Search tracks or artists" aria-label="Search tracks or artists">${build?`${rangeControls()}<label>Sort by <select id="sort">${sortOptions()}</select></label><label>Minimum plays <input type="number" min="1" value="${b.min}" id="min"></label>`:'<div id="actions" class="row"></div>'}</div>${build?customDates()+'<p id="rangeNote" role="status"></p>':''}<div id="results"></div>`+
 (build?`<small>Plays of 30 seconds or more · Owned includes Rekordbox matches and tracks you check manually. Store links search by artist and title.</small>`:'<details><summary>How to use your export</summary>Keep your original XML as a backup. Select the downloaded file as your imported library under Rekordbox Preferences → Advanced → Database. Open the rekordbox xml panel and import the playlists you want. </details>')
 results()
}
const bought=()=>b.bought
function tab(id,label,n){return `<button data-filter="${id}" class="${filter===id?'active':''}">${label} <span>${n}</span></button>`}
function results(){
 const build=mode==='build',pl=lists[+filter]
 let rows,html
 if(build){
 const done=new Set(bought())
 const owned=r=>r.inCollection||done.has(r.key)
 $('#rangeNote').textContent=rangeNote()
 const all=metrics().filter(r=>r.plays>=b.min)
 const count=all.filter(owned).length
 rows=filter==='all'?all:all.filter(r=>owned(r)===(filter==='owned'))
 if(b.sort==='artist'||b.sort==='reverse'){
  const direction=b.sort==='artist'?1:-1
  rows.sort((a,b)=>direction*alphabet.compare(a.artist,b.artist)||alphabet.compare(a.title,b.title))
 }else rows.sort((x,y)=>y[b.sort]-x[b.sort]||y.plays-x.plays||alphabet.compare(x.title,y.title))
 html=tab('all','All tracks',all.length)+tab('owned','Owned',count)+tab('unowned','Unowned',all.length-count)
 }else{
 html=tab('all','All tracks',tracks.length)
 for(const [id,name] of [['free','No playlist'],['low','Below 256 kbps'],['dup','Possible duplicates']])html+=tab(id,name,tracks.filter(r=>r[id]).length)
 html+='<select id="playlist" aria-label="View playlist"><option value="">Playlists ('+lists.length+')</option>'+options(true)+'</select><button data-act="new">+ Playlist</button>'
 rows=pl?tracks.filter(r=>pl.keys.has(pl.location?r.path:r.id)):filter==='all'?tracks:tracks.filter(r=>r[filter])
 if(filter==='dup')rows.sort((a,b)=>a.key.localeCompare(b.key))
 actions()
 }
 $('#filters').innerHTML=html
 shown=rows.filter(r=>(r.title+' '+r.artist).toLowerCase().includes(query.toLowerCase()))
 const check=build?'':`<input type="checkbox" id="selectAll" aria-label="Select all matching tracks" ${shown.length&&shown.every(r=>selected.has(r.id))?'checked':''}>`
 $('#results').innerHTML=(pl&&!build?`<div class="row"><h3>${esc(pl.path)}</h3><button data-act="rename">Rename</button><button data-act="delete">Delete playlist</button></div>`:'')+
 `<div class="track head"><span>${build?'#':check}</span><span>Track / Artist</span><span>${build?'Plays':'BPM'}</span><span>${build?'Find on':'Bitrate'}</span><span>${build?'Owned':'Playlists'}</span></div>`+
 (shown.slice(0,limit).map((r,i)=>{
 let q=encodeURIComponent(r.artist+' '+r.title)
 let links=build?['Beatport','Bandcamp','Qobuz','MP3Million'].map((s,j)=>`<a target="_blank" rel="noopener noreferrer" href="${['https://www.beatport.com/search?q=','https://bandcamp.com/search?q=','https://www.qobuz.com/us-en/search/tracks/','https://www.mp3million.com/search?q='][j]+q}">${s} ↗</a>`).join(''):''
 return `<div class="track"><span>${build?i+1:`<input type="checkbox" data-pick="${i}" aria-label="Select ${esc(r.title)}" ${selected.has(r.id)?'checked':''}>`}</span><div>${esc(r.title)}<small>${esc(r.artist)}${build?metricLabel(r):""}${build&&r.inCollection?" · Rekordbox":""}${!build&&r.dup?' · '+esc(r.path.split('/').pop()):''}</small></div><span>${build?r.plays:r.bpm||'–'}</span><div class="stores">${build?links:r.rate?r.rate+' kbps':'–'}</div><span>${build?`<input type="checkbox" aria-label="Owned ${esc(r.title)}" data-buy="${i}" ${r.inCollection?'checked disabled title="In your Rekordbox collection"':bought().includes(r.key)?'checked':''}>`:lists.filter(l=>l.keys.has(l.location?r.path:r.id)).length}</span></div>`
 }).join('')||'<p>No matching tracks.</p>')+(shown.length>limit?'<button data-act="more">Show more</button>':'')
}
function options(view){return lists.map((l,i)=>`<option value="${i}" ${view&&filter===String(i)?'selected':''}>${esc(l.path)} (${l.keys.size})</option>`).join('')}
function actions(){
 $('#actions').innerHTML=selected.size?`<span>${selected.size} selected</span><select id="add" aria-label="Add to playlist"><option value="">Add to playlist…</option>${options(false)}<option value="new">+ New playlist</option></select>${lists[+filter]?'<button data-act="remove">Remove from playlist</button>':''}<button data-act="clear">Clear</button>`:'Select tracks to add them to a playlist'
}
function commit(){
 checkpoint();o.log.push("Edited playlists in Browse")
 indexLists();o.raw=new XMLSerializer().serializeToString(xml);selected.clear();render();save()
}
function changeList(l,remove=false){
 if(o.draft&&lists[o.draft.index]===l){$('#warning').textContent='Save your open draft before editing this playlist.';return}
 for(const r of tracks)if(selected.has(r.id)){
 const k=l.location?r.path:r.id
 if(!k)throw Error('This playlist needs a file location.')
 if(!remove&&!l.keys.has(k)){let t=xml.createElement('TRACK');t.setAttribute('Key',k);l.node.appendChild(t);l.keys.add(k)}
 }
 if(remove)for(const child of [...l.node.children])if(selected.has(child.getAttribute('Key'))&&!l.location||l.location&&tracks.some(r=>selected.has(r.id)&&r.path===child.getAttribute('Key')))child.remove()
 l.node.setAttribute('Entries',l.node.childElementCount);commit()
}
function nameDialog(rename){
 if(rename&&o.draft&&o.draft.index===+filter)throw Error('Save your open draft before renaming this playlist.')
 const d=$('dialog'),input=$('dialog input'),l=lists[+filter]
 $('dialog h3').textContent=rename?'Rename playlist':'New playlist'
 input.value=rename?l.node.getAttribute('Name'):''
 input.placeholder='Playlist name';input.setAttribute('aria-label','Playlist name')
 $('dialog form').onsubmit=e=>{
 e.preventDefault();if(!input.value.trim())return
 const node=rename?l.node:xml.createElement('NODE')
 node.setAttribute('Name',input.value.trim())
 d.close()
 if(rename)return commit()
 node.setAttribute('Type','1');node.setAttribute('KeyType','0');root.appendChild(node);root.setAttribute('Count',root.childElementCount)
 filter=String(lists.length);query='';changeList({node,keys:new Set()})
 }
 d.showModal();input.focus()
}
tool.oninput=e=>{if(e.target.type==='search'){query=e.target.value;limit=80;results()}}
tool.onchange=e=>{
 const t=e.target
 if(t.type==='file')return read(t.parentElement.dataset.kind,t.files)
 if(t.id==='playlist'){reset();filter=t.value||'all';return render()}
 if(t.id==='add'){if(!t.value)return;let v=t.value;t.value='';return v==='new'?nameDialog(false):changeList(lists[+v])}
 if(t.id==='range'){
  b.range=t.value;limit=80
  if(b.range==='custom'){b.from??=iso(b.start);b.to??=iso(b.end)}
  save();return render()
 }
 if(t.id==='from'||t.id==='to'){
  if(!t.value||!t.validity.valid){t.value=b[t.id];return}
  b[t.id]=t.value;limit=80;save()
 }
 if(t.id==='sort'){b.sort=t.value;limit=80;save()}
 if(t.id==='min'){b.min=Math.max(1,Math.floor(+t.value||1));t.value=b.min;save()}
 if(t.hasAttribute('data-buy')){
 const arr=bought(),k=shown[t.dataset.buy].key
 if(t.checked)arr.push(k);else arr.splice(arr.indexOf(k),1)
 save()
 }
 if(t.id==='selectAll')for(const r of shown)t.checked?selected.add(r.id):selected.delete(r.id)
 if(t.hasAttribute('data-pick')){let id=shown[t.dataset.pick].id;t.checked?selected.add(id):selected.delete(id)}
 results()
}
tool.onclick=e=>{
 let t=e.target.closest('button');if(!t)return
 if(t.dataset.filter&&mode==='build'){filter=t.dataset.filter;limit=80;return results()}
 if(t.dataset.filter){reset();filter=t.dataset.filter;return render()}
 try{
 switch(t.dataset.act){
 case 'demo':return demoCollection()
 case 'open':
 if((mode==='build'?b.rows:o.raw)&&!confirm('Replace this tool’s current session? Export any playlist edits you want to keep first.'))return
 return openData()
 case 'import':reset();pending={};return upload()
 case 'back':reset();return render()
 case 'more':limit+=80;return results()
 case 'clear':selected.clear();return results()
 case 'new':case 'rename':return nameDialog(t.dataset.act==='rename')
 case 'remove':return changeList(lists[+filter],true)
 case 'delete':if(o.draft)throw Error('Save or discard your draft before deleting playlists.');if(confirm('Delete this playlist? Its tracks will stay in your collection.')){
 const l=lists[+filter],p=l.node.parentNode;l.node.remove();p.setAttribute('Count',p.childElementCount);reset();commit()
 }return
 case 'export':{
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([o.raw],{type:'application/xml'}));a.download=exportName('crate','xml');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }}
 }catch(err){$('#warning').textContent=err.message}
}
// Only the two landing panels snap. Wheel and touch scrolling remain native.
const page=document.documentElement, footer=$('footer')
let slideFrame
function cancelSlide(){
 cancelAnimationFrame(slideFrame)
 page.classList.remove('sliding')
}
for(const event of ['wheel','touchstart','keydown','pointerdown'])window.addEventListener(event,cancelSlide,{passive:true})
function slideTo(event){
 if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||home.hidden)return
 event.preventDefault()
 const down=event.currentTarget.hash==='#start'
 const target=down?$('#start'):$('.hero')
 const from=scrollY,to=target.getBoundingClientRect().top+from
 const start=performance.now()
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 cancelSlide()
 page.classList.add('sliding')
 history.replaceState(null,'',down?'#start':location.pathname+location.search)
 function step(now){
  const p=reduce?1:Math.min(1,Math.max(0,(now-start)/680))
  window.scrollTo({top:from+(to-from)*(1-Math.cos(Math.PI*p))/2,behavior:'instant'})
  if(p<1)slideFrame=requestAnimationFrame(step)
  else{cancelSlide();target.focus({preventScroll:true})}
 }
 slideFrame=requestAnimationFrame(step)
}
$('.controls a').onclick=slideTo
$('footer a').onclick=slideTo
function route(){
 stopAudio();view='overview'
 cancelSlide()
 mode=location.hash.slice(1)
 const active=['build','organize'].includes(mode)
 home.hidden=active;tool.hidden=!active
 page.classList.toggle('landing',!active)
 if(active)tool.after(footer)
 else $('#start').append(footer)
 reset();pending={}
 if(active){render();window.scrollTo({top:0,behavior:'instant'})}
 else if(mode==='start')$('#start').scrollIntoView()
 else window.scrollTo(0,0)
}
async function init(){
 try{
 db=await new Promise((ok,no)=>{const req=indexedDB.open('crate:'+location.pathname,1);req.onupgradeneeded=()=>req.result.createObjectStore('data');req.onsuccess=()=>ok(req.result);req.onerror=no})
 const read=k=>new Promise((ok,no)=>{let req=db.transaction('data').objectStore('data').get(k);req.onsuccess=()=>ok(req.result||{});req.onerror=no})
 b=await read('build');o=await read('organize');if(b.sample)b={bought:b.bought||[]};if(o.sample)o={};if(o.raw)setup(o.raw)
 }catch{db=null}
 window.onhashchange=route;route()
}
