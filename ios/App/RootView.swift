import SwiftUI
import UniformTypeIdentifiers
import DetailKit

struct RootView: View {
    @ObservedObject var store: Store
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Group {
            if store.saved.schedules.isEmpty { WelcomeView(store: store) }
            else if store.needsPerson { WhoView(store: store) }
            else { MainView(store: store) }
        }
        .tint(Color.accent(store.latest?.product.accent ?? "#ff5e1a", scheme))
        .alert("Something went wrong", isPresented: Binding(get: { store.problem != nil }, set: { if !$0 { store.problem = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(store.problem ?? "") }
    }
}

struct OpenFileButton<L: View>: View {
    @ObservedObject var store: Store
    @ViewBuilder let label: L
    @State private var picking = false
    var body: some View {
        Button { picking = true } label: { label }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.json]) { r in
                switch r { case .success(let url): store.openFile(url); case .failure(let e): store.problem = e.localizedDescription }
            }
    }
}

struct WelcomeView: View {
    @ObservedObject var store: Store
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Spacer()
            Text("Your shifts, on your phone").font(.largeTitle.bold())
            Text("Open the schedule file your manager sent you. You can also open it straight from Messages or Mail by sharing it to Detail Team.").foregroundStyle(.secondary)
            Spacer()
            OpenFileButton(store: store) { Text("Open schedule file").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent).controlSize(.large)
            Button { demo() } label: { Text("Look around with sample data").frame(maxWidth: .infinity) }.buttonStyle(.bordered).controlSize(.large)
        }.padding(24)
    }
    private func demo() {
        do {
            guard let url = Bundle.main.url(forResource: "demo", withExtension: "json") else { throw DetailError.damaged }
            try store.open(try Demo.shifted(try Data(contentsOf: url)), demo: true)
        } catch { store.problem = error.localizedDescription }
    }
}

struct WhoView: View {
    @ObservedObject var store: Store
    var body: some View {
        NavigationStack {
            List {
                Section { ForEach(store.latest?.people ?? []) { p in Button { store.choose(p) } label: { PersonLabel(person: p) } } }
                footer: { Text("Not listed? Ask your manager to add you and send a new file.") }
            }
            .navigationTitle("Who are you?")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Start over") { store.leave() } } }
        }
    }
}

struct PersonLabel: View {
    let person: Schedule.Person
    var body: some View {
        HStack(spacing: 12) {
            Circle().fill(Color(hex: person.color)).frame(width: 14, height: 14).accessibilityHidden(true)
            Text(person.name).foregroundStyle(Color.primary)
        }
    }
}

struct MainView: View {
    @ObservedObject var store: Store
    var body: some View {
        TabView {
            MyShiftsView(store: store).tabItem { Label("My schedule", systemImage: "calendar") }
            TeamView(store: store).tabItem { Label(store.latest?.vocab.people ?? "Team", systemImage: "person.2") }
            RequestsView(store: store).tabItem { Label("Requests", systemImage: "tray") }.badge(store.hasServer ? 0 : store.waiting.count)
            SettingsView(store: store).tabItem { Label("Settings", systemImage: "gearshape") }
        }
    }
}
