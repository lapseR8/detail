import SwiftUI
import DetailKit

@main
struct DetailTeamApp: App {
    @StateObject private var store = Store(file: DetailTeamApp.file, server: DetailTeamApp.server)
    @Environment(\.scenePhase) private var phase

    static var file: URL { URL.applicationSupportDirectory.appending(path: "detail-team.json") }
    /// Set DETAIL_SERVER_URL in project.yml once the backend exists. Until
    /// then the app works entirely through files.
    static var server: Server {
        guard let s = Bundle.main.object(forInfoDictionaryKey: "DetailServerURL") as? String, !s.isEmpty,
              let url = URL(string: s), let http = HTTPServer(base: url, vault: KeychainVault()) else { return NoServer() }
        return http
    }

    var body: some Scene {
        WindowGroup {
            RootView(store: store)
                .onOpenURL { url in
                    if url.isFileURL { store.openFile(url) } else { Task { await store.join(url) } }
                }
                .task(id: phase) { if phase == .active { await store.sync() } }
                .task(id: store.saved) { await Reminders.refresh(store) }
        }
    }
}

extension Store {
    func openFile(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do { try open(try Data(contentsOf: url)) } catch { problem = error.localizedDescription }
    }
}
