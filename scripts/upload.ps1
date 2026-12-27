# Publishes this folder to GitHub: creates the repository the first time, updates it afterwards,
# and attaches the plugin to a release for the version in src/manifest.json.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $root

$description = 'Zotero plugin that moves information from Extra to its own fields, removes repetitions and tidies titles, names, dates and more.'
$topics = 'zotero', 'zotero-plugin', 'zotero-addon', 'metadata', 'extra-field', 'sentence-case', 'title-case', 'iso4', 'bibliography', 'reference-manager'
# Lets git use the GitHub CLI's sign-in, whatever else is configured on this computer
$auth = '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential'

function Stop-Upload($message) {
    Write-Host "`n$message" -ForegroundColor Red
    exit 1
}
function Invoke-Step($what, [scriptblock]$command) {
    & $command | Out-Host
    if ($LASTEXITCODE -ne 0) { Stop-Upload "$what failed. The message above says why. Nothing after this step was done." }
}
# For commands whose failure is an answer, such as "does this exist?"
function Test-Command([scriptblock]$command) {
    $ErrorActionPreference = 'SilentlyContinue'
    & $command 2>&1 | Out-Null
    return $LASTEXITCODE -eq 0
}

foreach ($tool in @{ Name = 'git'; Id = 'Git.Git' }, @{ Name = 'gh'; Id = 'GitHub.cli' }) {
    if (-not (Get-Command $tool.Name -ErrorAction SilentlyContinue)) {
        Stop-Upload "$($tool.Name) is not installed. Run this in a terminal, then try again:`n  winget install --id $($tool.Id)"
    }
}

$manifest = Get-Content -LiteralPath 'src/manifest.json' -Raw -Encoding UTF8 | ConvertFrom-Json
$url = $manifest.homepage_url
$repo = $url -replace '^https://github\.com/', ''
$owner = $repo.Split('/')[0]
$tag = "v$($manifest.version)"

if (-not (Test-Command { gh auth status --hostname github.com })) {
    Write-Host 'Please sign in to GitHub.'
    Invoke-Step 'Signing in' { gh auth login --hostname github.com --git-protocol https --web }
}
$user = gh api user | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $user.login) { Stop-Upload 'Could not read your GitHub account. Check your internet connection.' }
if ($user.login -ne $owner) {
    Stop-Upload "You are signed in as $($user.login), but this plugin belongs to $owner. Run 'gh auth switch' or 'gh auth login' first."
}

$exists = Test-Command { gh repo view $repo }
Write-Host "`nAuto-organize Fields $tag" -ForegroundColor Green
Write-Host "Account:     $($user.login)"
Write-Host "Repository:  $url"
if ($exists) { Write-Host 'This updates the existing repository and its release.' }
else { Write-Host 'This creates a new PUBLIC repository. Anyone will be able to see these files.' }
if ((Read-Host "`nType Y and press Enter to upload") -notmatch '^\s*y') { Write-Host 'Nothing was uploaded.'; exit 0 }

& (Join-Path $PSScriptRoot 'build.ps1')

if (-not (Test-Path -LiteralPath '.git')) { Invoke-Step 'Creating the local repository' { git init --quiet --initial-branch=main } }
# GitHub's private address, so that your own email address isn't published in the history
Invoke-Step 'Configuring git' { git config user.name $user.login }
Invoke-Step 'Configuring git' { git config user.email "$($user.id)+$($user.login)@users.noreply.github.com" }
Invoke-Step 'Adding files' { git -c core.safecrlf=false add --all }
if (-not (Test-Command { git diff --cached --quiet })) {
    Invoke-Step 'Saving the changes' { git commit --quiet -m "Auto-organize Fields $tag" }
}

if (-not $exists) { Invoke-Step 'Creating the repository' { gh repo create $repo --public --description $description } }
if (Test-Command { git remote get-url origin }) { Invoke-Step 'Setting the address' { git remote set-url origin "$url.git" } }
else { Invoke-Step 'Setting the address' { git remote add origin "$url.git" } }
Invoke-Step 'Uploading the files' { git @auth push --quiet --set-upstream origin HEAD:main }
Invoke-Step 'Setting the description' { gh repo edit $repo --description $description --add-topic ($topics -join ',') }

$files = 'auto-organize-fields.xpi', 'updates.json'
if (Test-Command { gh release view $tag --repo $repo }) {
    Invoke-Step 'Updating the release' { gh release upload $tag @files --clobber --repo $repo }
}
else {
    # The section of CHANGELOG.md for this version
    $changes = Get-Content -LiteralPath 'CHANGELOG.md' -Raw -Encoding UTF8
    $notes = [regex]::Match($changes, ('(?ms)^## ' + [regex]::Escape($manifest.version) + '\s*?$(.*?)(?=^## |\z)')).Groups[1].Value.Trim()
    if (-not $notes) { $notes = "Version $($manifest.version)" }
    $notesFile = New-TemporaryFile
    [IO.File]::WriteAllText($notesFile.FullName, $notes)
    Invoke-Step 'Creating the release' { gh release create $tag @files --repo $repo --target main --title "Auto-organize Fields $tag" --notes-file $notesFile.FullName }
    Remove-Item -LiteralPath $notesFile.FullName
}

Write-Host "`nDone: $url" -ForegroundColor Green
Start-Process $url
