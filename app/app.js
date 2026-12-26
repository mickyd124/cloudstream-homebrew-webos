(function(){
'use strict';
var C=window.CloudCore, main=document.getElementById('main'),player=document.getElementById('player'),video=document.getElementById('video');
var key='cloudstream-webos-state-v1', page='home', backPage='library', current=null, focusBefore=null, noticeTimer=0, saveTick=0, playing=null, resumeAt=0, sourceRequest=0;
var panelTimer=0;
var state={manual:[],sources:[],favorites:[],history:[],resume:{}};
try{var old=JSON.parse(localStorage.getItem(key)||'null');if(old&&Array.isArray(old.manual)&&Array.isArray(old.sources)&&Array.isArray(old.favorites)&&Array.isArray(old.history)&&old.resume)state=old;}catch(e){}
function persist(){try{localStorage.setItem(key,JSON.stringify(state));return true;}catch(e){notify('Storage is full or unavailable. Changes will last only until the app closes.');return false;}}
function el(tag,cls,text,parent){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=text;if(parent)parent.appendChild(e);return e;}
function button(parent,title,fn,cls){var b=el('button',cls,title,parent);b.type='button';b.addEventListener('click',fn);return b;}
function heading(t,desc){el('h1','',t,main);if(desc)el('p','',desc,main);}
function actions(parent){return el('div','actions',null,parent);}
function notify(msg){var n=document.getElementById('notice');n.textContent=msg;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(function(){n.hidden=true;},6500);}
function anyItem(){var items=state.manual.slice();state.sources.forEach(function(s){items=items.concat(s.items||[]);});return C.dedupe(items.concat(state.favorites,state.history));}
function findItem(url){var a=anyItem();for(var i=0;i<a.length;i++)if(a[i].url===url)return a[i];return null;}
function hasFav(item){return state.favorites.some(function(i){return i.url===item.url;});}
function toggleFav(item){var exists=hasFav(item);state.favorites=state.favorites.filter(function(i){return i.url!==item.url;});if(!exists)state.favorites.unshift(item);persist();renderDetail(item);notify(exists?'Removed from favourites':'Saved to favourites');}
function art(parent,item){
  var a=el('div','art',null,parent);el('span','',item.category==='Live TV'?'◉':'▶',a);
  if(item.poster){var im=el('img','',null,a);im.alt='';im.onerror=function(){im.parentNode&&im.parentNode.removeChild(im);};im.src=item.poster;}
  el('span','kind',item.category,a);return a;
}
function grid(parent,items,emptyText){
  if(!items.length){el('div','empty',emptyText,parent);return;}
  var g=el('div','grid',null,parent);
  items.forEach(function(item){var b=button(g,'',function(){backPage=page;renderDetail(item);},'media-card');art(b,item);var d=el('div','card-text',null,b);el('span','card-title',item.title,d);el('span','card-detail',hasFav(item)?'Saved · '+item.category:item.category,d);});
}
function section(t,items,emptyText){var s=el('div','section',null,main);el('h2','',t,s);grid(s,items,emptyText);}
function navigate(next,focus){sourceRequest++;page=next;current=null;render();if(focus!==false)focusFirst(main);}
function highlight(){var nav=document.querySelectorAll('nav button');for(var i=0;i<nav.length;i++)nav[i].className=nav[i].getAttribute('data-page')===page?'active':'';}
function render(){main.innerHTML='';main.scrollTop=0;highlight();
  if(page==='home')renderHome();else if(page==='library')renderLibrary();else if(page==='favorites'){heading('Favourites','Your saved videos and streams.');grid(main,state.favorites,'Nothing saved yet. Open a video and select Add to favourites.');}
  else if(page==='sources')renderSources();else if(page==='settings')renderSettings();
}
function renderHome(){
  heading('Welcome to CloudStream TV','Your media, on the big screen.');
  var h=el('div','hero',null,main);el('h2','','Watch from your own sources',h);el('p','','Add a streaming link, M3U playlist or webOS media catalog. Pick up where you left off, or save your favourites for later.',h);var a=actions(h);
  button(a,'Add sources',function(){navigate('sources');},'primary');button(a,'Open library',function(){navigate('library');});
  section('Continue watching',state.history.filter(function(i){return state.resume[i.url]>0;}).slice(0,8),'Watched videos with a saved playback position appear here.');
  section('Recently added',C.dedupe(state.manual.concat([].concat.apply([],state.sources.map(function(s){return s.items||[];})))).slice(0,12),'Add a source to populate your library.');
}
function renderLibrary(){
  heading('Library','Browse videos and streams from your added sources.');
  var items=C.dedupe(state.manual.concat([].concat.apply([],state.sources.map(function(s){return s.items||[];}))));
  var bar=actions(main),q=el('input','search',null,bar);q.type='search';q.placeholder='Search your library';q.setAttribute('aria-label','Search library');
  button(bar,'Search',update,'primary');button(bar,'Add source',function(){navigate('sources');});
  var cats=el('select','',null,main);cats.setAttribute('aria-label','Filter category');
  el('option','','All categories',cats).value='';var seen=Object.create(null);items.forEach(function(i){if(!seen[i.category]){seen[i.category]=true;el('option','',i.category,cats).value=i.category;}});
  var results=el('div','section',null,main);q.addEventListener('input',update);cats.addEventListener('change',update);q.addEventListener('keydown',function(e){if(e.keyCode===13){e.preventDefault();update();focusFirst(results);}});update();
  function update(){results.innerHTML='';var filtered=C.match(items,q.value).filter(function(i){return !cats.value||i.category===cats.value;});el('h2','',filtered.length+' '+(filtered.length===1?'item':'items'),results);grid(results,filtered,items.length?'No matching videos.':'No videos yet. Add a source or direct stream URL.');}
}
function field(parent,label,placeholder,value,type){var l=el('label','',label,parent);var f=el(type==='textarea'?'textarea':'input','',null,parent);if(type!=='textarea')f.type=type||'text';f.id='field-'+Math.random().toString(36).slice(2);l.htmlFor=f.id;f.placeholder=placeholder||'';f.value=value||'';return f;}
function renderSources(){
  heading('Sources','Manage your streaming links and media catalogs. Use sources you own or are permitted to access.');
  var direct=el('div','form-panel',null,main);el('h2','','Add a direct stream',direct);
  var title=field(direct,'Title','My video'),url=field(direct,'Video or HLS URL','https://…/video.mp4','','url');
  var da=actions(direct);button(da,'Save stream',function(){var item=C.normalizeItem({title:title.value,url:url.value,category:/\.m3u8(?:\?|$)/i.test(url.value)?'HLS':'Video'});if(!item){notify('Enter a title and a valid HTTP or HTTPS URL.');return;}
    state.manual=C.dedupe([item].concat(state.manual));persist();render();notify('Stream added');focusFirst(main);},'primary');
  var remote=el('div','form-panel',null,main);el('h2','','Add catalog or playlist',remote);el('p','','Import a webOS JSON catalog or extended M3U playlist via URL. The server must permit cross-origin requests.',remote);
  var label=field(remote,'Source name','My media catalog'),sourceUrl=field(remote,'Catalog / M3U URL','https://…/catalog.json','','url');
  var ra=actions(remote);var add=button(ra,'Import from URL',function(){var u=C.httpUrl(sourceUrl.value);if(!u){notify('Enter a valid HTTP or HTTPS catalog URL.');return;}var id=u;add.disabled=true;notify('Loading catalog…');loadSource(u,function(err,result){add.disabled=false;if(err){notify(err);return;}putSource({id:id,url:u,title:label.value.trim()||result.title,items:result.items});render();notify('Imported '+result.items.length+' items.');focusFirst(main);});},'primary');
  var paste=el('div','form-panel',null,main);el('h2','','Paste local catalog',paste);var pt=field(paste,'Name','My playlist'),data=field(paste,'M3U or JSON content','Paste a playlist or catalog with absolute media URLs here.','','textarea');
  button(paste,'Import pasted catalog',function(){try{var res=C.parse(data.value);putSource({id:'local-'+Date.now(),url:'',title:pt.value.trim()||res.title,items:res.items});render();notify('Imported '+res.items.length+' items.');focusFirst(main);}catch(e){notify(e.message);}},'primary');
  el('h2','','Saved sources',main);
  if(!state.sources.length)el('div','empty','No imported catalogs.',main);
  state.sources.forEach(function(s){var row=el('div','source-row',null,main),info=el('div','',null,row);el('h3','',s.title,info);el('p','',s.items.length+' items · '+(s.url?'Remote catalog':'Pasted catalog'),info);
    if(s.url){var refresh=button(row,'Refresh',function(){refresh.disabled=true;notify('Refreshing '+s.title+'…');loadSource(s.url,function(err,res){refresh.disabled=false;if(err){notify(err);return;}s.items=res.items;persist();render();notify('Catalog refreshed.');focusFirst(main);});});}
    button(row,'Remove',function(){state.sources=state.sources.filter(function(x){return x.id!==s.id;});persist();render();notify('Source removed. Saved favourites remain.');focusFirst(main);},'danger');
  });
  el('h2','section','Manually added videos',main);
  if(!state.manual.length)el('div','empty','No manual streams.',main);
  state.manual.forEach(function(i){var row=el('div','source-row',null,main),info=el('div','',null,row);el('h3','',i.title,info);el('p','',i.category,info);button(row,'Open',function(){backPage='sources';renderDetail(i);});button(row,'Remove',function(){state.manual=state.manual.filter(function(x){return x.url!==i.url;});persist();render();focusFirst(main);},'danger');});
}
function putSource(s){state.sources=state.sources.filter(function(x){return x.id!==s.id;});state.sources.push(s);persist();}
function loadSource(url,cb){
  var seq=sourceRequest,x=new XMLHttpRequest(),done=false;
  function finish(error,result){if(done)return;done=true;if(seq!==sourceRequest||page!=='sources')return;cb(error,result);}
  try{x.open('GET',url,true);x.timeout=18000;x.onprogress=function(e){if(e.loaded>C.MAX_TEXT){finish('Catalog exceeds the 1 MB limit.');x.abort();}};
  x.onload=function(){if(x.status<200||x.status>299){finish('Server returned HTTP '+x.status+'.');return;}try{finish(null,C.parse(x.responseText,x.responseURL||url));}catch(e){finish(e.message);}};x.onerror=function(){finish('Unable to reach catalog. Check the URL, network and server CORS settings.');};x.ontimeout=function(){finish('Catalog request timed out.');};x.send();}catch(e){finish('Unable to request catalog.');}
}
function renderSettings(){heading('Settings','CloudStream TV · 1.0.0');var p=el('div','form-panel',null,main);el('h2','','Playback',p);el('p','','Playback uses the native LG webOS media engine. HLS and compatible HTTP(S) files are supported; codecs depend on the TV model. Subtitle files must be WebVTT.',p);
  el('h2','','Compatibility',p);el('p','','Independent webOS edition. Android APK and .cs3 extension code cannot execute here. Import webOS JSON catalogs, M3U or direct media URLs instead.',p);
  el('h2','','Local storage',p);el('p','','Sources, favourites and playback history are stored only on this device. Uninstalling or clearing app storage may delete them.',p);
  button(p,'Clear watch history',function(){state.history=[];state.resume={};persist();notify('Watch history cleared.');},'danger');
}
function renderDetail(item){sourceRequest++;current=item;main.innerHTML='';main.scrollTop=0;var p=el('div','detail',null,main);button(p,'← Back',goBack);el('h1','',item.title,p);art(p,item);if(item.description)el('p','detail-summary',item.description,p);else el('p','',item.category,p);
  var a=actions(p);var pos=state.resume[item.url];if(pos>5){button(a,'Resume at '+C.duration(pos),function(){startPlayer(item,true);},'primary');button(a,'Play from start',function(){startPlayer(item,false);});}
  else button(a,'Play',function(){startPlayer(item,false);},'primary');
  button(a,hasFav(item)?'Remove from favourites':'Add to favourites',function(){toggleFav(item);});focusFirst(a);
}
function goBack(){if(!player.hidden){closePlayer();return;}if(current){navigate(backPage);return;}if(page!=='home'){navigate('home');return;}var b=document.querySelector('nav button[data-page="home"]');b.focus();}
function revealControls(){player.classList.remove('controls-hidden');clearTimeout(panelTimer);if(playing&&!video.paused)panelTimer=setTimeout(function(){if(playing&&!video.paused)player.classList.add('controls-hidden');},5000);}
function setStatus(t){document.getElementById('playback-status').textContent=t;}
function startPlayer(item,resume){
  playing=item;resumeAt=resume?Number(state.resume[item.url])||0:0;focusBefore=document.activeElement;
  player.hidden=false;document.getElementById('shell').setAttribute('aria-hidden','true');document.getElementById('playing-title').textContent=item.title;
  while(video.firstChild)video.removeChild(video.firstChild);
  item.subtitles.forEach(function(track){var t=document.createElement('track');t.kind='subtitles';t.src=track.url;t.label=track.label;t.srclang=track.lang;video.appendChild(t);});
  revealControls();setStatus('Loading…');video.src=item.url;video.load();
  var result=video.play();if(result&&result.catch)result.catch(function(){if(playing&&video.paused&&!video.error)setStatus('Press Play to start.');});
  document.getElementById('toggle').focus();
}
function noteProgress(force){
  if(!playing||!isFinite(video.duration)||!isFinite(video.currentTime)||video.currentTime<1)return;
  var pos=video.currentTime;
  if(video.duration-pos<4)delete state.resume[playing.url];else state.resume[playing.url]=Math.floor(pos);
  if(force||Date.now()-saveTick>8000){saveTick=Date.now();persist();}
}
function closePlayer(){
  if(player.hidden)return;clearTimeout(panelTimer);player.classList.remove('controls-hidden');noteProgress(true);playing=null;video.pause();video.removeAttribute('src');video.load();player.hidden=true;document.getElementById('shell').removeAttribute('aria-hidden');
  if(current)renderDetail(current);else if(focusBefore)focusBefore.focus();
}
function togglePlay(){if(!playing)return;if(video.paused){var p=video.play();if(p&&p.catch)p.catch(function(){setStatus('Playback could not start. Check the source.');});}else video.pause();}
function seek(delta){if(!playing||!isFinite(video.duration)){notify('Seeking is not available for this stream.');return;}video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+delta));}
function showTime(){var total=video.duration;document.getElementById('time').textContent=C.duration(video.currentTime)+' / '+(isFinite(total)?C.duration(total):'Live');document.getElementById('progress-fill').style.width=(isFinite(total)&&total>0?100*video.currentTime/total:0)+'%';document.getElementById('toggle').textContent=video.paused?'Play':'Pause';}
video.addEventListener('loadedmetadata',function(){if(resumeAt&&isFinite(video.duration)&&resumeAt<video.duration)try{video.currentTime=resumeAt;}catch(e){}resumeAt=0;showTime();});
video.addEventListener('playing',function(){if(!playing)return;state.history=[playing].concat(state.history.filter(function(i){return i.url!==playing.url;})).slice(0,50);persist();setStatus('Playing');showTime();revealControls();});
video.addEventListener('waiting',function(){if(playing)setStatus('Buffering…');});
video.addEventListener('pause',function(){if(playing){setStatus('Paused');revealControls();noteProgress(true);}showTime();});
video.addEventListener('timeupdate',function(){showTime();noteProgress(false);});
video.addEventListener('ended',function(){if(playing){delete state.resume[playing.url];persist();setStatus('Finished');}showTime();});
video.addEventListener('error',function(){if(playing){revealControls();setStatus('Cannot play this stream. Check the link, network and TV codec support.');}});
document.getElementById('close-player').onclick=closePlayer;
document.getElementById('toggle').onclick=togglePlay;document.getElementById('rewind').onclick=function(){seek(-10);};document.getElementById('forward').onclick=function(){seek(10);};document.getElementById('restart').onclick=function(){if(isFinite(video.duration)){video.currentTime=0;toggleIfPaused();}else notify('Restart is not available for live media.');};
function toggleIfPaused(){if(video.paused)togglePlay();}
document.getElementById('subtitles').onclick=function(){if(!video.textTracks.length){notify('No WebVTT subtitles supplied by this source.');return;}var tracks=video.textTracks,index=-1,i;for(i=0;i<tracks.length;i++)if(tracks[i].mode==='showing')index=i;for(i=0;i<tracks.length;i++)tracks[i].mode='disabled';if(index+1<tracks.length){tracks[index+1].mode='showing';notify(tracks[index+1].label||'Subtitles on');}else notify('Subtitles off');};
function visibleControls(container){return Array.prototype.filter.call(container.querySelectorAll('button,input,select,textarea'),function(e){return !e.disabled&&e.offsetWidth>0&&e.offsetHeight>0;});}
function focusFirst(container){var f=visibleControls(container)[0];if(f)f.focus();}
function move(code){
  var all=visibleControls(player.hidden?document.getElementById('shell'):player),cur=document.activeElement;
  if(all.indexOf(cur)<0){if(all[0])all[0].focus();return;}
  var r=cur.getBoundingClientRect(),cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2,best=null,score=Infinity;
  all.forEach(function(e){if(e===cur)return;var t=e.getBoundingClientRect(),dx=(t.left+t.right)/2-cx,dy=(t.top+t.bottom)/2-cy,primary=(code===37?-dx:code===39?dx:code===38?-dy:dy),secondary=(code===37||code===39)?Math.abs(dy):Math.abs(dx);if(primary<5)return;var cost=primary+secondary*2.8;if(cost<score){score=cost;best=e;}});if(best)best.focus();
}
player.addEventListener('mousemove',revealControls);video.addEventListener('click',revealControls);
document.addEventListener('keydown',function(e){if(!player.hidden)revealControls();var code=e.keyCode||e.which,tag=document.activeElement.tagName,editing=/^(INPUT|TEXTAREA|SELECT)$/.test(tag);
  if(code===461||code===27||code===10009||code===412||(!editing&&code===8)){e.preventDefault();if(code===412&&!player.hidden){seek(-10);return;}goBack();return;}
  if(!player.hidden){if(code===415){e.preventDefault();if(video.paused)togglePlay();return;}if(code===19){e.preventDefault();video.pause();return;}if(code===417){e.preventDefault();seek(10);return;}if(code===413){e.preventDefault();closePlayer();return;}}
  if(code>=37&&code<=40){if(editing){if(code===37||code===39||tag==='SELECT'||tag==='TEXTAREA')return;}e.preventDefault();move(code);}
  if(code===13&&!editing&&tag==='BUTTON'){e.preventDefault();document.activeElement.click();}
});
Array.prototype.forEach.call(document.querySelectorAll('nav button'),function(b){b.onclick=function(){navigate(b.getAttribute('data-page'));};});
window.addEventListener('pagehide',function(){noteProgress(true);});
render();focusFirst(main);
}());
