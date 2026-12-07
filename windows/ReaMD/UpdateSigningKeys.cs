namespace ReaMD;

public static class UpdateSigningKeys
{
    public static IReadOnlyList<UpdateSigningKey> Windows { get; } =
    [
        new("readmd-windows-2026-12", Convert.FromBase64String("K1audptXN+LKQG33XAicEpYlLRk4OYuAX4RoFDmjh2A=")),
    ];
}
