Add-Type -Name K -Namespace W -MemberDefinition '
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
'
$z = [UIntPtr]::Zero
while ($null -ne [Console]::In.ReadLine()) {
  $target = [W.K]::GetForegroundWindow()
  $deadline = [DateTime]::UtcNow.AddMilliseconds(1400)
  do {
    $held = (([W.K]::GetAsyncKeyState(0x12) -bor [W.K]::GetAsyncKeyState(0x21) -bor [W.K]::GetAsyncKeyState(0x22)) -band 0x8000)
    if ($held) { Start-Sleep -Milliseconds 15 }
  } while ($held -and [DateTime]::UtcNow -lt $deadline)
  if ($held) { continue }
  Start-Sleep -Milliseconds 180
  if ($target -ne [W.K]::GetForegroundWindow()) { continue }
  [W.K]::keybd_event(0x11, 0x1D, 0, $z)
  Start-Sleep -Milliseconds 40
  [W.K]::keybd_event(0x43, 0x2E, 0, $z)
  Start-Sleep -Milliseconds 40
  [W.K]::keybd_event(0x43, 0x2E, 2, $z)
  [W.K]::keybd_event(0x11, 0x1D, 2, $z)
}
