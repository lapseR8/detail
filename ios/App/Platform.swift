import SwiftUI
import DetailKit
import Security
import UserNotifications

struct KeychainVault: TokenVault {
    private var query: [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: "detail-team", kSecAttrAccount: "device-token"] }
    func read() -> String? {
        var q = query; q[kSecReturnData] = true
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    func write(_ token: String?) throws {
        SecItemDelete(query as CFDictionary)
        guard let token else { return }
        var q = query
        q[kSecValueData] = Data(token.utf8); q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(q as CFDictionary, nil)
        guard status == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }
}

/// Reminders are scheduled on the phone, so they need no server and no paid
/// developer account. Push notifications for schedule changes need both.
enum Reminders {
    static let key = "remindMinutes"
    static func allow() async -> Bool { (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false }
    @MainActor static func refresh(_ store: Store) async {
        let center = UNUserNotificationCenter.current(), minutes = UserDefaults.standard.integer(forKey: key), now = Date()
        center.removeAllPendingNotificationRequests()
        guard minutes > 0 else { return }
        // iOS keeps at most 64 pending notifications.
        let soon = store.saved.schedules.flatMap { s in store.mine(s).map { (s, $0) } }
            .filter { $0.0.start($0.1).addingTimeInterval(Double(-minutes * 60)) > now }.sorted { $0.0.start($0.1) < $1.0.start($1.1) }.prefix(60)
        for (s, x) in soon {
            let c = UNMutableNotificationContent()
            c.title = "\(s.vocab.shift) at \(Format.time(s.start(x), s.zone))"
            c.body = [s.org.name, s.place(x)].filter { !$0.isEmpty }.joined(separator: ", "); c.sound = .default
            let left = s.start(x).addingTimeInterval(Double(-minutes * 60)).timeIntervalSince(now)
            try? await center.add(UNNotificationRequest(identifier: s.id + x.id, content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(1, left), repeats: false)))
        }
    }
}

enum Format {
    private static func f(_ template: String, _ z: TimeZone) -> DateFormatter { let f = DateFormatter(); f.timeZone = z; f.setLocalizedDateFormatFromTemplate(template); return f }
    static func time(_ d: Date, _ z: TimeZone) -> String { f("jmm", z).string(from: d) }
    static func day(_ d: Date, _ z: TimeZone) -> String { f("EEEEMMMd", z).string(from: d) }
    static func short(_ d: Date, _ z: TimeZone) -> String { f("MMMd", z).string(from: d) }
    static func span(_ s: Schedule, _ x: Schedule.Shift) -> String { time(s.start(x), s.zone) + " – " + time(s.end(x), s.zone) }
    static func plain(_ day: String) -> String {
        let utc = TimeZone(identifier: "UTC")!
        return WallClock.date(day + "T00:00", in: utc).map { short($0, utc) } ?? day
    }
}

extension Color {
    private static func rgb(_ hex: String) -> (Double, Double, Double) {
        let v = UInt32(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0x888888
        return (Double(v >> 16 & 255) / 255, Double(v >> 8 & 255) / 255, Double(v & 255) / 255)
    }
    init(hex: String) { let c = Color.rgb(hex); self.init(red: c.0, green: c.1, blue: c.2) }
    /// Brand accents are bright; on a light background darken until readable.
    static func accent(_ hex: String, _ scheme: ColorScheme) -> Color {
        var c = rgb(hex)
        guard scheme == .light else { return Color(red: c.0, green: c.1, blue: c.2) }
        func lin(_ x: Double) -> Double { x <= 0.04045 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
        while 1.05 / (0.2126 * lin(c.0) + 0.7152 * lin(c.1) + 0.0722 * lin(c.2) + 0.05) < 4.8 { c = (c.0 * 0.95, c.1 * 0.95, c.2 * 0.95) }
        return Color(red: c.0, green: c.1, blue: c.2)
    }
}
