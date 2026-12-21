import React
import Foundation
import UIKit
import CryptoKit
import Security
import Network
import UserNotifications
import VisionKit
import AVFoundation

private enum Failure: Error { case invalid }
private let spki = Data([0x30,0x2a,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x03,0x21,0x00])
private func encode(_ data: Data) -> String {
  data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
    .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}
private func decode(_ value: String) throws -> Data {
  let padded = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    + String(repeating: "=", count: (4 - value.count % 4) % 4)
  guard let data = Data(base64Encoded: padded) else { throw Failure.invalid }
  return data
}
private struct Credentials: Codable {
  var id: String
  var created: Int64
  var secret: Data
  var profile: Data
  func signing() throws -> Curve25519.Signing.PrivateKey {
    try Curve25519.Signing.PrivateKey(rawRepresentation: secret)
  }
}
private struct Vault {
  private let query: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "com.orbit.controlcenter.mobile.alpha",
    kSecAttrAccount as String: "orbit-identity-v1"
  ]
  private func file() throws -> URL {
    var folder = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try folder.setResourceValues(values)
    return folder.appendingPathComponent("orbit.profile")
  }
  func identity() throws -> Credentials {
    var get = query
    get[kSecReturnData as String] = true
    var result: CFTypeRef?
    let status = SecItemCopyMatching(get as CFDictionary, &result)
    if status == errSecSuccess, let data = result as? Data {
      return try JSONDecoder().decode(Credentials.self, from: data)
    }
    let path = try file()
    guard status == errSecItemNotFound, !FileManager.default.fileExists(atPath: path.path) else { throw Failure.invalid }
    let credential = Credentials(id: UUID().uuidString.lowercased(), created: Int64(Date().timeIntervalSince1970*1000),
      secret: Curve25519.Signing.PrivateKey().rawRepresentation, profile: SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) })
    var save = query
    save[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    save[kSecValueData as String] = try JSONEncoder().encode(credential)
    guard SecItemAdd(save as CFDictionary, nil) == errSecSuccess else { throw Failure.invalid }
    return credential
  }
  func load() throws -> String? {
    let path = try file()
    guard FileManager.default.fileExists(atPath: path.path) else { return nil }
    let box = try AES.GCM.SealedBox(combined: Data(contentsOf: path))
    let data = try AES.GCM.open(box, using: SymmetricKey(data: identity().profile))
    guard let profile = String(data: data, encoding: .utf8) else { throw Failure.invalid }
    return profile
  }
  func save(_ text: String) throws {
    guard text.utf8.count < 524288,
          let data = try AES.GCM.seal(Data(text.utf8), using: SymmetricKey(data: identity().profile)).combined else { throw Failure.invalid }
    try data.write(to: file(), options: [.atomic, .completeFileProtection])
  }
  func reset() throws {
    let path = try file()
    if FileManager.default.fileExists(atPath: path.path) { try FileManager.default.removeItem(at: path) }
    let status = SecItemDelete(query as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.invalid }
  }
}

