// Blood IDM desktop shell: WinForms host + evergreen WebView2.
// ADR 0001 note: this is a .NET host; it needs an owner-approved exception OR a future Blood FFI port.
using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace BloodIdmShell;

internal static class DataPaths
{
    public static string Root
    {
        get
        {
            var local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (string.IsNullOrEmpty(local)) local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(local, "BloodIDM");
        }
    }
    public static string Descriptor => Path.Combine(Root, "api.json");
    public static string Prefs => Path.Combine(Root, "ui-prefs.json");
}

internal static class Log
{
    private static readonly object Gate = new();
    private static string PathOf()
    {
        var env = Environment.GetEnvironmentVariable("BLOODIDM_SHELL_LOG");
        if (!string.IsNullOrWhiteSpace(env)) return env;
        return Path.Combine(DataPaths.Root, "shell.log");
    }
    public static void Write(string message)
    {
        try
        {
            var path = PathOf();
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            lock (Gate) File.AppendAllText(path, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss.fff} {message}{Environment.NewLine}");
        }
        catch { /* logging must never crash the shell */ }
    }
}

internal sealed record Descriptor(int Version, int Port, string Token, int Pid);

internal sealed class EngineSession
{
    public Process? Process;
    public bool Owned;
    public int Port;
    public string Token = "";
    public string Url = "";

