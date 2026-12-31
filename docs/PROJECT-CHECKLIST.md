# CloudLink PC — Master Project Checklist

यह मुख्य और एकमात्र कार्य-सूची है। हर काम इसी सूची में ट्रैक होगा ताकि एक ही काम दोबारा न किया जाए।

## स्थिति का अर्थ
- [x] कोड में लागू है; इसका अर्थ production में सफल परीक्षण होना नहीं है।
- [~] आंशिक रूप से लागू है या बाहरी सेवा/डेटाबेस पर निर्भर है।
- [ ] बाकी है। क्रमांक अगला काम करने का क्रम बताता है।
- किसी item को [x] तभी करें जब उसका code और संबंधित परीक्षण/स्वीकृति मानदंड पूरा हो। केवल UI या placeholder को वास्तविक सुविधा न मानें।

## A. मौजूदा ऐप और अकाउंट — स्रोत में लागू

- [x] Next.js 15 एप्लिकेशन और responsive, Hindi-first workspace आधार
- [x] अकाउंट रजिस्ट्रेशन और लॉगिन
- [x] bcrypt से password hash
- [x] सुरक्षित HTTP-only session cookies और server-side session storage
- [x] प्रोफाइल नाम अपडेट
- [x] वर्तमान पासवर्ड सत्यापन के साथ पासवर्ड बदलना
- [x] दूसरे डिवाइस के sessions देखना और revoke करना
- [x] पासवर्ड बदलने पर अन्य sessions revoke करना
- [x] लॉगआउट
- [x] Prisma data model और PostgreSQL integration foundation
- [x] मशीन कॉन्फिगरेशन create/edit/delete
- [x] मशीन कॉन्फिगरेशन duplicate
- [x] मशीन कॉन्फिगरेशन search/filter/sort
- [x] मशीन की saved configuration details और copy ID
- [x] Dashboard machine list no-cache refresh और loading/error feedback
- [x] Dashboard status summary database से पढ़ना; नकली provider status नहीं
- [x] Usage records foundation और provider-sourced records display
- [x] Usage refresh तथा loading/error feedback
- [x] Health endpoint app health और running cloud computer में अंतर बताता है
- [~] 01. पूरे dashboard का automated और manual functional test — CI validation workflow जोड़ा गया है; पहला GitHub Actions run और वास्तविक functional/E2E परीक्षण अभी बाकी हैं।
- [ ] 02. Dashboard responsive layout, accessibility और bug-fix pass

## B. मशीन और रिमोट डेस्कटॉप ऐप-साइड

- [x] Provider adapter contract का आधार
- [x] बिना provider के machine start/stop को सुरक्षित रूप से अस्वीकार करना
- [x] Machine-scoped authenticated remote gateway session request
- [x] Machine ownership और READY/CONNECTED status checks
- [x] Short-lived session response और no-store headers
- [x] Browser WebRTC negotiation client
- [x] केवल प्राप्त remote video track render करने की व्यवस्था
- [x] Pointer/keyboard events को input data channel पर भेजना
- [x] Data-channel readiness अलग से track करना
- [x] Input send failure feedback और bounded input queue
- [x] Pointer capture release और held-input cleanup
- [x] Connection attempt generation guard और stale session cleanup
- [x] WebRTC negotiation timeout
- [x] Video track/playback/buffering/end state feedback
- [x] Session expiry display और client-side expiry cleanup
- [x] Disconnect और best-effort session revocation
- [x] Reconnect पर पुराना peer बंद करके नया session माँगना
- [x] Session response expiry और STUN/TURN URL validation
- [x] Adaptive desktop resizing
- [x] Mobile touch pointer mapping और on-screen text keyboard
- [x] Virtual navigation/modifier keys
- [x] Fullscreen control का client-side आधार
- [x] Optional remote audio playback preference
- [x] Workspace fit/native mode और local browser preferences
- [x] Picture-in-Picture support जहाँ browser अनुमति दे
- [ ] 03. Workspace controls की end-to-end testing और UX bug fixes
- [ ] 04. Resolution और display-scale settings का वास्तविक remote OS integration
- [ ] 05. Keyboard layout/language selection
- [ ] 06. Secure clipboard copy/paste
- [ ] 07. Audio/microphone permissions और remote audio testing
- [ ] 08. Multi-monitor handling
- [ ] 09. Mobile touch, rotation और small-screen testing
- [ ] 10. Workspace session/activity history और user-visible diagnostics

## C. File Manager

- [x] File Manager interface foundation
- [x] Authenticated per-user folder model
- [x] Root और nested folders create करना
- [x] Folder list और hierarchy navigation
- [x] Folder rename
- [x] Child folders रहते हुए deletion रोकना
- [x] Empty folder safely delete करना
- [x] Account-scoped file metadata model
- [x] Authenticated file metadata inventory API
- [x] Current folder में bounded file-name search
- [x] MIME category filtering
- [x] Incremental loading के साथ bounded pagination
- [x] Account-wide metadata count और metadata byte-total
- [x] File metadata rename
- [x] File metadata को owned folder/root में move करना
- [x] स्पष्ट metadata-only behavior के साथ metadata delete
- [x] Folder API ownership checks
- [ ] 11. वास्तविक storage adapter architecture और provider-neutral interface
- [ ] 12. Persistent object storage connection और credentials सुरक्षा
- [ ] 13. वास्तविक file upload endpoint, validation और size limits
- [ ] 14. वास्तविक file download/open endpoint और short-lived authorization
- [ ] 15. Physical file/folder copy और move
- [ ] 16. Physical object delete और orphan cleanup
- [ ] 17. वास्तविक object size और storage usage reporting
- [ ] 18. Stored objects की ownership/permission isolation और security tests
- [ ] 19. Interrupted upload/download retry और progress feedback
- [ ] 20. File Manager end-to-end tests

