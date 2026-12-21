using System;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

// Private pipe protocol. One fixed operation and one JSON response per line.
internal static class Host
{
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    public static T Try<T>(Func<T> read)
    {
        try { return read(); }
        catch (Exception) { return default(T); }
    }

    static object Dispatch(string[] parts)
    {
#if SPEECH
        if (parts[0] == "speech") return Speech.Dispatch(parts);
#endif
        if (parts.Length == 2 && parts[0] == "publisher") return Trust.Publisher(parts[1]);
        if (parts[0] == "mixer") return Audio.Mixer(parts);
#if WINRT
        if (parts[0] == "media") return Media.Dispatch(parts);
#endif
        if (parts.Length == 1)
        {
            switch (parts[0])
            {
                case "standardUser": return Trust.StandardUser();
                case "processes": return Monitoring.Processes();
                case "inventory": return Monitoring.Inventory();
                case "activity": return Monitoring.Activity();
                case "sensors": return Monitoring.Sensors();
                case "power": return Monitoring.PowerDetails();
                case "hardware": return Metrics.Hardware();
                case "drives": return Metrics.Drives();
                case "displays": return Displays.Read();
                case "sample":
                    return new {
                        battery = Try(Metrics.Battery), network = Try(Metrics.Network), interfaces = Try(Monitoring.Interfaces),
                        audio = Try(() => Audio.Access()), frequency = Try(Metrics.Frequency),
                        commit = Try(Metrics.Commit)
                    };
                case "lock": return Power.LockWorkStation();
                case "sleep": return Power.Sleep();
            }
        }
        int level;
        if (parts.Length < 2 || !Int32.TryParse(parts[1], out level) || level < 0 || level > 100)
            return null;
        if (parts.Length == 2 && parts[0] == "volume") return Audio.Access(level, null);
        if (parts.Length == 2 && parts[0] == "mute" && level <= 1)
            return Audio.Access(null, level == 1);
        if (parts.Length == 3 && parts[0] == "brightness") return Displays.Set(parts[2], level);
        return null;
    }

    static void Main(string[] args)
    {
        if (args.Length == 1 && args[0] == "credential") {
            var dialog = new System.Threading.Thread(Secret.Prompt);
            dialog.SetApartmentState(System.Threading.ApartmentState.STA);
            dialog.Start();
            dialog.Join();
            return;
        }
        Console.OutputEncoding = new UTF8Encoding(false);
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            string result = Try(() => Json.Serialize(Dispatch(line.Split('|'))));
            try { Console.WriteLine(result ?? "null"); }
            catch (IOException) { return; }
        }
    }
}
