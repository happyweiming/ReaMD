namespace ReaMD;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        Velopack.VelopackApp.Build().Run();
        if (args.Contains("--update-check-only"))
        {
            Environment.ExitCode = UpdateSelfTest.RunAsync(args).GetAwaiter().GetResult();
            return;
        }
        Environment.ExitCode = 0;
        ErrorLogger.Info("ReaMD starting");
        AppDomain.CurrentDomain.UnhandledException += (_, args) =>
        {
            if (args.ExceptionObject is Exception error)
            {
                ErrorLogger.Error(error);
                Environment.ExitCode = 1;
            }
        };
        Application.ThreadException += (_, args) =>
        {
            ErrorLogger.Error(args.Exception);
            Environment.ExitCode = 1;
        };
        try
        {
            ApplicationConfiguration.Initialize();
            Application.Run(new MainForm(args));
        }
        catch (Exception error)
        {
            ErrorLogger.Error(error);
            Environment.ExitCode = 1;
        }
        ErrorLogger.Info($"ReaMD exiting with code {Environment.ExitCode}");
    }
}
