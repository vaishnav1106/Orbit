using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal static class Displays
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct Physical
    {
        public IntPtr Handle;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Description;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct Info
    {
        public int Size;
        public int Left, Top, Right, Bottom, WorkLeft, WorkTop, WorkRight, WorkBottom, Flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Name;
    }
    delegate bool Visit(IntPtr monitor, IntPtr dc, IntPtr rect, IntPtr data);
    [DllImport("user32.dll")]
    static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr rect, Visit visit, IntPtr data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern bool GetMonitorInfo(IntPtr monitor, ref Info info);
    [DllImport("dxva2.dll")]
    static extern bool GetNumberOfPhysicalMonitorsFromHMONITOR(IntPtr monitor, out uint count);
    [DllImport("dxva2.dll")]
    static extern bool GetPhysicalMonitorsFromHMONITOR(IntPtr monitor, uint count, [Out] Physical[] displays);
    [DllImport("dxva2.dll")]
    static extern bool DestroyPhysicalMonitors(uint count, [In] Physical[] displays);
    [DllImport("dxva2.dll")]
    static extern bool GetMonitorCapabilities(IntPtr monitor, out uint flags, out uint temperatures);
    [DllImport("dxva2.dll")]
    static extern bool GetMonitorBrightness(IntPtr monitor, out uint min, out uint value, out uint max);
    [DllImport("dxva2.dll")]
    static extern bool SetMonitorBrightness(IntPtr monitor, uint value);

    static string Id(string name)
    {
        using (var hash = SHA256.Create())
            return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(name)), 0, 12).Replace("-", "");
    }

    static void External(Action<string, Physical> visit)
    {
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (monitor, dc, rect, state) => {
            var info = new Info { Size = Marshal.SizeOf(typeof(Info)) };
            uint count;
            if (!GetMonitorInfo(monitor, ref info) || !GetNumberOfPhysicalMonitorsFromHMONITOR(monitor, out count)
                || count == 0 || count > 64) return true;
            var physical = new Physical[count];
            if (!GetPhysicalMonitorsFromHMONITOR(monitor, count, physical)) return true;
            try
            {
                for (int i = 0; i < count; i++)
                {
                    string id = Id(info.Name + ":" + i + ":" + physical[i].Description);
                    visit(id, physical[i]);
                }
            }
            finally { DestroyPhysicalMonitors(count, physical); }
            return true;
        }, IntPtr.Zero);
    }

    static bool SupportsBrightness(IntPtr handle)
    {
        uint flags, temperatures;
        return GetMonitorCapabilities(handle, out flags, out temperatures) && (flags & 2) != 0;
    }

    static readonly Dictionary<string, bool> Capabilities = new Dictionary<string, bool>();
    static DateTime expiry;
    const string Scope = @"root\wmi";

    public static object Read()
    {
        var result = new List<object>();
        Host.Try(() => {
            var methods = new HashSet<string>();
            Metrics.Query(Scope, "SELECT * FROM WmiMonitorBrightnessMethods WHERE Active = TRUE",
                row => methods.Add((string)row["InstanceName"]));
            Metrics.Query(Scope, "SELECT * FROM WmiMonitorBrightness WHERE Active = TRUE", row => {
                var instance = (string)row["InstanceName"];
                if (methods.Contains(instance) && row["CurrentBrightness"] != null)
                    result.Add(new { id = Id(instance), name = "Internal display", method = "WMI",
                        brightness = Convert.ToInt32(row["CurrentBrightness"]) });
            });
            return true;
        });
        if (DateTime.UtcNow >= expiry)
        {
            Capabilities.Clear();
            expiry = DateTime.UtcNow.AddMinutes(1);
        }
        Host.Try(() => {
            External((id, physical) => {
                if (!Capabilities.ContainsKey(id)) Capabilities[id] = SupportsBrightness(physical.Handle);
                uint min, current, max;
                if (Capabilities[id] && GetMonitorBrightness(physical.Handle, out min, out current, out max)
                    && max > min && current >= min && current <= max)
                    result.Add(new { id, name = physical.Description, method = "DDC/CI",
                        brightness = (int)Math.Round((current - min) * 100.0 / (max - min)) });
            });
            return true;
        });
        return result;
    }

    public static bool Set(string target, int percent)
    {
        bool applied = false;
        Host.Try(() => {
            Metrics.Query(Scope, "SELECT * FROM WmiMonitorBrightnessMethods WHERE Active = TRUE", row => {
                if (Id((string)row["InstanceName"]) != target) return;
                using (var input = row.GetMethodParameters("WmiSetBrightness"))
                {
                    input["Timeout"] = (uint)0;
                    input["Brightness"] = (byte)percent;
                    using (var output = row.InvokeMethod("WmiSetBrightness", input, null))
                        applied = output != null && Convert.ToUInt32(output["ReturnValue"]) == 0;
                }
            });
            return applied;
        });
        if (applied) return true;
        External((id, physical) => {
            uint min, current, max;
            if (id != target || !SupportsBrightness(physical.Handle) ||
                !GetMonitorBrightness(physical.Handle, out min, out current, out max) || max <= min) return;
            uint value = min + (uint)Math.Round((max - min) * percent / 100.0);
            applied = SetMonitorBrightness(physical.Handle, value);
        });
        return applied;
    }
}
