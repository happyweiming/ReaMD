using Velopack.Sources;

namespace ReaMD;

internal static class UpdateSelfTest
{
    public static async Task<int> RunAsync(string[] args)
    {
        var sourceIndex = Array.IndexOf(args, "--update-source");
        if (sourceIndex < 0 || sourceIndex + 1 >= args.Length)
        {
            Console.Error.WriteLine("ReaMD update self-test requires --update-source <http-url>.");
            return 2;
        }

        var sourceUrl = args[sourceIndex + 1];
        var manager = new ReaMDUpdateManager(new SimpleWebSource(sourceUrl), sourceUrl);
        if (!manager.CanUpdate)
        {
            Console.Error.WriteLine("ReaMD update self-test must run from a Velopack Setup installation.");
            return 3;
        }

        var check = await manager.CheckAsync();
        if (check.Status != UpdateStatus.Available || check.Update is null)
        {
            Console.Error.WriteLine($"ReaMD update check failed: {check.Status} {check.Message}");
            return 4;
        }

        var download = await manager.DownloadAndVerifyAsync(check.Update, _ => { });
        if (download.Status != UpdateStatus.Ready)
        {
            Console.Error.WriteLine($"ReaMD update verification failed: {download.Message}");
            return 5;
        }

        if (args.Contains("--apply"))
        {
            manager.WaitExitThenApplyUpdates(check.Update.TargetFullRelease, silent: true, restart: false);
            Console.WriteLine($"ReaMD update verified and scheduled: {check.Update.TargetFullRelease.Version}");
            return 0;
        }

        Console.WriteLine($"ReaMD update verification OK: {check.Update.TargetFullRelease.Version}");
        return 0;
    }
}
