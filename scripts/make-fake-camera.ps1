# Builds an MJPEG "webcam" clip from a still photo for Chrome's fake camera
# (--use-file-for-fake-video-capture). The person sways sideways and the
# image is squeezed horizontally to imitate turning, so tracking, rigging and
# cloth all get motion. Windows PowerShell 5.1 (System.Drawing).
#   powershell -File scripts/make-fake-camera.ps1 -Image public/images/home-hero.png -Out <file.mjpeg>
param(
  [Parameter(Mandatory = $true)][string]$Image,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Width = 960,
  [int]$Height = 720,
  [int]$Frames = 150
)
Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Image]::FromFile((Resolve-Path $Image))
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 80L

$fs = [System.IO.File]::Create($Out)
try {
  $bmp = New-Object System.Drawing.Bitmap $Width, $Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
  $side = $Height # square photo scaled to the frame height
  for ($i = 0; $i -lt $Frames; $i++) {
    $t = $i / $Frames * 2 * [Math]::PI
    $dx = [Math]::Sin($t) * 70                # sway
    $sx = 0.82 + 0.18 * [Math]::Abs([Math]::Cos($t)) # turning squeeze
    $w = $side * $sx
    $g.Clear([System.Drawing.Color]::FromArgb(236, 226, 210))
    $g.DrawImage($src, [single](($Width - $w) / 2 + $dx), [single]0, [single]$w, [single]$side)
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, $codec, $params)
    $ms.WriteTo($fs)
    $ms.Dispose()
  }
  $g.Dispose(); $bmp.Dispose()
} finally {
  $fs.Dispose(); $src.Dispose()
}
"wrote $Frames frames → $Out"
