# Cuts small live-try-on fabric tiles out of a dataset's 4096² CLO texture
# atlas (one fabric patch, not the whole atlas), so the webcam overlay can use
# the real fabric without loading 30 MB of maps.
#   - <prefix>-diffuse.jpg : luminance detail, brightened to ~white so the
#                            product swatch colour can tint it (map × colour)
#   - <prefix>-normal.png  : the matching crop of the normal map
#   powershell -File scripts/make-fabric-tiles.ps1 -Dir public/dataset/dragon-001 -X 600 -Y 1500
param(
  [Parameter(Mandatory = $true)][string]$Dir,
  [int]$X = 600,
  [int]$Y = 1500,
  [int]$Size = 512,
  [string]$Prefix = 'tile'
)
Add-Type -AssemblyName System.Drawing
$rect = New-Object System.Drawing.Rectangle $X, $Y, $Size, $Size

function Crop([string]$file) {
  $src = [System.Drawing.Bitmap]::FromFile((Resolve-Path (Join-Path $Dir $file)))
  try { return $src.Clone($rect, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb) } finally { $src.Dispose() }
}

# diffuse → normalised luminance (mean ≈ 0.82)
$d = Crop 'uniformDiffuse.png'
$sum = 0.0
for ($i = 0; $i -lt $Size; $i += 2) { for ($j = 0; $j -lt $Size; $j += 2) { $p = $d.GetPixel($i, $j); $sum += ($p.R + $p.G + $p.B) / 3 } }
$mean = $sum / (($Size / 2) * ($Size / 2))
$gain = 0.82 * 255 / [Math]::Max(1, $mean)
$out = New-Object System.Drawing.Bitmap $Size, $Size
for ($i = 0; $i -lt $Size; $i++) {
  for ($j = 0; $j -lt $Size; $j++) {
    $p = $d.GetPixel($i, $j)
    $l = [int][Math]::Min(255, (($p.R + $p.G + $p.B) / 3) * $gain)
    $out.SetPixel($i, $j, [System.Drawing.Color]::FromArgb($l, $l, $l))
  }
}
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 88L
$out.Save((Join-Path $Dir "$Prefix-diffuse.jpg"), $codec, $params)
$out.Dispose(); $d.Dispose()

$n = Crop 'uniformNormal.png'
$n.Save((Join-Path $Dir "$Prefix-normal.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$n.Dispose()
"diffuse mean $([int]$mean) → gain $([Math]::Round($gain, 2)); wrote $Prefix-diffuse.jpg + $Prefix-normal.png in $Dir"
