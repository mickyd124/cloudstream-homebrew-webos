// Optional integration test: npm install --no-save playwright and install Chromium.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../app');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  res.setHeader('Access-Control-Allow-Origin','*');
  if(pathname==='/catalog.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({schema:'cloudstream-webos/v1',title:'Test catalogue',items:[{title:'Test film',url:'/media.mp4',category:'Film'}]}));}
  const f=path.join(root,pathname==='/'?'index.html':pathname);
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox'],headless:true});
    const p=await browser.newPage({viewport:{width:1920,height:1080}});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const url='http://127.0.0.1:'+server.address().port;
    await p.goto(url);
    assert.equal(await p.locator('h1').innerText(),'Welcome to CloudStream TV');
    await p.keyboard.press('Enter');
    await p.getByRole('heading',{name:'Sources',exact:true}).waitFor();
    await p.getByLabel('Title',{exact:true}).fill('My direct video');
    await p.getByLabel('Video or HLS URL').fill(url+'/direct.mp4');
    await p.getByRole('button',{name:'Save stream'}).click();
    await p.getByLabel('Source name').fill('Test media');
    await p.getByLabel('Catalog / M3U URL').fill(url+'/catalog.json');
    await p.getByRole('button',{name:'Import from URL'}).click();
    await p.getByText('Imported 1 items.').waitFor();
    await p.locator('nav').getByRole('button',{name:'Library'}).click();
    await p.getByRole('button',{name:/Test film/}).click();
    await p.getByRole('button',{name:'Add to favourites'}).click();
    await p.getByRole('button',{name:'← Back'}).click();
    await p.getByLabel('Search library').fill('direct');
    assert.equal(await p.locator('.media-card').count(),1);
    await p.getByRole('button',{name:/My direct video/}).click();
    await p.getByRole('button',{name:'Play',exact:true}).click();
    await p.locator('#player').waitFor({state:'visible'});
    await p.keyboard.press('Escape');
    await p.locator('#player').waitFor({state:'hidden'});
    await p.reload();
    await p.locator('nav').getByRole('button',{name:'Favourites'}).click();
    await p.getByRole('button',{name:/Test film/}).waitFor();
    await p.screenshot({path:process.env.SCREENSHOT_PATH||'/tmp/cloudstream-favourites.png'});
    assert.deepEqual(errors,[]);
    console.log('Browser integration tests passed: source import, search, favourites, persistence, player opening/closing, remote Enter.');
  }finally{if(browser)await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
