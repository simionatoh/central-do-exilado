import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {fromScreen}=require('../electron/leituraTela');
const {interpretar}=require('../electron/preco');
const lines=['TOPAZ RING','ANEL','REQUER: NÍVEL 36','42996 À RESISTÊNCIA A DANO ELÉTQICO','ADICIONA DE 1 A 35 DE DANO ELÉTRICO AOS ATAQUES','DANO ELÉTRICO AUMENTADO EM 13%','+127 DE EVASÃO','+13 A TODOS OS ATRIBUTOS'].map((t,i)=>({t,x:635,y:285+i*25}));
const cat={bases:['Anel de Topázio','Anel'],mods:new Map(['adiciona de # a # de dano elétrico aos ataques','dano elétrico aumentado em #%','# de evasão','# a todos os atributos'].map((k,i)=>['explicit|'+k,{global:'explicit.'+i}]))};
test('Anel na tela: mantém só os quatro atributos reconhecidos',()=>{
 const item=fromScreen(lines,cat,interpretar);
 assert.equal(item.query.type,'Anel de Topázio');
 assert.equal(item.filtros.length,4);
 assert.equal(item.ocr,true);
});
test('Não estima com duas descrições ou poucos dados',()=>{
 assert.throws(()=>fromScreen(lines.slice(0,5),cat,interpretar));
 assert.throws(()=>fromScreen([...lines,...lines.map(l=>({...l,x:350}))],cat,interpretar));
});
test('O texto de um item não ativa o modo de baú no inventário',()=>{
 const {isStash}=require('../electron/leituraTela');
 assert.equal(isStash([{x:630,y:320,t:'Enviar ao baú'}]),false);
 assert.equal(isStash([{x:640,y:525,t:'Equipar Y Resgatar do Baú'}]),true);
 assert.equal(isStash([{x:540,y:970,t:'Editar Pesquisa'}]),true);
});
test('A evasão de anel usa o bônus global e a base brasileira',()=>{
 const mixed={...cat,mods:new Map(cat.mods)};
 mixed.mods.set('explicit|# de evasão',{local:'armadura',global:'acessorio'});
 const item=fromScreen(lines,mixed,interpretar);
 assert(item.filtros.some(f=>f.id==='acessorio'));
 assert(!item.filtros.some(f=>f.id==='armadura'));
});
import {weaponDpsFromText} from '../src/weaponDps.mjs';
const {armaNaTela}=require('../electron/leituraTela');
const arma=['BESTA','DANO Físico: 124-335','ATAQUE*POk SEGUNDO: 1.68','REQUER: NÍVEL 70','ADICIONA DE 13 A 26 DE DANO FÍSICO'].map((t,i)=>({t,x:435,y:230+i*22}));
test('M1 identifica velocidade e dano da ficha sem contar afixos duas vezes',()=>{
 const dps=weaponDpsFromText(armaNaTela(arma));
 assert.equal(dps.physicalDps,385.56);
 assert.equal(dps.totalDps,385.56);
});
test('M1 não calcula DPS de anel nem mistura duas armas',()=>{
 assert.throws(()=>armaNaTela(lines));
 assert.throws(()=>armaNaTela([...arma,...arma]));
});
test('Dano elemental e vírgula na velocidade',()=>{
 const dps=weaponDpsFromText(armaNaTela([{x:435,y:220,t:'Dano Elemental: 1-10, 20-40'},{x:435,y:260,t:'Ataques por Segundo: 1,20'}]));
 assert.equal(dps.totalDps,42.6);
});
test('Cartão do M1 funciona sem aguardar a interface',async()=>{
 const card=await require('../electron/leituraTela').dpsNaTela(arma);
 assert.equal(card.geral,'385,56');
 assert.equal(card.tipo,'dps');
});
test('Dano físico e frio com erros de leitura nos rótulos',()=>{
 for(const label of ['ANO DÉ FRIO','IóAN0 DÊ FRIO']){
 const rows=['DANO Físico: 39-138',label+': 58-87','AiAQUES POR SEGUNDO: 1.55'].map((t,i)=>({t,x:478,y:253+i*22}));
 const r=weaponDpsFromText(armaNaTela(rows));
 assert.equal(r.totalDps,249.55);
 }
});
test('Não depende da classe nem da base da arma',()=>{
 for(const nome of ['Espada','Machado','Lança','Arco','Bastão','Talismã','Besta']){
 const rows=[nome,'Physical Damage: 20–40','Chaos Damage: 10-20','Fire Damage: 2-6','Attacks per Second: 1.50'].map((t,i)=>({t,x:500,y:250+i*22}));
 assert.equal(weaponDpsFromText(armaNaTela(rows)).totalDps,73.5);
 }
});
test('Não ignora uma faixa sem tipo de dano identificável',()=>{
 assert.throws(()=>armaNaTela([...arma,{x:435,y:260,t:'??? : 2-40'}]));
});
test('Varinha sem ataques mostra bônus sem inventar DPS ou repetir o preço do vendedor',async()=>{
 const a=['VÁRINHA','+34 DE MANA MÁXIMO','+3 AO NÍVEL DE TODAS AS HABILIDADES DE MAGIA DE FOGO','VELOCIDADE DE CPNJURAÇÃO AUMENTADA EM 14%','PREÇO SOLICITADO:','1 ORBE DIVINO'].map((t,i)=>({t,x:190,y:330+20*i}));
 const card=await require('../electron/leituraTela').dpsNaTela(a);
 assert.ok(card.includes('+3 níveis de magias de fogo'));
 assert.ok(card.includes('+14% de velocidade de conjuração'));
 assert.ok(!card.join(' ').includes('DIVINO'));
 assert.equal(card.geral,undefined);
});
