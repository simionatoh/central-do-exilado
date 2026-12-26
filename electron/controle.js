const fs = require('fs');
const path = require('path');
const { app, globalShortcut, Menu, BrowserWindow, dialog, screen } = require('electron');
const names = {'Alt+E':'Consultar preço','Alt+Q':'Comparar DPS',F7:'Ler baú',F8:'Capturar equipamento'};
const keys = Array.from({length:24}, (_, i) => 'F'+(i+1)).concat('PageUp','PageDown');
const file = () => path.join(app.getPath('userData'), 'atalhos-controle.json');
let prefs = {};
try { prefs = JSON.parse(fs.readFileSync(file(),'utf8')) || {}; } catch {}
const valid = key => typeof key==='string' && /^(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|F[1-9]|F1[0-9]|F2[0-4]|PageUp|PageDown|Insert|Home|End|Pause|num[0-9])$/.test(key);
function accelerator(input) {
  if(input.meta || input.isAutoRepeat || input.type!=='keyDown') return null;
  const key = input.code?.startsWith('Numpad') ? input.code.replace('Numpad','num')
    : /^[a-z]$/i.test(input.key) ? input.key.toUpperCase() : input.key;
  if (!key || !valid(key)) return null;
  return [input.control && 'Ctrl',input.alt && 'Alt',input.shift && 'Shift',key].filter(Boolean).join('+');
}
const current = id => valid(prefs[id]) ? prefs[id] : id;
const actions = new Map();
const active = new Map();
function bind(id,key) {
  try {
    if (!actions.has(id) || !globalShortcut.register(key,actions.get(id))) return false;
    active.set(id,key);
    return true;
  } catch { return false; }
}
function register(id,action) {
  const invoke=action;
  action=()=>{
    if(!require('electron').BrowserWindow.getAllWindows().some(w=>w.isVisible() && !w.isFocusable())) require('./foco').signal('inicio');
    return invoke();
  };
  actions.set(id,action);
  if (!bind(id,current(id))) {
    const retry = setInterval(() => {
      if (active.has(id) || bind(id,current(id))) clearInterval(retry);
    },5000);
    retry.unref();
    app.once('will-quit',()=>clearInterval(retry));
  }
}
const initialized = new WeakSet();
function menu(win) {
  const sendKeys = () => win.webContents.send('controle:teclas',Object.keys(names).map(id=>[id,names[id],current(id)]),controllerMode());
  if (!initialized.has(win)) {
    initialized.add(win);
    win.webContents.on('did-finish-load',sendKeys);
    win.webContents.on('ipc-message',(event,channel,id)=>{
      if(channel==='controle:modo' && typeof id==='boolean'){
        const next={...prefs,controller:id};
        try { fs.writeFileSync(file(),JSON.stringify(next));prefs=next; } catch { dialog.showErrorBox('Controle','Não foi possível salvar.'); }
        sendKeys();
      }
      if(channel==='controle:gravar' && Object.hasOwn(names,id) && !win.getChildWindows().length) capture(id);
    });
  } else sendKeys();
  function change(id,key) {
    const old = active.get(id);
    if (old === key) return;
    if (Object.keys(names).some(other=>other!==id && current(other)===key) || !bind(id,key)) {
      dialog.showErrorBox('Atalho indisponível','Escolha outra tecla. O atalho anterior foi mantido.');
      return;
    }
    const next = {...prefs,[id]:key};
    try { fs.writeFileSync(file(),JSON.stringify(next)); }
    catch {
      globalShortcut.unregister(key);
      if (old) active.set(id,old); else active.delete(id);
      dialog.showErrorBox('Atalhos','Não foi possível salvar.');
      return;
    }
    if (old) globalShortcut.unregister(old);
    prefs = next;
    menu(win);
  }
  function capture(id) {
    const panel = new BrowserWindow({parent:win,modal:true,width:490,height:235,resizable:false,
      title:names[id],backgroundColor:'#171724',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
    panel.setMenu(null);
    panel.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(
      '<meta charset="utf-8"><body style="font:16px Segoe UI;background:#171724;color:white;margin:22px"><b>'+names[id]+
      '</b><p>Aperte M1 ou M2 já configurado para enviar uma tecla, ou pressione o atalho desejado.</p>Use Page Up, Page Down, F1 a F24, letras ou números. Alt sozinho não vale. Esc cancela.</body>'));
    panel.webContents.on('before-input-event',(event,input)=>{
      event.preventDefault();
      if(input.key==='Escape') return panel.close();
      const key=accelerator(input);
      if(!key) return;
      panel.destroy();
      const result=dialog.showMessageBoxSync(win,{buttons:['Salvar','Cancelar'],cancelId:1,defaultId:1,
        message:names[id]+' — '+key, detail:'Atalho global. Enquanto o Central estiver aberto, o jogo e outros programas podem deixar de receber essa tecla. Prefira uma tecla livre.'});
      if(result===0) change(id,key);
    });
  }
  win.setMenu(Menu.buildFromTemplate([{label:'Atalhos e controle',submenu:[
    ...Object.keys(names).map(id=>({
      label:names[id]+'   '+current(id),
      submenu:[{label:"Gravar atalho…",click:()=>capture(id)},{type:"separator"},...[...new Set([id,current(id),...keys])].map(key=>({
        label:key+(key===id?' (padrão)':''),type:'radio',checked:key===current(id),
        click:()=>change(id,key)
      }))]
    })),
    {type:'separator'},
    {label:'Como configurar o controle', click:()=>dialog.showMessageBox(win,{
      message:'Escolha uma tecla livre para cada ação neste menu.',
      detail:'No programa do controle, atribua a mesma tecla ao botão traseiro. Para rolar, use Page Up e Page Down. Se uma delas for atalho, use Shift junto para rolar. As dicas antigas do aplicativo mostram os atalhos padrão.'
    })}
  ]}]));
}
function controllerMode(){
  if(typeof prefs.controller === 'boolean')return prefs.controller;
  return [current('Alt+E'),current('Alt+Q')].some(key=>key==='PageUp'||key==='PageDown');
}
function present(win) {
  if (!win.isVisible()) win.showInactive();
  require('./foco').signal('resultado');
}
function attach(win) {
  win.on('focus',()=>require('./foco').signal('painel'));
  win.on('closed',()=>require('./foco').signal('fim'));
  win.on('hide',()=>require('./foco').signal('fim'));
  const owned = new Set();
  function release() {
    for (const key of owned) globalShortcut.unregister(key);
    owned.clear();
  }
  win.on('hide',release);
  win.on('closed',release);
  let paging = false;
  let revision = 0;
  win.on('resize',()=>{ if (paging) win.refreshPaging(true); });
  win.refreshPaging = async enabled => {
    paging = enabled;
    const request = ++revision;
    release();
    if (!enabled || !win.isVisible()) return;
    const overflow = await win.webContents.executeJavaScript("(()=>{const c=document.querySelector('.c');return c && c.scrollHeight>c.clientHeight})()").catch(()=>false);
    if (!overflow || request !== revision || win.isDestroyed() || !win.isVisible()) return;
    for (const [base,dir] of [['PageUp',-1],['PageDown',1]]) {
      const reserved = Object.keys(names).map(current);
      const key = reserved.includes(base) ? 'Shift+'+base : base;
      if (reserved.includes(key) || globalShortcut.isRegistered(key)) continue;
      if (globalShortcut.register(key,()=>{
        if (win.isDestroyed() || !win.isVisible()) return;
        win.webContents.executeJavaScript("(()=>{const c=document.querySelector('.c');if(c)c.scrollTop+="+dir+"*Math.max(32,c.clientHeight-40)})()").catch(()=>{});
      })) owned.add(key);
    }
  };
}
async function measure(win,width,point) {
  const area = screen.getDisplayNearestPoint(point).workArea;
  const w = Math.min(width,area.width-16);
  win.setSize(w,Math.min(win.getSize()[1],area.height-16));
  const h = await win.webContents.executeJavaScript(`(()=>{
    const c=document.querySelector('.c');
    Object.assign(c.style,{boxSizing:'border-box',maxHeight:'100vh',overflowY:'auto',overflowWrap:'anywhere'});
    for(const list of c.querySelectorAll('.itens')) list.style.maxHeight='none';
    return c.scrollHeight+c.offsetHeight-c.clientHeight;
  })()`);
  return {width:w,height:Math.min(Math.ceil(h),area.height-16),area};
}
function scrollKey(key){
  const reserved=Object.keys(names).map(current);
  if (!reserved.includes(key)) return key;
  return reserved.includes('Shift+'+key)?null:'Shift+'+key;
}
module.exports={scrollKey,controllerMode,present,accelerator,register,menu,attach,measure};
