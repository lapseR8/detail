// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "DetailKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "DetailKit", targets: ["DetailKit"])],
    targets: [
        .target(name: "DetailKit"),
        // Plain executable instead of XCTest so it runs without full Xcode:
        // swift run KitChecks <folder of *-publish.json files>
        .executableTarget(name: "KitChecks", dependencies: ["DetailKit"])
    ]
)
