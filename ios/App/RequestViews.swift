import SwiftUI
import DetailKit

struct RequestsView: View {
    @ObservedObject var store: Store
    @State private var asking = false
    private var history: [Request] { store.saved.requests.reversed() }

    var body: some View {
        NavigationStack {
            List {
                if !store.hasServer && !store.waiting.isEmpty { Section { SendButton(store: store) } footer: { Text("Your workplace isn’t online yet, so send this file to your manager. They open it in Detail under Requests.") } }
                Section {
                    if history.isEmpty { Text("Ask for time off here. To give up a shift, tap it in My schedule.").foregroundStyle(.secondary) }
                    ForEach(history) { r in
                        VStack(alignment: .leading, spacing: 3) {
                            HStack { Text(title(r)).font(.headline); Spacer(); Text(word(r)).font(.subheadline).foregroundStyle(r.status == .declined ? Color.red : Color.secondary) }
                            if !r.note.isEmpty { Text(r.note).font(.subheadline).foregroundStyle(.secondary) }
                        }
                        .swipeActions { if r.status == .waiting { Button("Withdraw", role: .destructive) { store.withdraw(r) } } }
                    }
                }
            }
            .navigationTitle("Requests")
            .refreshable { await store.sync() }
            .toolbar { ToolbarItem(placement: .primaryAction) { Button("Time off") { asking = true } } }
            .sheet(isPresented: $asking) { TimeOffView(store: store) }
        }
    }
    private func word(_ r: Request) -> String {
        if case .clock = r.kind, r.status == .sent { return "Sent" }
        switch r.status { case .waiting: return "Not sent"; case .sent: return "Waiting"; case .approved: return "Approved"; case .declined: return "Declined" }
    }
    private func title(_ r: Request) -> String {
        switch r.kind {
        case let .timeOff(from, to): return from == to ? "Time off \(Format.plain(from))" : "Time off \(Format.plain(from)) – \(Format.plain(to))"
        case let .swap(id, week, _):
            guard let s = store.saved.schedules.first(where: { $0.week == week }), let x = s.shifts.first(where: { $0.id == id }) else { return "Give up a shift" }
            return "Give up \(Format.short(s.start(x), s.zone)), \(Format.time(s.start(x), s.zone))"
        case let .availability(days): return days.isEmpty ? "Available every day" : "Not available: " + days.map { Calendar.current.shortWeekdaySymbols[$0] }.joined(separator: ", ")
        case let .clock(e, at, _): return (e == .in ? "Checked in " : "Checked out ") + at.formatted(date: .abbreviated, time: .shortened)
        }
    }
}

/// Shares the waiting requests as a file. iOS doesn't report whether a share
/// went through, so the person confirms before anything is marked sent.
struct SendButton: View {
    @ObservedObject var store: Store
    @State private var file: URL?
    @State private var ids: Set<String> = []
    var body: some View {
        if let file {
            ShareLink(item: file) { Label("Share requests file", systemImage: "square.and.arrow.up") }
            Button("I sent it") { store.markSent(ids); self.file = nil }
        } else { Button("Send \(store.waiting.count) to your manager") { make() } }
    }
    private func make() {
        do {
            let me = store.latest?.name(ofPerson: store.saved.personId) ?? "me"
            let safe = me.replacingOccurrences(of: #"[^\p{L}\p{N}]+"#, with: "-", options: .regularExpression)
            let url = FileManager.default.temporaryDirectory.appending(path: "requests-\(safe).json")
            try store.outbox().write(to: url, options: .atomic); ids = Set(store.waiting.map(\.id)); file = url
        } catch { store.problem = error.localizedDescription }
    }
}

struct TimeOffView: View {
    @ObservedObject var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var from = Date()
    @State private var to = Date()
    @State private var note = ""
    var body: some View {
        NavigationStack {
            Form {
                DatePicker("First day", selection: $from, in: Calendar.current.startOfDay(for: Date())..., displayedComponents: .date)
                DatePicker("Last day", selection: $to, in: from..., displayedComponents: .date)
                TextField("Note for your manager", text: $note, axis: .vertical)
            }
            .formStyle(.grouped)
            .onChange(of: from) { if to < from { to = from } }
            .navigationTitle("Time off")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Ask") { store.ask(.timeOff(from: Day.string(from, in: .current), to: Day.string(max(from, to), in: .current)), note: note); dismiss() } }
            }
        }
    }
}

struct SettingsView: View {
    @ObservedObject var store: Store
    @AppStorage(Reminders.key) private var minutes = 0
    @State private var off: Set<Int> = []
    @State private var leaving = false
    @State private var refused = false
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("You", value: store.latest?.name(ofPerson: store.saved.personId) ?? "")
                    LabeledContent("Workplace", value: store.latest?.org.name ?? "")
                    OpenFileButton(store: store) { Text("Open a new schedule file") }
                }
                Section {
                    Picker("Remind me", selection: $minutes) { Text("Off").tag(0); Text("30 minutes before").tag(30); Text("1 hour before").tag(60); Text("2 hours before").tag(120) }
                } footer: { if refused { Text("Notifications are turned off for Detail Team in the Settings app.") } }
                Section {
                    ForEach(0..<7, id: \.self) { d in
                        Toggle(Calendar.current.weekdaySymbols[d], isOn: Binding(get: { !off.contains(d) }, set: { if $0 { off.remove(d) } else { off.insert(d) } }))
                    }
                    Button("Send availability") { store.ask(.availability(unavailable: off.sorted())) }.disabled(off == Set(store.saved.unavailable))
                } header: { Text("Days I can work") } footer: { Text("Your manager approves changes before they apply.") }
                Section { Button("Leave this workplace", role: .destructive) { leaving = true } }
            }
            .formStyle(.grouped)
            .navigationTitle("Settings")
            .onAppear { off = Set(store.saved.unavailable) }
            .onChange(of: minutes) { Task {
                if minutes > 0, await Reminders.allow() == false { refused = true; minutes = 0 } else { if minutes > 0 { refused = false }; await Reminders.refresh(store) }
            } }
            .confirmationDialog("Leave this workplace?", isPresented: $leaving, titleVisibility: .visible) {
                Button("Leave", role: .destructive) { store.leave() }
            } message: { Text(store.waiting.isEmpty ? "Your schedules and request history are removed from this phone." : "Your schedules are removed from this phone, along with \(store.waiting.count) requests you haven’t sent.") }
        }
    }
}