## D. मशीन प्रबंधन और डेटा सुरक्षा

- [ ] 21. Machine rename और organization/tags
- [ ] 22. Machine status/activity history
- [ ] 23. Restart operation
- [ ] 24. Snapshot support
- [ ] 25. Backup/restore workflow
- [ ] 26. Machine delete से पहले data-protection confirmation और safeguards
- [ ] 27. वास्तविक provider resource usage details

## E. अकाउंट और एप्लिकेशन सुरक्षा

- [ ] 28. Email verification
- [ ] 29. Password recovery/reset flow
- [ ] 30. Login attempt limits और abuse protection
- [ ] 31. API rate limiting
- [ ] 32. CSRF/origin और request security review
- [ ] 33. Account activity/audit log
- [ ] 34. Account और personal data deletion workflow
- [ ] 35. Additional security verification जहाँ आवश्यक हो
- [ ] 36. Dependency, secret-handling और tenant-isolation security review

## F. वास्तविक Cloud Infrastructure — ऐप-साइड पूरा होने के बाद

- [ ] 37. उपयुक्त compute provider का चयन और लागत/क्षमता मूल्यांकन
- [ ] 38. वास्तविक provider adapter: provision/status/start/stop/terminate
- [ ] 39. Linux VM provisioning और lifecycle
- [ ] 40. Windows VM support, licensing और lifecycle
- [ ] 41. Secure Linux machine agent और one-time enrollment
- [ ] 42. Remote desktop gateway का वास्तविक server implementation
- [ ] 43. Gateway authentication, origin restrictions और session revocation
- [ ] 44. वास्तविक display capture और video streaming pipeline
- [ ] 45. Remote OS तक keyboard/mouse input processing
- [ ] 46. STUN/TURN deployment और short-lived TURN credentials
- [ ] 47. Persistent storage service और real file transfer integration
- [ ] 48. Server stop/restart/recovery automation
- [ ] 49. Infrastructure monitoring, health alerts और logs
- [ ] 50. Real CPU/RAM/GPU/disk/network metrics

## G. Billing, Admin और Launch

- [ ] 51. Provider-sourced metering और usage reconciliation
- [ ] 52. Pricing rules और usage-based billing
- [ ] 53. Plans/packages और limits
- [ ] 54. Payment gateway integration
- [ ] 55. Invoice, payment history, refund और reconciliation
- [ ] 56. Admin panel और role-based access
- [ ] 57. Support/complaint workflow
- [ ] 58. Load, performance, security और disaster-recovery tests
- [ ] 59. Production deployment, secrets, database migration और backups
- [ ] 60. Final launch checklist और end-to-end acceptance test

## जरूरी तकनीकी सच्चाई और रोक

- GitHub source code अपने-आप cloud computer/VM उपलब्ध नहीं कराता।
- Machine configurations अभी saved requests हैं; इन्हें वास्तविक allocated CPU/RAM न बताएं।
- File metadata का size physical cloud storage का उपयोग नहीं है।
- Remote desktop client/gateway contract मौजूद होना वास्तविक remote screen का प्रमाण नहीं है।
- Provider, gateway और storage उपलब्ध/verified होने तक machine start, upload, download, billing या usage को सफल न दिखाएँ।
- कोई demo/fake CPU, RAM, speed, file, stream, bill या success state नहीं जोड़नी है।
- कोई billable infrastructure user की स्पष्ट मंजूरी के बिना create नहीं करना है।

## कार्य करने का नियम

1. अगला काम हमेशा सबसे कम क्रमांक वाला ऐसा [ ] item होगा जिसकी dependency पूरी है।
2. काम शुरू करने से पहले codebase में जाँचें कि वह पहले से implement तो नहीं है।
3. एक बार पूरा हुआ item दोबारा implement न करें؛ जरूरत हो तो केवल test/fix करें और उसी item पर दर्ज करें।
4. [x] तभी लगाएँ जब implementation और acceptance test दोनों पास हों। External provider unavailable हो तो [~] रखें और blocker लिखें।
5. हर commit इसी `main` branch पर हो؛ ہر بار اس فہرست کو اسی commit میں اپڈیٹ کریں۔
6. ہر مرحلے کے بعد اسی فہرست کو دوبارہ پڑھ کر اگلا نمبر منتخب کریں۔
7. कोई feature हटाना या मौजूदा layout तोड़ना नहीं; बदलाव backward-compatible रखें।
8. अभी app-side items 01–36 पर काम करें। Infrastructure items 37 onward बाद में, provider चुनने और मंजूरी के बाद करें।

## वर्तमान सत्यापन स्थिति

`.github/workflows/validation.yml` जोड़ा गया है। यह Node.js 20 पर dependency install, Prisma client generation, ESLint, TypeScript type-check और production build चलाएगा; CI में provider बंद रहेगा और केवल CI के लिए placeholder database URL/secret होंगे। पहला workflow run अभी परिणाम नहीं दे चुका है, इसलिए item 01 को [~] रखा गया है। Automated Dashboard interaction/E2E और manual browser/device acceptance tests अभी बाकी हैं। ऊपर के [x] source implementation दर्शाते हैं, production readiness नहीं।