    public static string AppDir => AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);

    public static string FindEngineExe()
    {
        var p = Path.Combine(AppDir, "BloodIDM.exe");
        if (File.Exists(p)) return p;
        throw new InvalidOperationException("BloodIDM.exe was not found next to the shell: " + p);
    }

    private static string FindUiDir()
    {
        var local = Path.Combine(AppDir, "ui");
        if (Directory.Exists(local)) return local;
        var parent = Path.GetFullPath(Path.Combine(AppDir, "..", "ui"));
        if (Directory.Exists(parent)) return parent;
        return local;
    }

    public static Descriptor? ReadDescriptor()
    {
        try
        {
            if (!File.Exists(DataPaths.Descriptor)) return null;
            using var doc = JsonDocument.Parse(File.ReadAllText(DataPaths.Descriptor));
            var r = doc.RootElement;
            if (!r.TryGetProperty("version", out var v) || v.GetInt32() != 1) return null;
            if (!r.TryGetProperty("port", out var p)) return null;
            int port = p.GetInt32();
            if (port < 1 || port > 65535) return null;
            if (!r.TryGetProperty("token", out var t)) return null;
            string token = t.GetString() ?? "";
            if (token.Length != 64) return null;
            if (!r.TryGetProperty("pid", out var pidEl)) return null;
            int pid = pidEl.GetInt32();
            if (pid <= 0) return null;
            return new Descriptor(1, port, token, pid);
        }
        catch { return null; }
    }

    public static bool IsPidAlive(int pid)
    {
        try { using var p = Process.GetProcessById(pid); return !p.HasExited; }
        catch { return false; }
    }

    public static bool Ping(int port, string token)
    {
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
            using var req = new HttpRequestMessage(HttpMethod.Post, $"http://127.0.0.1:{port}/rpc");
            req.Headers.TryAddWithoutValidation("Authorization", "Bearer " + token);
            req.Headers.TryAddWithoutValidation("Origin", $"http://127.0.0.1:{port}");
            req.Content = new StringContent("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\",\"params\":{}}", Encoding.UTF8, "application/json");
            using var resp = http.Send(req);
            if (!resp.IsSuccessStatusCode) return false;
            var body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
            return body.Contains("\"ok\":true", StringComparison.Ordinal);
        }
        catch { return false; }
    }

    public static bool VerifyDescriptor(Descriptor d) => IsPidAlive(d.Pid) && Ping(d.Port, d.Token);

    public static EngineSession Start()
    {
        var engineExe = FindEngineExe();
        var psi = new ProcessStartInfo(engineExe)
        {
            WorkingDirectory = AppDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        var uiDir = FindUiDir();
        if (Directory.Exists(uiDir)) { psi.ArgumentList.Add("--ui"); psi.ArgumentList.Add(uiDir); }
        var proc = Process.Start(psi) ?? throw new InvalidOperationException("Could not start the Blood IDM engine.");
        string? readyUrl = null;
        var ready = new ManualResetEventSlim(false);
        var stderr = new StringBuilder();
        var outThread = new Thread(() =>
        {
            try
            {
                string? line;
                while ((line = proc.StandardOutput.ReadLine()) != null)
                {
                    const string prefix = "Blood IDM ready at ";
                    if (line.StartsWith(prefix, StringComparison.Ordinal))
                    {
                        readyUrl = line.Substring(prefix.Length).Trim();
                        ready.Set();
                    }
                    Log.Write("engine-stdout " + line);
                }
            }
            catch { }
        }) { IsBackground = true };
        outThread.Start();
        var errThread = new Thread(() =>
        {
            try
            {
                string? line;
                while ((line = proc.StandardError.ReadLine()) != null)
                {
                    lock (stderr) { if (stderr.Length < 4000) stderr.AppendLine(line); }
                    Log.Write("engine-stderr " + line);
                }
            }
            catch { }
        }) { IsBackground = true };
        errThread.Start();

        var sw = Stopwatch.StartNew();
        while (sw.ElapsedMilliseconds < 20000)
        {
            if (ready.Wait(100)) break;
            if (proc.HasExited) break;
        }
        if (proc.HasExited || readyUrl == null)
        {
            if (proc.HasExited)
            {
                proc.WaitForExit();
                if (proc.ExitCode == 3)
                {
                    // Engine single-instance gate: reuse the already-running engine and its verified descriptor.
                    var d = ReadDescriptor();
                    if (d == null || !VerifyDescriptor(d))
                        throw new InvalidOperationException("Blood IDM engine is already running, but its api.json descriptor could not be verified (ping failed).");
                    Log.Write($"engine-already-running pid={d.Pid} port={d.Port}");
                    return new EngineSession { Process = null, Owned = false, Port = d.Port, Token = d.Token, Url = $"http://127.0.0.1:{d.Port}/ui/" };
                }
                string err;
                lock (stderr) err = stderr.ToString().Trim();
                throw new InvalidOperationException($"The Blood IDM engine exited with code {proc.ExitCode}. {err}");
            }
            try { proc.Kill(entireProcessTree: true); } catch { }
            throw new InvalidOperationException("Timed out waiting for the Blood IDM engine ready line (20 s).");
        }

        var m = System.Text.RegularExpressions.Regex.Match(readyUrl, @"^http://127\.0\.0\.1:(\d+)/ui/$");
        if (!m.Success) throw new InvalidOperationException("Unexpected engine ready line: " + readyUrl);
        int port = int.Parse(m.Groups[1].Value);
        var desc = ReadDescriptor();
        if (desc == null || desc.Pid != proc.Id || desc.Port != port || !VerifyDescriptor(desc))
        {
            try { proc.Kill(entireProcessTree: true); } catch { }
            throw new InvalidOperationException("Engine api.json descriptor did not match the spawned engine (pid/port/token ping).");
        }
        Log.Write($"engine-ready pid={proc.Id} port={port}");
        return new EngineSession { Process = proc, Owned = true, Port = port, Token = desc.Token, Url = readyUrl };
    }

    public void Stop()
    {
        if (!Owned || Process == null)
        {
            Log.Write("engine-not-owned-kept-running");
            return;
        }
        int pid = Process.Id;
        try
        {
            if (!Process.HasExited)
            {
                // The engine exposes no shutdown RPC/signal handler (verified 2026-12-28); terminate the child and clean its descriptor.
                Log.Write($"engine-stopping pid={pid}");
                Process.Kill(entireProcessTree: true);
                if (Process.WaitForExit(5000)) Log.Write($"engine-exited code={Process.ExitCode}");
                else Log.Write("engine-stop-timeout");
            }
            else Log.Write($"engine-already-exited code={Process.ExitCode}");
        }
        catch (Exception ex) { Log.Write("engine-stop-error " + ex.Message); }
        try
        {
            var d = ReadDescriptor();
            if (d != null && d.Pid == pid && !IsPidAlive(pid))
            {
                File.Delete(DataPaths.Descriptor);
                Log.Write("stale-descriptor-removed");
            }
        }
        catch (Exception ex) { Log.Write("descriptor-cleanup-error " + ex.Message); }
    }
}

