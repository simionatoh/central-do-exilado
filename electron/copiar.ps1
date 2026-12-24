Add-Type -Name K -Namespace W -MemberDefinition '
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
'
$z = [UIntPtr]::Zero
while ($null -ne [Console]::In.ReadLine()) {
  for ($i = 0; $i -lt 150 -and ([W.K]::GetAsyncKeyState(0x12) -band 0x8000); $i++) { Start-Sleep -Milliseconds 10 }
  Start-Sleep -Milliseconds 30
  [W.K]::keybd_event(0x11, 0x1D, 0, $z)
  Start-Sleep -Milliseconds 40
  [W.K]::keybd_event(0x43, 0x2E, 0, $z)
  Start-Sleep -Milliseconds 40
  [W.K]::keybd_event(0x43, 0x2E, 2, $z)
  [W.K]::keybd_event(0x11, 0x1D, 2, $z)
}