private final class Link: NSObject, URLSessionWebSocketDelegate, @unchecked Sendable {
  private struct Endpoint: Decodable { let host: String; let port: Int; let certificate: String; let fingerprint: String }
  private let root: SecCertificate
  private let pin: String
  private let url: URL
  private var session: URLSession?
  private var task: URLSessionWebSocketTask?
  private var ready = false
  private var ended = false
  private var queued = 0
  var event: ((String,String) -> Void)?
  init(_ raw: String) throws {
    guard raw.utf8.count <= 3500 else { throw Failure.invalid }
    let e = try JSONDecoder().decode(Endpoint.self, from: Data(raw.utf8))
    let a = e.host.components(separatedBy: ".").compactMap { UInt8($0) }
    guard a.count == 4, a.map({ String($0) }).joined(separator: ".") == e.host,
      (a[0] == 10 || a[0] == 172 && (16...31).contains(a[1]) || a[0] == 192 && a[1] == 168 || a[0] == 100 && (64...127).contains(a[1])),
      (1024...65535).contains(e.port), e.fingerprint.count == 64,
      let anchor = SecCertificateCreateWithData(nil, try decode(e.certificate) as CFData),
      let u = URL(string: "wss://\(e.host):\(e.port)/api/v1/ws") else { throw Failure.invalid }
    root = anchor
    pin = e.fingerprint
    url = u
    super.init()
  }
  func start() {
    let c = URLSessionConfiguration.ephemeral
    c.tlsMinimumSupportedProtocolVersion = .TLSv13
    c.timeoutIntervalForRequest = 12
    c.httpCookieStorage = nil
    c.urlCredentialStorage = nil
    c.urlCache = nil
    let s = URLSession(configuration: c, delegate: self, delegateQueue: .main)
    session = s
    task = s.webSocketTask(with: url)
    task?.maximumMessageSize = 16384
    task?.resume()
    DispatchQueue.main.asyncAfter(deadline: .now()+14) { [weak self] in
      if self?.ready == false { self?.stop() }
    }
  }
  func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
    let s = challenge.protectionSpace
    guard s.authenticationMethod == NSURLAuthenticationMethodServerTrust, s.host == url.host,
          let trust = s.serverTrust,
          SecTrustSetNetworkFetchAllowed(trust, false) == errSecSuccess,
          SecTrustSetAnchorCertificates(trust, [root] as CFArray) == errSecSuccess,
          SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess,
          SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, "orbit.local" as CFString)) == errSecSuccess,
          SecTrustEvaluateWithError(trust, nil),
          let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate], let leaf = chain.first,
          SHA256.hash(data: SecCertificateCopyData(leaf) as Data).map({ String(format:"%02x", $0) }).joined() == pin
    else { completionHandler(.cancelAuthenticationChallenge,nil); stop("certificate"); return }
    completionHandler(.useCredential,URLCredential(trust: trust))
  }
  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil); stop() }
  func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol proto: String?) {
    guard !ended, proto == nil else { stop(); return }
    ready = true
    event?("ready","")
    receive()
  }
  func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didCloseWith code: URLSessionWebSocketTask.CloseCode, reason: Data?) { stop() }
  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) { stop() }
  private func receive() {
    task?.receive { [weak self] result in
      DispatchQueue.main.async {
        guard let link = self, !link.ended else { return }
        guard case .success(.string(let text)) = result, text.utf8.count <= 16384 else { link.stop(); return }
        link.event?("message",text)
        link.receive()
      }
    }
  }
  func send(_ text: String) {
    guard ready, !ended, text.utf8.count <= 16384, queued < 4 else { stop(); return }
    queued += 1
    task?.send(.string(text)) { [weak self] error in
      DispatchQueue.main.async {
        self?.queued -= 1
        if error != nil { self?.stop() }
      }
    }
  }
  func stop(_ reason: String = "offline") {
    if ended { return }
    ended = true
    task?.cancel(with: .goingAway, reason: nil)
    session?.invalidateAndCancel()
    event?(ready ? "close" : reason,"")
    event = nil
  }
}

