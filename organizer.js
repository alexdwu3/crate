const organizer=(()=>{
 const modes={
 auto:['Recommend a structure','Use the tags in my collection'],
 genre:['Genre','Find a particular sound'],
 bpm:['Tempo','Stay in a BPM range'],
 key:['Musical key','Plan harmonic transitions'],
 history:['Familiarity','Rediscover overlooked tracks'],
 energy:['Energy','Shape the arc of a set'],
 mood:['Mood','Group tracks by feel'],
 custom:['Custom rules','Combine filters into a playlist']
 }
 const tags={energy:['Warm-up','Groove','Peak time','Closing'],mood:['Dark','Playful','Euphoric','Mellow','Emotional']}
 let state,plans
 function reset(){
 state={mode:'auto',step:5,cuts:'',threshold:5,min:'',max:'',genre:'',tone:'',history:'',open:'',off:new Set(),exclude:new Set(),cursor:{energy:0,mood:0},names:new Map(),limit:60}
 }
 reset()
 const validKey=t=>/^(?:[1-9]|1[0-2])[AB]$/.test(t.tone)
 const tagged=t=>!['','unknown','other','unclassified','untagged'].includes(t.genre.toLowerCase())
 const bpm=t=>Number.isFinite(t.bpm)&&t.bpm>0
 const validDate=t=>/^\d{4}-\d\d-\d\d/.test(t.added)&&Number.isFinite(Date.parse(t.added))
 function groupsFor(type,a){
 const buckets=new Map()
 const put=(name,t)=>{
 if(!name)return
 if(!buckets.has(name))buckets.set(name,[])
 buckets.get(name).push(t)
 }
 const recent=type==='history'?a.filter(validDate).sort((x,y)=>y.added.localeCompare(x.added)):[]
 const latest=recent.length?Date.parse(recent[0].added)-29*86400000:0
 const cuts=state.mode==='bpm'&&state.cuts?state.cuts.split(',').map(Number):[]
 const step=state.mode==='auto'?5:state.step,threshold=state.mode==='auto'?5:state.threshold
 for(const t of a){
 switch(type){
 case 'genre':put(tagged(t)?t.genre:'',t);break
 case 'key':if(validKey(t))put(t.tone,t);break
 case 'history':
 if(t.hasPlays)put(t.plays===0?'Never played':t.plays>=threshold?'In rotation':'Lightly played',t)
 if(validDate(t)&&Date.parse(t.added)>=latest)put('Recently added',t)
 break
 case 'bpm':{
 if(!bpm(t))break
 const n=t.bpm,lo=Math.floor(n/step)*step
 const i=cuts.findIndex(c=>n<c)
 put(!cuts.length?`${lo}–${lo+step-1} BPM`:i<0?cuts.at(-1)+'+ BPM':i===0?'Below '+cuts[0]+' BPM':`${cuts[i-1]}–${cuts[i]-1} BPM`,t)
 break}
 case 'energy':case 'mood':
 put(o.labels?.[type]?.[t.i],t);break
 case 'custom':
 if((!state.min||bpm(t)&&t.bpm>=+state.min)&&(!state.max||bpm(t)&&t.bpm<=+state.max)&&(!state.genre||t.genre===state.genre)&&(!state.tone||t.tone===state.tone)&&(!state.history||t.hasPlays&&(state.history==='new'?t.plays===0:t.plays>0)))put('My selection',t)
 }
 }
 return [...buckets].map(([name,rows])=>({name,rows,type,id:JSON.stringify([type,name])})).sort((a,b)=>type==='bpm'?a.rows[0].bpm-b.rows[0].bpm:a.name.localeCompare(b.name,undefined,{numeric:true}))
 }
 function suggest(){
 const n=available.length,genres=groupsFor('genre',available),tempos=groupsFor('bpm',available),history=groupsFor('history',available)
 const useful=g=>g.filter(x=>x.rows.length>=2)
 const count=g=>g.reduce((s,x)=>s+x.rows.length,0)
 const strong=useful(genres),bands=useful(tempos)
 const gGood=strong.length>=2&&count(strong)>=n*.6&&strong.length<=20
 const bGood=bands.length>=2&&count(bands)>=n*.5
 const chosen=[],why=[]
 if(gGood){chosen.push(...strong);why.push(`${count(strong)} of ${n} tracks share a genre tag with another track. Start with these ${strong.length} genres.`)}
 if(bGood&&(!gGood||bands.length<=10)){chosen.push(...bands);why.push(`${count(bands)} tracks fall into ${bands.length} tempo ranges with at least two tracks each. Use these to find a close BPM match.`)}
 if(!chosen.length){
 const byKey=useful(groupsFor('key',available))
 if(byKey.length>1&&count(byKey)>n*.5){chosen.push(...byKey);why.push('Genre and tempo offer few useful groups. Several tracks share a musical key, so try matching keys.')}
 else if(!history.length){chosen.push({name:'Listen through',rows:available,type:'custom',id:'listen'});why.push('There are too few shared tags for reliable groups. Start with a listening pass, then label energy or mood.')}
 }
 if(history.length){
 chosen.push(...history);if(history.some(x=>x.name!=='Recently added'))why.push('Find overlooked tracks by play count. Five plays puts a track in rotation.')
 if(history.some(x=>x.name==='Recently added'))why.push('Recent additions cover the 30 days ending on the latest addition in your library.')
 }
 return [chosen,why.join(' ')]
 }
 function select(k,title,values){
 return `<label>${title}<select data-field="${k}">${values.map(x=>{const [value,label]=Array.isArray(x)?x:[x,x];return `<option value="${esc(value)}" ${String(state[k])===String(value)?'selected':''}>${esc(label)}</option>`}).join('')}</select></label>`
 }
 const field=(key,title,placeholder,type='number')=>`<label>${title}<input type="${type}" data-field="${key}" placeholder="${placeholder}" value="${esc(state[key])}" ${type==='number'?'min="1" max="999"':''}></label>`
 function controls(){
 switch(state.mode){
 case 'bpm':return `<div class="rules">${select('step','Interval',[2,3,5,10,15,20].map(n=>[n,n+' BPM']))}${field('cuts','Custom boundaries','120, 125, 130, 140','text')}${btn('interval','Reset ranges')}</div><small>Enter increasing BPM values separated by commas to override the interval. Tempo rounds to the nearest BPM.</small>`
 case 'genre':return 'Tracks with the same genre tag go together. Untagged tracks stay in your collection. Try tempo for files without a useful genre.'
 case 'key':return 'Each playlist contains one Camelot key. For a close harmonic match, try the same number with the other letter or move one number in either direction with the same letter.'
 case 'history':return `<div class="rules">${field('threshold','Plays to count as in rotation','5')}</div>Zero plays means never played. Missing counts are left out. Recently added covers 30 days ending on the latest DateAdded in your XML.`
 case 'custom':{
 const options=key=>[['','Any'],...unique(available.map(t=>t[key]).filter(Boolean)).sort()]
 return `<div class="rules">${field('min','Min BPM','Any')}${field('max','Max BPM','Any')}${select('genre','Genre',options('genre'))}${select('tone','Key',options('tone'))}${select('history','Plays',[['','Any'],['new','Never played'],['used','Played']])}</div>${btn('apply','Preview matches')}`
 }
 case 'energy':case 'mood':return labeler()
 default:return ''
 }
 }
 function labeler(){
 const k=state.mode,idx=Math.min(state.cursor[k],available.length-1),t=available[idx]
 const label=x=>o.labels?.[k]?.[x.i]
 return `<small>${available.filter(label).length} of ${available.length} labeled · Choose by ear. ${files.size?'':'Connect a music folder to preview tracks.'}</small>
 <div class="song">${trackLabel(t,label(t))}${btn('prev','←','','aria-label="Previous track"')}${idx+1} / ${available.length}${btn('next','→','','aria-label="Next track"')}</div>
 <div class="row">${tags[k].map((name,i)=>btn('label:'+i,name,label(t)===name?'dark':'')).join('')}${btn('clearlabel','Clear label')}${btn('unrated','Next unlabeled')}</div>`
 }


 function validation(){
 const positive=n=>Number.isInteger(+n)&&+n>0&&+n<1000
 if(state.mode==='bpm'&&state.cuts){
 const cuts=state.cuts.split(',').map(Number)
 if(cuts.some((x,i)=>!positive(x)||i&&x<=cuts[i-1]))return 'Use increasing whole numbers from 1 to 999, separated by commas.'
 }
 if(state.mode==='history'&&(!positive(state.threshold)||state.threshold<2))return 'Use a play threshold from 2 to 999.'
 if(state.mode==='custom'&&([state.min,state.max].some(x=>x&&!positive(x))||state.max&&+state.min>+state.max))return 'Check the tempo range. Use whole numbers from 1 to 999 with the lower value first.'
 }
 function preview(){
 const problem=validation()
 if(problem){plans=[];return `<p role="alert">${problem}</p>`}
 const [result,why]=state.mode==='auto'?suggest():[groupsFor(state.mode,available),'']
 plans=result.map(g=>({...g,uid:state.mode+g.id}))
 if(!plans.length)return '<p>'+(['energy','mood'].includes(state.mode)?'Choose a label to start your first playlist.':'No tracks match. Try another strategy or adjust your rules.')+'</p>'
 const rows=plans.map((g,i)=>{
 const selected=!state.off.has(g.uid)
 const open=state.open===g.uid
 const count=g.rows.filter(t=>!excluded(g,t)).length
 const name=state.names.get(g.uid)??g.name
 return `<div class="plan">
 <div class="line"><input type="checkbox" data-picklist="${i}" aria-label="Include ${esc(name)}" ${selected?'checked':''}>
 ${btn('expand:'+i,`<span>${esc(name||'Untitled')}</span><small>${count} / ${g.rows.length} tracks</small>${open?'−':'+'}`,'toggle',`aria-expanded="${open}"`)}</div>
 ${open?`<div class="inside"><label>Playlist name <input aria-label="Playlist name" maxlength="100" data-name="${i}" value="${esc(name)}"></label>
 ${g.rows.slice(0,state.limit).map(t=>`<div class="song"><input type="checkbox" aria-label="Include ${esc(t.title)}" data-track="${i}:${t.i}" ${excluded(g,t)?'':'checked'}>${trackLabel(t,t.hasPlays?t.plays+' plays':'')}</div>`).join('')}
 ${g.rows.length>state.limit?btn('load','Show more'):''}</div>`:''}</div>`
 })
 const chosen=selection(),covered=new Set(chosen.flatMap(g=>g.rows.map(t=>t.id)))
 return `${why?'<p>'+esc(why)+'</p>':''}<div class="row spread summary"><span>${covered.size} of ${available.length} tracks included</span>${btn('all','Select all')}${btn('none','Clear')}</div>
 <small>Expand a playlist to rename it or exclude tracks. Tracks can appear in multiple playlists.</small>
 ${rows.map((row,i)=>(i===0||plans[i-1].type!==plans[i].type?`<div class="eyebrow">${modes[plans[i].type][0]}</div>`:'')+row).join('')}
 <div class="row spread commit"><small>New folder · ${esc(folderName())}<br>Existing playlists stay intact.</small>${btn('create',`Create ${chosen.length} playlist${chosen.length===1?'':'s'} ↗`,'dark',chosen.length?'':'disabled')}</div>`
 }
 function excluded(g,t){return state.exclude.has(g.uid+':'+t.i)}
 function selection(){
 return plans.filter(g=>!state.off.has(g.uid)).map(g=>({...g,name:(state.names.get(g.uid)??g.name).trim(),rows:g.rows.filter(t=>!excluded(g,t))})).filter(g=>g.rows.length)
 }
 function folderName(){
 const taken=new Set(Array.from(root.children,n=>n.getAttribute('Name')))
 const base='Crate · '+(state.mode==='auto'?'Recommended':modes[state.mode][0])
 let name=base,i=2
 while(taken.has(name))name=base+' '+i++
 return name
 }
 function folder(parent,name){
 const n=xml.createElement('NODE')
 n.setAttribute('Name',name);n.setAttribute('Type','0');n.setAttribute('Count','0')
 parent.appendChild(n);parent.setAttribute('Count',parent.childElementCount)
 return n
 }
 function create(){
 const chosen=selection()
 if(!chosen.length||validation())return
 if(chosen.some(g=>!g.name)||new Set(chosen.map(g=>g.type+':'+g.name.toLowerCase())).size!==chosen.length){
 $('#planError').textContent='Give each selected playlist a distinct name within its group.'
 $('#planError').scrollIntoView({block:'nearest'});return
 }
 checkpoint()
 const name=folderName(),base=folder(root,name),children=new Map()
 for(const g of chosen){
 if(state.mode==='auto'&&!children.has(g.type))children.set(g.type,folder(base,modes[g.type][0]))
 writeList(g.name,g.rows,null,children.get(g.type)||base)
 }
 finish('Created '+name+' · '+chosen.length+' playlist'+(chosen.length===1?'':'s'),'review')
 }
 function render(){
 if(!available.length)return '<p>No tracks to organize. Import a collection to get started.</p>'
 return `<div id="strategies"><section><div class="eyebrow">Choose a strategy</div>${Object.entries(modes).map(([id,[name,hint]])=>btn('mode:'+id,`<span>${name}<small>${hint}</small></span><b>↗</b>`,'method',`aria-pressed="${state.mode===id}"`)).join('')}</section>
 <section class="preview"><div class="eyebrow">Playlist preview</div><h3>${state.mode==='auto'?'Recommended for you':modes[state.mode][0]}</h3><div class="control">${controls()}</div><div id="planError" role="alert"></div><div id="plans">${preview()}</div></section></div>`
 }
 function update(){
 $('#plans').innerHTML=preview()
 $('#planError').textContent=''
 }
 function show(){
 $('#content').innerHTML=render();icons()
 }
 function handle(cmd,arg){
 const k=state.mode,i=Number(arg)
 switch(cmd){
 case 'mode':stopAudio();deck();state.mode=arg;state.open='';show();if(innerWidth<850)$('#strategies .preview').scrollIntoView({block:'start'});return
 case 'interval':state.cuts='';state.step=5;return show()
 case 'expand':state.open=state.open===plans[i].uid?'':plans[i].uid;state.limit=60;break
 case 'all':case 'none':for(const g of plans)state.off[cmd==='all'?'delete':'add'](g.uid);break
 case 'load':state.limit+=60;break
 case 'create':return create()
 case 'prev':case 'next':case 'label':case 'clearlabel':case 'unrated':{
 const n=available.length,pos=Math.min(state.cursor[k],n-1)
 stopAudio();deck()
 if(cmd==='label'||cmd==='clearlabel'){
 o.labels??={energy:{},mood:{}}
 if(cmd==='label')o.labels[k][available[pos].i]=tags[k][i]
 else delete o.labels[k][available[pos].i]
 save()
 }
 if(cmd==='unrated'||cmd==='label'){
 for(let j=1;j<=n;j++)if(!o.labels?.[k]?.[available[(pos+j)%n].i]){state.cursor[k]=(pos+j)%n;break}
 }else if(cmd!=='clearlabel')state.cursor[k]=(n+pos+(cmd==='prev'?-1:1))%n
 return show()
 }
 default:if(cmd!=='apply')return
 }
 update();icons()
 }
 tool.addEventListener('click',e=>{
 const el=e.target.closest('#strategies button[data-do]')
 if(!el||el.dataset.do.startsWith('play:'))return
 e.stopImmediatePropagation();handle(...el.dataset.do.split(':'))
 },true)
 tool.addEventListener('input',e=>{
 const n=e.target
 if(!n.closest('#strategies'))return
 const d=n.dataset
 if(d.name!==undefined){state.names.set(plans[d.name].uid,n.value);n.closest('.plan').querySelector('.toggle span').textContent=n.value||'Untitled';return}
 if(d.field){
 state[d.field]=n.value
 if(d.field==='step'){state.cuts='';$('#strategies [data-field=cuts]').value=''}
 update()
 }
 })
 tool.addEventListener('change',e=>{
 const n=e.target
 if(!n.closest('#strategies'))return
 e.stopImmediatePropagation()
 const d=n.dataset
 if(d.picklist!==undefined)state.off[n.checked?'delete':'add'](plans[d.picklist].uid)
 else if(d.track){const [i,t]=d.track.split(':');state.exclude[n.checked?'delete':'add'](plans[i].uid+':'+t)}
 else return
 update();icons()
 },true)
 return {render,reset}
})()

