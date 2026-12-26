const {spawn}=require('child_process');
const fs=require('fs');
const path=require('path');
let child;

function prepare() {
  if(process.platform!=='win32'||child)return;
  const script=fs.readFileSync(path.join(__dirname,'foco.ps1'),'utf8');
  const proc=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script.replace('__CENTRAL__',String(process.pid))],
    {windowsHide:true,stdio:['pipe','ignore','ignore']});
  child=proc;
  const reset=()=>{if(child===proc)child=null};
  proc.on('error',reset);
  proc.on('exit',reset);
  proc.stdin.on('error',reset);
  require('electron').app.once('will-quit',()=>proc.stdin.end());
}
function signal(event){
  if(process.platform!=='win32')return;
  if(!child)prepare();
  if(child?.stdin.writable)child.stdin.write(event+'\n');
}
module.exports={signal};
