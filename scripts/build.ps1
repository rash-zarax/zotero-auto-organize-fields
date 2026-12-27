# Packs src/ into auto-organize-fields.xpi and writes the matching updates.json,
# which is what Zotero reads to offer new versions.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root 'src'
$xpi = Join-Path $root 'auto-organize-fields.xpi'
$manifest = Get-Content -LiteralPath (Join-Path $src 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$zotero = $manifest.applications.zotero

if (Test-Path -LiteralPath $xpi) { Remove-Item -LiteralPath $xpi }
$zip = [IO.Compression.ZipFile]::Open($xpi, 'Create')
try {
    Get-ChildItem -LiteralPath $src -Recurse -File | Sort-Object FullName | ForEach-Object {
        $name = $_.FullName.Substring($src.Length + 1).Replace('\', '/')
        $entry = $zip.CreateEntry($name, 'Optimal')
        # A fixed date keeps the file identical when nothing has changed
        $entry.LastWriteTime = [DateTimeOffset]::new(2020, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
        $out = $entry.Open()
        try {
            $bytes = [IO.File]::ReadAllBytes($_.FullName)
            $out.Write($bytes, 0, $bytes.Length)
        }
        finally { $out.Dispose() }
    }
}
finally { $zip.Dispose() }

$hash = (Get-FileHash -LiteralPath $xpi -Algorithm SHA256).Hash.ToLower()
$json = @"
{
  "addons": {
    "$($zotero.id)": {
      "updates": [
        {
          "version": "$($manifest.version)",
          "update_link": "$($manifest.homepage_url)/releases/download/v$($manifest.version)/auto-organize-fields.xpi",
          "update_hash": "sha256:$hash",
          "applications": {
            "zotero": {
              "strict_min_version": "$($zotero.strict_min_version)",
              "strict_max_version": "$($zotero.strict_max_version)"
            }
          }
        }
      ]
    }
  }
}
"@
[IO.File]::WriteAllText((Join-Path $root 'updates.json'), $json.Replace("`r`n", "`n") + "`n")
Write-Host "Built auto-organize-fields.xpi, version $($manifest.version)"
