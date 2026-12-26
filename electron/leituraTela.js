const fs=require('fs');
const path=require('path');
const {execFile}=require('child_process');
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const ringNames=['Iron','Gold','Unset','Two-Stone','Lazuli','Ruby','Sapphire','Topaz','Amethyst','Emerald','Pearl','Prismatic','Biostatic','Vitalic','Mnemonic','Kinetic','Oneiric','Grasping'];
const pt=['de Ferro','de Ouro','Desmontado','de Duas Pedras','de Lazúli','de Rubi','de Safira','de Topázio','de Ametista','de Esmeralda','de Pérola','Prismático','Biostático','Vitálico','Mnemônico','Cinético','Onírico','Constringente'];
const aliases=new Map(ringNames.map((n,i)=>[fold(n+' Ring'),'Anel '+pt[i]]));
function isStash(lines) {
  return lines.some(({t,y,x})=>{
    const label=fold(t);
    return (y>800 && /editar pesquisa|limpar busca|edit search|clear search/.test(label)) ||
      /resgatar do bau|comprar bau|withdraw from stash|buy stash/.test(label) ||
      (x<450 && y<250 && /^(bau|stash)$/.test(label));
  });
}
function read(ampliar=false){
  let script=fs.readFileSync(path.join(__dirname,'lerBau.ps1'),'utf8');
  if(ampliar)script=script.replace('if ($false) { # ampliar','if ($true) { # ampliar');
  return new Promise((resolve,reject)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
    {windowsHide:true,timeout:6500,encoding:'utf8'},(err,out)=>{
      try {
        if(err) throw err;
        const lines=JSON.parse(out);
        if (!lines.length) throw Error();
        resolve(isStash(lines)?lines:null);
      }catch{reject(new Error('Deixe o PoE 2 em primeiro plano e o item visível.'))}
    }));
}
function fromScreen(lines,cat,parse){
  const bases=new Map(cat.bases.filter(Boolean).map(b=>[fold(b),b]));
  const found=[];
  for(const l of lines){
    const base=bases.get(fold(aliases.get(fold(l.t))||l.t));
    if(!base)continue;
    const rows=lines.filter(r=>Math.abs(r.x-l.x)<13 && r.y>l.y && r.y<l.y+610).sort((a,b)=>a.y-b.y);
    const req=rows.find(r=>/^requer|^requires/.test(fold(r.t)));
    if(!req)continue;
    const mods=[];
    for(const row of rows){
      if(row.y<=req.y)continue;
      if(/equipar|resgatar|comparar|guardar|retirar/i.test(row.t))break;
      const line=row.t.replace(/\s+%/g,'%').trim();
      if(!/\d/.test(line)||/\d{4,}|\d+96\s|\d+96$/.test(line))continue;
      const key='explicit|'+line.toLowerCase().replace(/\+/g,'').replace(/-?\d+(?:\.\d+)?/g,'#').replace(/\s+/g,' ');
      if(cat.mods.has(key))mods.push(line);
    }
    if(mods.length<2)continue;
    const item=parse(['Classe do Item: '+(/^(anel|amuleto|cinto) /i.test(base)?'Anéis':base),'Raridade: Raro',base,'--------','{ Mod }',...mods].join('\n'),cat);
    item.filtros=[...new Map(item.filtros.map(f=>[f.id,f])).values()];
    if(item.filtros.length<2)continue;
    item.titulo='Estimativa por tela · '+base+' · '+item.filtros.length+' mods';
    item.ocr=true;
    // A classe genérica (ex. Anel) também pode constar entre as bases.
    // Agrupe apenas linhas da mesma descrição, pela linha de requisitos.
    found.push({item,req,y:l.y});
  }
  const descriptions=new Map();
  for(const candidate of found){
    const previous=descriptions.get(candidate.req);
    if(!previous || candidate.y < previous.y) descriptions.set(candidate.req,candidate);
  }
  if(descriptions.size!==1)throw Error('Leitura incerta. Mostre só um equipamento com os atributos visíveis. Nenhum preço calculado.');
  return descriptions.values().next().value.item;
}
module.exports={read,fromScreen,isStash};

// Uma única ficha de arma. Nunca use linhas de afixos como dano base.

