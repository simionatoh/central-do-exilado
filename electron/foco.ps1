$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class FocoCentral {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
}
"@
$central=__CENTRAL__
$game=[IntPtr]::Zero
$gameId=0
while($null -ne ($op=[Console]::In.ReadLine())){
  if($op -eq 'inicio'){
    $game=[IntPtr]::Zero
    $fg=[FocoCentral]::GetForegroundWindow()
    $id=0
    [void][FocoCentral]::GetWindowThreadProcessId($fg,[ref]$id)
    $p=Get-Process -Id $id -ErrorAction SilentlyContinue
    if($p.ProcessName -match '^PathOfExile(Steam|_x64|_x64Steam)?$' -and $p.MainWindowHandle -eq $fg){
      $game=$fg
      $gameId=$id
    }
    continue
  }
  if($game -eq [IntPtr]::Zero){continue}
  $cycles=if($op -eq 'resultado'){40}else{8}
  for($i=0;$i -lt $cycles;$i++){
    $fg=[FocoCentral]::GetForegroundWindow()
    if($fg -ne $game -and $fg -ne [IntPtr]::Zero){
      $id=0
      [void][FocoCentral]::GetWindowThreadProcessId($fg,[ref]$id)
      if($id -ne $central){
        $game=[IntPtr]::Zero
        break
      }
      $owner=0
      [void][FocoCentral]::GetWindowThreadProcessId($game,[ref]$owner)
      if($owner -ne $gameId -or ![FocoCentral]::IsWindow($game)){break}
      if([FocoCentral]::GetForegroundWindow() -eq $fg){
        [void][FocoCentral]::SetForegroundWindow($game)
      }
    }
    Start-Sleep -Milliseconds 25
  }
  if($op -eq 'fim'){$game=[IntPtr]::Zero}
}
