# Web-size textures for a garment whose source is a 2048² PBR set (BaseColor,
# Alpha, Normal, Roughness, Metallic PNGs) → 1024² base.png (colour + cut-out
# alpha), normal.jpg and orm.jpg (G = roughness, B = metalness, as in glTF).
#   powershell -File scripts/make-garment-textures.ps1 -Dir DATASET/jacket-001/2048 -Out public/dataset/jacket-001
param(
  [Parameter(Mandatory = $true)][string]$Dir,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Size = 1024
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$Out = (Resolve-Path $Out).Path
$fmt = [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
$rect = New-Object System.Drawing.Rectangle 0, 0, $Size, $Size

function Read-Map([string]$name) {
  $file = @(Get-ChildItem $Dir -Filter "*_$name.*.png")
  if ($file.Count -ne 1) { throw "$name : expected one file in $Dir, found $($file.Count)" }
  $src = [System.Drawing.Image]::FromFile($file[0].FullName)
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size, $fmt
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CompositingMode = 'SourceCopy'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'Half'
  $g.DrawImage($src, 0, 0, $Size, $Size)
  $g.Dispose(); $src.Dispose()
  $bmp
}
function Read-Bytes($bmp) {
  $d = $bmp.LockBits($rect, 'ReadOnly', $fmt)
  $a = New-Object byte[] ($Size * $Size * 4)
  [Runtime.InteropServices.Marshal]::Copy($d.Scan0, $a, 0, $a.Length)
  $bmp.UnlockBits($d)
  , $a
}
function Save-Bytes([byte[]]$a, [string]$file, [bool]$jpeg) {
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size, $fmt
  $d = $bmp.LockBits($rect, 'WriteOnly', $fmt)
  [Runtime.InteropServices.Marshal]::Copy($a, 0, $d.Scan0, $a.Length)
  $bmp.UnlockBits($d)
  if ($jpeg) {
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
    $p = New-Object System.Drawing.Imaging.EncoderParameters 1
    $p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 90L
    $bmp.Save($file, $codec, $p)
  } else { $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png) }
  $bmp.Dispose()
  "{0}  {1:N0} KB" -f $file, ((Get-Item $file).Length / 1KB)
}

$base = Read-Bytes (Read-Map 'BaseColor')
$alpha = Read-Bytes (Read-Map 'Alpha')
$normal = Read-Bytes (Read-Map 'Normal')
$rough = Read-Bytes (Read-Map 'Roughness')
$metal = Read-Bytes (Read-Map 'Metallic')
$orm = New-Object byte[] $base.Length
for ($i = 0; $i -lt $base.Length; $i += 4) { # byte order B G R A
  $base[$i + 3] = $alpha[$i + 2]
  $normal[$i + 3] = 255
  $orm[$i] = $metal[$i + 2]; $orm[$i + 1] = $rough[$i + 2]; $orm[$i + 2] = 255; $orm[$i + 3] = 255
}
Save-Bytes $base (Join-Path $Out 'base.png') $false
Save-Bytes $normal (Join-Path $Out 'normal.jpg') $true
Save-Bytes $orm (Join-Path $Out 'orm.jpg') $true
