using System;
using System.Runtime.InteropServices;
using System.Diagnostics;

internal static class Power
{
    [DllImport("user32.dll")]
    public static extern bool LockWorkStation();

    [DllImport("powrprof.dll")]
    [return: MarshalAs(UnmanagedType.U1)]
    static extern bool SetSuspendState(byte hibernate, byte force, byte disableWake);

    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    struct TokenPrivilege { public uint Count; public long Luid; public uint Attributes; }

    [DllImport("advapi32.dll")]
    static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode)]
    static extern bool LookupPrivilegeValue(string system, string name, out long luid);
    [DllImport("advapi32.dll", SetLastError = true)]
    static extern bool AdjustTokenPrivileges(IntPtr token, bool disable, ref TokenPrivilege next,
        int size, out TokenPrivilege previous, out int length);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr token);

    public static bool Sleep()
    {
        // Temporarily enable an existing user right. Never request elevation.
        IntPtr token;
        using (var current = Process.GetCurrentProcess())
            if (!OpenProcessToken(current.Handle, 0x28, out token)) return false;
        try
        {
            var privilege = new TokenPrivilege { Count = 1, Attributes = 2 };
            if (!LookupPrivilegeValue(null, "SeShutdownPrivilege", out privilege.Luid)) return false;
            TokenPrivilege previous, unused;
            int size = Marshal.SizeOf(privilege), length;
            if (!AdjustTokenPrivileges(token, false, ref privilege, size, out previous, out length)
                || Marshal.GetLastWin32Error() != 0) return false;
            try { return SetSuspendState(0, 0, 0); }
            finally { AdjustTokenPrivileges(token, false, ref previous, size, out unused, out length); }
        }
        finally { CloseHandle(token); }
    }
}
