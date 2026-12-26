const assert = require('node:assert/strict');
const C = require('../app/core.js');
assert.equal(C.httpUrl('javascript:alert(1)'), '');
assert.equal(C.httpUrl('https://user:pass@example.com/x'), '');
assert.equal(C.httpUrl('folder/movie.mp4','https://example.com/catalog.json'),'https://example.com/folder/movie.mp4');
assert.equal(C.httpUrl('file:///etc/passwd'),'');
const json=JSON.stringify({schema:'cloudstream-webos/v1',title:'Local films',items:[
  {title:'Example',url:'movie.mp4',category:'Film',subtitles:[{url:'movie.vtt',lang:'en'}]},
  {title:'Duplicate',url:'movie.mp4'}, {title:'Bad',url:'data:text/plain,hi'}]});
const parsed=C.parse(json,'https://example.com/catalog.json');
assert.equal(parsed.items.length,1);assert.equal(parsed.items[0].subtitles[0].url,'https://example.com/movie.vtt');
assert.equal(C.match(parsed.items,'film').length,1);
const list=C.parse('#EXTM3U\n#EXTINF:-1 group-title="News",Channel\nhttps://example.com/channel.m3u8');
assert.equal(list.items[0].title,'Channel');assert.equal(list.items[0].category,'News');
assert.equal(C.parse('#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nseg.ts','https://example.com/index.m3u8').items[0].url,'https://example.com/index.m3u8');
assert.throws(()=>C.parse(JSON.stringify({pluginLists:[]})),/Android/);
assert.throws(()=>C.parse('bad'));
assert.equal(C.duration(3661),'1:01:01');
console.log('Core tests passed');
