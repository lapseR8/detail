import SwiftUI
import DetailKit

struct MyShiftsView: View {
    @ObservedObject var store: Store
    @State private var week: String?
    @State private var chosen: Schedule.Shift?
    private var schedule: Schedule? { store.saved.schedules.first { $0.week == week } ?? store.current() }

    var body: some View {
        NavigationStack {
            List {
                if store.saved.isDemo { Section { Label("Sample data. Opening a real schedule replaces it.", systemImage: "eye").font(.footnote).foregroundStyle(.secondary) } }
                Section { TimelineView(.everyMinute) { t in NextShift(store: store, now: t.date) } }
                if let s = schedule {
                    let mine = store.mine(s)
                    Section {
                        if mine.isEmpty { Text("Nothing scheduled for you this week.").foregroundStyle(.secondary) }
                        ForEach(mine) { x in Button { chosen = x } label: { ShiftRow(schedule: s, shift: x, pending: store.swapPending(x)) } }
                    } header: { WeekPicker(store: store, week: $week, shown: s) }
                    footer: { if !mine.isEmpty { Text("\(hours(s, mine)) hours. Version \(s.version).") } }
                }
            }
            .navigationTitle(schedule?.org.name.isEmpty == false ? schedule!.org.name : "My schedule")
            .refreshable { await store.sync() }
            .sheet(item: $chosen) { x in if let s = schedule { ShiftView(store: store, schedule: s, shift: x) } }
        }
    }
    private func hours(_ s: Schedule, _ list: [Schedule.Shift]) -> String {
        (list.reduce(0) { $0 + s.end($1).timeIntervalSince(s.start($1)) } / 3600).formatted(.number.precision(.fractionLength(0...2)))
    }
}

struct WeekPicker: View {
    @ObservedObject var store: Store
    @Binding var week: String?
    let shown: Schedule
    var body: some View {
        if store.saved.schedules.count > 1 {
            Picker("Week", selection: Binding(get: { shown.week }, set: { week = $0 })) {
                ForEach(store.saved.schedules) { Text("Week of \(Format.plain($0.week))").tag($0.week) }
            }.pickerStyle(.menu).labelsHidden()
        } else { Text("Week of \(Format.plain(shown.week))") }
    }
}

struct NextShift: View {
    @ObservedObject var store: Store
    let now: Date
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let (s, x) = store.next(now) {
                Text(s.start(x) <= now ? "On now until \(Format.time(s.end(x), s.zone))" : "Next \(s.vocab.shift.lowercased())").font(.subheadline).foregroundStyle(.secondary)
                Text(Format.day(s.start(x), s.zone)).font(.title2.bold())
                Text([Format.span(s, x), s.place(x)].filter { !$0.isEmpty }.joined(separator: "\n"))
            } else {
                Text("No upcoming shifts").font(.title2.bold())
                Text("Open the next schedule file when your manager sends it.").foregroundStyle(.secondary)
            }
            if let since = store.checkedInAt { Text("Checked in at \(since.formatted(date: .omitted, time: .shortened))").font(.subheadline).foregroundStyle(.secondary) }
            Button { store.punch() } label: { Text(store.checkedInAt == nil ? "Check in" : "Check out").frame(maxWidth: .infinity) }
                .buttonStyle(.borderedProminent).controlSize(.large)
        }.padding(.vertical, 6)
    }
}

struct ShiftRow: View {
    let schedule: Schedule, shift: Schedule.Shift
    var who: Schedule.Person?
    var pending = false
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let who { PersonLabel(person: who).font(.headline) } else { Text(Format.day(schedule.start(shift), schedule.zone)).font(.headline).foregroundStyle(Color.primary) }
            Text(Format.span(schedule, shift)).foregroundStyle(Color.primary)
            if !schedule.place(shift).isEmpty { Text(schedule.place(shift)).font(.subheadline).foregroundStyle(.secondary) }
            if pending { Label("Asked to give up", systemImage: "arrow.triangle.2.circlepath").font(.subheadline).foregroundStyle(.secondary) }
        }.padding(.vertical, 2).accessibilityElement(children: .combine)
    }
}

struct ShiftView: View {
    @ObservedObject var store: Store
    let schedule: Schedule, shift: Schedule.Shift
    @Environment(\.dismiss) private var dismiss
    @State private var to: String?
    @State private var note = ""
    private var mates: [Schedule.Shift] {
        schedule.shifts.filter { $0.id != shift.id && schedule.start($0) < schedule.end(shift) && schedule.end($0) > schedule.start(shift) }
    }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Time", value: Format.span(schedule, shift))
                    if !schedule.place(shift).isEmpty { LabeledContent(schedule.vocab.position, value: schedule.place(shift)) }
                    ForEach(shift.details, id: \.self) { LabeledContent($0.label, value: $0.value) }
                }
                if !mates.isEmpty {
                    Section("Working with you") { ForEach(mates) { m in LabeledContent(schedule.name(ofPerson: m.personId), value: Format.span(schedule, m)) } }
                }
                if store.swapPending(shift) {
                    Section { Text("You asked to give this up. It stays yours until your manager approves.").foregroundStyle(.secondary) }
                } else if schedule.start(shift) > Date() {
                    Section {
                        Picker("Offer to", selection: $to) {
                            Text("Anyone").tag(String?.none)
                            ForEach(schedule.people.filter { $0.id != store.saved.personId }) { Text($0.name).tag(Optional($0.id)) }
                        }
                        TextField("Note for your manager", text: $note, axis: .vertical)
                        Button("Ask to give up this \(schedule.vocab.shift.lowercased())") { store.ask(.swap(shiftId: shift.id, week: schedule.week, toPersonId: to), note: note); dismiss() }
                    } header: { Text("Can’t make it?") } footer: { Text("It stays yours until your manager approves.") }
                }
            }
            .formStyle(.grouped)
            .navigationTitle(Format.day(schedule.start(shift), schedule.zone))
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

struct TeamView: View {
    @ObservedObject var store: Store
    @State private var week: String?
    private var schedule: Schedule? { store.saved.schedules.first { $0.week == week } ?? store.current() }
    var body: some View {
        NavigationStack {
            List {
                if let s = schedule {
                    if store.saved.schedules.count > 1 { WeekPicker(store: store, week: $week, shown: s) }
                    ForEach(Array(Set(s.shifts.map { String($0.start.prefix(10)) })).sorted(), id: \.self) { day in
                        Section(WallClock.date(day + "T12:00", in: s.zone).map { Format.day($0, s.zone) } ?? day) {
                            ForEach(s.shifts.filter { $0.start.hasPrefix(day) }) { x in ShiftRow(schedule: s, shift: x, who: s.people.first { $0.id == x.personId }) }
                        }
                    }
                }
            }.navigationTitle(schedule?.vocab.people ?? "Team")
        }
    }
}
