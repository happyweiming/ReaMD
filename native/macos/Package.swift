// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "MarkdownReader",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "MarkdownReader", targets: ["MarkdownReader"])
    ],
    dependencies: [
        .package(url: "https://github.com/sparkle-project/Sparkle", exact: "2.10.1")
    ],
    targets: [
        .executableTarget(
            name: "MarkdownReader",
            dependencies: [.product(name: "Sparkle", package: "Sparkle")],
            path: "Sources/MarkdownReader",
            resources: [.process("Resources/Web")],
            linkerSettings: [
                .unsafeFlags(["-Xlinker", "-rpath", "-Xlinker", "@loader_path/../Frameworks"])
            ]
        )
    ]
)
