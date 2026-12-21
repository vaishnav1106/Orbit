# ORBIT development

- The desktop and web workspace share the root npm lockfile. The independently installed React Native Android and iOS project is in apps/mobile with its own lockfile. Use the matching npm ci for each.
- Preserve the v1 schema and test both endpoints when changing packages/protocol or packages/sdk. Keep Node adapters out of Metro. Mobile keys live behind the Kotlin and Swift bridges. The desktop owns grants and native execution.
- Run npm test and npm run build at the root. Verify the existing web application with npm run build:mobile and npm run test:devices. For Android use npm --prefix apps/mobile run typecheck and npm --prefix apps/mobile test, then the Gradle tasks in the mobile guide.
- Never commit local profiles, SDK paths, invitation payloads, credentials, signing material, artifacts or private logs. Test hardware writes through mocks. Do not publish or push without owner approval.
- Keep new monitoring reads under the shared scheduler. Keep user identifiers, network addresses, process names and raw monitoring data out of test logs. Add scope and redaction tests for new fields.
- Run npm run test:monitor after building, npm run test:history for the synthetic database fixture and npm --prefix apps/mobile run bundle:ios for Metro. Native iOS verification requires an approved Mac. Record native builds separately from bundle and simulated tests.
