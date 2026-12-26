// NupEditor-style WinForms UI: read-only diagnosis + one-click creation of a NEW patched NUP.
using System;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace ZnNupPatcher;

public sealed class MainForm : Form
{
    private const int RowH = 24;
    private const int LabelW = 86;

    private TextBox _txtNup, _txtDomain, _txtPort, _txtOut, _txtRules, _txtLog;
    private Button _btnNup, _btnOut, _btnRules, _btnInspect, _btnDiscover, _btnApply, _btnCancel;
    private CheckBox _chkFullVerify, _chkAllowPartial, _chkForce;
    private Label _lblStatus, _lblNotice;
    private ProgressBar _progress;
    private CancellationTokenSource _cts;
    private bool _busy;
    private string _autoOut = null;

    public MainForm()
    {
        Text = "Zelda Notes NUP 改造工具 v1.0  (nx2-zeldanotes 附加工具)";
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.None;
        Font = new Font("Microsoft YaHei UI", 9F);
        MinimumSize = new Size(860, 560);
        Size = new Size(940, 600);
        BuildUi();
    }

    private static Label MakeLabel(string text) => new()
    {
        Text = text, Width = LabelW, Height = RowH,
        TextAlign = ContentAlignment.MiddleRight, AutoEllipsis = true,
    };

    private static TextBox MakeTextBox() => new()
    {
        Height = RowH, BorderStyle = BorderStyle.FixedSingle,
    };

    private static Button MakeButton(string text, int w = 78) => new()
    {
        Text = text, Width = w, Height = RowH,
        FlatStyle = FlatStyle.System,
    };

