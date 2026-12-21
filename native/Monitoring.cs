using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Management;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Fixed read-only probes. WMI instance keys and adapter IDs are used only for local joins.
internal static class Monitoring
{
    const string Cim = @"root\cimv2", Storage = @"root\Microsoft\Windows\Storage", Power = @"root\wmi";
    static object Read(string scope, string table, string columns)
    {
        var list = new List<Dictionary<string,object>>();
        string status = "available";
        try {
            using (var search = new ManagementObjectSearcher(scope, "SELECT "+(table.StartsWith("Win32_Perf")?"*":columns)+" FROM "+table)) {
                search.Options.Timeout = TimeSpan.FromSeconds(2);
                search.Options.Rewindable = false;
                using(var items = search.Get()) foreach (ManagementObject row in items) using(row) {
                    var item = new Dictionary<string,object>();
                    foreach(string column in columns.Split(',')) {
                        try { item[column] = row[column]; } catch (ManagementException) {}
                    }
                    list.Add(item);
                    if(list.Count >= 1024) break;
                }
            }
        } catch(UnauthorizedAccessException) {status="denied";}
        catch(ManagementException e) {status=e.ErrorCode==ManagementStatus.AccessDenied?"denied":
            e.ErrorCode==ManagementStatus.InvalidClass||e.ErrorCode==ManagementStatus.InvalidNamespace?"unsupported":"error";}
        catch(Exception) {status="error";}
        return new {status,rows=list};
    }

    public static object Inventory()
    {
        return new {
            adapters=Host.Try(Graphics.Adapters),
            processors=Read(Cim,"Win32_Processor","Name,Manufacturer,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed,L2CacheSize,L3CacheSize"),
            modules=Read(Cim,"Win32_PhysicalMemory","Manufacturer,Capacity,ConfiguredClockSpeed,SMBIOSMemoryType"),
            board=Read(Cim,"Win32_BaseBoard","Manufacturer,Product"),
            bios=Read(Cim,"Win32_BIOS","Manufacturer,SMBIOSBIOSVersion"),
            graphics=Read(Cim,"Win32_VideoController","Name,AdapterCompatibility,DriverVersion"),
            disks=Read(Storage,"MSFT_PhysicalDisk","DeviceId,FriendlyName,BusType,MediaType,Size,HealthStatus"),
            screens=Host.Try(()=>Screen.AllScreens.Select(s=>new {width=s.Bounds.Width,height=s.Bounds.Height,primary=s.Primary}).ToArray()),
            design=Read(Power,"BatteryStaticData","InstanceName,DesignedCapacity"),
            cycles=Read(Power,"BatteryCycleCount","InstanceName,CycleCount"),
            full=Read(Power,"BatteryFullChargedCapacity","InstanceName,FullChargedCapacity")
        };
    }
    public static object Activity()
    {
        return new {
            ticks=Stopwatch.GetTimestamp()*1000.0/Stopwatch.Frequency,
            disks=Read(Cim,"Win32_PerfRawData_PerfDisk_PhysicalDisk","Name,DiskReadBytesPersec,DiskWriteBytesPersec,DiskReadsPersec,DiskWritesPersec,PercentIdleTime,Timestamp_Sys100NS,AvgDisksecPerTransfer,AvgDisksecPerTransfer_Base,Frequency_PerfTime"),
            engines=Read(Cim,"Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine","Name,UtilizationPercentage"),
            graphics=Read(Cim,"Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory","Name,DedicatedUsage,SharedUsage")
        };
    }
    public static object Sensors()
    {
        return new {
            drives=Read(Storage,"MSFT_StorageReliabilityCounter","DeviceId,Temperature,Wear,ReadErrorsUncorrected,WriteErrorsUncorrected"),
            fans=Read(Cim,"Win32_Fan","Name,Status"),
            sensors=Read(@"root\LibreHardwareMonitor","Sensor","Name,Identifier,SensorType,Value")
        };
    }
    public static object PowerDetails()
    {
        return new {
            packs=Read(Power,"BatteryStatus","InstanceName,RemainingCapacity,Voltage,ChargeRate,DischargeRate,Charging,Discharging"),
            temperatures=Read(Power,"BatteryTemperature","InstanceName,Temperature"),
            pages=Read(Cim,"Win32_PageFileUsage","AllocatedBaseSize,CurrentUsage,PeakUsage")
        };
    }
    public static object Processes()
    {
        var data = new List<object>();
        foreach(var p in Process.GetProcesses()) using(p) {
            if(data.Count>=1024)continue;
            try {
                var pid=p.Id;
                if(pid==0)continue;
                var name=p.ProcessName;
                var cpu=Host.Try(()=>(double?)p.TotalProcessorTime.TotalMilliseconds);
                var started=Host.Try(()=>(long?)new DateTimeOffset(p.StartTime).ToUnixTimeMilliseconds());
                var bytes=Host.Try(()=>(long?)p.WorkingSet64);
                var threads=Host.Try(()=>(int?)p.Threads.Count);
                data.Add(new {pid,name,cpu,started,bytes,threads});
            }catch(InvalidOperationException){}
             catch(System.ComponentModel.Win32Exception){}
        }
        return new {ticks=Stopwatch.GetTimestamp()*1000.0/Stopwatch.Frequency,rows=data};
    }
    public static object Interfaces()
    {
        var data=new List<object>();
        foreach(var nic in NetworkInterface.GetAllNetworkInterfaces()) {
            if(nic.NetworkInterfaceType==NetworkInterfaceType.Loopback) continue;
            try {
                bool up=nic.OperationalStatus==OperationalStatus.Up;
                var stats=Host.Try(()=>nic.GetIPStatistics());
                data.Add(new {
                    id=nic.Id,name=nic.Name,type=nic.NetworkInterfaceType.ToString(),up,
                    speed=Host.Try(()=>(long?)nic.Speed),
                    received=stats==null?null:(long?)stats.BytesReceived,sent=stats==null?null:(long?)stats.BytesSent,
                    incoming=stats==null?null:(long?)stats.UnicastPacketsReceived,outgoing=stats==null?null:(long?)stats.UnicastPacketsSent,
                    errors=stats==null?null:(long?)(stats.IncomingPacketsWithErrors+stats.OutgoingPacketsWithErrors)
                });
            } catch(NetworkInformationException) {}
            if(data.Count>=48)break;
        }
        return data;
    }
}

