# Construit la page dans un atelier hors du depot (node_modules n'y a pas sa place), puis la livre a la demande.
#   .\construire.ps1                     controle des types, puis construction d'essai dans l'atelier
#   .\construire.ps1 -Atelier cmpxl-a1   atelier propre a un intervenant : un atelier par construction simultanee
#   .\construire.ps1 -Essais lecture     essais unitaires dont le chemin contient "lecture" ("." : tous), sans construction
#   .\construire.ps1 -SansControle       construction sans controle des types
#   .\construire.ps1 -Banc grille        page d'essai d'un seul composant : monte src\grille\banc.tsx, hors de l'application, sans controle des types
#   .\construire.ps1 -Livrer             controle, essais, construction, puis remplacement de "Comparateur Excel.html" dans le dossier de livraison
param([string]$Atelier = "cmpxl", [string]$Essais = "", [string]$Banc = "", [switch]$SansControle, [switch]$Livrer)
$ErrorActionPreference = "Stop"
$projet = $PSScriptRoot
$dossier = Join-Path $env:LOCALAPPDATA "Temp\$Atelier"
# Dossier de livraison propre au poste, hors depot : construire.local.ps1 definit $livraison = "...".
$livraison = ""
if (Test-Path "$projet\construire.local.ps1") { . "$projet\construire.local.ps1" }
if ($Livrer -and -not $livraison) { throw "Dossier de livraison absent : le definir dans $projet\construire.local.ps1 (`$livraison = ""chemin"")." }
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
# Les essais lisent le jeu d'essai du projet par ce chemin.
$env:COMPARATEUR_PROJET = $projet

# Seul src\ est mis au miroir : ce que l'intervenant range ailleurs dans l'atelier (profil d'Edge, captures, copies de classeurs) reste en place.
robocopy "$projet\source" $dossier /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy source -> atelier : code $LASTEXITCODE" }
robocopy "$projet\source\src" "$dossier\src" /MIR /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy source\src -> atelier\src : code $LASTEXITCODE" }
# Licence et journal des versions sont tenus a la racine du depot ; la page les embarque (A propos) depuis la racine de l'atelier.
Copy-Item "$projet\LICENSE", "$projet\CHANGELOG.md" $dossier -Force

Push-Location $dossier
try {
    npm install --no-audit --no-fund
    if ($LASTEXITCODE) { throw "npm install : code $LASTEXITCODE" }
    # Le verrou des versions (package-lock.json) fait foi dans source\ ; sans lui, npm ne sait pas relire un node_modules deja installe ("Invalid Version").
    $verrou = "$projet\source\package-lock.json"
    if (-not (Test-Path $verrou) -or (Get-FileHash $verrou).Hash -ne (Get-FileHash "$dossier\package-lock.json").Hash) { Copy-Item "$dossier\package-lock.json" $verrou -Force }
    if ($Essais -and -not $Livrer) {
        if ($Essais -eq ".") { npx vitest run } else { npx vitest run $Essais }
        if ($LASTEXITCODE) { throw "essais : code $LASTEXITCODE" }
        return
    }
    if ($Banc -and -not $Livrer) {
        $env:COMPARATEUR_BANC = $Banc
        npm run build:banc
        if ($LASTEXITCODE) { throw "construction du banc $Banc : code $LASTEXITCODE" }
        Write-Output "Banc d'essai : $dossier\dist-banc\banc.html"
        return
    }
    if ($Livrer -or -not $SansControle) {
        npm run check
        if ($LASTEXITCODE) { throw "controle des types : code $LASTEXITCODE" }
    }
    if ($Livrer) {
        npx vitest run
        if ($LASTEXITCODE) { throw "essais : code $LASTEXITCODE" }
    }
    npm run build
    if ($LASTEXITCODE) { throw "construction : code $LASTEXITCODE" }
} finally {
    Pop-Location
}

$page = "$dossier\dist\index.html"
if (-not $Livrer) {
    Write-Output "Page d'essai : $page"
    return
}

$cible = "$livraison\Comparateur Excel.html"
Copy-Item $page $cible -Force
Write-Output "Page livree : $cible"

# Le lanceur ouvre la page dans une fenetre d'application, le script et l'icone posent son raccourci ; chacun n'est recopie que s'il manque ou s'il a change.
foreach ($fichier in @("Lancer Comparateur Excel.vbs", "installer-raccourci.ps1", "icone.ico")) {
    $modele = "$projet\$fichier"
    $livre = "$livraison\$fichier"
    if (-not (Test-Path $livre) -or (Get-FileHash $modele).Hash -ne (Get-FileHash $livre).Hash) {
        Copy-Item $modele $livre -Force
        Write-Output "Livre : $livre"
    }
}