internal sealed class ShellForm : Form
{
    private readonly EngineSession _engine;
    private readonly EventWaitHandle _activate;
    private readonly WebView2 _web;
    private readonly NotifyIcon _tray;
    private readonly ToolStripMenuItem _closeToTrayItem;
    private readonly JsonObject _prefs;
    private bool _closeToTray;
    private bool _exiting;
    private bool _acrylic;
    private readonly bool _startMinimized;

    private const string ActivateEventName = "Local\\BloodIDM.Shell.Activate";

    public ShellForm(EngineSession engine, EventWaitHandle activate, bool startMinimized = false)
    {
        _engine = engine;
        _activate = activate;
        _startMinimized = startMinimized;
        _prefs = LoadPrefs();
        _closeToTray = BoolPref("closeToTray", true);

        // T4 fallback: frameless window over real DWM acrylic (see EnableGlass).
        FormBorderStyle = FormBorderStyle.None;
        BackColor = Color.FromArgb(10, 8, 12);
        SetStyle(ControlStyles.OptimizedDoubleBuffer, true);
        HandleCreated += (_, _) => EnableGlass();

        Text = "Blood IDM";
        ClientSize = new Size(1280, 820);
        MinimumSize = new Size(900, 600);
        StartPosition = FormStartPosition.CenterScreen;
        Icon = LoadIcon();
        if (_startMinimized) { ShowInTaskbar = false; WindowState = FormWindowState.Minimized; }

        _web = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(_web);

        _closeToTrayItem = new ToolStripMenuItem("Close to tray") { CheckOnClick = true, Checked = _closeToTray };
        _closeToTrayItem.Click += (_, _) =>
        {
            _closeToTray = _closeToTrayItem.Checked;
            SetPrefValue("closeToTray", JsonValue.Create(_closeToTray));
            SyncWebPrefs();
            Log.Write($"close-to-tray={_closeToTray}");
        };
        var menu = new ContextMenuStrip();
        var openItem = new ToolStripMenuItem("Open Blood IDM");
        openItem.Click += (_, _) => ShowMain();
        var exitItem = new ToolStripMenuItem("Exit");
        exitItem.Click += (_, _) => ExitApplication();
        menu.Items.Add(openItem);
        menu.Items.Add(_closeToTrayItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(exitItem);
        _tray = new NotifyIcon { Icon = LoadIcon(), Text = "Blood IDM", Visible = true, ContextMenuStrip = menu };
        _tray.DoubleClick += (_, _) => ShowMain();
        Log.Write("tray-icon-created");

        Load += async (_, _) => await InitWebViewAsync();
        FormClosing += OnFormClosing;
        FormClosed += OnFormClosed;
        StartActivationListener();
    }

    private static Icon LoadIcon()
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("BloodIDM.icon.ico")
            ?? throw new InvalidOperationException("Embedded icon resource is missing.");
        return new Icon(s);
    }

    private JsonObject LoadPrefs()
    {
        try
        {
            if (File.Exists(DataPaths.Prefs))
            {
                var node = JsonNode.Parse(File.ReadAllText(DataPaths.Prefs));
                if (node is JsonObject obj) return obj;
            }
        }
        catch (Exception ex) { Log.Write("prefs-load-error " + ex.Message); }
        return new JsonObject();
    }

    private bool BoolPref(string key, bool fallback)
    {
        try
        {
            if (_prefs.TryGetPropertyValue(key, out var v) && v is not null) return v.GetValue<bool>();
        }
        catch { }
        return fallback;
    }