// Read the DXGI adapter description without opening a device or reading a serial number.
internal static class Graphics
{
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Description {
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)] public string Name;
        public uint Vendor, Device, Subsystem, Revision;
        public UIntPtr DedicatedVideo, DedicatedSystem, Shared;
        public uint Low,High,Flags;
    }
    [DllImport("dxgi.dll")] static extern int CreateDXGIFactory1(ref Guid iid,out IntPtr factory);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int EnumAdapter(IntPtr self,uint index,out IntPtr adapter);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetDesc(IntPtr self,out Description desc);
    static Delegate Method(IntPtr ptr,int slot,Type type) {
        return Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(Marshal.ReadIntPtr(ptr),IntPtr.Size*slot),type);
    }
    public static object Adapters(){
        var iid=new Guid("770aae78-f26f-4dba-a829-253c83d1b387");
        IntPtr factory;
        if(CreateDXGIFactory1(ref iid,out factory)!=0)return null;
        var list=new List<object>();
        try {
            // IDXGIFactory1.EnumAdapters1 and IDXGIAdapter1.GetDesc1, after inherited methods.
            var next=(EnumAdapter)Method(factory,12,typeof(EnumAdapter));
            for(uint i=0;i<16;i++){
                IntPtr adapter;
                if(next(factory,i,out adapter)!=0)break;
                try{
                    Description d;
                    if(((GetDesc)Method(adapter,10,typeof(GetDesc)))(adapter,out d)!=0||(d.Flags&2)!=0)continue;
                    list.Add(new {name=d.Name, dedicated=d.DedicatedVideo.ToUInt64(),shared=d.Shared.ToUInt64(),
                        token="luid_0x"+d.High.ToString("x8")+"_0x"+d.Low.ToString("x8")});
                }finally{Marshal.Release(adapter);}
            }
        }finally{Marshal.Release(factory);}
        return list;
    }
}
