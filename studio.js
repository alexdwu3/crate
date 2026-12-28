
let view='overview', undoStack=[], editStack=[], finder={},skipped=new Set(),cap=40,drag=-1
let files=new Map(), status='', current, player=new Audio()
const btn=(cmd,label,cls='',attrs='')=>`<button data-do="${cmd}" class="${cls}" ${attrs}>${label}</button>`
const names=t=>esc(t.title)+' · '+esc(t.artist)
const meta=t=>[t.bpm?t.bpm+' BPM':'',t.tone,t.genre].filter(Boolean).map(esc).join(' · ')
const unique=a=>[...new Set(a)]
const median=a=>{const sorted=a.filter(Boolean).sort((x,y)=>x-y),n=sorted.length;return n?(sorted[Math.floor(n/2)]+sorted[Math.floor((n-1)/2)])/2:undefined}
function camel(k){
 k=k.trim().replaceAll('♯','#').replaceAll('♭','b')
 if(/^(1[012]|[1-9])[ab]$/i.test(k))return k.toUpperCase()
 const m=k.match(/^([A-G])([#b]?)\s*(maj(?:or)?|min(?:or)?|m)?$/i)
 if(!m)return k
 const n=({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1].toUpperCase()]+(m[2]==='#'?1:m[2]? -1:0)+12)%12
 const minor=m[3]&&m[3]!=='M'&&!/^maj/i.test(m[3])
 return ((7*n+(minor?4:7))%12+1)+(minor?'A':'B')
}
function compatible(a,b){
 if(!a||!b||!/^(\d+)[AB]$/.test(a)||!/^\d+[AB]$/.test(b))return false
 const d=Math.abs(parseInt(a)-parseInt(b))
 return !d||a.at(-1)===b.at(-1)&&(d===1||d===11)
}
function fresh(){
 organizer.reset()
 byId=null
 stopAudio();files.clear();status='';undoStack=[];editStack=[];view='overview'
}
function demoCollection(){
 fresh()
 const data=[['Glue','Bicep'],['So U Kno','Overmono'],['Apricots','Bicep'],['Opal','Bicep'],['B.O.T.A.','Eliza Rose'],['On My Mind','Diplo'],['Lola’s Theme','The Shapeshifters'],['Lady','Modjo'],['Flowers','Sweet Female Attitude'],['Moving Too Fast','Artful Dodger'],['Sincere','MJ Cole'],['Gabriel','Roy Davis Jr.'],['Glue','Bicep']]
 const raw=`<DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="13">${data.map(([title,artist],i)=>`<TRACK TrackID="${i+1}" Name="${title}" Artist="${artist}" Location="file://localhost/Music/demo${i}.mp3" Genre="${i<4||i===12?'Breaks':i<8?'House':'UK Garage'}" Tonality="${['Am','Em','C','Dm'][i%4]}" AverageBpm="${[129,130,127,128,126,124,125,122,134,132,131,135,129][i]}" TotalTime="${210+11*i}" PlayCount="${[18,8,0,2,7,0,3,4,10,1,0,9,0][i]}" DateAdded="2026-11-${10+i}" Kind="MP3 File" BitRate="${[5,9,12].includes(i)?192:320}"/>`).join('')}</COLLECTION><PLAYLISTS><NODE Type="0" Name="ROOT" Count="2">${[[1,2,3,4,8],[5,6,7,13]].map((ids,i)=>`<NODE Type="1" KeyType="0" Name="${i?'Warm up':'Late night'}" Entries="${ids.length}">${ids.map(id=>`<TRACK Key="${id}"/>`).join('')}</NODE>`).join('')}</NODE></PLAYLISTS></DJ_PLAYLISTS>`
 setup(raw);o={raw,sample:true};reset();render()
}
function defaults(){
 for(const k of ['log','kept','ignored','skipped','redundant'])o[k]??=[]
}
function checkpoint(){
 defaults()
 undoStack.push(structuredClone(o))
 if(undoStack.length>12)undoStack.shift()
}
function finish(label,target=view){
 o.raw=new XMLSerializer().serializeToString(xml);indexLists();o.log.push(label);save();go(target)
}
function go(v){stopAudio();view=v;reset();render();window.scrollTo({top:0,behavior:'instant'})}
let byId,byPath,groups,low,inbox,drafts,available
function prepare(){
 defaults();byId=new Map();byPath=new Map()
 const matches=new Map(),buckets=new Map(),paths=new Map()
 tracks.forEach((t,i)=>{
 t.i=i;t.members=[];byId.set(t.id,t)
 if(t.path){byPath.set(t.path,t);paths.set(t.path,1+(paths.get(t.path)||0))}
 })
 for(const [i,l] of lists.entries())for(const key of l.keys)(l.location?byPath:byId).get(key)?.members.push(i)
 const excluded=new Set(o.redundant)
 available=tracks.filter(t=>!excluded.has(t.id))
 for(const t of available){
 t.ambiguous=paths.get(t.path)>1
 if(t.dup&&!o.kept.includes(t.key)){if(!matches.has(t.key))matches.set(t.key,[]);matches.get(t.key).push(t)}
 const bucket=t.genre||(t.bpm?Math.floor(t.bpm/10)*10+'–'+(Math.floor(t.bpm/10)*10+9)+' BPM':'')
 if(bucket){if(!buckets.has(bucket))buckets.set(bucket,[]);buckets.get(bucket).push(t)}
 }
 groups=[...matches.values()].filter(a=>a.length>1)
 low=available.filter(t=>t.low&&!o.ignored.includes(t.id))
 inbox=available.filter(t=>t.free&&!o.skipped.includes(t.id))
 drafts=[...buckets].filter(([,a])=>a.length>=2).sort((a,b)=>b[1].length-a[1].length)
}
function members(l){
 return Array.from(l.node.children,n=>(l.location?byPath:byId).get(n.getAttribute('Key')))
}
function overview(){
 const link=(action,title,hint,count='↗')=>btn(action,`<span>${title}<small>${hint}</small></span><b>${count}</b>`,'choice')
 return `<div class="split"><section><div class="eyebrow">01 / Curate</div>
 ${o.draft?link('resume','Resume draft',esc(o.draft.name)+' · '+o.draft.ids.length+' tracks'):''}
 ${link('strategies','Organize my library','Compare ways to group your tracks or get a recommendation.')}
 ${link('new','Build a playlist','Start with a track or filter by genre, BPM and key.')}

 ${link('existing','Improve a playlist','Find additions and review tracks that stand out.',lists.length)}
 </section><section><div class="eyebrow">02 / Clean up</div>
 ${link('dups','Possible duplicates','Compare copies and choose which to use.',groups.length)}
 ${link('low','Low bitrate','Review files below 256 kbps.',low.length)}
 ${link('inbox','No playlist','File tracks into one or more playlists.',inbox.length)}
 </section></div><div class="row bottom">${btn('browse','Browse all tracks ↗')}${btn('import','New import')}${o.sample?'Sample metadata and paths are illustrative. Changes are temporary.':''}</div>`
}
function studio(){
 if(!byId||byId.collection!==tracks||byId.library!==lists||byId.version!==o.log?.length){
 prepare();byId.collection=tracks;byId.library=lists;byId.version=o.log.length
 }
 const title={overview:'Organize',strategies:'Organize my library',existing:'Your playlists',edit:'Curate',dups:'Possible duplicates',low:'Low bitrate',inbox:'No playlist',review:'Review & export'}[view]
 const head=`<div class="row">${view==='overview'?'':btn('overview','← Overview')}${undoStack.length&&view!=='edit'?btn('undo','Undo'):''}${view==='review'?'':btn('review','Review & export'+(o.log.length?' ('+o.log.length+')':''),'dark')}</div>`
 tool.innerHTML=initial(title,head)+`<div id="studio"><div class="row spread strip"><span>${o.sample?'Sample · ':''}${tracks.length} tracks　/　${lists.length} playlists</span><div class="row">${!o.sample?btn('connect',files.size?'Change folder':'Connect music folder'):''}<span id="audioStatus" role="status">${esc(status)}</span></div></div><div id="deck" hidden></div><div id="content"></div></div>`
 $('#content').innerHTML=({overview,edit:editor,strategies:organizer.render,existing:catalog,dups:duplicates,low:quality,inbox:filing,review:summary})[view]()
 if(view==='edit')discover();deck()
}
function catalog(){
 return '<p>Open a playlist to filter your collection and check for outliers. Changes stay in a draft until you save.</p>'+
 (lists.map((l,i)=>btn('list:'+i,`<span>${esc(l.path)}<small>${stats(members(l).filter(Boolean))}</small></span><b>↗</b>`,'choice')).join('')||'<p>No playlists yet. Try organizing your library.</p>')+btn('new','Start with a track','dark')
}
function stats(a){
 const sec=a.reduce((s,t)=>s+t.seconds,0),bpm=median(a.map(t=>t.bpm))
 return [a.length+' tracks',sec?Math.floor(sec/60)+'m '+Math.floor(sec%60)+'s'+(a.some(t=>!t.seconds)?' (partial)':''):'',bpm?'Median '+bpm+' BPM':''].filter(Boolean).join(' · ')
}


function begin(name,a=[],index=-1){
 if(a.some(t=>!t||index>=0&&lists[index].location&&t.ambiguous))throw Error('Some playlist references are missing or ambiguous. Use Browse to inspect the original.')
 if(o.draft&&!confirm('Replace your unfinished draft?'))return
 o.draft={name,ids:a.map(t=>t.id),index};editStack=[];save();resume()
}
function resume(){resetFinder(true);go('edit')}
function change(ids){
 editStack.push(o.draft.ids);if(editStack.length>50)editStack.shift()
 o.draft.ids=ids;save();redraw()
}
const draftRows=()=>o.draft.ids.map(id=>byId.get(id))
function resetFinder(auto){
 finder={auto,genres:[],lo:'',hi:'',tone:'',plays:'',used:false,search:''}
 skipped.clear();cap=40
}
function fitPlaylist(a){
 const bpm=median(a.map(t=>t.bpm))
 finder.genres=unique(a.map(t=>t.genre).filter(Boolean)).sort()
 finder.lo=bpm?Math.max(0,Math.floor(bpm)-4):''
 finder.hi=bpm?Math.ceil(bpm)+4:''
}
function choices(items,value){
 return items.map(([k,label])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(label)}</option>`).join('')
}
function genreText(){
 return finder.genres.join(', ')||'All genres'
}
function filters(){
 const f=finder,genres=unique(available.map(t=>t.genre).filter(Boolean)).sort()
 const keys=unique(available.map(t=>t.tone).filter(Boolean)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 return `<h3>Find tracks that fit</h3>
 <div class="row spread fitbar"><label><input type="checkbox" id="follow" ${f.auto?'checked':''}> Follow playlist</label>${btn('clearFit','Clear filters')}</div>
 <small>Follow uses the draft’s genres and median BPM ±4. Editing either turns it off.</small>
 <div id="fit">
 <input id="findTrack" placeholder="Search tracks or artists" aria-label="Search tracks or artists" value="${esc(f.search)}">
 <details id="genres"><summary>${esc(genreText())}</summary><div>${genres.map(g=>`<label><input type="checkbox" value="${esc(g)}" ${f.genres.includes(g)?'checked':''}> ${esc(g)}</label>`).join('')||'No genre tags'}</div></details>
 <label>Min BPM<input type="number" min="0" step="any" id="lo" placeholder="Any" value="${f.lo}"></label>
 <label>Max BPM<input type="number" min="0" step="any" id="hi" placeholder="Any" value="${f.hi}"></label>
 <label>Key<select id="tone">${choices([['','Any key'],['last','Compatible with last track'],...keys.map(k=>[k,k])],f.tone)}</select></label>
 <label>Play history<select id="plays">${choices([['','Any'],['yes','Played'],['no','Never played'],['missing','Unknown']],f.plays)}</select></label>
 </div><label class="include"><input type="checkbox" id="used" ${f.used?'checked':''}> Show tracks already in playlist</label>
 <div id="totalFit" class="row spread" role="status"></div><div id="matches" class="scroll"></div>`
}
function playButton(t){
 if(!files.has(t.id))return ''
 return btn('play:'+t.i,current===t&&!player.paused?'Ⅱ':'▶','play',`aria-label="Preview ${esc(t.title)}"`)
}
function trackLabel(t,extra=''){
 return `${playButton(t)}<div class="label">${esc(t.title)}<small>${esc(t.artist)}${meta(t)?' · '+meta(t):''}</small>${extra?'<small class="why">'+esc(extra)+'</small>':''}</div>`
}
function editor(){
 const d=o.draft,a=draftRows(),p={genres:new Set(a.map(t=>t.genre).filter(Boolean)),bpm:median(a.map(t=>t.bpm))}
 if(finder.auto)fitPlaylist(a)
 const counts=new Map();for(const t of a)counts.set(t.genre,(counts.get(t.genre)||0)+1)
 const unresolved=new Set(groups.flat())
 const common=[...p.genres].find(g=>counts.get(g)>a.length*.6)
 return `<div class="split work"><section>${filters()}</section>
 <section><input id="draftName" aria-label="Playlist name" value="${esc(d.name)}" maxlength="100" placeholder="Playlist name">
 <div class="row spread"><small>${stats(a)}</small>${btn('save','Save playlist','dark',a.length?'':'disabled')}</div>
 <div class="row tools">${btn('backedit','Undo','',''+(editStack.length?'':'disabled'))}<select id="sortDraft" aria-label="Sort playlist" ${a.length<2?'disabled':''}><option value="">Sort playlist…</option><option value="up">BPM · low to high</option><option value="down">BPM · high to low</option><option value="key">Key · Camelot</option></select>${drafts.length?`<select id="merge" aria-label="Merge draft"><option value="">Merge draft…</option>${drafts.map(([s],i)=>`<option value="${i}">${esc(s)}</option>`).join('')}</select>`:''}</div>
 <div id="queue" class="scroll">${a.map((t,i)=>{
 const issues=[]
 if(a.length>=3&&p.bpm&&t.bpm&&Math.abs(t.bpm-p.bpm)>8)issues.push(Math.round((t.bpm-p.bpm)*100)/100+' BPM from median')
 if(common&&t.genre&&common!==t.genre)issues.push('Most tracks are '+common)
 if(unresolved.has(t))issues.push('Possible duplicate')
 return `<div class="song" draggable="true" data-position="${i}"><small>${i+1}</small>${trackLabel(t,issues.join(' · '))}<div class="move">${btn('up:'+i,'↑','','aria-label="Move up" '+(!i?'disabled':''))}${btn('down:'+i,'↓','','aria-label="Move down" '+(i===a.length-1?'disabled':''))}</div>${btn('minus:'+i,'−','',`aria-label="Remove ${esc(t.title)}"`)}</div>`
 }).join('')||'<p>Add a track with + or merge a draft. Connect your music folder to preview local files.</p>'}</div>
 <small>Drag to reorder · Ctrl/⌘ Z to undo · Enter in search adds the top result</small>
 <div class="row bottom">${btn('discard','Discard draft')}<small>Saving edits your local XML copy.</small></div></section></div>
 <details><summary>How matching works</summary>Tracks appear in collection order. Select any number of genres. All other filters must match. Compatible keys share a Camelot number or sit one step away on the same ring. Missing play counts are unknown. Skip hides a track until you restore skips, clear filters or reopen the draft.</details>`
}
function discover(){
 const f=finder,used=new Set(o.draft.ids),last=byId.get(o.draft.ids.at(-1))?.tone
 const identities=new Set(draftRows().map(t=>t.key)),q=f.search.trim().toLowerCase(),genres=new Set(f.genres)
 const error=f.lo!==''&&f.hi!==''&&+f.lo>+f.hi?'Minimum BPM exceeds maximum BPM.':
 f.tone==='last'&&!/^(?:1[0-2]|[1-9])[AB]$/.test(last||'')?'Add a track with a recognized key or choose another key filter.':''
 const rows=error?[]:available.filter(t=>!skipped.has(t.id)&&(f.used||!used.has(t.id))
 &&(!genres.size||genres.has(t.genre))
 &&(f.lo===''||t.bpm&&t.bpm>=+f.lo)&&(f.hi===''||t.bpm&&t.bpm<=+f.hi)
 &&(!f.tone||(f.tone==='last'?compatible(t.tone,last):t.tone===f.tone))
 &&(!f.plays||f.plays===(!t.hasPlays?'missing':t.plays?'yes':'no'))
 &&(t.title+' '+t.artist).toLowerCase().includes(q))
 $('#totalFit').innerHTML=`<span>${rows.length} matching track${rows.length===1?'':'s'}</span>${skipped.size?btn('restore','Restore skipped ('+skipped.size+')'):''}`
 $('#matches').innerHTML=rows.slice(0,cap).map(t=>`<div class="song">${trackLabel(t,used.has(t.id)?'In playlist':t.dup&&identities.has(t.key)?'Possible alternate copy':t.hasPlays?t.plays+' plays':'Play count unknown')}${used.has(t.id)?'':btn('skip:'+t.i,'Skip')+btn('plus:'+t.i,'+','add',`aria-label="Add ${esc(t.title)}"`)}</div>`).join('')+(rows.length>cap?btn('more','Show more'):'')||`<p>${error||'No matches. Widen the BPM range or clear filters.'}</p>`
}
function redraw(){
 const selections=Array.from(document.querySelectorAll('#batch input,#dest input'),n=>n.checked),extra=$('#extra')?.value
 const active=document.activeElement?.id
 const offsets=['#matches','#queue'].map(s=>$(s)?.scrollTop||0)
 studio()
 if($('#extra')){$('#extra').value=extra||'';document.querySelectorAll('#batch input,#dest input').forEach((n,i)=>{if(i<selections.length)n.checked=selections[i]})}
 if(active&&['findTrack','draftName','extra','lo','hi','tone','plays'].includes(active))document.getElementById(active)?.focus()
 ;['#matches','#queue'].forEach((s,i)=>{if($(s))$(s).scrollTop=offsets[i]})
}
function move(i,j){
 const ids=o.draft.ids.slice()
 if(i===j||i<0||j<0||j>=ids.length)return
 ids.splice(j,0,...ids.splice(i,1));change(ids)
}
function order(mode){
 const rows=draftRows(),k=mode==='key'?'tone':'bpm'
 rows.sort((a,b)=>!a[k]||!b[k]?Number(!!b[k])-Number(!!a[k]):k==='tone'?a.tone.localeCompare(b.tone,'en',{numeric:true}):(a.bpm-b.bpm)*(mode==='down'?-1:1))
 change(rows.map(t=>t.id))
}
function writeList(name,a,l,parent=root){
 const node=l?.node||xml.createElement('NODE')
 if(!l){
 node.setAttribute('Type','1');node.setAttribute('KeyType','0');parent.appendChild(node);parent.setAttribute('Count',parent.childElementCount)
 }
 node.setAttribute('Name',name)
 node.replaceChildren(...a.map(t=>{const n=xml.createElement('TRACK');n.setAttribute('Key',l?.location?t.path:t.id);return n}))
 node.setAttribute('Entries',a.length);return node
}
function saveDraft(){
 const d=o.draft,name=d.name.trim(),l=lists[d.index],a=draftRows()
 if(!name||!a.length)throw Error('Name the playlist and add at least one track.')
 if(l?.location&&a.some(t=>!t.path||t.ambiguous))throw Error('A track lacks a unique location. Choose a different copy.')
 if(lists.some(x=>x!==l&&x.node.parentNode===(l?.node.parentNode||root)&&x.node.getAttribute('Name')===name))throw Error('Choose a different playlist name.')
 checkpoint();writeList(name,a,l);delete o.draft;editStack=[];finish((l?'Updated ':'Created ')+name+' · '+a.length+' tracks','review')
}


const done=()=>'<p>Nothing left to review here.</p>'+btn('overview','Back to overview','dark')
function duplicates(){
 if(!groups.length)return done()
 const a=groups[0],rank=t=>t.cues*10+t.members.length*4+Math.min(10,t.plays)+(t.low?-15:0)+Math.min(t.rate,1000)/100
 const best=a.slice().sort((x,y)=>rank(y)-rank(x))[0]
 return `<p>${groups.length} ${groups.length===1?'group':'groups'} remaining. Choose a copy for playlist references. Other copies stay in your collection and appear on a manual review list. Cue points stay with each file.</p>
 <h3>${names(a[0])}</h3><div class="copies">${a.map(t=>`<section><div class="eyebrow">${best===t?'Suggested copy':'Other copy'}</div><p>${esc(t.kind)} · ${t.rate||'–'} kbps<br>${meta(t)}<br>${t.cues} cue marks · ${t.plays} plays<br>${t.members.length} ${t.members.length===1?'playlist':'playlists'}</p><small>${esc(t.path||'No path')}</small><div class="row bottom">${playButton(t)}${btn('keep:'+t.i,'Use this copy',best===t?'dark':'')}</div></section>`).join('')}</div>
 <p>Suggestions weigh bitrate, cue marks, plays and playlist use. Check for different edits before choosing.</p>${btn('keepall','Keep all')} ${btn('skipdup','Dismiss group')}`
}
function keep(t){
 const a=groups[0],others=a.filter(x=>x!==t)
 if(lists.some(l=>l.location&&a.some(x=>l.keys.has(x.path))&&(!t.path||a.some(x=>x.ambiguous))))throw Error('Cannot safely remap a shared or missing path. Keep all copies or skip.')
 checkpoint()
 for(const l of lists){
 const k=x=>l.location?x.path:x.id,keys=new Set(others.map(k))
 if(![...keys].some(x=>l.keys.has(x)))continue
 let kept=l.keys.has(k(t))
 for(const n of [...l.node.children])if(keys.has(n.getAttribute('Key'))){
 if(kept)n.remove()
 else{n.setAttribute('Key',k(t));kept=true}
 }
 l.node.setAttribute('Entries',l.node.childElementCount)
 }
 o.redundant.push(...others.map(x=>x.id))
 if(o.draft&&o.draft.ids.some(id=>others.some(x=>x.id===id)))o.draft.ids=unique(o.draft.ids.map(id=>others.some(x=>x.id===id)?t.id:id))
 editStack=[];finish('Preferred '+(t.path||t.id)+' for '+t.title)
}
const download=(data,file)=>{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data],{type:'text/plain'}));link.download=file;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
const report=a=>a.map(t=>[t.artist,t.title,t.rate+' kbps',t.path].join(' — ')).join('\n')
function quality(){
 if(!low.length)return done()
 return `<p>${low.length} files below 256 kbps. Listen first. Bitrate alone can’t tell you how a file sounds. Dismiss anything you want to keep before building the replacement list.</p>
 <div class="row">${btn('replacement','Create replacement playlist','dark')}${btn('report','Export list ↓')}</div><div class="bottom">${low.map(t=>`<div class="song">${trackLabel(t,t.rate+' kbps')}<a href="https://www.beatport.com/search?q=${encodeURIComponent(t.artist+' '+t.title)}" target="_blank" rel="noreferrer">Beatport ↗</a>${btn('ignore:'+t.i,'Dismiss')}</div>`).join('')}</div>`
}
function filing(){
 if(!inbox.length)return done()
 return `<p>${inbox.length} remaining. Select tracks, then choose one or more destinations.</p><div class="split work"><section><div class="row">${btn('batch','Select visible')}${btn('none','Clear')}</div><div class="scroll" id="batch">${inbox.slice(0,cap).map((t,i)=>`<div class="song"><input type="checkbox" aria-label="Select ${esc(t.title)}" value="${t.i}" ${i?'':'checked'}>${trackLabel(t)}</div>`).join('')}${inbox.length>cap?btn('expand','Show more'):''}</div></section>
 <section><h3>Add to playlists</h3><div class="scroll" id="dest">${lists.map((l,i)=>`<label class="song"><input type="checkbox" value="${i}"> ${esc(l.path)}</label>`).join('')}</div><input id="extra" placeholder="New playlist name" maxlength="100" aria-label="New playlist name"><div class="row bottom">${btn('file','Add selected','dark')}${btn('skip','Leave unassigned')}</div></section></div>`
}
function fileTracks(skip){
 const a=Array.from(document.querySelectorAll('#batch :checked'),n=>tracks[n.value])
 const dest=Array.from(document.querySelectorAll('#dest :checked'),n=>lists[n.value])
 const name=$('#extra').value.trim()
 if(!a.length)throw Error('Select at least one track.')
 if(!skip){
 if(o.draft&&dest.includes(lists[o.draft.index]))throw Error('Save your open draft before adding to this playlist.')
 if(!dest.length&&!name)throw Error('Choose a playlist or enter a new name.')
 if(name&&lists.some(l=>l.path===name))throw Error('That name is already in use.')
 if(dest.some(l=>l.location)&&a.some(t=>!t.path||t.ambiguous))throw Error('These tracks need unique locations for this playlist.')
 }
 checkpoint()
 if(skip)o.skipped.push(...a.map(t=>t.id))
 else{
 for(const l of dest){
 for(const t of a){let n=xml.createElement('TRACK');n.setAttribute('Key',l.location?t.path:t.id);l.node.appendChild(n)}
 l.node.setAttribute('Entries',l.node.childElementCount)
 }
 if(name)writeList(name,a)
 }
 finish(skip?'Left '+a.length+' unassigned':'Added '+a.length+' to '+[...dest.map(l=>l.path),name].filter(Boolean).join(', '))
}
function summary(){
 return `<div class="split"><section><div class="eyebrow">Session changes</div>${o.log.slice().reverse().map(x=>`<div class="song">${esc(x)}</div>`).join('')||'<p>No saved changes yet.</p>'}
 ${o.draft?'<p>Your unfinished draft is excluded from the export.</p>'+btn('resume','Resume draft'):''}
 ${o.redundant.length?btn('manual','Download manual review list ('+o.redundant.length+') ↓'):''}</section>
 <section><div class="eyebrow">Rekordbox XML</div><p>${o.sample?'Sample XML uses fictional file paths. ':''}Crate exports a copy. Your original XML and audio files stay untouched. Dismissals and skipped items stay in this browser.</p><button class="dark" data-act="export">Export XML ↓</button>
 <p>Keep your original backup. In Rekordbox, set the downloaded XML as the imported library under Preferences → Advanced → Database. Open the rekordbox xml panel and import the playlists you want. Check existing playlists before replacing them.</p></section></div>`
}



function stopAudio(){
 player.pause();if(player.src)URL.revokeObjectURL(player.src);player.removeAttribute('src');current=null
}
function audioStatus(s){
 status=s;if($('#audioStatus'))$('#audioStatus').textContent=s
}
function deck(){
 const bar=$('#deck')
 if(!bar)return
 bar.hidden=!current
 if(current){bar.innerHTML='<span>'+names(current)+'</span>';bar.appendChild(player);player.controls=true}
}
function icons(){
 for(const n of document.querySelectorAll('.play'))n.textContent=current===tracks[n.dataset.do.split(':')[1]]&&!player.paused?'Ⅱ':'▶'
}
player.onpause=player.onplaying=player.onended=icons
function preview(t){
 if(current===t&&!player.paused){player.pause();return}
 stopAudio();current=t;player.src=URL.createObjectURL(files.get(t.id))
 deck();player.play().catch(e=>{if(e.name!=='AbortError')audioStatus('This browser cannot play that file.')})
}
function connect(){
 const input=document.createElement('input');input.type='file';input.multiple=true;input.webkitdirectory=true
 const session=o
 input.onchange=()=>{
 if(o!==session||mode!=='organize')return
 stopAudio();files.clear()
 const map=new Map()
 for(const f of input.files){
 if(!/\.(mp3|m4a|aac|ogg|opus|wav|flac|aiff?|webm)$/i.test(f.name))continue
 const key=f.name.normalize()
 if(!map.has(key))map.set(key,[])
 map.get(key).push(f)
 }
 const used=new Map()
 for(const t of tracks){
 let path=t.path
 try{path=decodeURIComponent(path)}catch{}
 path=path.normalize().replaceAll('\\','/')
 const candidates=map.get(path.split('/').pop())||[]
 const exact=candidates.filter(f=>path.endsWith('/'+f.webkitRelativePath.normalize()))
 const f=exact.length===1?exact[0]:candidates.length===1?candidates[0]:null
 if(f){if(!used.has(f))used.set(f,new Set());used.get(f).add(path);files.set(t.id,f)}
 }
 for(const [id,f] of files)if(used.get(f).size>1)files.delete(id)
 status=files.size?files.size+' matched by path or unique filename':'No matching music files found';redraw()
 }
 input.click()
}
function act(command){
 const [cmd,id]=command.split(':'),i=+id,t=tracks[i],d=o.draft
 switch(cmd){
 case 'overview':case 'review':case 'strategies':case 'existing':case 'dups':case 'low':case 'browse':case 'inbox':return go(cmd)
 case 'import':stopAudio();pending={};reset();return upload()
 case 'new':{
 let name='New playlist',n=2
 while(lists.some(l=>l.path===name))name='New playlist '+n++
 return begin(name)
 }
 case 'resume':return resume()

 case 'list':return begin(lists[i].node.getAttribute('Name'),members(lists[i]),i)
 case 'plus':return change([...d.ids,t.id])
 case 'minus':return change(d.ids.filter((_,j)=>j!==i))
 case 'up':case 'down':return move(i,i+(cmd==='up'?-1:1))
 case 'clearFit':resetFinder(false);return studio()
 case 'skip':skipped.add(t.id);if(current===t){stopAudio();deck()}return discover()
 case 'restore':skipped.clear();return discover()
 case 'backedit':if(editStack.length){d.ids=editStack.pop();save();redraw()}return
 case 'more':cap+=40;return discover()
 case 'save':return saveDraft()
 case 'discard':if(confirm('Discard this unfinished draft?')){delete o.draft;save();go('overview')}return
 case 'undo':if(undoStack.length){o=undoStack.pop();setup(o.raw);editStack=[];save();go('overview')}return
 case 'keep':return keep(t)
 case 'keepall':case 'skipdup':
 checkpoint();o.kept.push(groups[0][0].key);return finish((cmd==='keepall'?'Kept all copies of ':'Skipped ')+groups[0][0].title)
 case 'ignore':checkpoint();o.ignored.push(t.id);return finish('Dismissed '+t.title+' from bitrate review')
 case 'report':return download(report(low),exportName('crate-replacements','txt'))
 case 'manual':return download(report(o.redundant.map(id=>byId.get(id))),exportName('crate-review','txt'))
 case 'replacement':return begin('Find replacements',low)
 case 'batch':case 'none':document.querySelectorAll('#batch input').forEach(n=>n.checked=cmd==='batch');return
 case 'expand':{
 const checked=new Set(Array.from(document.querySelectorAll('#batch :checked'),n=>n.value)),dest=Array.from(document.querySelectorAll('#dest input'),n=>n.checked)
 cap+=40;redraw();document.querySelectorAll('#batch input').forEach(n=>n.checked=checked.has(n.value));document.querySelectorAll('#dest input').forEach((n,i)=>n.checked=dest[i]);return
 }
 case 'file':case 'skip':return fileTracks(cmd==='skip')
 case 'play':return preview(t)
 case 'connect':return connect()

 }
}
tool.addEventListener('click',e=>{
 const n=e.target.closest('[data-do]')
 if(n)try{act(n.dataset.do)}catch(err){$('#warning').textContent=err.message;$('#warning').scrollIntoView({block:'nearest'})}
})
tool.addEventListener('change',e=>{
 if(e.target.closest('#strategies'))return
 if(!e.target.closest('#studio'))return
 e.stopImmediatePropagation()
 const n=e.target
 if(n.id==='sortDraft'&&n.value)return order(n.value)
 if(n.id==='follow'){finder.auto=n.checked;cap=40;return studio()}
 if(n.closest('#genres')){
 finder.genres=Array.from(document.querySelectorAll('#genres input:checked'),x=>x.value)
 $('#genres summary').textContent=genreText()
 finder.auto=$('#follow').checked=false
 }else if(['plays','tone','used'].includes(n.id))finder[n.id]=n.id==='used'?n.checked:n.value
 else if(n.id!=='merge')return
 if(n.id!=='merge'){cap=40;discover();$('#matches').scrollTop=0}
 if(n.id==='merge'&&n.value!=='')change(unique([...o.draft.ids,...drafts[n.value][1].map(t=>t.id)]))
},true)
tool.addEventListener('input',e=>{
 const n=e.target
 if(n.id==='draftName'){o.draft.name=n.value;save()}
 if(['findTrack','lo','hi'].includes(n.id)){
 if(n.id!=='findTrack')finder.auto=$('#follow').checked=false
 finder[n.id==='findTrack'?'search':n.id]=n.value;cap=40;discover();$('#matches').scrollTop=0
 }
})
tool.addEventListener('dragstart',e=>{const n=e.target.closest('[data-position]');if(n){drag=+n.dataset.position;e.dataTransfer.setData('text/plain',String(drag))}})
tool.addEventListener('dragend',()=>drag=-1)
tool.addEventListener('drop',e=>{const n=e.target.closest('[data-position]');if(n&&drag>=0){move(drag,+n.dataset.position);drag=-1}})
document.addEventListener('keydown',e=>{
 if(!$('#studio')||$('dialog').open||view==='strategies')return
 if(e.target.id==='findTrack'&&e.key==='Enter'){$('#matches .add')?.click();$('#findTrack').focus();return}
 if(e.target.matches('input,select,textarea'))return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();act(view==='edit'?'backedit':'undo')}
 if(view==='inbox'&&e.key==='Enter'&&!e.target.matches('button'))act('file')
})
init()

