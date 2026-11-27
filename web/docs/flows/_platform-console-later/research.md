# Platform admin console (software-owner / super admin): research and screen plan

Audience: the people who run the SaaS (not school staff). Surface: desktop web, 1440 wide. Requirements checklist: `requirements-map.md` in this folder.

## What the research says (sources at the bottom)

1. **Tenant management is the core.** A super admin sees every tenant, can add, deactivate or delete one, and manages other admins. Each school is an isolated tenant with its own data, users and settings.
2. **Tenant lifecycle is a flow, not a toggle.** Provision (tenant ID, default roles, first admin, subscription, feature-flag defaults) → active → suspended (reversible, data retained, login blocked on every request) → offboarding (full export, signed link for 30 days, 30-day hold, then erase) with evidence of each step.
3. **Subscription control.** Open a school to see plan, billing history, next billing date and spend; change plan, start or extend a trial, cancel; track MRR; upgrades and downgrades.
4. **Support tooling.** Time-limited impersonation of a school admin, fully logged and visible in the audit log of the tenant that was entered. Ban/unban users.
5. **Session and access control.** Revoke sessions and tokens centrally; idle timeout, absolute session lifetime, max concurrent sessions, force re-login; MFA (TOTP) for every admin; step-up auth for sensitive actions; least-privilege RBAC.
6. **Audit.** Immutable, queryable log of every admin action: who, what, when, from where, on which tenant, before/after.
7. **Compliance (India, DPDP Act 2023 and Rules).** Verifiable parent/guardian consent for children's data (under 18), purpose-limited consent with withdrawal, reasonable security safeguards (encryption, access control, monitoring, backups), logs retained for a year, breach intimation within 72 hours, processor agreements with schools.
8. **School ERP specifics.** Packages/plans with module toggles per school, subscription overview per school (plan, billing type, next billing date, amount), branding per tenant, central analytics.

## Screen inventory (what is designed)

Auth flow
1. Sign in  2. Two-step verification (OTP)  3. Forgot/reset password  4. Session locked (idle timeout)

Control room
5. Overview dashboard (MRR, schools, students, live sessions, health, alerts, signups, activity)
6. Schools list (search, filters, status, bulk actions)
7. School detail (overview, subscription, modules, users, usage, activity)
8. Onboard a school (stepper)
9. Deactivate school dialog (reason, effective date, notify, retention) and Reactivate dialog
10. Plans and pricing (packages, module matrix)
11. Billing and invoices (invoices, failed payments, dunning)
12. Feature flags and modules (rollouts per school)
13. Live sessions (all active sessions, force logout, revoke, session policy)
14. Admin team and roles (RBAC matrix, invite admin)
15. Audit log (filters, detail drawer)
16. System health (services, uptime, queues, incidents)
17. System info (version, environment, database, storage, backups, maintenance mode)
18. Support inbox and impersonation (ticket, "view as" banner)
19. Announcements (broadcast to schools)
20. Security and platform settings (session policy, MFA, IP allowlist, API keys)
21. Data and compliance (export, deletion requests, consent register, breach log)

## Sources
- https://www.turbostarter.dev/docs/web/admin/ui
- https://makerkit.dev/docs/next-supabase/admin/admin-overview
- https://architecture.learning.sap.com/docs/ref-arch/1efe95
- https://www.techinterview.org/post/3233472258/lld-tenant-provisioning/
- https://www.okta.com/blog/company-and-culture/introducing-universal-logout-for-all-adaptive-mfa-customers/
- https://www.mintlify.com/docs/dashboard/session-security
- https://www.wrteam.in/docs/eschool-saas/superadmin/packages-subscription/subscription/
- https://complydog.com/blog/india-dpdp-act-data-protection-privacy-compliance-saas
- https://www.india-briefing.com/news/dpdp-act-compliance-saas-companies-india-47090.html/