    private void SetPrefValue(string key, JsonNode? value)
    {
        _prefs[key] = value?.DeepClone();
        try
        {
            Directory.CreateDirectory(DataPaths.Root);
            var tmp = DataPaths.Prefs + ".tmp";
            File.WriteAllText(tmp, _prefs.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
            File.Move(tmp, DataPaths.Prefs, true);
        }
        catch (Exception ex) { Log.Write("prefs-save-error " + ex.Message); }
    }

    private string BuildBridgeScript()
    {
        static string J(string s) => JsonSerializer.Serialize(s);
        var apiBase = $"http://127.0.0.1:{_engine.Port}";
        var prefsJson = _prefs.ToJsonString();
        return string.Join("\n",
            "(() => {",
            $"  const cfg = {{ apiBase: {J(apiBase)}, token: {J(_engine.Token)} }};",
            $"  let prefs = {prefsJson};",
            "  let nextId = 1; const pending = new Map();",
            "  window.chrome.webview.addEventListener('message', (ev) => {",
            "    const m = ev.data;",
            "    if (m && m.type === 'bridgeResult' && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p.resolve(m.ok ? m.value : null); }",
            "    if (m && m.type === 'prefsSync') { prefs = m.prefs || {}; }",
            "  });",
            "  window.bloodShell = {",
            "    config: cfg,",
            "    getConfig() { return cfg; },",
            "    getPrefs() { return prefs; },",
            "    setPref(key, value) { prefs[key] = value; window.chrome.webview.postMessage({ type: 'setPref', key: key, value: value }); },",
            "    openPath(path, opts) { window.chrome.webview.postMessage({ type: 'openPath', path: path, reveal: !!(opts && opts.reveal) }); },",
            "    pickFolder(current) { return new Promise((resolve) => { const id = nextId++; pending.set(id, { resolve }); window.chrome.webview.postMessage({ type: 'pickFolder', id: id, current: current || '' }); }); },",
            "    integrationStatus() { return 'Not connected'; }",
            "  };",
            "})();");
    }

    private async Task InitWebViewAsync()
    {
        try
        {
            Directory.CreateDirectory(DataPaths.Root);
            var userData = Path.Combine(DataPaths.Root, "WebView2");
            // Optional browser args (e.g. --remote-debugging-port for the smoke test); empty in normal runs.
            var extraArgs = Environment.GetEnvironmentVariable("BLOODIDM_WEBVIEW_ARGS");
            var options = string.IsNullOrWhiteSpace(extraArgs) ? null : new CoreWebView2EnvironmentOptions(extraArgs);
            // T5: prefer the bundled WebView2 Fixed Version runtime (no system runtime / internet needed).
            var fixedRuntime = Path.Combine(EngineSession.AppDir, "webview2");
            var browserFolder = File.Exists(Path.Combine(fixedRuntime, "msedgewebview2.exe")) ? fixedRuntime : null;
            var env = await CoreWebView2Environment.CreateAsync(browserFolder, userData, options);
            await _web.EnsureCoreWebView2Async(env);
            var core = _web.CoreWebView2;
            // Let the real DWM acrylic behind the window show through the HTML glass surfaces.
            try { _web.DefaultBackgroundColor = Color.Transparent; } catch { /* older WebView2 runtime */ }
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.NewWindowRequested += (_, e) =>
            {
                e.Handled = true;
                try
                {
                    if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) && (u.Scheme == "http" || u.Scheme == "https"))
                        Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
                }
                catch { }
            };
            core.WebMessageReceived += OnWebMessage;
            core.NavigationCompleted += (_, e) => Log.Write($"navigation-completed success={e.IsSuccess}");
            await core.AddScriptToExecuteOnDocumentCreatedAsync(BuildBridgeScript());
            Log.Write($"webview-ready origin={apiBaseOnly()} runtime={(browserFolder == null ? "evergreen" : "fixed")} version={env.BrowserVersionString}");
            _web.Source = new Uri(_engine.Url);
            if (_startMinimized) { Log.Write("started-minimized"); BeginInvoke(new Action(Hide)); }
        }
        catch (Exception ex)
        {
            Log.Write("webview-error " + ex.Message);
            MessageBox.Show(this, "WebView2 failed to start. The Evergreen WebView2 Runtime is required.\n" + ex.Message, "Blood IDM", MessageBoxButtons.OK, MessageBoxIcon.Error);
            _exiting = true;
            Close();
        }
    }

    private string apiBaseOnly() => $"http://127.0.0.1:{_engine.Port}";

    private void OnWebMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            string type = root.TryGetProperty("type", out var t) ? (t.GetString() ?? "") : "";
            if (type == "windowDrag") { ReleaseCapture(); SendMessage(Handle, 0xA1, (IntPtr)2, IntPtr.Zero); return; }
            if (type == "windowMinimize") { WindowState = FormWindowState.Minimized; return; }
            if (type == "windowToggleMax") { WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized; return; }
            if (type == "windowClose") { _exiting = true; Close(); return; }
            if (type == "setPref")
            {
                string key = root.GetProperty("key").GetString() ?? "";
                JsonNode? val = root.TryGetProperty("value", out var v) ? JsonNode.Parse(v.GetRawText()) : null;
                SetPrefValue(key, val);
                if (key == "closeToTray")
                {
                    try { _closeToTray = val is not null && val.GetValue<bool>(); } catch { }
                    _closeToTrayItem.Checked = _closeToTray;
                }
            }
            else if (type == "openPath")
            {
                string path = root.GetProperty("path").GetString() ?? "";
                bool reveal = root.TryGetProperty("reveal", out var rv) && rv.GetBoolean();
                if (path.Length > 0)
                {
                    if (reveal) Process.Start(new ProcessStartInfo("explorer.exe", $"/select,\"{path}\"") { UseShellExecute = true });
                    else Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
                }
            }
            else if (type == "pickFolder")
            {
                int id = root.GetProperty("id").GetInt32();
                string current = root.TryGetProperty("current", out var cv) ? (cv.GetString() ?? "") : "";
                string? picked = null;
                using var dlg = new FolderBrowserDialog { UseDescriptionForTitle = true, Description = "Select a folder" };
                if (Directory.Exists(current)) dlg.SelectedPath = current;
                if (dlg.ShowDialog(this) == DialogResult.OK) picked = dlg.SelectedPath;
                var reply = JsonSerializer.Serialize(new Dictionary<string, object?> { ["type"] = "bridgeResult", ["id"] = id, ["ok"] = true, ["value"] = picked });
                _web.CoreWebView2.PostWebMessageAsJson(reply);
            }
        }
        catch (Exception ex) { Log.Write("web-message-error " + ex.Message); }
    }

    private void SyncWebPrefs()
    {
        try
        {
            var msg = JsonSerializer.Serialize(new Dictionary<string, object?> { ["type"] = "prefsSync", ["prefs"] = JsonSerializer.Deserialize<JsonElement>(_prefs.ToJsonString()) });
            _web.CoreWebView2?.PostWebMessageAsJson(msg);
        }
        catch { }
    }

    private void StartActivationListener()
    {
        var t = new Thread(() =>
        {
            while (true)
            {
                try { if (!_activate.WaitOne(500)) continue; } catch { break; }
                if (IsDisposed) break;
                try
                {
                    BeginInvoke(new Action(() => { ShowMain(); Log.Write("activate-signal-received"); }));
                }
                catch { break; }
            }
        }) { IsBackground = true };
        t.Start();
    }

    public void ShowMain()
    {
        if (InvokeRequired) { BeginInvoke(new Action(ShowMain)); return; }
        if (!Visible) Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
        BringToFront();
        SetForegroundWindow(Handle);
        Log.Write("window-activated");
    }

    public void ExitApplication()
    {
        if (InvokeRequired) { BeginInvoke(new Action(ExitApplication)); return; }
        _exiting = true;
        Close();
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs e)
    {
        // Raw WM_CLOSE arrives as TaskManagerClosing (no WM_SYSCOMMAND), so both reasons mean "user closed the window".
        var userClose = e.CloseReason == CloseReason.UserClosing || e.CloseReason == CloseReason.TaskManagerClosing;
        if (!_exiting && userClose && _closeToTray)
        {
            e.Cancel = true;
            Hide();
            Log.Write("window-hidden-to-tray");
            return;
        }
        Log.Write("window-closing reason=" + e.CloseReason);
    }

    private void OnFormClosed(object? sender, FormClosedEventArgs e)
    {
        try { _tray.Visible = false; _tray.Dispose(); } catch { }
        try { _web.Dispose(); } catch { }
        Log.Write("webview-disposed");
        _engine.Stop();
        Log.Write("shell-exit");
    }

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    // ---- T4 fallback: real DWM acrylic + frameless resize/drag support ----
    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
    [DllImport("dwmapi.dll")]
    private static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref MARGINS margins);
    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();
    [DllImport("user32.dll")]
    private static extern bool SetWindowCompositionAttribute(IntPtr hwnd, ref WindowCompositionAttributeData data);

    [StructLayout(LayoutKind.Sequential)]
    private struct MARGINS { public int cxLeftWidth, cxRightWidth, cyTopHeight, cyBottomHeight; }

    [StructLayout(LayoutKind.Sequential)]
    private struct AccentPolicy { public int AccentState, AccentFlags, GradientColor, AnimationId; }

    [StructLayout(LayoutKind.Sequential)]
    private struct WindowCompositionAttributeData { public int Attribute; public IntPtr Data; public int SizeOfData; }

    // Asks DWM to blur what is behind the window. Windows 11 22H2+ uses the documented
    // DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_TRANSIENTWINDOW (Acrylic); Windows 10 1803+ falls
    // back to the public accent-policy acrylic. Both are real compositor blur, not CSS.
    private void EnableGlass()
    {
        if (Handle == IntPtr.Zero) return;
        _acrylic = false;
        try
        {
            var margins = new MARGINS { cxLeftWidth = -1, cxRightWidth = -1, cyTopHeight = -1, cyBottomHeight = -1 };
            DwmExtendFrameIntoClientArea(Handle, ref margins);
            int dark = 1;
            DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int));
            int corner = 2; // DWMWCP_ROUND
            DwmSetWindowAttribute(Handle, 33, ref corner, sizeof(int));
            int backdrop = 3; // DWMSBT_TRANSIENTWINDOW (Acrylic)
            if (DwmSetWindowAttribute(Handle, 38, ref backdrop, sizeof(int)) == 0)
            {
                _acrylic = true;
                Log.Write("glass=dwm-system-backdrop acrylic=true");
            }
        }
        catch (Exception ex) { Log.Write("dwm-glass-error " + ex.Message); }
        if (!_acrylic)
        {
            try
            {
                var accent = new AccentPolicy { AccentState = 4, AccentFlags = 2, GradientColor = unchecked((int)0xCC0B0C10) };
                int size = Marshal.SizeOf<AccentPolicy>();
                IntPtr ptr = Marshal.AllocHGlobal(size);
                try
                {
                    Marshal.StructureToPtr(accent, ptr, false);
                    var data = new WindowCompositionAttributeData { Attribute = 19, Data = ptr, SizeOfData = size };
                    if (SetWindowCompositionAttribute(Handle, ref data))
                    {
                        _acrylic = true;
                        Log.Write("glass=accent-acrylic acrylic=true");
                    }
                }
                finally { Marshal.FreeHGlobal(ptr); }
            }
            catch (Exception ex) { Log.Write("accent-glass-error " + ex.Message); }
        }
        Invalidate();
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        // While acrylic is active the window paints no opaque background so the DWM blur shows through.
        if (_acrylic) return;
        base.OnPaintBackground(e);
    }

    protected override void WndProc(ref Message m)
    {
        const int WM_NCHITTEST = 0x84;
        if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
        {
            var pt = PointToClient(Cursor.Position);
            const int grip = 6;
            bool left = pt.X <= grip, right = pt.X >= ClientSize.Width - grip;
            bool top = pt.Y <= grip, bottom = pt.Y >= ClientSize.Height - grip;
            if (left || right || top || bottom)
            {
                int hit = (top && left) ? 13 : (top && right) ? 14 : (bottom && left) ? 16 : (bottom && right) ? 17
                    : left ? 10 : right ? 11 : top ? 12 : 15;
                m.Result = (IntPtr)hit;
                return;
            }
        }
        base.WndProc(ref m);
    }
}


