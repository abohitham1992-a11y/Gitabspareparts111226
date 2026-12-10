# Project memory

## Product intent & audience

- Electric spare parts management system (نظام إدارة قطع غيار كهربائية), bilingual Arabic/English UI with working language toggle; user communicates in Arabic.
- Audience: internal/ops users managing inventory, purchase orders, suppliers.
- Shared workspace model (no per-user accounts in practice); features assume all users see the same data.

## Brand personality & voice

- Business/ops tool; UI copy in both Arabic and English (RTL/LTR aware), including notifications and log detail messages.

## Visual design & UX direction

- vite-react template; Tailwind classes, lucide-react icons, `@/` alias per `.bolt/prompt`.
- Pages: Dashboard, Spare Parts, Smart Search, Purchase Order Tracking, Import/Export, User Management, Notifications, SAP Integration (real, replaced "قريباً" placeholder). Remaining placeholder: Settings.
- Notifications UX: full activity page with icons, relative timestamps (الآن، قبل ساعة…), refresh and pagination; bell popup with latest 8; sidebar shows total count; custom CSS positions popup within top bar.
- Image search: upload/camera buttons, results ranked by similarity %, mobile-responsive.
- SAP Integration page layout: connection status card (متصل/غير مُعد + last sync time/result) on top; settings form (base URL must be https, OData path, client ID, secret stored server-side and never re-shown — only "محفوظ"); sync scope/field-mapping section with checkboxes (materials, stock quantities, storage locations, purchase orders) and auto-sync schedule (hourly/daily); "مزامنة الآن" manual trigger with success/failure feedback; sync log table of last 30 runs (start time, trigger type manual/scheduled, result, received/created/updated counts, message).

## Decisions, constraints & rationale

- Stack includes Supabase (spare-parts tables, auth/login) plus deployed backend functions for AI assistant/chat and SAP integration.
- SAP integration: settings and sync logs accessed only via the backend function; API secret kept server-side, not exposed in UI. Incoming records matched by material number; standard SAP OData field names predefined (Material, ProductDescription, StorageLocation, PurchaseOrder…). Manual sync pulls from SAP and updates parts and purchase orders directly.
- Visual search is client-side in-browser; search images not saved; camera capture uses phone camera directly.
- Notifications: shared `activity_log` table + DB triggers auto-log part create/update/delete (image attach/remove as "إرفاق صورة"/"إزالة الصورة"), purchase-order events (create/status change/delete), and logins. Login events rate-limited to once per 30 min per device. Update logs include change details ("الكمية 5 ← 9", price/importance/location) in both languages.
- Import/Export: bulk image upload matched by filename (SAP number → part number → part name, e.g. `100001.jpg`), Excel import with per-row preview, Excel export including image URL.
- Build passes with no errors; trigger logging tested end-to-end and test data cleaned up.

## Open questions & assumptions

- Remaining gap: Settings page (last placeholder).
- SAP integration built but not yet connected to a real S/4HANA server; needs client's SAP admin to provide base URL, OData path, and OAuth client ID/secret. Real sync untested.
- Assumption: client-side visual matching suffices; backend/AI image matching may be considered if accuracy is insufficient.
- Filename-to-SAP matching assumed reliable; bulk image upload results not confirmed in practice.
- Notifications are global (shared workspace, no accounts); may need per-user scoping if real accounts are introduced.