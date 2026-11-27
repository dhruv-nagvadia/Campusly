# 19. Document upload (parent)

Flow folder: `10-enquiry-registration-admission` | Brief: `0-requirements.md` | SRS: Phases 15 | Surface: parent mobile web page (390 x 844), no sidebar

Role: Parent

## Purpose
Show which documents are needed and upload photos from the phone.

## Entry and exit
- Comes from: link in WhatsApp after registration
- Goes to: back to list

## Fields and content
- Child and class, list of documents with status (Missing, Uploaded, Verified, Rejected with reason), Upload per row (camera or file)

## Rules and validation
- JPG, PNG, PDF up to 5 MB
- Rejected shows the school reason
- Verified cannot be replaced

## States to draw
List, Uploading, Rejected, All uploaded.

## Locked fields
- Verified rows: Disabled replace

## Exact copy
- Documents needed
- Upload
- Verified
- Rejected: <reason>

## Components
List item, file upload, badge, progress bar, alert.

## Research notes
Brief sections 3 to 9; SRS Phases 14 and 15.

## Built (2026-10-18)
Route `/admission/documents/:token` (open; the application token), page `src/features/admissions/public/PublicDocumentsPage.tsx`. Title "Documents needed"; child, class and application number; progress "n of m required papers uploaded"; each paper has its status (Missing, Uploaded, Verified, Rejected), the file name, and a full-width Upload button (camera or file on a phone; JPG, PNG or PDF up to 5 MB, checked before sending). A rejected paper shows "Rejected: <school reason>" and can be uploaded again; a verified paper says it cannot be replaced. Banners: "All papers are uploaded" and how many required papers are still to upload; when the application is closed or the school is frozen uploads are off with the reason. A link "See the admission offer" appears once an offer exists. Wrong link: "This link is not valid. Ask the school for a new link.". Questions: QD8.
