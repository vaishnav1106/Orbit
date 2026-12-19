#if SPEECH
using System;
using System.Linq;
using System.Speech.Recognition;
using System.Speech.Synthesis;
using System.Text;
using System.Threading;

internal static class Speech
{
    static SpeechRecognitionEngine input;
    static SpeechSynthesizer output;
    static readonly object gate = new object();
    static string transcript = "", error = "";
    static double confidence;
    static Timer limit;

    static string Decode(string text) { return Encoding.UTF8.GetString(Convert.FromBase64String(text)); }

    static void StopListening(bool cancel)
    {
        var engine = input;
        if (engine == null) return;
        if (!cancel) { engine.RecognizeAsyncStop(); return; }
        lock (gate) { input = null; transcript = ""; confidence = 0; }
        if (limit != null) limit.Dispose();
        Host.Try(() => { engine.RecognizeAsyncCancel(); return true; });
        engine.Dispose();
    }

    static void Quiet()
    {
        if (output == null) return;
        if (output.State == SynthesizerState.Paused) output.Resume();
        output.SpeakAsyncCancelAll();
        output.Dispose();
        output = null;
    }

    static void Listen(string language)
    {
        Quiet();
        StopListening(true);
        var info = SpeechRecognitionEngine.InstalledRecognizers().First(r => r.Culture.Name == language && r.Culture.TwoLetterISOLanguageName == "en");
        var engine = new SpeechRecognitionEngine(info);
        try
        {
            engine.LoadGrammar(new DictationGrammar());
            engine.InitialSilenceTimeout = TimeSpan.FromSeconds(7);
            engine.BabbleTimeout = TimeSpan.FromSeconds(8);
            engine.SpeechHypothesized += (s,e) => {
                lock (gate) { if (input == engine && e.Result != null) transcript = e.Result.Text; }
            };
            engine.RecognizeCompleted += (s,e) => {
                lock (gate)
                {
                    if (input != engine) return;
                    input = null;
                    if (limit != null) limit.Dispose();
                    if (e.Error != null || e.Cancelled || e.Result == null) { error = "Speech was not recognized."; transcript = ""; }
                    else { transcript = e.Result.Text; confidence = e.Result.Confidence; }
                }
                ThreadPool.QueueUserWorkItem(state => Host.Try(() => { engine.Dispose(); return true; }));
            };
            engine.SetInputToDefaultAudioDevice();
            lock (gate) {
                transcript = ""; error = ""; confidence = 0; input = engine;
                limit = new Timer(state => Host.Try(() => {
                    if (input == engine) engine.RecognizeAsyncStop();
                    return true;
                }), null, 15000, Timeout.Infinite);
            }
            engine.RecognizeAsync(RecognizeMode.Single);
        }
        catch
        {
            lock (gate) { input = null; if (limit != null) limit.Dispose(); }
            engine.Dispose();
            throw;
        }
    }

    public static object Dispatch(string[] parts)
    {
        if (parts.Length < 2) return null;
        switch (parts[1])
        {
            case "info":
                using (var speaker = new SpeechSynthesizer()) {
                    return new {
                        languages = SpeechRecognitionEngine.InstalledRecognizers().Where(r => r.Culture.TwoLetterISOLanguageName == "en")
                            .Select(r => r.Culture.Name).Distinct().ToArray(),
                        voices = speaker.GetInstalledVoices().Where(v => v.Enabled)
                            .Select(v => new { name = v.VoiceInfo.Name, language = v.VoiceInfo.Culture.Name }).ToArray()
                    };
                }
            case "listen": Listen(parts[2]); break;
            case "finish": StopListening(false); break;
            case "cancel": StopListening(true); lock (gate) { error = ""; transcript = ""; } break;
            case "say":
                if (input != null) return null;
                Quiet();
                output = new SpeechSynthesizer();
                if (parts[2].Length > 0) output.SelectVoice(Decode(parts[2]));
                output.Rate = Int32.Parse(parts[3]);
                output.Volume = Int32.Parse(parts[4]);
                output.SpeakAsync(Decode(parts[5]));
                break;
            case "pause": if (output != null && output.State == SynthesizerState.Speaking) output.Pause(); break;
            case "resume": if (output != null && output.State == SynthesizerState.Paused) output.Resume(); break;
            case "quiet": Quiet(); break;
            case "status": break;
            default: return null;
        }
        lock (gate)
        {
            var result = new { listening = input != null, text = transcript, confidence, error,
                speaking = output == null ? "Ready" : output.State.ToString() };
            if (input == null) { transcript = ""; confidence = 0; error = ""; }
            return result;
        }
    }
}
#endif
