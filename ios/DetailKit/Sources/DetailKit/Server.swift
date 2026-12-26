import Foundation

public struct News: Sendable {
    public struct Decision: Decodable, Sendable { public let id: String; public let status: String }
    public let weeks: [Data]
    public let decisions: [Decision]
}
public struct Redeemed: Decodable, Sendable { public let token: String; public let orgId: String; public let personId: String }

/// The one seam between the app and a backend. See docs/BACKEND.md.
public protocol Server: Sendable {
    var isConnected: Bool { get }
    func redeem(_ link: URL) async throws -> Redeemed
    func fetch(from week: String) async throws -> News
    func send(_ envelope: Data) async throws
    func signOut()
}

/// Used until a server exists: files in, files out.
public struct NoServer: Server {
    public init() {}
    public var isConnected: Bool { false }
    public func redeem(_ link: URL) async throws -> Redeemed { throw DetailError.notConnected }
    public func fetch(from week: String) async throws -> News { throw DetailError.notConnected }
    public func send(_ envelope: Data) async throws { throw DetailError.notConnected }
    public func signOut() {}
}

public protocol TokenVault: Sendable {
    func read() -> String?
    func write(_ token: String?) throws
}

/// The real client. The address is fixed at build time, so an invite link can
/// carry a code but can never point the app at somebody else's server.
public struct HTTPServer: Server {
    let base: URL, vault: TokenVault, session: URLSession
    public init?(base: URL, vault: TokenVault, session: URLSession = .shared) {
        let local = ["localhost", "127.0.0.1"].contains(base.host() ?? "")
        guard base.scheme == "https" || (base.scheme == "http" && local) else { return nil }
        self.base = base; self.vault = vault; self.session = session
    }
    public var isConnected: Bool { vault.read() != nil }
    public func signOut() { try? vault.write(nil) }

    /// detailteam://join?code=…
    public static func code(in link: URL) -> String? {
        guard link.scheme == "detailteam", link.host() == "join",
              let c = URLComponents(url: link, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "code" })?.value,
              c.range(of: #"^[A-Za-z0-9_-]{8,128}$"#, options: .regularExpression) != nil else { return nil }
        return c
    }
    public func redeem(_ link: URL) async throws -> Redeemed {
        guard let code = Self.code(in: link) else { throw DetailError.badInvite }
        let r = try JSONDecoder().decode(Redeemed.self, from: try await call("POST", "v1/invites/redeem", body: try JSONEncoder().encode(["code": code]), auth: false))
        try vault.write(r.token)
        return r
    }
    public func fetch(from week: String) async throws -> News {
        let data = try await call("GET", "v1/me/weeks", query: [URLQueryItem(name: "from", value: week)])
        struct Tail: Decodable { let decisions: [News.Decision]? }
        guard let top = try JSONSerialization.jsonObject(with: data) as? [String: Any], let weeks = top["weeks"] as? [[String: Any]] else { throw DetailError.damaged }
        return News(weeks: try weeks.map { try JSONSerialization.data(withJSONObject: $0) }, decisions: try JSONDecoder().decode(Tail.self, from: data).decisions ?? [])
    }
    public func send(_ envelope: Data) async throws { _ = try await call("POST", "v1/me/requests", body: envelope) }

    private func call(_ method: String, _ path: String, query: [URLQueryItem] = [], body: Data? = nil, auth: Bool = true) async throws -> Data {
        var url = base.appending(path: path)
        if !query.isEmpty { url.append(queryItems: query) }
        var r = URLRequest(url: url, timeoutInterval: 20)
        r.httpMethod = method; r.httpBody = body
        if body != nil { r.setValue("application/json", forHTTPHeaderField: "content-type") }
        if auth {
            guard let t = vault.read() else { throw DetailError.notConnected }
            r.setValue("Bearer " + t, forHTTPHeaderField: "authorization")
        }
        let (data, res): (Data, URLResponse)
        do { (data, res) = try await session.data(for: r) } catch { throw DetailError.unreachable }
        let code = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else { throw DetailError.server(code) }
        return data
    }
}
