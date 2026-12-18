using System;
using System.Runtime.InteropServices;

internal static partial class Audio
{
    // Preserve the Core Audio interface method order, including unused slots.
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class Enumerator {}

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        void EnumAudioEndpoints(int flow, uint state, out Devices devices);
        void GetDefaultAudioEndpoint(int flow, int role, out IMMDevice endpoint);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        void Activate(ref Guid iid, uint context, IntPtr activation, [MarshalAs(UnmanagedType.IUnknown)] out object endpoint);
        void OpenPropertyStore(int mode, out Properties properties);
        void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        void RegisterControlChangeNotify();
        void UnregisterControlChangeNotify();
        void GetChannelCount();
        void SetMasterVolumeLevel();
        void SetMasterVolumeLevelScalar(float scalar, ref Guid context);
        void GetMasterVolumeLevel();
        void GetMasterVolumeLevelScalar(out float scalar);
        void SetChannelVolumeLevel();
        void SetChannelVolumeLevelScalar();
        void GetChannelVolumeLevel();
        void GetChannelVolumeLevelScalar();
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    public static object Access(int? volume = null, bool? muted = null)
    {
        var enumerator = (IMMDeviceEnumerator)new Enumerator();
        IMMDevice device = null;
        object raw = null;
        try
        {
            // Resolve the current default playback device on every access.
            enumerator.GetDefaultAudioEndpoint(0, 1, out device);
            Guid iid = typeof(IAudioEndpointVolume).GUID, context = Guid.Empty;
            device.Activate(ref iid, 23, IntPtr.Zero, out raw);
            var endpoint = (IAudioEndpointVolume)raw;
            if (volume.HasValue) endpoint.SetMasterVolumeLevelScalar(volume.Value / 100f, ref context);
            if (muted.HasValue) endpoint.SetMute(muted.Value, ref context);
            float level;
            bool mute;
            endpoint.GetMasterVolumeLevelScalar(out level);
            endpoint.GetMute(out mute);
            return new { volume = (int)Math.Round(level * 100), muted = mute };
        }
        finally
        {
            Release(raw);
            if (device != null) Marshal.ReleaseComObject(device);
            Marshal.ReleaseComObject(enumerator);
        }
    }
}
