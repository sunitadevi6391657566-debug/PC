# CloudLink PC — Master Work Checklist

Status key: `[ ]` not done · `[~]` in progress / partial · `[x]` implemented in source (not automatically production-tested).

## 1. Existing application and dashboard
- [x] Account registration and login
- [x] Profile update and password change
- [x] Log out other devices
- [x] Create machine configuration
- [x] Edit/delete machine configuration
- [x] Search/filter/sort machine configurations
- [x] View configuration details
- [x] Duplicate machine configuration
- [x] Usage/billing records foundation (provider-sourced records only)
- [ ] Full dashboard test and bug fixes

## 2. File manager and file transfer
- [~] Main file manager interface (folder management is live in source; file operations await storage)
- [x] Create folders, including nested folders
- [x] List folders and navigate folder hierarchy
- [x] List registered file metadata from the authenticated account
- [ ] List actual stored files after storage adapter is connected
- [ ] Open/download files
- [ ] Upload files
- [x] Rename folders
- [x] Delete empty folders safely
- [x] Rename registered file metadata
- [x] Move registered file metadata between owned folders and the root folder
- [x] Delete registered file metadata with explicit metadata-only behavior
- [ ] Copy/move physical files and folders
- [x] Search file names within the current folder (authenticated, bounded query)
- [x] Filter registered files by MIME category
- [x] Bounded file-list pagination with incremental loading
- [x] Show account-wide registered file count and metadata-size total
- [ ] File size and storage usage from actual stored objects
- [x] Per-account ownership checks for folder APIs
- [x] File metadata is scoped to the authenticated account
- [ ] Secure file permissions/ownership for stored objects
- [x] Provider-neutral file metadata schema and authenticated inventory API
- [ ] Persistent storage adapter
- [ ] Real file transfer endpoints

## 3. Cloud workspace controls
- [ ] Workspace settings
- [ ] Screen resolution control
- [ ] Display scale control
- [ ] Fullscreen/window testing
- [ ] Keyboard layout/language options
- [ ] Clipboard copy/paste
- [ ] File transfer controls
- [ ] Audio/microphone settings
- [ ] Multi-monitor foundation
- [ ] Mobile touch improvements

## 4. Computer management
- [ ] Rename/organize machines beyond current configuration editor
- [ ] Status/activity history
- [ ] Real provider start/stop integration
- [ ] Restart
- [ ] Snapshots
- [ ] Backup/restore
- [ ] Protect data before deletion
- [ ] Actual resource usage details

## 5. Account and security
- [ ] Email verification
- [ ] Password recovery
- [ ] Login attempt limits
- [ ] API rate limiting
- [ ] CSRF and request security review
- [ ] Activity log
- [ ] Account/data deletion
- [ ] Additional security verification

## 6. Real cloud computer infrastructure (later, after app-side work)
- [ ] Compute provider integration
- [ ] Linux provisioning
- [ ] Windows support and licensing
- [ ] Linux machine agent
- [ ] Remote desktop gateway
- [ ] Actual WebRTC screen/input pipeline
- [ ] TURN/network infrastructure
- [ ] Persistent storage service
- [ ] Real file transfer
- [ ] Server stop/restart/recovery
- [ ] Monitoring/health

## 7. Billing and launch
- [ ] Usage-based billing
- [ ] Plans/packages
- [ ] Payment gateway
- [ ] Invoices/payment history
- [ ] Admin panel
- [ ] Support/complaints
- [ ] Load/security testing
- [ ] Production deployment
- [ ] Launch checks

## Current implementation note
The workspace folder and file-metadata features are implemented in the application source and use PostgreSQL via Prisma. File search and MIME-category filtering run against the authenticated user's current folder. The file-count and byte-total summary aggregates only metadata rows for the authenticated account; it is not a measure of physical cloud storage. Before deployment, the operator must apply the updated Prisma schema to the configured database. File rename and move update only database metadata. Delete removes only the database metadata record; it does not claim to delete a physical object. File bytes are not stored or transferred yet: no sample files or fake upload/download success are shown. A real persistent storage adapter and transfer endpoints are still required.

## Validation status
No automated build, lint, or integration test has been run for the latest source changes. GitHub Actions did not report a workflow run for the latest file-manager commits. Source implementation checkmarks must not be interpreted as production verification.
