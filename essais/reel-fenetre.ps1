#   -Action Arbre    -Processus <pid>                     arbre des elements des fenetres du processus (hors contenu de la page)
#   -Action Dossier  -Processus <pid> -Chemin <dossier>   fenetre de choix du dossier : chemin pose dans le champ (ValuePattern), bouton de validation actionne (InvokePattern)
#   -Action Bouton   -Processus <pid> -Nom <motif>        bouton d'Edge (demande d'autorisation) dont le nom repond au motif, actionne
#   -Action ExcelTenir   -Classeur <x> -Signal <fichier>  classeur ouvert en ecriture jusqu'a ce que le fichier signal existe ; PID d'Excel ecrit a la premiere ligne
#   -Action ExcelCellule -Classeur <x> -Tableau -ColonneCle -Cle -Colonne -Valeur   cellule changee, classeur enregistre
#   -Action ExcelColonne -Classeur <x> -Tableau -Colonne  colonne ajoutee au tableau, classeur enregistre
#   -Action ExcelProteger -Classeur <x>                   structure du classeur protegee, classeur enregistre
#   -Action ExcelLire    -Classeur <x> -Tableau -ColonneCle -Cle -Colonne   valeur d'une cellule, en-tetes et lignes du tableau (Revue : colonne Commentaire)
# Sortie : JSON sur la sortie standard ; code 0 si fait, 2 si erreur (message brut dans le JSON).
param([Parameter(Mandatory)][string]$Action, [int]$Processus, [string]$Chemin, [string]$Nom, [string]$Classeur, [string]$Signal, [string]$Tableau, [string]$ColonneCle, [string]$Cle, [string]$Colonne, [string]$Valeur, [int]$Delai = 30)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Sortir($constat, [int]$code) { $constat | ConvertTo-Json -Depth 5 -Compress; exit $code }