    private void BuildUi()
    {
        var root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, Padding = new Padding(12) };
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize)); // rows
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize)); // notice
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize)); // options
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize)); // buttons
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100)); // log

        var grid = new TableLayoutPanel { Dock = DockStyle.Top, ColumnCount = 3, AutoSize = true, Margin = new Padding(0, 0, 0, 8) };
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, LabelW + 8));
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 88));

        _txtNup = MakeTextBox(); _txtDomain = MakeTextBox(); _txtPort = MakeTextBox();
        _txtOut = MakeTextBox(); _txtRules = MakeTextBox();
        _btnNup = MakeButton("浏览..."); _btnOut = MakeButton("浏览..."); _btnRules = MakeButton("浏览...");
        var btnDefaultDomain = MakeButton("默认", 78);
        var btnDefaultPort = MakeButton("默认", 78);
        _txtDomain.Text = Endpoint.DefaultDomain;
        _txtPort.Text = Endpoint.DefaultPort.ToString();
        btnDefaultDomain.Click += (_, _) => _txtDomain.Text = Endpoint.DefaultDomain;
        btnDefaultPort.Click += (_, _) => _txtPort.Text = Endpoint.DefaultPort.ToString();

        var tip = new ToolTip();
        int row = 0;
        void AddRow(string label, TextBox box, Button browse, string hint = null)
        {
            grid.RowStyles.Add(new RowStyle(SizeType.Absolute, RowH + 6));
            grid.Controls.Add(MakeLabel(label), 0, row);
            grid.Controls.Add(box, 1, row);
            grid.Controls.Add(browse, 2, row);
            box.Dock = DockStyle.Fill;
            browse.Dock = DockStyle.Right;
            if (hint is not null) tip.SetToolTip(box, hint);
            row++;
        }
        AddRow("原始 NUP:", _txtNup, _btnNup, "只读打开，绝不会改写原文件");
        AddRow("NUP 端点域名:", _txtDomain, btnDefaultDomain, "与插件「模拟 NUP 端点域名」一致；域名:端口总长不超过 35 字节");
        AddRow("NUP 端点端口:", _txtPort, btnDefaultPort, "与插件「gRPC h2c 端口」一致（1-65535，默认 6677）");
        AddRow("输出文件:", _txtOut, _btnOut, "默认 <原名>_zn.nup，必须与原件不同");
        AddRow("自定义规则:", _txtRules, _btnRules, "留空使用内置 zelda-notes-g2 版本无关规则");
        root.Controls.Add(grid);

        _lblNotice = new Label
        {
            Dock = DockStyle.Top, Height = 32, Margin = new Padding(0, 0, 0, 6),
            ForeColor = Color.FromArgb(0x9C, 0x3A, 0x00),
            Text = "安全约定：原件始终只读；默认仅做诊断不写文件；点击「生成新文件」也只会输出一份新的 .nup，并重新计算全部 SHA-256。",
            AutoEllipsis = true,
        };
        root.Controls.Add(_lblNotice);

        var opts = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, Margin = new Padding(0, 0, 0, 8), FlowDirection = FlowDirection.LeftToRight, WrapContents = false };
        _chkFullVerify = new CheckBox { Text = "完整校验（全文件逐字节比对）", Checked = true, AutoSize = true, Margin = new Padding(0, 6, 18, 0) };
        _chkAllowPartial = new CheckBox { Text = "允许规则未全部命中", AutoSize = true, Margin = new Padding(0, 6, 18, 0) };
        _chkForce = new CheckBox { Text = "覆盖已有输出文件", AutoSize = true, Margin = new Padding(0, 6, 0, 0) };
        opts.Controls.AddRange(new Control[] { _chkFullVerify, _chkAllowPartial, _chkForce });
        root.Controls.Add(opts);

        var btnPanel = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, Margin = new Padding(0, 0, 0, 8) };
        _btnInspect = MakeButton("只读诊断", 96);
        _btnDiscover = MakeButton("指针候选", 96);
        _btnApply = MakeButton("生成新文件", 116);
        _btnApply.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
        _btnCancel = MakeButton("取消", 72);
        _btnCancel.Enabled = false;
        btnPanel.Controls.AddRange(new Control[] { _btnInspect, _btnDiscover, _btnApply, _btnCancel });
        root.Controls.Add(btnPanel);

        var logPanel = new Panel { Dock = DockStyle.Fill };
        _txtLog = new TextBox
        {
            Multiline = true, ReadOnly = true, Dock = DockStyle.Fill,
            ScrollBars = ScrollBars.Vertical, WordWrap = true,
            Font = new Font("Consolas", 9),
            BackColor = Color.FromArgb(30, 30, 30), ForeColor = Color.FromArgb(220, 220, 220),
        };
        _progress = new ProgressBar { Dock = DockStyle.Bottom, Height = 16 };
        _lblStatus = new Label { Dock = DockStyle.Bottom, Height = 22, TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true, Text = "就绪" };
        logPanel.Controls.Add(_txtLog);
        logPanel.Controls.Add(_progress);
        logPanel.Controls.Add(_lblStatus);
        root.Controls.Add(logPanel);
        Controls.Add(root);

        _btnNup.Click += (_, _) => PickFile(_txtNup, "NUP 文件 (*.nup)|*.nup|所有文件 (*.*)|*.*", () =>
        {
            if (string.IsNullOrEmpty(_txtOut.Text) || _txtOut.Text == _autoOut)
            {
                _autoOut = Patcher.DefaultOutput(_txtNup.Text);
                _txtOut.Text = _autoOut;
            }
        });
        _btnOut.Click += (_, _) =>
        {
            using var dlg = new SaveFileDialog { Filter = "NUP 文件 (*.nup)|*.nup|所有文件 (*.*)|*.*", OverwritePrompt = false };
            if (!string.IsNullOrEmpty(_txtOut.Text) && Directory.Exists(Path.GetDirectoryName(_txtOut.Text)))
                dlg.InitialDirectory = Path.GetDirectoryName(_txtOut.Text);
            if (dlg.ShowDialog(this) == DialogResult.OK) _txtOut.Text = dlg.FileName;
        };
        _btnRules.Click += (_, _) => PickFile(_txtRules, "规则 JSON (*.json)|*.json|所有文件 (*.*)|*.*", null, false);

        _btnInspect.Click += (_, _) => RunTask(WorkerInspect);
        _btnDiscover.Click += (_, _) => RunTask(WorkerDiscover);
        _btnApply.Click += (_, _) => RunTask(WorkerApply);
        _btnCancel.Click += (_, _) => _cts?.Cancel();
    }

    private void PickFile(TextBox target, string filter, Action after, bool mustExist = true)
    {
        using var dlg = new OpenFileDialog { Filter = filter, CheckFileExists = mustExist };
        if (!string.IsNullOrEmpty(target.Text) && File.Exists(target.Text)) dlg.InitialDirectory = Path.GetDirectoryName(target.Text);
        if (dlg.ShowDialog(this) == DialogResult.OK)
        {
            target.Text = dlg.FileName;
            after?.Invoke();
        }
    }

    private void LogLine(string s)
    {
        _cts?.Token.ThrowIfCancellationRequested();
        if (InvokeRequired) { BeginInvoke(new Action<string>(LogLine), s); return; }
        _txtLog.AppendText(s + Environment.NewLine);
    }

    private void SetStatus(string s)
    {
        if (InvokeRequired) { BeginInvoke(new Action<string>(SetStatus), s); return; }
        _lblStatus.Text = s;
    }

    private void RunTask(Action<CancellationToken> worker)
    {
        if (_busy) return;
        string source = _txtNup.Text.Trim();
        if (!File.Exists(source))
        {
            MessageBox.Show(this, "请先选择有效的原始 .nup 文件。", "提示", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        try
        {
            EndpointHost();
        }
        catch (FormatException ex)
        {
            MessageBox.Show(this, "NUP 端点配置无效：\n" + ex.Message, "提示", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        _cts = new CancellationTokenSource();
        _busy = true;
        _txtLog.Clear();
        SetBusy(true);
        var token = _cts.Token;
        Task.Run(() =>
        {
            try
            {
                worker(token);
                SetStatus("完成");
            }
            catch (OperationCanceledException)
            {
                LogLine("已取消");
                SetStatus("已取消");
            }
            catch (Exception ex)
            {
                LogLine("ERROR: " + ex.Message);
                SetStatus("失败：" + ex.Message);
            }
            finally
            {
                if (InvokeRequired) BeginInvoke(new Action(() => SetBusy(false)));
                else SetBusy(false);
            }
        });
    }

    private void SetBusy(bool busy)
    {
        _busy = busy;
        _btnInspect.Enabled = _btnDiscover.Enabled = _btnApply.Enabled = !busy;
        _btnCancel.Enabled = busy;
        _progress.Style = busy ? ProgressBarStyle.Marquee : ProgressBarStyle.Continuous;
        _progress.Value = busy ? 0 : 100;
    }

    private RuleSet LoadRules()
    {
        string path = _txtRules.Text.Trim();
        return RuleSet.Load(string.IsNullOrEmpty(path) ? null : path);
    }

    private string EndpointHost()
    {
        if (!int.TryParse(_txtPort.Text.Trim(), out int port))
            throw new FormatException("端点端口须为数字（1-65535）");
        return Endpoint.Normalize(_txtDomain.Text, port);
    }

    private void WorkerInspect(CancellationToken token)
    {
        using var nup = new NupContainer(_txtNup.Text.Trim());
        var rules = LoadRules();
        LogLine($"file       : {nup.Path} ({nup.Size} bytes)");
        LogLine("TOC sha    : " + (nup.TocShaOk() ? "OK" : "MISMATCH"));
        LogLine("rules      : " + rules.Name);
        LogLine("endpoint   : " + EndpointHost());
        var plans = Patcher.Scan(nup, rules, EndpointHost(), LogLine);
        int patch = 0, already = 0;
        foreach (var p in plans) { if (p.State == "patch") patch++; else if (p.State == "already") already++; }
        LogLine($"summary    : {patch} to patch, {already} already patched, {plans.Count - patch - already} other");
        token.ThrowIfCancellationRequested();
        SetStatus($"诊断完成：{patch} 个待改造，{already} 个已改造");
    }

    private void WorkerDiscover(CancellationToken token)
    {
        using var nup = new NupContainer(_txtNup.Text.Trim());
        RuleEngine.Discover(nup, 0, "exefs/main", LogLine);
        token.ThrowIfCancellationRequested();
        SetStatus("指针候选列出完成");
    }

    private void WorkerApply(CancellationToken token)
    {
        string source = _txtNup.Text.Trim();
        string outPath = string.IsNullOrWhiteSpace(_txtOut.Text)
            ? Patcher.DefaultOutput(source)
            : Path.GetFullPath(_txtOut.Text.Trim());
        if (string.Equals(outPath, Path.GetFullPath(source), StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("输出必须与原件不同；拒绝改写原始 NUP");
        if (File.Exists(outPath) && !_chkForce.Checked)
            throw new InvalidOperationException($"输出已存在：{outPath}（勾选「覆盖已有输出文件」或换一个路径）");
        using var nup = new NupContainer(source);
        var rules = LoadRules();
        var plans = Patcher.Scan(nup, rules, EndpointHost(), LogLine);
        var toPatch = plans.FindAll(p => p.State == "patch");
        var unresolved = plans.SelectMany(p => p.Actions ?? new System.Collections.Generic.List<RuleAction>())
            .Where(a => a.State == "unresolved").ToList();
        if (toPatch.Count == 0)
        {
            LogLine("nothing to patch (already applied or no matches); no file written");
            SetStatus("无需改造，未写出新文件");
            return;
        }
        if (unresolved.Count > 0)
        {
            LogLine($"WARNING: {unresolved.Count} required rule(s) unresolved in some packages:");
            foreach (var a in unresolved) LogLine("  " + a.Id + ": " + a.Detail);
            if (!_chkAllowPartial.Checked)
                throw new InvalidOperationException("拒绝写出仅部分命中的 NUP；请调整规则或勾选「允许规则未全部命中」");
        }
        token.ThrowIfCancellationRequested();
        if (!Patcher.Apply(nup, plans, outPath, _chkFullVerify.Checked, LogLine))
        {
            SetStatus("无需改造，未写出新文件");
            return;
        }
        LogLine("done -> " + outPath);
        SetStatus("已生成新文件：" + outPath);
        BeginInvoke(new Action(() => MessageBox.Show(this,
            "已生成改造后的新 NUP（原文件未改动）：\n\n" + outPath +
            "\n\n请把它复制到 Switch 2 的 NUP 安装目录替换/新增，再配合 nx2-zeldanotes 服务使用。",
            "完成", MessageBoxButtons.OK, MessageBoxIcon.Information)));
    }
}
