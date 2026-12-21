using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Management;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;

internal static class Metrics
{
    public static void Query(string scope, string query, Action<ManagementObject> visit)
    {
        using (var searcher = new ManagementObjectSearcher(scope, query))
        using (var rows = searcher.Get())
            foreach (ManagementObject row in rows)
                using (row) visit(row);
    }

    [DllImport("kernel32.dll")]
    static extern bool GetPhysicallyInstalledSystemMemory(out ulong kbytes);

    static double? Health()
    {
        // Only compare a single matching pair of capacities from the same battery.
        var design = new Dictionary<string, double>();
        var full = new Dictionary<string, double>();
        Query(@"root\wmi", "SELECT InstanceName, DesignedCapacity FROM BatteryStaticData",
            row => design[(string)row["InstanceName"]] = Convert.ToDouble(row["DesignedCapacity"]));
        Query(@"root\wmi", "SELECT InstanceName, FullChargedCapacity FROM BatteryFullChargedCapacity",
            row => full[(string)row["InstanceName"]] = Convert.ToDouble(row["FullChargedCapacity"]));
        if (design.Count != 1 || full.Count != 1) return null;
        var data = design.First();
        double current;
        if (!full.TryGetValue(data.Key, out current) || current <= 0 || data.Value <= 0 ||
            data.Value >= UInt32.MaxValue || current > data.Value) return null;
        return Math.Round(current / data.Value * 100, 1);
    }

    public static object Hardware()
    {
        string manufacturer = null, model = null, processor = null, vendor = null, windows = null;
        var gpu = new List<string>();
        int cores = 0;
        ulong installed;
        bool hasMemory = GetPhysicallyInstalledSystemMemory(out installed);
        const string cim = @"root\cimv2";
        Host.Try(() => {
            Query(cim, "SELECT Manufacturer, Model FROM Win32_ComputerSystem", row => {
                manufacturer = row["Manufacturer"] as string;
                model = row["Model"] as string;
            });
            return true;
        });
        Host.Try(() => {
            Query(cim, "SELECT Manufacturer, Name, NumberOfCores FROM Win32_Processor", row => {
                processor = row["Name"] as string;
                vendor = row["Manufacturer"] as string;
                cores += Convert.ToInt32(row["NumberOfCores"]);
            });
            return true;
        });
        Host.Try(() => {
            Query(cim, "SELECT Caption FROM Win32_OperatingSystem", row => windows = row["Caption"] as string);
            return true;
        });
        Host.Try(() => {
            Query(cim, "SELECT Name FROM Win32_VideoController", row => gpu.Add(row["Name"] as string));
            return true;
        });
        return new { manufacturer, model, processor, vendor, cores, windows, gpu,
            installed = hasMemory ? installed * 1024 : (ulong?)null, health = Host.Try(Health) };
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PowerStatus
    {
        public byte AC, Flag, Percent, Saver;
        public uint Remaining, Full;
    }
    [DllImport("kernel32.dll")]
    static extern bool GetSystemPowerStatus(out PowerStatus status);

    public static object Battery()
    {
        PowerStatus status;
        if (!GetSystemPowerStatus(out status)) return null;
        return new { ac = status.AC, flags = status.Flag, percent = status.Percent, seconds = status.Remaining };
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Performance
    {
        public uint Size;
        public UIntPtr Total, Limit, Peak, Physical, Available, Cache, Kernel, Paged, NonPaged, PageSize;
        public uint Handles, Processes, Threads;
    }
    [DllImport("psapi.dll")]
    static extern bool GetPerformanceInfo(out Performance info, int size);

    public static object Commit()
    {
        Performance info;
        if (!GetPerformanceInfo(out info, Marshal.SizeOf(typeof(Performance)))) return null;
        ulong page = info.PageSize.ToUInt64();
        return new { used = page * info.Total.ToUInt64(), limit = page * info.Limit.ToUInt64(), cache = page * info.Cache.ToUInt64() };
    }

    [DllImport("powrprof.dll")]
    static extern uint CallNtPowerInformation(int level, IntPtr input, int length, [Out] uint[] output, int bytes);

    public static int? Frequency()
    {
        // PROCESSOR_POWER_INFORMATION has six ULONG fields per logical processor.
        var data = new uint[Environment.ProcessorCount * 6];
        if (CallNtPowerInformation(11, IntPtr.Zero, 0, data, data.Length * 4) != 0) return null;
        var mhz = data.Where((value, index) => index % 6 == 2 && value > 0).ToArray();
        return mhz.Length == 0 ? (int?)null : (int)Math.Round(mhz.Average(value => (double)value));
    }

    [DllImport("iphlpapi.dll")]
    static extern uint GetBestInterface(uint address, out uint index);

    public static object Network()
    {
        uint route;
        // Local route table lookup only. No packets are sent to this address.
        bool routed = GetBestInterface(0x01010101, out route) == 0;
        var interfaces = NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.OperationalStatus == OperationalStatus.Up &&
                n.NetworkInterfaceType != NetworkInterfaceType.Loopback);
        NetworkInterface selected = null;
        int rank = -1;
        foreach (var adapter in interfaces)
        {
            try
            {
                var properties = adapter.GetIPProperties();
                if (!properties.UnicastAddresses.Any(a => !a.Address.IsIPv6LinkLocal)) continue;
                int priority = properties.GatewayAddresses.Count > 0 ? 1 : 0;
                if (routed && adapter.Supports(NetworkInterfaceComponent.IPv4) &&
                    properties.GetIPv4Properties().Index == route) priority = 2;
                if (priority > rank) { selected = adapter; rank = priority; }
            }
            catch (NetworkInformationException) { continue; }
        }
        if (selected == null) return new { connected = false };
        var addresses = selected.GetIPProperties().UnicastAddresses.Select(a => a.Address);
        var address = addresses.FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork)
            ?? addresses.First(a => !a.IsIPv6LinkLocal);
        var type = selected.NetworkInterfaceType;
        var stats = selected.GetIPStatistics();
        return new {
            connected = true, id = selected.Id, name = selected.Name, ip = address.ToString(),
            kind = type == NetworkInterfaceType.Wireless80211 ? "Wi-Fi" :
                type.ToString().Contains("Ethernet") ? "Ethernet" : type.ToString(),
            received = stats.BytesReceived, sent = stats.BytesSent,
            ticks = Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency
        };
    }

    public static object Drives()
    {
        var drives = new List<object>();
        foreach (var drive in DriveInfo.GetDrives())
        {
            try
            {
                if (drive.DriveType != DriveType.Fixed && drive.DriveType != DriveType.Removable) continue;
                if (!drive.IsReady) throw new IOException();
                drives.Add(new { id = drive.Name, label = Host.Try(() => drive.VolumeLabel),
                    total = drive.TotalSize, available = drive.TotalFreeSpace });
            }
            catch (IOException) { drives.Add(new { id = drive.Name }); }
            catch (UnauthorizedAccessException) { drives.Add(new { id = drive.Name }); }
        }
        return drives;
    }
}