@objc(OrbitNative) final class OrbitNative: RCTEventEmitter {
  private let vault = Vault()
  private var links = [String: Link]()
  private let network = NWPathMonitor()
  private var observing = false
  private var scanResult: RCTPromiseResolveBlock?
  private var dimmer: UIView?
  override static func requiresMainQueueSetup() -> Bool { true }
  override func supportedEvents() -> [String]! { ["orbitNetwork","orbitSocket"] }
  override func startObserving() {
    observing = true
    network.pathUpdateHandler = { [weak self] path in
      if self?.observing == true { self?.sendEvent(withName:"orbitNetwork",body:path.status == .satisfied) }
    }
    network.start(queue:.main)
  }
  override func stopObserving() { observing = false }
  override func invalidate() {
    network.cancel()
    DispatchQueue.main.async { self.stopAll(); self.restorePanel() }
    super.invalidate()
  }
  private func stopAll() { Array(links.values).forEach { $0.stop() } }
  @objc func uuid() -> String { UUID().uuidString.lowercased() }
  @objc func nonce() -> String { SymmetricKey(size:.bits256).withUnsafeBytes { encode(Data($0)) } }
  @objc func identity(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do {
      let c = try vault.identity()
      let key = try c.signing().publicKey.rawRepresentation
      let fields: [String:Any] = ["id":c.id,"key":encode(spki + key),"created":c.created]
      resolve(String(data:try JSONSerialization.data(withJSONObject:fields),encoding:.utf8))
    } catch { reject("storage","Identity unavailable",nil) }
  }
  @objc func sign(_ text: String, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do {
      guard text.utf8.count <= 1024, text.hasPrefix("[\"ORBIT Connect\",1,\"pair\",") || text.hasPrefix("[\"ORBIT Connect\",1,\"resume\",") else { throw Failure.invalid }
      resolve(encode(try vault.identity().signing().signature(for:Data(text.utf8))))
    } catch { reject("sign","Invalid proof",nil) }
  }
  @objc func verify(_ key: String, text: String, signature: String, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do {
      guard key.count == 59, signature.count == 86, text.utf8.count <= 1024 else { throw Failure.invalid }
      let data = try decode(key)
      guard data.starts(with: spki) else { throw Failure.invalid }
      let pub = try Curve25519.Signing.PublicKey(rawRepresentation:data.dropFirst(spki.count))
      resolve(pub.isValidSignature(try decode(signature),for:Data(text.utf8)))
    } catch { resolve(false) }
  }
  @objc func load(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { resolve(try vault.load()) } catch { reject("storage","Profile unavailable",nil) }
  }
  @objc func store(_ text: String, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { try vault.save(text); resolve(true) } catch { reject("storage","Could not save",nil) }
  }
  @objc func reset(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    DispatchQueue.main.async { self.stopAll() }
    do { try vault.reset(); resolve(true) } catch { reject("storage","Reset failed",nil) }
  }
  @objc func open(_ id: String, endpoint: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      do {
        guard self.links.count < 4, self.links[id] == nil else { throw Failure.invalid }
        let link = try Link(endpoint)
        self.links[id] = link
        link.event = { [weak self] kind, raw in
          if kind == "ready" { resolve(true); return }
          if kind != "message" { self?.links.removeValue(forKey:id) }
          if kind == "offline" || kind == "certificate" { reject(kind,"Connection failed",nil); return }
          self?.sendEvent(withName:"orbitSocket",body:["id":id,"kind":kind,"raw":raw])
        }
        link.start()
      } catch { reject("certificate","Invalid peer",nil) }
    }
  }
  @objc func send(_ id: String, text: String) { DispatchQueue.main.async { self.links[id]?.send(text) } }
  @objc func close(_ id: String) { DispatchQueue.main.async { self.links[id]?.stop() } }
  @objc func phone(_ resolve: @escaping RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      let device = UIDevice.current
      let prior = device.isBatteryMonitoringEnabled
      device.isBatteryMonitoringEnabled = true
      defer { device.isBatteryMonitoringEnabled = prior }
      let p = self.network.currentPath
      let link = p.status != .satisfied ? "Offline" : p.usesInterfaceType(.wifi) ? "Wi-Fi" : p.usesInterfaceType(.cellular) ? "Cellular" : p.usesInterfaceType(.wiredEthernet) ? "Ethernet" : "Other"
      var info: [String:Any] = ["model":device.model,"version":device.systemVersion,"app":"2.0.0-alpha.3","network":link]
      if device.batteryLevel >= 0 { info["battery"] = Double(device.batteryLevel)*100 }
      if device.batteryState != .unknown { info["charging"] = device.batteryState == .charging }
      let home = URL(fileURLWithPath:NSHomeDirectory())
      info["storage"] = (try? home.resourceValues(forKeys:[.volumeAvailableCapacityKey]))?.volumeAvailableCapacity
      switch ProcessInfo.processInfo.thermalState {
      case .nominal: info["thermal"] = "Nominal"
      case .fair: info["thermal"] = "Fair"
      case .serious: info["thermal"] = "Serious"
      case .critical: info["thermal"] = "Critical"
      @unknown default: break
      }
      resolve(info)
    }
  }
  private func restorePanel() {
    UIApplication.shared.isIdleTimerDisabled = false
    dimmer?.removeFromSuperview()
    dimmer = nil
  }
  @objc func panel(_ enabled: Bool, awake: Bool, dim: Bool) {
    DispatchQueue.main.async {
      self.restorePanel()
      UIApplication.shared.isIdleTimerDisabled = enabled && awake
      if enabled && dim, let view = RCTPresentedViewController()?.view {
        let cover = UIView(frame:view.bounds)
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.isUserInteractionEnabled = false
        cover.backgroundColor = UIColor.black.withAlphaComponent(0.55)
        view.addSubview(cover)
        self.dimmer = cover
      }
    }
  }
  @objc func notify(_ event: String) {
    guard ["Pairing approved","Pairing rejected","Connection lost","Connection failed","Access revoked","Monitoring alert","Monitoring recovered"].contains(event) else { return }
    let center = UNUserNotificationCenter.current()
    center.requestAuthorization(options:[.alert,.sound]) { ok,_ in
      guard ok else { return }
      let content = UNMutableNotificationContent()
      content.title = "ORBIT"
      content.body = event
      center.add(UNNotificationRequest(identifier:event,content:content,trigger:nil))
    }
  }
  @objc func scan(_ resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    AVCaptureDevice.requestAccess(for:.video) { granted in
      DispatchQueue.main.async {
        guard #available(iOS 16.0,*), granted, self.scanResult == nil, DataScannerViewController.isSupported,
          DataScannerViewController.isAvailable, let host = RCTPresentedViewController() else {
          reject("camera","Manual pairing available",nil); return
        }
        let scanner = DataScannerViewController(recognizedDataTypes:[.barcode(symbologies:[.qr])],recognizesMultipleItems:false)
        scanner.delegate = self
        self.scanResult = resolve
        host.present(scanner,animated:true) {
          scanner.presentationController?.delegate = self
          do { try scanner.startScanning() } catch { self.finishScan(nil); scanner.dismiss(animated:true) }
        }
      }
    }
  }
  fileprivate func finishScan(_ text: String?) {
    scanResult?(text)
    scanResult = nil
  }
}
@available(iOS 16.0,*)
extension OrbitNative: DataScannerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { finishScan(nil) }
  func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
    for item in addedItems {
      if case .barcode(let code) = item, let text = code.payloadStringValue, text.utf8.count <= 5000 {
        dataScanner.stopScanning()
        dataScanner.dismiss(animated:true) { self.finishScan(text) }
        return
      }
    }
  }
}
