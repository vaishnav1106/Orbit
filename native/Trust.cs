using System;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Security.Cryptography.X509Certificates;
using System.Text;

internal static class Trust
{
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct FileInfo {
        public uint size;
        public string path;
        public IntPtr file, subject;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Data {
        public uint size;
        public IntPtr policy, client;
        public uint ui, revocation, choice;
        public IntPtr file;
        public uint action;
        public IntPtr state, url;
        public uint flags, context;
    }
    [DllImport("wintrust.dll", ExactSpelling=true)]
    static extern int WinVerifyTrust(IntPtr hwnd, ref Guid id, ref Data data);

    [DllImport("sfc.dll", ExactSpelling=true, CharSet=CharSet.Unicode)]
    static extern bool SfcIsFileProtected(IntPtr handle, string file);

    public static bool StandardUser() {
        using (var identity = WindowsIdentity.GetCurrent()) {
            return !new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator);
        }
    }

    public static string Publisher(string encoded) {
        var path = Encoding.UTF8.GetString(Convert.FromBase64String(encoded));
        foreach (var name in new[] { "calc.exe", "notepad.exe" }) {
            if (String.Equals(path, System.IO.Path.Combine(Environment.SystemDirectory,name), StringComparison.OrdinalIgnoreCase)
                && SfcIsFileProtected(IntPtr.Zero,path)) return "Windows protected file";
        }
        var info = new FileInfo { size = (uint)Marshal.SizeOf(typeof(FileInfo)), path = path };
        var data = new Data { size = (uint)Marshal.SizeOf(typeof(Data)), ui = 2, choice = 1,
            file = Marshal.AllocHGlobal((int)info.size), flags = 0x1000 | 0x10 };
        var policy = new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");
        Marshal.StructureToPtr(info, data.file, false);
        try {
            if (WinVerifyTrust(new IntPtr(-1), ref policy, ref data) != 0) return null;
            using (var cert = new X509Certificate2(X509Certificate.CreateFromSignedFile(path))) {
                return cert.GetNameInfo(X509NameType.SimpleName, false);
            }
        } finally {
            Marshal.DestroyStructure(data.file,typeof(FileInfo));
            Marshal.FreeHGlobal(data.file);
        }
    }
}
