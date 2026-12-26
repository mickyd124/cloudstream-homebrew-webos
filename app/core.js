/* Data-only catalogs. No third-party JavaScript or Android plugin execution. */
(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory();
  else root.CloudCore=factory();
}(this,function(){
  'use strict';
  var MAX_ITEMS=500, MAX_TEXT=1000000;
  function str(v){return typeof v==='string'?v.trim():'';}
  function httpUrl(value,base){
    var v=str(value),u;
    if(!v||v.length>4096)return '';
    try{u=base?new URL(v,base):new URL(v);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return '';return u.href;}catch(e){return '';}
  }
  function normalizeItem(item,base){
    if(!item||typeof item!=='object')return null;
    var url=httpUrl(item.url,base),title=str(item.title);
    if(!url||!title)return null;
    var tracks=(Array.isArray(item.subtitles)?item.subtitles:[]).slice(0,10).map(function(s){
      if(!s||typeof s!=='object')return null;
      var u=httpUrl(s.url,base);return u?{url:u,label:(str(s.label)||'Subtitles').slice(0,60),lang:(str(s.lang)||'en').slice(0,12)}:null;
    }).filter(Boolean);
    return {title:title.slice(0,160),url:url,description:str(item.description).slice(0,1400),
      category:(str(item.category)||'Video').slice(0,60),poster:httpUrl(item.poster,base),subtitles:tracks};
  }
  function dedupe(items){
    var seen=Object.create(null);return items.filter(function(i){if(!i||seen[i.url])return false;seen[i.url]=true;return true;}).slice(0,MAX_ITEMS);
  }
  function jsonCatalog(text,base){
    var obj=JSON.parse(text);
    if(obj&&Array.isArray(obj.pluginLists)&&!Array.isArray(obj.items))throw Error('Android CloudStream extension repositories use .cs3 / DEX code and cannot run on webOS. Add a webOS JSON media catalog instead.');
    if(!obj||obj.schema!=='cloudstream-webos/v1'||!Array.isArray(obj.items))throw Error('Expected a cloudstream-webos/v1 catalog with an items array.');
    return {title:(str(obj.title)||'Media catalog').slice(0,100),items:dedupe(obj.items.slice(0,MAX_ITEMS).map(function(i){return normalizeItem(i,base);}))};
  }
  function m3uCatalog(text,base){
    if(/#EXT-X-(?:STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE|PART|I-FRAME-STREAM-INF|PLAYLIST-TYPE)/i.test(text)){
      if(!base)throw Error('This is an HLS stream. Add its stream URL instead of pasted segments.');
      return {title:'HLS stream',items:[normalizeItem({title:'HLS stream',url:base,category:'HLS'},base)]};
    }
    var lines=text.replace(/^\uFEFF/,'').split(/\r?\n/),meta=null,items=[];
    if(!/^#EXTM3U/i.test(lines[0].trim()))throw Error('Expected an extended M3U playlist.');
    lines.forEach(function(raw){
      if(items.length>=MAX_ITEMS)return;
      var line=raw.trim();
      if(/^#EXTINF:/i.test(line)){
        var m=line.match(/,([^,]*)$/),title=m?m[1].trim():'';
        var cat=line.match(/group-title="([^"]*)"/i),logo=line.match(/tvg-logo="([^"]*)"/i);
        meta={title:title||'Stream',category:cat?cat[1]:'Live TV',poster:logo?logo[1]:''};
      }else if(line&&line.charAt(0)!=='#'){
        var item=meta||{title:'Stream '+(items.length+1),category:'Video'};item.url=line;
        var n=normalizeItem(item,base);if(n)items.push(n);meta=null;
      }
    });
    return {title:'M3U playlist',items:dedupe(items)};
  }
  function parse(text,base){
    if(typeof text!=='string'||text.length>MAX_TEXT)throw Error('Catalog is too large (1 MB maximum).');
    text=text.replace(/^\uFEFF/,'').trim();
    return text.charAt(0)==='{'||text.charAt(0)==='['?jsonCatalog(text,base):m3uCatalog(text,base);
  }
  function match(items,query){
    var q=str(query).toLowerCase();return items.filter(function(i){return [i.title,i.category,i.description].join(' ').toLowerCase().indexOf(q)!==-1;});
  }
  function duration(seconds){
    seconds=Math.max(0,Math.floor(Number(seconds)||0));if(!isFinite(seconds))return 'Live';
    var min=Math.floor(seconds/60),s=seconds%60,h=Math.floor(min/60);return (h?h+':'+('0'+min%60).slice(-2):min)+':'+('0'+s).slice(-2);
  }
  return {httpUrl:httpUrl,normalizeItem:normalizeItem,dedupe:dedupe,parse:parse,match:match,duration:duration,MAX_ITEMS:MAX_ITEMS,MAX_TEXT:MAX_TEXT};
}));
