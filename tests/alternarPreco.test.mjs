import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for (const path of ['electron/preco.js']) {
  if (!fs.existsSync(path)) continue;
  test('Segundo toque fecha sem copiar novamente: '+path,()=>{
    const text=fs.readFileSync(path,'utf8');
    assert.ok(text.includes("register('Alt+E', alternarPreco)"));
    let copies=0,closed=0;
    const ctx={clearInterval,clearTimeout,origem:null,ocupado:false,pendente:false,popup:null,vigia:null,timer:null,verificar(){copies++}};
    vm.runInNewContext(text.slice(text.indexOf('function fecharSeAberta()'),text.indexOf('async function verificar()')),ctx);
    ctx.alternarPreco();
    ctx.popup={isDestroyed:()=>false,isVisible:()=>true,destroy:()=>closed++};
    ctx.alternarPreco();
    assert.equal(closed,1);
    assert.equal(copies,1);
    ctx.alternarPreco();
    assert.equal(copies,2);
    Object.assign(ctx,{ocupado:true,origem:{x:1},pendente:true});
    ctx.alternarPreco();
    assert.equal(ctx.origem,null);
    assert.equal(ctx.pendente,false);
    assert.equal(copies,2);
  });
}
for (const base of ['electron']) {
  if (!fs.existsSync(base)) continue;
  test('DPS, equipamento e baú fecham sem repetir captura: '+base,async()=>{
    const price=fs.readFileSync(base+'/preco.js','utf8');
    const stash=fs.readFileSync(base+'/stash.js','utf8');
    const handlers={};
    let copies=0,closed=0;
    const ctx={app:{whenReady:()=>({then:f=>f()})},require:()=>({register:(k,f)=>handlers[k]=f,fecharSeAberta:()=>ctx.fecharSeAberta()}),
      clearInterval,clearTimeout,origem:{},vigia:null,timer:null,pendente:false,ocupado:false,t:x=>x,
      capturandoItem:false,capturing:false,captureStash:()=>copies++,copiar:()=>copies++,copiarComLimite:()=>copies++};
    vm.runInNewContext(price.slice(price.indexOf('function fecharSeAberta()'),price.indexOf('async function verificar()'))+
      price.slice(price.indexOf('function registrarCapturaEquipamento('),price.lastIndexOf('module.exports ='))+
      '\nregistrarCapturaEquipamento();',ctx);
    const start=stash.indexOf("require('./controle').register('F7'");
    vm.runInNewContext(stash.slice(start,stash.indexOf('    });',start)+7),ctx);
    for(const key of ['Alt+Q','F8','F7']){
      ctx.popup={isDestroyed:()=>false,isVisible:()=>true,destroy:()=>closed++};
      await handlers[key]();
      assert.equal(ctx.popup,null);
    }
    assert.equal(closed,3);
    assert.equal(copies,0);
  });
}
