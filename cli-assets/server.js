import http from 'http';
const PORT = 3000, style = `<style>
  html,body{height:100%;margin:0;padding:0}
  body{display:flex;flex-direction:column;justify-content:center;align-items:center;
    min-height:100vh;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
    background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);color:#fff;text-align:center;padding:24px;box-sizing:border-box}
  h1{margin:0 0 16px;font-size:28px;font-weight:600}p{margin:0;font-size:16px;opacity:.9}a{color:#fff}
  .hint{margin-top:32px;font-size:13px;opacity:.65}</style>`,
  page=(t,b)=>`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>${t}</title>${style}
  </head><body>${b}</body></html>`,
  link=(t)=>`<div class="hint"><a href="/">返回首页</a></div>`,
  shortcutsPage = () => `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>快捷方式管理</title>
  <style>
    body{display:block;text-align:left;background:#f5f5f5;color:#222;padding:0}
    .wrap{max-width:520px;margin:0 auto;padding:16px}h1{font-size:20px;color:#222;margin:8px 0 12px}
    .row{display:flex;gap:8px;margin-bottom:12px}input{flex:1;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:14px}
    button{padding:10px 14px;border:none;border-radius:8px;background:#667eea;color:#fff;font-size:14px}
    button.mini{padding:6px 10px;font-size:12px;background:#888}button.on{background:#3c9}button.off{background:#bbb}
    ul{list-style:none;padding:0;margin:0}li{display:flex;align-items:center;gap:8px;background:#fff;border-radius:10px;padding:10px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
    li .info{flex:1;overflow:hidden}li .t{font-weight:600;font-size:15px}li .p{font-size:12px;color:#888;word-break:break-all}
    .tip{font-size:12px;color:#999;margin:12px 0}a.back{color:#667eea;font-size:13px}
  </style></head><body><div class="wrap">
    <h1>快捷方式管理</h1>
    <div class="row"><input id="t" placeholder="标题(如:扫一扫)"><input id="p" placeholder="路径(如:/scan)"></div>
    <div class="row"><input id="ic" placeholder="图标名(可选,drawable名)"><button id="add">添加</button></div>
    <div class="tip">提示:改动实时同步到桌面长按菜单;最多约4个动态项。</div>
    <ul id="list"></ul><a class="back" href="/">← 返回首页</a>
  </div><script>
    var KEY='dynamic_shortcuts';
    function Bridge(){return window.NativeShortcuts||null;}
    function load(){try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){return[]}}
    function save(l){localStorage.setItem(KEY,JSON.stringify(l));}
    function pushNative(){var l=load().filter(function(x){return x.enabled!==false});if(Bridge()&&Bridge().set){Bridge().set(l.map(function(x){return{id:x.id,title:x.title,path:x.path,icon:x.icon||''}}));}}
    function render(){var l=load(),ul=document.getElementById('list');ul.innerHTML='';l.forEach(function(x,i){var li=document.createElement('li');li.innerHTML='<div class="info"><div class="t">'+esc(x.title)+'</div><div class="p">'+esc(x.path)+'</div></div>';li.appendChild(mk(x.enabled===false?'启用':'停用',function(){tog(i)},x.enabled===false?'off':'on'));li.appendChild(mk('↑',function(){mv(i,-1)}));li.appendChild(mk('↓',function(){mv(i,1)}));li.appendChild(mk('删',function(){del(i)},'mini'));ul.appendChild(li);});if(!l.length){ul.innerHTML='<div class="tip">暂无,添加一条试试</div>';}}
    function mk(txt,fn,cls){var b=document.createElement('button');b.textContent=txt;if(cls)b.className=cls;b.onclick=fn;return b;}
    function esc(s){return String(s||'').replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c];});}
    function add(){var t=document.getElementById('t').value.trim(),p=document.getElementById('p').value.trim(),ic=document.getElementById('ic').value.trim();if(!t||!p){alert('标题和路径必填');return;}var l=load();l.push({id:'sc_'+Date.now(),title:t,path:p,icon:ic,enabled:true});save(l);document.getElementById('t').value='';document.getElementById('p').value='';document.getElementById('ic').value='';render();pushNative();}
    function del(i){var l=load();var it=l[i];l.splice(i,1);save(l);render();if(Bridge()&&Bridge().remove&&it)Bridge().remove([it.id]);}
    function mv(i,d){var l=load();var j=i+d;if(j<0||j>=l.length)return;var tmp=l[i];l[i]=l[j];l[j]=tmp;save(l);render();pushNative();}
    function tog(i){var l=load();l[i].enabled=l[i].enabled===false?true:false;save(l);render();pushNative();}
    document.getElementById('add').onclick=add;render();
  </script></body></html>`,
  pages = {
    '/': page('Node Mobile App', `<h1>Hello from Node!</h1><p>If you see this, it works.</p>
  <div class="hint">编辑 server.js 开始你的项目<br>
  <a href="/settings">/settings</a> · <a href="/profile">/profile</a><br>
  <a href="/orders">/orders</a> · <a href="/help">/help</a><br>
  <a href="/shortcuts">快捷方式管理</a></div>`),
    '/settings': page('示例快捷跳转1·设置页', `<h1>设置页</h1><p>appShortcuts 示例跳转1:长按桌面图标直达本页</p>${link()}`),
    '/profile':  page('示例快捷跳转2·我的页', `<h1>我的页</h1><p>appShortcuts 示例跳转2:长按桌面图标直达本页</p>${link()}`),
    '/orders':   page('示例快捷跳转3·订单页', `<h1>订单页</h1><p>appShortcuts 示例跳转3:长按桌面图标直达本页</p>${link()}`),
    '/help':     page('示例快捷跳转4·帮助反馈', `<h1>帮助反馈</h1><p>appShortcuts 示例跳转4:长按桌面图标直达本页</p>${link()}`),
    '/shortcuts': shortcutsPage()
  },
  server = http.createServer((req, res) => {
    const pathname=(req.url||'/').split('?')[0], html=pages[pathname];
    if(!html){res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});res.end(page('404','<h1>404</h1><p>页面不存在</p>'));return;}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);
  });
server.listen(PORT,'0.0.0.0',()=>console.log(`Server started on port ${PORT}`));