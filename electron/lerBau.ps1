$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing,System.Runtime.WindowsRuntime
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class GameRect {
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out System.Drawing.Rectangle rect);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@ -ReferencedAssemblies System.Drawing
[void][GameRect]::SetProcessDPIAware()
$handle=[GameRect]::GetForegroundWindow()
$game=Get-Process -Name PathOfExile,PathOfExileSteam,PathOfExile_x64 -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowHandle -eq $handle}
if(!$game){ '[]'; exit }
[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null
$async=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1} | Select-Object -First 1
function Wait-OcrResult($operation,$type){
  $task=$async.MakeGenericMethod($type).Invoke($null,@($operation))
  $task.GetAwaiter().GetResult()
}
$r=New-Object Drawing.Rectangle
if(![GameRect]::GetWindowRect($handle,[ref]$r)){exit}
$bmp=New-Object Drawing.Bitmap ($r.Width-$r.X),($r.Height-$r.Y)
$g=[Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($r.X,$r.Y,0,0,$bmp.Size)
if([GameRect]::GetForegroundWindow() -ne $handle){exit}
if ($false) { # ampliar
  $w=[Math]::Min(3900,[int]($bmp.Width*1.55))
  $h=[int]($bmp.Height*$w/$bmp.Width)
  $large=New-Object Drawing.Bitmap $w,$h
  $canvas=[Drawing.Graphics]::FromImage($large)
  $canvas.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $canvas.DrawImage($bmp,0,0,$w,$h)
  $canvas.Dispose();$g.Dispose();$bmp.Dispose();$bmp=$large
}
$stream=New-Object IO.MemoryStream
$bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Bmp)
$g.Dispose();$bmp.Dispose()
$stream.Position=0
$ras=[IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($stream)
$dec=Wait-OcrResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) ([Windows.Graphics.Imaging.BitmapDecoder])
$sb=Wait-OcrResult ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$res=Wait-OcrResult ($engine.RecognizeAsync($sb)) ([Windows.Media.Ocr.OcrResult])
$lines=@(foreach($line in $res.Lines){
  $a=@($line.Words | ForEach-Object { $_.BoundingRect })[0]
  $b=@($line.Words | ForEach-Object { $_.BoundingRect })[-1]
  [pscustomobject]@{x=[int](($a.X+$b.X+$b.Width)*500/$sb.PixelWidth);y=[int]($a.Y*1000/$sb.PixelHeight);t=$line.Text}
})
[Console]::OutputEncoding=[Text.Encoding]::UTF8
ConvertTo-Json -InputObject $lines -Compress
