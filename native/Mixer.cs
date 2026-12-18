using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal static partial class Audio
{
    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Devices
    {
        void GetCount(out int count);
        void Item(int index, out IMMDevice device);
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Key { public Guid fmt; public int pid; }
    [StructLayout(LayoutKind.Explicit, Size=24)]
    struct Variant
    {
        [FieldOffset(0)] public short type;
        [FieldOffset(8)] public IntPtr data;
        [FieldOffset(8)] public int number;
    }
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref Variant value);
    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Properties
    {
        void GetCount();
        void GetAt();
        void GetValue(ref Key key, out Variant value);
    }
    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Manager
    {
        void GetAudioSessionControl();
        void GetSimpleAudioVolume();
        void GetSessionEnumerator(out Sessions sessions);
    }
    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Sessions
    {
        void GetCount(out int count);
        void GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object control);
    }
    [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Control
    {
        void GetState(out int state);
        void GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        void SetDisplayName();
        void GetIconPath();
        void SetIconPath();
        void GetGroupingParam();
        void SetGroupingParam();
        void RegisterAudioSessionNotification();
        void UnregisterAudioSessionNotification();
        void GetSessionIdentifier();
        void GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
        void GetProcessId(out int pid);
        [PreserveSig] int IsSystemSoundsSession();
    }
    [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface SimpleVolume
    {
        void SetMasterVolume(float volume, ref Guid context);
        void GetMasterVolume(out float volume);
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    static string Token(string data)
    {
        using (var hash = SHA256.Create())
            return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(data))).Replace("-", "");
    }
    static void Release(object o) { if (o != null) Marshal.ReleaseComObject(o); }

    static object ReadSession(Sessions list, int index, string endpoint, string[] parts)
    {
        object raw = null;
        try
        {
            list.GetSession(index, out raw);
            var control = (Control)raw;
            var volume = (SimpleVolume)raw;
            int state, pid;
            string instance;
            control.GetState(out state);
            if (state == 2) return null;
            control.GetSessionInstanceIdentifier(out instance);
            control.GetProcessId(out pid);
            var id = Token(endpoint + "|" + instance);
            if (parts.Length == 4 && id == parts[3])
            {
                int level;
                if (!Int32.TryParse(parts[2], out level) || level < 0 || level > 100) return null;
                Guid context = Guid.Empty;
                if (parts[1] == "volume") volume.SetMasterVolume(level / 100f, ref context);
                if (parts[1] == "mute" && level <= 1) volume.SetMute(level == 1, ref context);
            }
            float scalar;
            bool muted;
            volume.GetMasterVolume(out scalar);
            volume.GetMute(out muted);
            string name = control.IsSystemSoundsSession() == 0 ? "System sounds" :
                Host.Try(() => { using (var process = Process.GetProcessById(pid)) return process.ProcessName; });
            if (String.IsNullOrEmpty(name)) name = "Audio session " + (index + 1);
            return new { id, name, endpoint, volume = (int)Math.Round(100 * scalar), muted, active = state == 1 };
        }
        finally { Release(raw); }
    }

    static void ReadSessions(IMMDevice device, string endpoint, string[] parts, List<object> result)
    {
        object manager = null;
        Sessions sessions = null;
        try
        {
            Guid iid = typeof(Manager).GUID;
            device.Activate(ref iid, 23, IntPtr.Zero, out manager);
            ((Manager)manager).GetSessionEnumerator(out sessions);
            int count;
            sessions.GetCount(out count);
            for (int j = 0; j < count; j++)
            {
                var item = Host.Try(() => ReadSession(sessions, j, endpoint, parts));
                if (item != null) result.Add(item);
            }
        }
        finally { Release(sessions); Release(manager); }
    }

    static string Property(Properties store, string format, int pid)
    {
        var key = new Key { fmt = new Guid(format), pid = pid };
        Variant value;
        store.GetValue(ref key, out value);
        try
        {
            if (value.type == 31) return Marshal.PtrToStringUni(value.data);
            if (value.type == 19)
            {
                var forms = new [] { "Remote", "Speakers", "Line out", "Headphones", "Microphone",
                    "Headset", "Handset", "Digital", "S/PDIF", "HDMI", "Other" };
                if (value.number >= 0 && value.number < forms.Length) return forms[value.number];
            }
            return "";
        }
        finally { PropVariantClear(ref value); }
    }

    static string Default(IMMDeviceEnumerator enumerator)
    {
        IMMDevice device = null;
        try
        {
            enumerator.GetDefaultAudioEndpoint(0, 1, out device);
            string id;
            device.GetId(out id);
            return id;
        }
        finally { Release(device); }
    }

    public static object Mixer(string[] parts)
    {
        var enumerator = (IMMDeviceEnumerator)new Enumerator();
        Devices devices = null;
        var endpoints = new List<object>();
        var sessions = new List<object>();
        try
        {
            var current = Host.Try(() => Default(enumerator));
            enumerator.EnumAudioEndpoints(0, 1, out devices);
            int count;
            devices.GetCount(out count);
            for (int i = 0; i < count; i++)
            {
                IMMDevice device = null;
                Properties store = null;
                try
                {
                    devices.Item(i, out device);
                    string key;
                    device.GetId(out key);
                    var token = Token(key);
                    device.OpenPropertyStore(0, out store);
                    var name = Property(store, "A45C254E-DF1C-4EFD-8020-67D146A850E0", 14);
                    var kind = Host.Try(() => Property(store, "1DA5D803-D492-4EDD-8C23-E0C0FFEE7F0E", 0));
                    endpoints.Add(new { id = token, name, kind = kind ?? "", current = key == current });
                    ReadSessions(device, token, parts, sessions);
                }
                catch (COMException) { /* Hot unplug or inaccessible endpoint. */ }
                finally { Release(store); Release(device); }
            }
            return new { devices = endpoints, sessions };
        }
        finally { Release(devices); Release(enumerator); }
    }
}
