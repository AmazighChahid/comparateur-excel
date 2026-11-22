# Pose sur le Bureau un raccourci « Comparateur Excel » vers le lanceur posé à côté de ce script, avec l'icône de l'outil ; relancé, il le met à jour.
# Le raccourci porte l'identifiant de barre des tâches de la fenêtre de l'outil : épinglé, il regroupe la fenêtre sous son icône. L'outil doit être ouvert pendant l'installation.
#   .\installer-raccourci.ps1                    raccourci sur le Bureau
#   .\installer-raccourci.ps1 -Bureau <dossier>  raccourci posé ailleurs (essai)
param([string]$Bureau = [Environment]::GetFolderPath("Desktop"))
$ErrorActionPreference = "Stop"

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class IdentiteBarre {
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    struct PROPERTYKEY { public Guid fmtid; public uint pid; }

    [StructLayout(LayoutKind.Explicit)]
    struct PROPVARIANT { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; [FieldOffset(16)] public IntPtr p2; }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore {
        [PreserveSig] int GetCount(out uint c);
        [PreserveSig] int GetAt(uint i, out PROPERTYKEY k);
        [PreserveSig] int GetValue(ref PROPERTYKEY k, out PROPVARIANT v);
        [PreserveSig] int SetValue(ref PROPERTYKEY k, ref PROPVARIANT v);
        [PreserveSig] int Commit();
    }

    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid riid, out IPropertyStore ps);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHGetPropertyStoreFromParsingName(string chemin, IntPtr bc, int mode, ref Guid riid, out IPropertyStore ps);

    // PKEY_AppUserModel_ID
    static PROPERTYKEY Cle = new PROPERTYKEY { fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5 };
    static Guid Iid = new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99");

    public static string DeLaFenetre(uint processus) {
        string id = "";
        EnumWindows((h, l) => {
            uint pid; GetWindowThreadProcessId(h, out pid);
            if (pid != processus || !IsWindowVisible(h)) return true;
            IPropertyStore ps; PROPVARIANT v;
            if (SHGetPropertyStoreForWindow(h, ref Iid, out ps) != 0 || ps.GetValue(ref Cle, out v) != 0 || v.vt != 31) return true;
            id = Marshal.PtrToStringUni(v.p);
            return false;
        }, IntPtr.Zero);
        return id;
    }

    public static void PoserSurRaccourci(string raccourci, string id) {
        IPropertyStore ps;
        int hr = SHGetPropertyStoreFromParsingName(raccourci, IntPtr.Zero, 2, ref Iid, out ps);
        if (hr != 0) throw new Exception("SHGetPropertyStoreFromParsingName, " + raccourci + " : 0x" + hr.ToString("X8"));
        var v = new PROPVARIANT { vt = 31, p = Marshal.StringToCoTaskMemUni(id) };
        try {
            hr = ps.SetValue(ref Cle, ref v);
            if (hr < 0) throw new Exception("IPropertyStore.SetValue, " + raccourci + " : 0x" + hr.ToString("X8"));
            hr = ps.Commit();
            if (hr < 0) throw new Exception("IPropertyStore.Commit, " + raccourci + " : 0x" + hr.ToString("X8"));
        } finally { Marshal.FreeCoTaskMem(v.p); Marshal.ReleaseComObject(ps); }
    }
}
"@

$lanceur = Join-Path $PSScriptRoot "Lancer Comparateur Excel.vbs"
if (-not (Test-Path -LiteralPath $lanceur)) { throw "Lanceur introuvable : $lanceur" }
if (-not (Test-Path -LiteralPath $Bureau)) { throw "Dossier du raccourci introuvable : $Bureau" }

# Icône de l'outil posée à côté de ce script, la même que celle de la fenêtre et de la marque des écrans.
$icone = Join-Path $PSScriptRoot "icone.ico"
if (-not (Test-Path -LiteralPath $icone)) { throw "Icône introuvable : $icone" }

# Identifiant de barre des tâches, lu sur la fenêtre de l'outil ouverte : Edge le dérive de l'adresse de la page et du profil.
$fenetre = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*ComparateurExcel\profil*' -and $_.CommandLine -like '*--app=*' -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1
if (-not $fenetre) { throw "Outil fermé : ouvre-le avec le lanceur, puis relance ce script." }
$identifiant = [IdentiteBarre]::DeLaFenetre($fenetre.ProcessId)
if (-not $identifiant) { throw "Identifiant de barre des tâches introuvable sur la fenêtre de l'outil (processus $($fenetre.ProcessId))." }

$raccourci = Join-Path $Bureau "Comparateur Excel.lnk"
$existait = Test-Path -LiteralPath $raccourci
$shell = New-Object -ComObject WScript.Shell
$lien = $shell.CreateShortcut($raccourci)
$lien.TargetPath = Join-Path $env:SystemRoot "System32\wscript.exe"
$lien.Arguments = "`"$lanceur`""
$lien.WorkingDirectory = $PSScriptRoot
$lien.IconLocation = "$icone,0"
$lien.Description = "Comparer des tableaux Excel et préparer la revue de projet"
$lien.Save()
[IdentiteBarre]::PoserSurRaccourci($raccourci, $identifiant)
if ($existait) { Write-Output "Raccourci mis à jour : $raccourci" } else { Write-Output "Raccourci posé : $raccourci" }
Write-Output "Lanceur : $lanceur"
Write-Output "Identifiant de barre des tâches : $identifiant"
