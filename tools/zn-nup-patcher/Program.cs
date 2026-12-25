using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace ZnNupPatcher;

internal static class Program
{
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AttachConsole(int dwProcessId);
    private const int AttachParentProcess = -1;

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length > 0)
        {
            AttachConsole(AttachParentProcess);
            return Cli.Run(args);
        }
        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
        return 0;
    }
}
