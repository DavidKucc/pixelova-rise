const fs=require('fs');const L=fs.readdirSync('.').filter(f=>f.startsWith('bs.')).flatMap(f=>{const l=fs.readFileSync(f,'utf8').split('\n').find(x=>x.startsWith('['));if(!l){console.log('nic v',f,fs.readFileSync(f,'utf8').slice(0,300));return [];}return JSON.parse(l);});
const adv=r=>r[0]-r[1];const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,sd=a=>{const m=mean(a);return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length);};const show=(n,a)=>console.log(n.padEnd(46),'průměr',mean(a).toFixed(2),'±',(sd(a)/Math.sqrt(a.length)).toFixed(2),'| liší se o víc než 1:',a.filter(v=>Math.abs(v)>1).length,'z',a.length);
console.log('bitev',L.length);
show('hráč 1 místo hráče 2 (stejné místo)',L.flatMap(x=>[0,1,2,3].map(k=>adv(x.res[k])-adv(x.res[4+k]))));
// náskok toho, kdo je víc vlevo/nahoře
show('zrcadlo vlevo/vpravo',L.flatMap(x=>[0,4].flatMap(o=>[adv(x.res[o])-adv(x.res[o+1]),adv(x.res[o+2])-adv(x.res[o+3])])));
show('zrcadlo nahoře/dole',L.flatMap(x=>[0,4].flatMap(o=>[adv(x.res[o])-adv(x.res[o+2]),adv(x.res[o+1])-adv(x.res[o+3])])));
console.log(L.filter(x=>Math.max(...x.res.map(adv))-Math.min(...x.res.map(adv))>3).slice(0,4).map(x=>JSON.stringify(x)).join('\n'));
