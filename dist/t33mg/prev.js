const fs=require('fs');const s=fs.readFileSync('src/ui.js','utf8');
const a=s.indexOf("const FILL = "), b=s.indexOf("if (!PICON.rally)");
const PICON=eval(s.slice(a,b)+';PICON');
const ids=['bturret','bshock','bfence','bfreeze','bbomb','bvein','alarm','loot','jam','shield','armor','command','radar','chill','link'];
const SA='fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const fr=(id,sz)=>`<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" ${SA}><path d="M12 1.2l9.6 3.4v6.6c0 5.700-4 9.700-9.600 11.600C6.400 20.900 2.400 16.900 2.400 11.200V4.600z" stroke-width="1.5" fill="currentColor" fill-opacity=".13"/><g transform="translate(12 11.200) scale(.54) translate(-12 -12)" stroke-width="2.800">${PICON[id]}</g></svg>`;
const raw=(id,sz)=>`<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" ${SA}>${PICON[id]}</svg>`;
let h='<body style="margin:0;font:12px sans-serif">';
for(const [bg,fg] of [['#f4efe4','#7a3fb0'],['#141a2e','#5fb2ff']]){h+=`<div style="background:${bg};color:${fg};padding:8px;display:flex;flex-wrap:wrap;gap:10px">`;
for(const id of ids)h+=`<div style="text-align:center;width:110px">${raw(id,64)}${fr(id,40)}${fr(id,26)}<br>${id}</div>`;h+='</div>';}
fs.writeFileSync('dist/t33mg/prev.html',h);
