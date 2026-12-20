# Test an ORBIT Connect link

Use only your own authorized devices. No account, hosted service or public port is needed. This development client keeps a temporary identity in memory. Closing the terminal loses its key. Revoke and remove unused test entries. Use **Devices → Quick share** for the existing phone web workspace. Its QR format is independent.

## Loopback on Windows x64

1. From the repo root with Node 24 and the locked dependencies, open a terminal and run `npm run dev`. You can also launch the unsigned private Windows build after verifying its provenance. A development build uses a different profile from the packaged app.
2. In another terminal in the same checkout, run `npm run connect:client`. Wait until it prompts for an invitation. Input is hidden. Keep the terminal open. The client has read-only interactive commands.
3. Open **Devices → Connected Devices** in ORBIT. Leave **This computer** selected. The default TCP port is 47832. If it is in use, select another unused port under **Network & privacy settings**. Click **Enable access → Pair new device → Manual pairing code**.
4. Copy the complete JSON into the waiting prompt and press Enter within the expiration period. Do not use a command argument, chat, issue, external scanner or shared clipboard. Clear clipboard data afterward. QR is for a compatible scanner in a future client.
5. Check the name and the two groups of five characters on both screens. Reject mismatches. Select **Read system metrics** and optionally **View device & capabilities**. Choose **Approve device** and confirm the native prompt. A new card must show Connected.
6. Type `watch` and press Enter for CPU and RAM samples. `stop` ends updates. `read` requests one aggregate snapshot. `features` lists current capabilities with device access. The client never prints bearer credentials or private keys.
7. Choose **Disable access** when finished. Closing ORBIT, locking Windows or sleeping also closes the listener. Unlocking and restarting do not automatically re-enable access.

## Personal test sequence

| Stage | Actions and expected evidence |
| --- | --- |
| 1. Loopback | Follow the steps above. Also try Cancel or let a code expire. No peer should be added |
| 2. Trusted LAN | Stop the listener. Select the exact local IPv4 adapter, enable **Allow local network**, and approve the Windows prompt in ORBIT. On a second owner-controlled computer with the same source and dependencies run the client and use a new invitation over a private channel. Verify the code and a live read. Do not use a guest or public network |
| 3. Two clients | Keep the first approved client running. Pair a second terminal with its own invitation and independent grants. Verify distinct cards and simultaneous readings. A second process on one computer tests concurrency only |
| 4. Private network | Only if already installed and approved, confirm the private adapter and peer in your VPN administration UI. Select its 100.64.0.0/10 address, enable **Allow private network** and explicitly approve. This range can also be carrier NAT. See [Tailscale addresses](https://tailscale.com/kb/1015/100.x-addresses). IP membership alone gives no ORBIT rights |
| 5. Different networks | With both authorized endpoints on that private network, place the controller on a different Internet connection. Repeat pairing and reading. For later native phone testing, use the approved private network on mobile data with Wi-Fi off. The current PWA cannot act as this controller |
| 6. Interruption | Enter `drop` while watching. Observe reconnect, reauthentication and a new sample without a repeated command. After intentional Disconnect, use `resume` in the same terminal. If the host address changed, remove the old entry and pair again |
| 7. Revocation | Revoke access on the desktop, then try `resume`. Expect Revoked. Remove the entry and re-pair explicitly |
| 8. Restriction | Approve zero grants. Both `read` and `features` must fail. Grant metrics only and repeat. Revoke that scope while watching. Updates must cease and the other peer must be unaffected |

If Windows Firewall blocks the test, prefer loopback. For a trusted private network only, the device owner or administrator can restrict inbound TCP to the selected application, adapter, port, private profile and known peer address. Remove the exception after testing. Avoid public profiles, router forwarding, global firewall exceptions, TLS overrides and automatic VPN installation. Check clocks, listener port, adapter, invitation lifetime and session limit first. No network configuration is changed by ORBIT.

For automation run `npm test`, both production builds, `npm run test:devices` and `npm run test:connect-performance`. The isolated Electron harness simulates owner prompts only in its disposable test process. It uses real local TLS, encrypted storage, a live monitoring cache and read-only operations. Hardware writes are simulated in unit tests. Physical LAN, mobile, private-network, real volume, supported brightness and playback controls need separate owner testing.