# ---------- Automatisation de l'interface ----------
if ($Action -in "Arbre", "Dossier", "Bouton") {
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    # Accessibilite active (MSAA, oleacc) : equivalent de ValuePattern et InvokePattern pour les controles Win32 que l'automatisation de l'interface ne montre que comme "Pane".
    Add-Type -ReferencedAssemblies Accessibility -TypeDefinition @'
using System; using System.Runtime.InteropServices; using Accessibility;
public static class ReelMsaa {
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IAccessible acc);
    static IAccessible De(IntPtr h) { Guid iid = new Guid("618736E0-3C3D-11CF-810C-00AA00389B71"); IAccessible a; int hr = AccessibleObjectFromWindow(h, 0xFFFFFFFC, ref iid, out a); if (hr != 0) throw new Exception("AccessibleObjectFromWindow(" + h + ") : HRESULT " + hr); return a; }
    public static void PoserValeur(IntPtr h, string v) { De(h).set_accValue(0, v); }
    public static string Valeur(IntPtr h) { return De(h).get_accValue(0); }
    public static string Decrire(IntPtr h) { IAccessible a = De(h); return a.get_accName(0) + " / action " + a.get_accDefaultAction(0); }
    public static void Actionner(IntPtr h) { De(h).accDoDefaultAction(0); }
}
'@
    $A = [Windows.Automation.AutomationElement]
    $racine = $A::RootElement
    $parProcessus = New-Object Windows.Automation.PropertyCondition($A::ProcessIdProperty, $Processus)
    $vue = [Windows.Automation.TreeWalker]::ControlViewWalker

    function Fenetres { @($racine.FindAll([Windows.Automation.TreeScope]::Children, $parProcessus)) }
    function Decrire($e) { $c = $e.Current; "{0} | {1} | id={2} | classe={3}" -f $c.ControlType.ProgrammaticName.Replace("ControlType.", ""), $c.Name, $c.AutomationId, $c.ClassName }
    # Parcours de l'arbre ; le contenu de la page (Document) est saute : un bouton de l'application ne doit pas repondre au motif. Les listes (fichiers d'un dossier du poste) ne sont pas relevees.
    function Parcourir($e, [int]$niveau, [scriptblock]$visite, [int]$max = 14) {
        if ($niveau -gt $max) { return }
        & $visite $e $niveau
        if ($e.Current.ControlType -in [Windows.Automation.ControlType]::Document, [Windows.Automation.ControlType]::List) { return }
        $enfant = $vue.GetFirstChild($e)
        while ($enfant) { Parcourir $enfant ($niveau + 1) $visite $max; $enfant = $vue.GetNextSibling($enfant) }
    }

    if ($Action -eq "Arbre") {
        $lignes = New-Object Collections.Generic.List[string]
        foreach ($f in Fenetres) { Parcourir $f 0 { param($e, $n) $lignes.Add(("  " * $n) + (Decrire $e)) } }
        Sortir ([ordered]@{ processus = $Processus; arbre = $lignes }) 0
    }

    if ($Action -eq "Dossier") {
        $fin = (Get-Date).AddSeconds($Delai)
        $dialogue = $null
        # La fenetre de choix est une fenetre possedee par celle d'Edge : elle se cherche parmi ses descendants.
        $classe = New-Object Windows.Automation.PropertyCondition($A::ClassNameProperty, "#32770")
        while (-not $dialogue -and (Get-Date) -lt $fin) {
            foreach ($f in Fenetres) { if (-not $dialogue) { $dialogue = $f.FindFirst([Windows.Automation.TreeScope]::Descendants, $classe) } }
            if (-not $dialogue) { Start-Sleep -Milliseconds 200 }
        }
        if (-not $dialogue) { Sortir ([ordered]@{ erreur = "Aucune fenetre de choix (#32770) du processus $Processus en $Delai s."; fenetres = @(Fenetres | ForEach-Object { Decrire $_ }) }) 2 }
        # Champ "Dossier :" (identifiant 1152) et bouton "Selectionner un dossier" (identifiant 1) ; ils peuvent n'etre exposes qu'apres l'initialisation de la fenetre.
        $champ = $null; $bouton = $null
        while ((-not $champ -or -not $bouton) -and (Get-Date) -lt $fin) {
            $champ = $dialogue.FindFirst([Windows.Automation.TreeScope]::Descendants, (New-Object Windows.Automation.PropertyCondition($A::AutomationIdProperty, "1152")))
            $bouton = $dialogue.FindFirst([Windows.Automation.TreeScope]::Descendants, (New-Object Windows.Automation.AndCondition((New-Object Windows.Automation.PropertyCondition($A::AutomationIdProperty, "1")), (New-Object Windows.Automation.PropertyCondition($A::ClassNameProperty, "Button")))))
            if (-not $champ -or -not $bouton) { Start-Sleep -Milliseconds 200 }
        }
        $motifs = { param($e) @($e.GetSupportedPatterns() | ForEach-Object { $_.ProgrammaticName }) -join "," }
        $constat = [ordered]@{ dialogue = Decrire $dialogue; champ = $null; bouton = $null }
        if (-not $champ -or -not $bouton) {
            $constat.erreur = "Champ du dossier (1152) ou bouton de validation (1) introuvable."
            Sortir $constat 2
        }
        # Vus a travers l'arbre d'Edge, champ et bouton ne sont que des "Pane" sans motif ; repris par leur fenetre native (FromHandle), ils le restent sur ce poste : repli par MSAA plus bas.
        $constat.motifsVusParEdge = "champ : " + (& $motifs $champ) + " ; bouton : " + (& $motifs $bouton)
        $hChamp = [IntPtr]$champ.Current.NativeWindowHandle; $hBouton = [IntPtr]$bouton.Current.NativeWindowHandle
        $champ = $A::FromHandle($hChamp)
        $bouton = $A::FromHandle($hBouton)
        $constat.parFenetreNative = "champ : " + (Decrire $champ) + " [" + (& $motifs $champ) + "] ; bouton : " + (Decrire $bouton) + " [" + (& $motifs $bouton) + "]"
        $valeur = $null; $invoque = $null
        if ($champ.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern, [ref]$valeur) -and $bouton.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern, [ref]$invoque)) {
            $valeur.SetValue($Chemin)
            $constat.moyen = "UIA : ValuePattern, InvokePattern"
            $constat.champ = $valeur.Current.Value
            $invoque.Invoke()
            Sortir $constat 0
        }
        # Repli : memes gestes par l'accessibilite active (accValue, accDoDefaultAction) sur les fenetres natives.
        [ReelMsaa]::PoserValeur($hChamp, $Chemin)
        $constat.moyen = "MSAA : accValue, accDoDefaultAction (UIA n'expose ni ValuePattern ni InvokePattern)"
        $constat.champ = [ReelMsaa]::Valeur($hChamp)
        $constat.bouton = [ReelMsaa]::Decrire($hBouton)
        [ReelMsaa]::Actionner($hBouton)
        Sortir $constat 0
    }

    if ($Action -eq "Bouton") {
        $fin = (Get-Date).AddSeconds($Delai)
        $trouve = $null
        $vus = @()
        while (-not $trouve -and (Get-Date) -lt $fin) {
            $boutons = New-Object Collections.Generic.List[object]
            foreach ($f in Fenetres) { Parcourir $f 0 { param($e, $n) if ($e.Current.ControlType -eq [Windows.Automation.ControlType]::Button) { $boutons.Add($e) } } }
            $vus = @($boutons | ForEach-Object { $_.Current.Name } | Where-Object { $_ })
            $trouve = $boutons | Where-Object { $_.Current.Name -match $Nom } | Select-Object -First 1
            if (-not $trouve) { Start-Sleep -Milliseconds 250 }
        }
        if (-not $trouve) {
            $lignes = New-Object Collections.Generic.List[string]
            foreach ($f in Fenetres) { Parcourir $f 0 { param($e, $n) $lignes.Add(("  " * $n) + (Decrire $e)) } }
            Sortir ([ordered]@{ erreur = "Aucun bouton ne repond a '$Nom' en $Delai s."; boutons = $vus; arbre = $lignes }) 2
        }
        $libelle = Decrire $trouve
        # Question de la demande : nom de la fenetre d'Edge (RootView) qui porte le bouton, et ses textes.
        $haut = $vue.GetParent($trouve)
        while ($haut -and $haut.Current.ClassName -ne "RootView") { $haut = $vue.GetParent($haut) }
        $textes = New-Object Collections.Generic.List[string]
        if ($haut) { Parcourir $haut 0 { param($e, $n) if ($e.Current.ClassName -eq "StyledLabel") { $textes.Add($e.Current.Name) } } }
        $trouve.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
        Sortir ([ordered]@{ bouton = $libelle; question = $(if ($haut) { $haut.Current.Name + " " + ($textes -join " ") } else { "" }) }) 0
    }
}

