# Toutes les épreuves du Comparateur Excel en une commande : essais unitaires, puis chaque scénario Edge piloté, construit dans l'atelier de son lot ; sortie = tableau des constats ; arrêt et code 1 au premier échec.
#   .\essais\tout.ps1
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$projet = Split-Path $PSScriptRoot -Parent
$construire = Join-Path $projet "construire.ps1"
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"

$etapes = @(
    @{ Nom = "galerie (L0)"; Atelier = "cmpxl-l0"; Construction = @{ SansControle = $true }; Script = "galerie.mjs" },
    @{ Nom = "fichiers (L5)"; Atelier = "cmpxl-l5"; Construction = @{ SansControle = $true }; Script = "fichiers.mjs" },
    @{ Nom = "parcours d'ouverture (L6)"; Atelier = "cmpxl-l6"; Construction = @{ SansControle = $true }; Script = "scenario.mjs" },
    @{ Nom = "tableau, banc (L7a)"; Atelier = "cmpxl-l7a"; Construction = @{ Banc = "grille" }; Script = "grille.mjs" },
    @{ Nom = "grille de revue (L7b)"; Atelier = "cmpxl-l7a"; Construction = @{ SansControle = $true }; Script = "grille-revue.mjs" },
    @{ Nom = "volet (L8)"; Atelier = "cmpxl-l8"; Construction = @{ SansControle = $true }; Script = "volet.mjs" },
    @{ Nom = "graphiques (L9a)"; Atelier = "cmpxl-l9a"; Construction = @{ Banc = "synthese/graphiques" }; Script = "graphiques.mjs" },
    @{ Nom = "synthèse (L9b)"; Atelier = "cmpxl-l9b"; Construction = @{ SansControle = $true }; Script = "synthese.mjs" },
    @{ Nom = "présentation, exports (L10)"; Atelier = "cmpxl-l10"; Construction = @{ SansControle = $true }; Script = "presentation.mjs" },
    @{ Nom = "commandes, aide (L12)"; Atelier = "cmpxl-l12"; Construction = @{ SansControle = $true }; Script = "commandes.mjs" },
    @{ Nom = "scénario complet (L11)"; Atelier = "cmpxl-l11"; Construction = @{}; Script = "scenario-complet.mjs" }
)

$constats = New-Object System.Collections.Generic.List[object]
$bilans = New-Object System.Collections.Generic.List[object]

function Afficher {
    Write-Output ""
    Write-Output "| Épreuve | État | Constat |"
    Write-Output "|---|---|---|"
    foreach ($c in $constats) { Write-Output "| $($c.Epreuve) | $($c.Etat) | $($c.Texte) |" }
    Write-Output ""
    Write-Output "| Épreuve | Constats OK | Échecs | Code | Durée |"
    Write-Output "|---|---|---|---|---|"
    foreach ($b in $bilans) { Write-Output "| $($b.Epreuve) | $($b.Ok) | $($b.Echecs) | $($b.Code) | $($b.Duree) s |" }
}

function Arreter([string]$motif) {
    Afficher
    Write-Output ""
    Write-Output "ÉCHEC : $motif"
    exit 1
}

$debut = Get-Date
Write-Output "▶ essais unitaires (vitest, tout src\)"
try {
    $sortie = & $construire -Atelier cmpxl-l11 -Essais "."
    $code = 0
} catch {
    $sortie = @($_.Exception.Message)
    $code = 1
}
$resume = @($sortie | Where-Object { $_ -match "Test Files|Tests " } | ForEach-Object { ($_ -replace "\x1b\[[0-9;]*m", "" -replace "\|", "·").Trim() })
foreach ($ligne in $resume) { $constats.Add([pscustomobject]@{ Epreuve = "essais unitaires"; Etat = $(if ($code) { "ÉCHEC" } else { "OK" }); Texte = $ligne }) }
$bilans.Add([pscustomobject]@{ Epreuve = "essais unitaires"; Ok = ($resume -join " ; "); Echecs = $(if ($code) { "oui" } else { 0 }); Code = $code; Duree = [int]((Get-Date) - $debut).TotalSeconds })
if ($code) { $sortie | Select-Object -Last 40 | ForEach-Object { Write-Output $_ }; Arreter "essais unitaires" }

foreach ($etape in $etapes) {
    $debut = Get-Date
    Write-Output "▶ $($etape.Nom) : construction ($($etape.Atelier)), puis $($etape.Script)"
    $parametres = $etape.Construction
    # Un fichier d'un autre lot en cours d'écriture peut faire échouer la construction : une minute d'attente, deux nouveaux essais (règles communes).
    for ($essai = 1; $essai -le 3; $essai++) {
        try {
            & $construire -Atelier $etape.Atelier @parametres | Out-Null
            break
        } catch {
            if ($essai -eq 3) { Arreter "construction de $($etape.Nom) : $($_.Exception.Message)" }
            Write-Output "  construction refusée ($($_.Exception.Message)), nouvel essai dans une minute"
            Start-Sleep -Seconds 60
        }
    }
    # Un avertissement de Node sur la sortie d'erreur ne doit pas arrêter la boucle : seul le code de sortie du scénario compte.
    $ErrorActionPreference = "Continue"
    $lignes = @(& node (Join-Path $PSScriptRoot $etape.Script))
    $code = $LASTEXITCODE
    $ErrorActionPreference = "Stop"
    $ok = 0
    $echecs = 0
    foreach ($ligne in $lignes) {
        if ($ligne -match "^OK\s+(.*)$") { $ok++; $constats.Add([pscustomobject]@{ Epreuve = $etape.Nom; Etat = "OK"; Texte = $Matches[1] }) }
        elseif ($ligne -match "^ÉCHEC\s+(.*)$") { $echecs++; $constats.Add([pscustomobject]@{ Epreuve = $etape.Nom; Etat = "ÉCHEC"; Texte = $Matches[1] }) }
    }
    # Le banc des graphiques relève des mesures sans verdict : elles entrent au tableau comme relevés, le code de sortie juge.
    if (-not ($ok + $echecs)) { foreach ($ligne in $lignes | Where-Object { $_ -match "\S" }) { $constats.Add([pscustomobject]@{ Epreuve = $etape.Nom; Etat = "relevé"; Texte = $ligne }) } }
    $bilans.Add([pscustomobject]@{ Epreuve = $etape.Nom; Ok = $ok; Echecs = $echecs; Code = $code; Duree = [int]((Get-Date) - $debut).TotalSeconds })
    Write-Output "  $ok constats OK, $echecs échecs, code $code"
    if ($code -or $echecs) {
        $lignes | Select-Object -Last 15 | ForEach-Object { Write-Output "  $_" }
        Arreter $etape.Nom
    }
}

Afficher
Write-Output ""
Write-Output "Toutes les épreuves passent."