function reconhecerRotulo(text,labels,limite) {
  const clean=x=>fold(x).replace(/0/g,'o').replace(/[^a-z]/g,'');
  const a=clean(text);
  let best=limite+1, result=null;
  for(const [key,label] of labels){
    const b=clean(key);
    if(Math.abs(a.length-b.length)>limite)continue;
    let prev=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const next=[i];
      for(let j=1;j<=b.length;j++)next.push(Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1])));
      prev=next;
    }
    const distance=prev[b.length];
    if(distance<best){best=distance;result=label}
    else if(distance===best && result!==label)result=null;
  }
  return result;
}
function armaNaTela(lines) {
  const speed=lines.filter(l=>{
    const m=l.t.match(/^(.+?)[:;\s]+(\d[.,]\d{1,2})\s*$/);
    return m && reconhecerRotulo(m[1],[['Ataques por segundo','aps'],['Attacks per second','aps']],3);
  });
  if(speed.length!==1)throw Error(speed.length?'Mostre só uma arma, sem comparar.':'Selecione uma arma com ataques por segundo visíveis.');
  const anchor=speed[0];
  const aps=anchor.t.match(/(\d[.,]\d{1,2})\s*$/);
  if(!aps||Number(aps[1].replace(',','.'))<=0)throw Error('Não consegui ler a velocidade da arma.');
  const rows=lines.filter(l=>Math.abs(l.x-anchor.x)<28 && l.y<=anchor.y+70 && l.y>=anchor.y-280).sort((a,b)=>a.y-b.y);
  const props=['Arma · leitura da tela','--------','Ataques por Segundo: '+aps[1]];
  const labels=new Map(Object.entries({
    'dano fisico':'Dano Físico','physical damage':'Dano Físico',
    'dano elemental':'Dano Elemental','elemental damage':'Dano Elemental',
    'dano de fogo':'Dano de Fogo','fire damage':'Dano de Fogo',
    'dano de frio':'Dano de Frio','dano de gelo':'Dano de Frio','cold damage':'Dano de Frio',
    'dano eletrico':'Dano Elétrico','lightning damage':'Dano Elétrico',
    'dano de raio':'Dano Elétrico','dano glacial':'Dano de Frio','dano igneo':'Dano de Fogo','dano de caos':'Dano de Caos','chaos damage':'Dano de Caos'
  }));
  const seen=new Set();
  for(const row of rows){
    const line=fold(row.t);
    if(/^(requer|requires)/.test(line)&&row.y>anchor.y)break;
    const rangeLine=line.match(/^(.+?)[:;\s]+(\d+\s*[-–—].*)$/);
    const [key,raw]=rangeLine ? rangeLine.slice(1) : line.split(/\s*[:;]\s*/);
    const label=reconhecerRotulo(key,labels,2);
    if(!label){
      if(rangeLine && row.y<anchor.y)throw Error('Há uma faixa de dano ilegível. Mostre a arma sem comparação.');
      continue;
    }
    const value=(raw||'').replace(/[–—]/g,'-').replace(/\s*-\s*/g,'-');
    const ranges=value.match(/\d{1,4}-\d{1,4}/g)||[];
    if(!ranges.length||value.replace(/\d{1,4}-\d{1,4}/g,'').replace(/[,;\s]/g,'')||ranges.some(r=>{const [a,b]=r.split('-').map(Number);return a>b})||seen.has(label))throw Error('Dano ilegível. Deixe a descrição inteira visível.');
    seen.add(label);
    props.push(label+': '+ranges.join(', '));
  }
  if(!seen.size||seen.has('Dano Elemental')&&['Dano de Fogo','Dano de Frio','Dano Elétrico'].some(k=>seen.has(k)))throw Error('Não consegui confirmar o dano da arma.');
  return props.join('\n');
}
module.exports.armaNaTela=armaNaTela;
async function dpsNaTela(rows){
  const magic=magiaNaTela(rows);
  if(magic)return magic;
  let text;
  try { text=armaNaTela(rows); }
  catch(err) {
    if(!rows.some(l=>/besta|arma|crossbow|ataqu|dano fis|physical damage/i.test(fold(l.t))))throw err;
    const large=await read(true);
    if(!large)throw err;
    text=armaNaTela(large);
  }
  const {weaponDpsFromText}=await import('../src/weaponDps.mjs');
  const r=weaponDpsFromText(text);
  if(!r.ok)throw Error('Não consegui confirmar o dano e a velocidade.');
  const fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
  const linhas=[{rotulo:'DPS físico',valor:fmt(r.physicalDps)},{rotulo:'DPS elemental',valor:fmt(r.elementalDps)}];
  if(r.chaosDps)linhas.push({rotulo:'DPS de caos',valor:fmt(r.chaosDps)});
  return {tipo:'dps',titulo:'DPS da arma · leitura da tela',geral:fmt(r.totalDps),rotuloGeral:'DPS dos danos reconhecidos',linhas,contexto:fmt(r.aps)+' ataques por segundo'};
}
module.exports.dpsNaTela=dpsNaTela;
function magiaNaTela(rows){
  const bases=rows.filter(l=>/^(?:varinha|wand|cajado|staff)(?: de ezomyr)?$/.test(fold(l.t).replace(/^[^a-z]+/,'')));
  if(bases.length!==1)return null;
  const b=bases[0];
  const lines=rows.filter(l=>Math.abs(l.x-b.x)<27 && l.y>b.y && l.y<b.y+485).sort((a,b)=>a.y-b.y);
  if(lines.some(l=>/por segundo\s*[:;]|attacks per second|^dano fisico:|^physical damage:/i.test(fold(l.t))))return null;
  const details=[];
  for(const {t} of lines){
    const line=fold(t);
    if(/preco solicitado|asking price|equipar|resgatar|comparar/.test(line))break;
    if(/\d{4,}|\d+96$/.test(line))continue;
    const level=line.match(/^\+(\d+) ao nivel de todas as habilidades de magia(?: de (fogo|frio|raio|caos))?$/);
    const speed=line.match(/velocidade de c.njuracao aumentada em (\d+)%/);
    const mana=line.match(/^\+(\d+) de mana maxim[ao]$/);
    const magic=line.match(/^dano magico aumentado em (\d+)%/);
    if(level)details.push('+'+level[1]+' níveis de magias'+(level[2]?' de '+level[2]:''));
    else if(speed)details.push('+'+speed[1]+'% de velocidade de conjuração');
    else if(magic)details.push('+'+magic[1]+'% de dano mágico');
    else if(mana)details.push('+'+mana[1]+' de mana máxima');
    else if(/^(concede habilidade|grants skill):/.test(line))details.push(t.split(':').slice(1).join(':').trim());
  }
  if(!details.length&&!/varinha|wand/.test(fold(b.t)))return null;
  return ['Arma de magia · bônus visíveis',...details,'O DPS depende da magia e do personagem.'];
}
module.exports.magiaNaTela=magiaNaTela;