# ---------- Excel a soi ----------
Add-Type -Namespace ReelFenetre -Name Fenetre -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'
$constat = [ordered]@{ action = $Action; classeur = $Classeur; pid = $null; erreur = $null }
$xl = $null; $wb = $null
try {
    $xl = New-Object -ComObject Excel.Application
    $p = [uint32]0
    [ReelFenetre.Fenetre]::GetWindowThreadProcessId([IntPtr]$xl.Hwnd, [ref]$p) | Out-Null
    $constat.pid = $p
    $xl.Visible = $false
    $xl.DisplayAlerts = $false
    $xl.AutomationSecurity = 3
    $wb = $xl.Workbooks.Open([string]$Classeur, 0, ($Action -eq "ExcelLire"))
    # Tableau et numero de colonne par nom d'en-tete.
    function Lo([string]$nom) { foreach ($ws in $wb.Worksheets) { foreach ($l in $ws.ListObjects) { if ($l.Name -eq $nom) { return $l } } }; throw "Tableau $nom introuvable dans $Classeur" }
    function Entetes($lo) { @(for ($i = 1; $i -le $lo.ListColumns.Count; $i++) { $lo.ListColumns.Item($i).Name }) }
    function Rang($lo, [string]$en) { $i = [array]::IndexOf((Entetes $lo), $en); if ($i -lt 0) { throw "Colonne '$en' absente de $($lo.Name) : $((Entetes $lo) -join ', ')" }; $i + 1 }
    function Cellule($lo) {
        $k = Rang $lo $ColonneCle; $c = Rang $lo $Colonne
        for ($r = 1; $r -le $lo.ListRows.Count; $r++) { if ([string]$lo.DataBodyRange.Cells.Item($r, $k).Value2 -eq $Cle) { return $lo.DataBodyRange.Cells.Item($r, $c) } }
        throw "Ligne '$Cle' absente de $($lo.Name)"
    }
    switch ($Action) {
        "ExcelTenir" {
            # Premiere ligne : le PID, lu par le scenario pour arreter cet Excel s'il restait.
            [Console]::Out.WriteLine("PID $p")
            [Console]::Out.Flush()
            $fin = (Get-Date).AddSeconds(600)
            while (-not (Test-Path -LiteralPath $Signal) -and (Get-Date) -lt $fin) { Start-Sleep -Milliseconds 200 }
        }
        "ExcelCellule" {
            $cellule = Cellule (Lo $Tableau)
            $constat.avant = $cellule.Text
            $cellule.Value2 = $Valeur
            $constat.apres = $cellule.Text
            $wb.Save()
        }
        "ExcelColonne" {
            $lo = Lo $Tableau
            $nouvelle = $lo.ListColumns.Add()
            $nouvelle.Name = $Colonne
            $constat.entetes = Entetes $lo
            $wb.Save()
        }
        "ExcelProteger" {
            $wb.Protect([Type]::Missing, $true, $false)
            $constat.structureProtegee = [bool]$wb.ProtectStructure
            $wb.Save()
        }
        "ExcelLire" {
            if ($Cle) { $constat.valeur = (Cellule (Lo $Tableau)).Text }
            else {
                $lo = Lo $Tableau
                $constat.entetes = Entetes $lo
                $constat.lignes = $lo.ListRows.Count
                if ($Colonne) { $c = Rang $lo $Colonne; $constat.valeurs = @($(for ($r = 1; $r -le $lo.ListRows.Count; $r++) { $lo.DataBodyRange.Cells.Item($r, $c).Text }) | Where-Object { $_ }) }
            }
        }
        default { throw "Action inconnue : $Action" }
    }
} catch {
    $constat.erreur = $_.Exception.Message
} finally {
    if ($wb) { $wb.Close($false); [Runtime.InteropServices.Marshal]::ReleaseComObject($wb) | Out-Null }
    if ($xl) { $xl.Quit(); [Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null }
    # Toute reference COM gardee retient Excel apres Quit.
    $cellule = $null; $lo = $null; $nouvelle = $null; $wb = $null; $xl = $null
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
}
# Excel quitte : son processus doit disparaitre ; sinon il est arrete par son PID.
if ($constat.pid) {
    $fin = (Get-Date).AddSeconds(15)
    while ((Get-Process -Id $constat.pid -ErrorAction SilentlyContinue) -and (Get-Date) -lt $fin) { Start-Sleep -Milliseconds 300 }
    if (Get-Process -Id $constat.pid -ErrorAction SilentlyContinue) { Stop-Process -Id $constat.pid -Force; $constat.arrete = $true }
}
if ($constat.erreur) { Sortir $constat 2 }
Sortir $constat 0