internal static class Program
{
    private const string MutexName = "Local\\BloodIDM.Shell.Instance";
    private const string ActivateEventName = "Local\\BloodIDM.Shell.Activate";

    private delegate bool ConsoleCtrlDelegate(uint ctrlType);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AttachConsole(uint dwProcessId);
    [DllImport("kernel32.dll")]
    private static extern bool SetConsoleCtrlHandler(ConsoleCtrlDelegate handler, bool add);
    private static ConsoleCtrlDelegate? _ctrlHandler;

    [STAThread]
    private static int Main(string[] args)
    {
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        bool createdNew;
        using var mutex = new Mutex(true, MutexName, out createdNew);
        if (!createdNew) return SecondInstance();

        EngineSession engine;
        try { engine = EngineSession.Start(); }
        catch (Exception ex)
        {
            Log.Write("startup-error " + ex.Message);
            MessageBox.Show(ex.Message, "Blood IDM", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }

        using var activate = new EventWaitHandle(false, EventResetMode.AutoReset, ActivateEventName);
        bool startMinimized = args.Any(a => a.Equals("--minimized", StringComparison.OrdinalIgnoreCase) || a.Equals("--tray", StringComparison.OrdinalIgnoreCase));
        using var form = new ShellForm(engine, activate, startMinimized);

        // Ctrl+C from a console that launched the shell: exit through the same close path so the engine child is stopped.
        try
        {
            AttachConsole(0xFFFFFFFF);
            _ctrlHandler = ctrlType =>
            {
                if (ctrlType == 0 || ctrlType == 1 || ctrlType == 2 || ctrlType == 5 || ctrlType == 6)
                {
                    try { form.BeginInvoke(new Action(() => form.ExitApplication())); } catch { }
                    return true;
                }
                return false;
            };
            SetConsoleCtrlHandler(_ctrlHandler, true);
        }
        catch { }

        Application.Run(form);
        Log.Write("application-run-returned");
        return 0;
    }

    private static int SecondInstance()
    {
        // Probe the engine single-instance gate: a second engine start exits 3 while the first shell owns a live engine.
        int? probeExit = null;
        try
        {
            var psi = new ProcessStartInfo(EngineSession.FindEngineExe())
            {
                WorkingDirectory = EngineSession.AppDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            using var probe = Process.Start(psi);
            if (probe != null)
            {
                if (probe.WaitForExit(5000)) { probeExit = probe.ExitCode; }
                // If it did not exit 3, it is a real engine boot (first shell had no engine): leave it running, do not kill.
            }
        }
        catch { }

        var d = EngineSession.ReadDescriptor();
        if (d == null || !EngineSession.VerifyDescriptor(d))
        {
            Log.Write($"second-instance engine-unverified probeExit={probeExit}");
            MessageBox.Show("Blood IDM is already running, but its engine did not respond.", "Blood IDM", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
        try
        {
            using var ev = EventWaitHandle.OpenExisting(ActivateEventName);
            ev.Set();
        }
        catch (Exception ex) { Log.Write("second-instance-activate-error " + ex.Message); }
        Log.Write($"second-instance focused probeExit={probeExit}");
        return 3;
    }
}
