'use strict';
/**
 * Ancorh module manifest — the authoritative list of what Ancorh actually
 * ships, with the metadata the License Server UI needs to render each
 * module as a clickable card (name, description, what's included, which
 * backend routes/models back it, tier, dependencies).
 *
 * Source of truth for:
 *   - services/license-server/src/products/catalog.js (tier module lists)
 *   - services/license-server/frontend Step 4 Modules UI (card + drawer)
 *   - any other RESS consumer that needs to know what Ancorh offers
 *
 * Each entry:
 *   key           — snake_case module id used on the licence
 *   name          — display name
 *   category      — Foundation / Operations / Safety / Quality / Vendor /
 *                   Finance / Analytics / Advanced / Vertical
 *   tier          — Free / Starter / Professional / Enterprise (lowest tier
 *                   that grants it; higher tiers include everything lower)
 *   status        — ga / beta / internal
 *   description   — one paragraph pitch, shown in the card + drawer
 *   includes      — bullet list of what's in the module, shown in the drawer
 *   requires      — other module keys this module needs
 *   backendPaths  — representative route paths (for transparency in the
 *                   drawer; not an exhaustive index)
 *
 * Replaces the fictional ANCORH_FREE/STARTER/PRO/ENT arrays that lived in
 * license-server/src/products/catalog.js — those were generic SaaS keys
 * (crm, lead_scoring, marketing_automation, gantt_charts, bug_tracking,
 * property_lease_management, etc.) that have no backend here.
 */

const ANCORH_MODULES = [
    // ───────────────────── FOUNDATION (bundled in Free) ─────────────────
    {
        key: 'core_dashboard', name: 'Command Centre Dashboard',
        category: 'Foundation', tier: 'Free', status: 'ga',
        description: 'The landing page every user sees. Rolls up KPI tiles, the attention queue, and module-status cards so the first screen tells an operator what needs them next.',
        includes: ['KPI tiles (open WOs, overdue PMs, incidents, compliance score)', 'Attention queue', 'Module-status cards', 'Quick-nav shortcuts'],
        requires: [],
        backendPaths: ['/api/dashboard', '/api/kpi'],
    },
    {
        key: 'user_access', name: 'User & Access Management',
        category: 'Foundation', tier: 'Free', status: 'ga',
        description: 'Identity for Ancorh: users, groups, roles, RBAC with six action axes, SSO/OIDC and attribute-based scoping. Every module checks here before letting anything happen.',
        includes: ['Users, Groups, Roles', 'Per-module RBAC (6 action axes)', 'SSO/OIDC integration', 'Session + audit of auth events', 'Password policy + lockout'],
        requires: [],
        backendPaths: ['/api/users', '/api/roles', '/api/groups'],
    },
    {
        key: 'notifications', name: 'Notifications & Alerts',
        category: 'Foundation', tier: 'Free', status: 'ga',
        description: 'Fan-out notification hub — in-app bell, email and SMS. Threshold crossings, low-stock, SLA breach, approvals route through here with per-user preferences.',
        includes: ['In-app notifications', 'Email + SMS delivery', 'Per-rule routing', 'Notification templates'],
        requires: ['user_access'],
        backendPaths: ['/api/notifications', '/api/notification-rules', '/api/notification-templates'],
    },
    {
        key: 'tasks', name: 'Tasks',
        category: 'Foundation', tier: 'Free', status: 'ga',
        description: 'Lightweight task tracker for anything that isn\'t a formal Work Order. Reminders, assignments, due dates, no PM/CM lifecycle overhead.',
        includes: ['Ad-hoc tasks', 'Assignments + due dates', 'Reminders'],
        requires: ['user_access'],
        backendPaths: ['/api/tasks'],
    },
    {
        key: 'settings_branding', name: 'Settings & Branding',
        category: 'Foundation', tier: 'Free', status: 'ga',
        description: 'Tenant configuration, feature toggles, white-label branding (logo, palette, favicon), timezone + locale, default currencies.',
        includes: ['Tenant settings', 'Feature flags', 'White-label branding', 'Locale + currency defaults'],
        requires: [],
        backendPaths: ['/api/settings'],
    },

    // ───────────────────── CORE OPERATIONS (Starter) ────────────────────
    {
        key: 'work_orders', name: 'Work Orders',
        category: 'Operations', tier: 'Starter', status: 'ga',
        description: 'Corrective, Preventive and Emergency WO lifecycle. Priority tiers, SLA clocks, checklists from SOPs, labour and parts, comments, close-out signatures. The operational backbone of Ancorh.',
        includes: ['Corrective / Preventive / Emergency WOs', 'SLA clocks + priority tiers', 'Injected SOP checklists', 'Labour + parts cost booking', 'Close-out signatures'],
        requires: ['user_access'],
        backendPaths: ['/api/workorders'],
    },
    {
        key: 'assets', name: 'Assets & Inventory',
        category: 'Operations', tier: 'Starter', status: 'ga',
        description: 'Asset register with categories, criticality, valuation and lifecycle events. QR / RFID / barcode scanning, baselines, health logs, competency tagging, and the hooks every other module calls into.',
        includes: ['Asset register + categories', 'Criticality + valuation', 'QR / RFID / barcode scanning', 'Health logs + baselines', 'Competency binding to assets'],
        requires: ['user_access'],
        backendPaths: ['/api/assets', '/api/asset-categories', '/api/asset-integrity'],
    },
    {
        key: 'locations', name: 'Locations & Sites',
        category: 'Operations', tier: 'Starter', status: 'ga',
        description: 'Site → building → floor → room hierarchy with capacity, area, occupancy, and geo-tagging. Indoor positioning overlay for assets that move.',
        includes: ['Site / building / floor / room hierarchy', 'Area, capacity, occupancy', 'Geo-tagging', 'Indoor-positioning overlay'],
        requires: ['user_access'],
        backendPaths: ['/api/locations', '/api/location-floors', '/api/location-types', '/api/indoor-position'],
    },
    {
        key: 'document_management', name: 'Document Management (DMS)',
        category: 'Operations', tier: 'Starter', status: 'ga',
        description: 'Versioned document store with a category taxonomy, expiry tracking, and AI search across contracts, policies and procedures. The library every other module reads from.',
        includes: ['Versioned document store', 'Category taxonomy', 'Expiry tracking + alerts', 'AI full-text search', 'Document templates'],
        requires: ['user_access'],
        backendPaths: ['/api/documents', '/api/document-templates', '/api/library'],
    },
    {
        key: 'sops_templates', name: 'SOPs & Templates',
        category: 'Operations', tier: 'Starter', status: 'ga',
        description: 'Procedure library — step-by-step templates injected into Work Orders and Inspections. Change-control on the SOP itself so you know which revision a WO closed against.',
        includes: ['SOP library with versions', 'Step-by-step templates', 'Injection into WOs + inspections', 'Audit trail of the revision used'],
        requires: ['document_management'],
        backendPaths: ['/api/sops', '/api/protocols'],
    },
    {
        key: 'training', name: 'Training & Qualifications',
        category: 'Operations', tier: 'Starter', status: 'ga',
        description: 'Training modules, records, prerequisites for role assignment. Feeds the HIPAA / PDPL compliance check with whether staff completed required training.',
        includes: ['Training modules + records', 'Prerequisites for role assignment', 'Expiry + refresher triggers', 'Certification evidence'],
        requires: ['user_access', 'document_management'],
        backendPaths: ['/api/training'],
    },

    // ───────────────────── SAFETY & ENVIRONMENT (Professional) ──────────
    {
        key: 'incidents', name: 'Incidents & Investigations',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Report + investigate incidents (safety, security, near-miss, environmental). Root-cause with 5-Why or fishbone, corrective actions with owners, injury-case tracking.',
        includes: ['Incident reporting', 'Root cause (5-Why / fishbone)', 'Corrective actions + owners', 'Injury-case + days-away tracking', 'Near-miss register'],
        requires: ['user_access', 'locations'],
        backendPaths: ['/api/incidents', '/api/injury-case'],
    },
    {
        key: 'safety_programs', name: 'Safety Programs (JSA / LOTO / BBS / PPE)',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Job Safety Analysis, Lockout/Tagout, Behaviour-Based Safety observations, Emergency Plans, PPE tracking — the day-to-day safety toolbox a plant actually runs on.',
        includes: ['JSA library + execution', 'LOTO procedures + log', 'BBS observations', 'Emergency plans', 'PPE issue + tracking'],
        requires: ['work_orders', 'incidents'],
        backendPaths: ['/api/jsa', '/api/safety-programs'],
    },
    {
        key: 'ehs', name: 'EHS (MOC, Observations, Risks, Meetings)',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Management of Change, safety observations, risk register, safety goals + meetings tracker. The strategic EHS surface that sits above incident response.',
        includes: ['Management of Change (MOC)', 'Safety observations', 'Risk register', 'Safety goals + meetings tracker'],
        requires: ['incidents'],
        backendPaths: ['/api/ehs', '/api/moc'],
    },
    {
        key: 'env_monitoring', name: 'Environmental Monitoring',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Energy, water, air, waste and emissions readings. Feeds the Sustainability / ESG KPI tab and drives permit-limit alerting.',
        includes: ['Energy, water, air, emissions readings', 'Permit-limit alerts', 'Feed into Sustainability KPIs'],
        requires: ['locations'],
        backendPaths: ['/api/env-monitoring'],
    },
    {
        key: 'chemicals_hazmat', name: 'Chemicals & Hazmat',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Chemical inventory, Safety Data Sheets, hazard classification, storage compliance. Also powers the chemical-dosing log for water-treatment and process plants.',
        includes: ['Chemical inventory + SDS', 'Hazard classification', 'Storage compliance', 'Chemical dosing points + log'],
        requires: ['env_monitoring'],
        backendPaths: ['/api/chemicals', '/api/chemical-dosing'],
    },
    {
        key: 'waste', name: 'Waste Management',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Medical, industrial and hazardous waste tracking. Streams, diversion rates, disposal certs — what a JCI or ISO 14001 auditor asks for.',
        includes: ['Waste streams', 'Diversion rates', 'Disposal certificates'],
        requires: ['env_monitoring'],
        backendPaths: ['/api/waste'],
    },
    {
        key: 'permits_to_work', name: 'Permits to Work',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Hot work, confined space, work-at-height permits gated on vendor insurance validity and worker induction status. Blocks the WO until every prerequisite is clean.',
        includes: ['Hot-work / confined-space / height permits', 'Vendor insurance gating', 'Worker induction gating', 'Permit lifecycle + expiry'],
        requires: ['work_orders', 'vendors'],
        backendPaths: ['/api/permits'],
    },
    {
        key: 'occupational_health', name: 'Occupational Health',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Health surveillance, exposure records, fit-for-work assessments, return-to-work after injury. Confidential subsystem — separate ACL from the main user grid.',
        includes: ['Health surveillance', 'Exposure records', 'Fit-for-work', 'Return-to-work program'],
        requires: ['incidents'],
        backendPaths: ['/api/occupational-health'],
    },

    // ───────────────────── QUALITY & COMPLIANCE (Professional) ──────────
    {
        key: 'deviations_capa', name: 'Deviations & CAPAs',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Quality deviations, root-cause 5-Why, corrective + preventive actions with owner and due date. Shared workflow backbone with Incidents.',
        includes: ['Deviation log', '5-Why root cause', 'CAPA with owner + due date', 'Effectiveness check'],
        requires: ['incidents'],
        backendPaths: ['/api/deviations', '/api/capa'],
    },
    {
        key: 'ncr', name: 'NCRs (Non-Conformance)',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Non-conformance log, disposition tracking (rework / scrap / use-as-is / return), containment, RCA linkage. Pre-wired to Deviations and CAPAs.',
        includes: ['NCR log', 'Disposition tracking', 'Containment', 'RCA linkage'],
        requires: ['deviations_capa'],
        backendPaths: ['/api/ncr'],
    },
    {
        key: 'batch_records', name: 'Batch Records + IQC',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Batch traceability and in-process QC. Relevant for pharma, blood-bank, food-safety plants where every batch needs a paper trail of what happened and who signed off.',
        includes: ['Batch traceability', 'In-process QC', 'Electronic signatures per batch'],
        requires: ['ncr'],
        backendPaths: ['/api/batch-records'],
    },
    {
        key: 'compliance_controls', name: 'Compliance Controls',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Recurring compliance activities with tamper-evident attestation trail. Auto-generates Work Orders when a control is due so the calendar is operational, not cosmetic.',
        includes: ['Controls catalogue + schedule', 'Auto-WO on due-date', 'Tamper-evident attestation chain', 'Compliance scoring'],
        requires: ['document_management'],
        backendPaths: ['/api/compliance-controls', '/api/compliance-engine'],
    },
    {
        key: 'hipaa_pdpl', name: 'HIPAA / PDPL Evaluator',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Live posture check against HIPAA Security Rule and Oman PDPL 2022. Twenty automated rule evaluations with evidence links — not a self-assessment questionnaire.',
        includes: ['20 automated rule evaluations', 'Evidence linkage', 'HIPAA Security Rule coverage', 'Oman PDPL 2022 coverage'],
        requires: ['compliance_controls'],
        backendPaths: ['/api/healthcare-compliance', '/api/ai-compliance'],
    },
    {
        key: 'audits_findings', name: 'Audits & Findings',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Internal + external audit scheduling, findings tracking, corrective-action linkage. Audit-pack export for regulatory reviews.',
        includes: ['Audit scheduling', 'Findings register', 'Corrective-action linkage', 'Audit pack export'],
        requires: ['document_management', 'compliance_controls'],
        backendPaths: ['/api/audits', '/api/audit-pack'],
    },
    {
        key: 'regulatory_library', name: 'Regulatory Framework Library',
        category: 'Quality', tier: 'Professional', status: 'ga',
        description: 'Pre-loaded regulation packs: HIPAA, Oman PDPL, JCI FMS/MMU, ISO 41001, ISO 45001, ISO 55001, GCC healthcare. Each pack maps to controls so nothing starts blank.',
        includes: ['HIPAA, PDPL, JCI, ISO 41001/45001/55001', 'GCC healthcare packs', 'Pack → controls mapping', 'Auto-seed on pack enable'],
        requires: ['compliance_controls'],
        backendPaths: ['/api/regulatory-library'],
    },

    // ───────────────────── VENDOR & CONTRACTOR (Professional) ───────────
    {
        key: 'vendors', name: 'Vendors',
        category: 'Vendor', tier: 'Professional', status: 'ga',
        description: 'Vendor master with contracts, insurance certs, catalog, financial rollup and performance score. Hooks into Permits, POs, Prequalification.',
        includes: ['Vendor master + contracts', 'Insurance certs + expiry', 'Catalog + pricelists', 'Performance score', 'Financial rollup'],
        requires: ['user_access'],
        backendPaths: ['/api/vendors'],
    },
    {
        key: 'contractors', name: 'Contractors & Prequalification',
        category: 'Vendor', tier: 'Professional', status: 'ga',
        description: 'Prequalification questionnaires, worker inductions, site access, timesheets and post-work evaluations. The gate between a signed vendor and someone actually on your floor.',
        includes: ['Prequalification questionnaires', 'Worker inductions + site access', 'Contractor timesheets', 'Post-work evaluations'],
        requires: ['vendors', 'document_management'],
        backendPaths: ['/api/prequalification', '/api/contractor-workers', '/api/contractor-timesheets', '/api/contractor-evaluations'],
    },

    // ───────────────────── FINANCE & PROCUREMENT (Professional) ─────────
    {
        key: 'cost_centres', name: 'Cost Centres',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Departmental cost-centre tree with ownership and budget linkage. The dimension every financial record carries.',
        includes: ['Cost-centre tree', 'Ownership', 'Budget linkage'],
        requires: ['user_access'],
        backendPaths: ['/api/cost-centers'],
    },
    {
        key: 'budgets', name: 'Budgets',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Annual, quarterly and project budgets with line items by category. Allocated vs actual tracking, overspend alerts, budget vs commitment view.',
        includes: ['Annual / quarterly / project budgets', 'Line items by category', 'Allocated vs actual', 'Overspend alerts'],
        requires: ['cost_centres'],
        backendPaths: ['/api/budgets'],
    },
    {
        key: 'purchase_orders', name: 'Purchase Orders',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'PO lifecycle: draft → approval → sent → received. 3-way match with GRN + Invoice before payment can flip a PO closed.',
        includes: ['PO lifecycle + approvals', '3-way match (PO ↔ GRN ↔ Invoice)', 'Budget consumption', 'Multi-currency'],
        requires: ['vendors', 'budgets'],
        backendPaths: ['/api/purchase-orders'],
    },
    {
        key: 'grn', name: 'Goods Receipt Notes (GRN)',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'GRN per PO, partial receipts, quality inspection hook, triggers the 3-way match. Short-receipts flow into Payments as a hold.',
        includes: ['GRN per PO', 'Partial receipts', 'Quality inspection hook', 'Triggers 3-way match'],
        requires: ['purchase_orders'],
        backendPaths: ['/api/grn'],
    },
    {
        key: 'invoices', name: 'Invoices',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Vendor invoice booking with payment terms, auto-fill due date, base-currency rollup. Terms are captured from the vendor master; a mismatch with the PO blocks payment.',
        includes: ['Vendor invoice booking', 'Payment terms + auto-fill due date', 'Multi-currency rollup to base', 'PO mismatch block'],
        requires: ['purchase_orders'],
        backendPaths: ['/api/invoices'],
    },
    {
        key: 'payments', name: 'Payments',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Payment records across Bank / Cheque / Card / Cash / Wire. Auto-flips invoice to Paid status, webhook into accounting system.',
        includes: ['Payment modes (Bank / Cheque / Card / Cash / Wire)', 'Auto-flip invoice to Paid', 'ERP webhook'],
        requires: ['invoices'],
        backendPaths: ['/api/payments'],
    },
    {
        key: 'expenses', name: 'Expenses',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Petty cash and reimbursement expense claims with budget consumption tracking and approval hierarchy.',
        includes: ['Petty cash + reimbursements', 'Receipts + approval hierarchy', 'Budget consumption'],
        requires: ['budgets'],
        backendPaths: ['/api/expenses'],
    },
    {
        key: 'spare_parts', name: 'Spare Parts Inventory',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Parts catalog, quantity on hand, reorder level + quantity, low-stock alerts broadcast to the buying team. Threshold-crossing notifications fire once, not on every edit.',
        includes: ['Parts catalog', 'Quantity on hand + reorder levels', 'Low-stock broadcast to buyers', 'Stock adjustments + audit'],
        requires: ['assets', 'vendors'],
        backendPaths: ['/api/spare-parts'],
    },
    {
        key: 'capital_planning', name: 'Capital Planning',
        category: 'Finance', tier: 'Professional', status: 'ga',
        description: 'Multi-year capital projects, ROI analysis, replacement forecasting for ageing assets. Linked to Budgets for commitment tracking.',
        includes: ['Multi-year capital projects', 'ROI analysis', 'Replacement forecasting', 'Budget commitments'],
        requires: ['assets', 'budgets'],
        backendPaths: ['/api/capital-planning'],
    },

    // ───────────────────── ANALYTICS & INTELLIGENCE ─────────────────────
    {
        key: 'reports', name: 'Reports (Basic)',
        category: 'Analytics', tier: 'Professional', status: 'ga',
        description: 'Pre-built PDF/Excel reports across WOs, Assets, Incidents, Compliance. Scheduled delivery by email on a cron.',
        includes: ['Pre-built reports per module', 'PDF + Excel export', 'Scheduled email delivery'],
        requires: ['work_orders'],
        backendPaths: ['/api/reports'],
    },
    {
        key: 'analytics_dashboards', name: 'Analytics Dashboards (9 tabs)',
        category: 'Analytics', tier: 'Professional', status: 'ga',
        description: 'Nine built-in dashboard tabs: Maintenance, Financial, Space, Sustainability, Safety, Predictions, Equipment Risk, Compliance Risk, Resource Plan. Each driven by live KPI data, not snapshots.',
        includes: ['Maintenance / Financial / Space KPIs', 'Sustainability + Safety KPIs', 'Predictions + Equipment Risk', 'Compliance Risk + Resource Plan'],
        requires: ['work_orders', 'assets'],
        backendPaths: ['/api/analytics', '/api/kpi'],
    },
    {
        key: 'analytics_ai', name: 'Analytics AI (Ask-AI)',
        category: 'Analytics', tier: 'Enterprise', status: 'ga',
        description: 'Grounded natural-language query over live KPI data. Groq or on-prem Ollama backends. Returns an answer, a chart, and the sources it read.',
        includes: ['Natural-language query', 'Grounded on live KPIs', 'Returns answer + chart + sources', 'Groq / Ollama / Bedrock backends'],
        requires: ['analytics_dashboards'],
        backendPaths: ['/api/agent'],
    },

    // ───────────────────── ADVANCED (Enterprise) ────────────────────────
    {
        key: 'iot', name: 'IoT Sensors & Dashboards',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'Device provisioning, MQTT / OPC-UA / Modbus / BACnet ingestion, live readings with threshold → auto-WO. Digital twin ready.',
        includes: ['MQTT / OPC-UA / Modbus / BACnet', 'Live readings + thresholds', 'Threshold → auto-WO', 'Cold-chain + equipment telemetry'],
        requires: ['assets', 'locations'],
        backendPaths: ['/api/iot'],
    },
    {
        key: 'scada', name: 'SCADA Integration',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'OPC-UA and Modbus TCP gateways for legacy control systems. Alarms and tag browsing, read-only by default.',
        includes: ['OPC-UA / Modbus TCP gateway', 'Alarms', 'Tag browsing'],
        requires: ['iot'],
        backendPaths: ['/api/scada'],
    },
    {
        key: 'digital_twin', name: 'Digital Twin (3D)',
        category: 'Advanced', tier: 'Enterprise', status: 'beta',
        description: 'Interactive 3D asset visualisation with live telemetry overlay. Hero demo capability — floor plan, HVAC twin, plant twin.',
        includes: ['3D asset model', 'Live telemetry overlay', 'Floor plans + HVAC twin'],
        requires: ['iot', 'assets'],
        backendPaths: ['/api/twin'],
    },
    {
        key: 'predictive_maintenance', name: 'Predictive Maintenance + FMEA',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'Failure Mode & Effect Analysis, equipment risk scoring, PdM alerts before downtime. Learns from historical WO + telemetry, not from heuristic thresholds.',
        includes: ['FMEA', 'Equipment risk scoring', 'PdM alerts pre-downtime', 'Backed by historical WO + telemetry'],
        requires: ['iot', 'assets'],
        backendPaths: ['/api/predictive'],
    },
    {
        key: 'ml_dashboard', name: 'ML Dashboard',
        category: 'Advanced', tier: 'Enterprise', status: 'beta',
        description: 'ML model performance, training runs, feature importance, drift alerts. For the data team, not the technicians.',
        includes: ['Model performance', 'Training runs', 'Feature importance', 'Drift alerts'],
        requires: ['analytics_dashboards'],
        backendPaths: ['/api/ml'],
    },
    {
        key: 'sustainability', name: 'Sustainability (ESG)',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'GHG Scope 1/2/3, Energy Use Intensity, water and waste diversion, ESG reporting templates. Driven by Environmental Monitoring.',
        includes: ['GHG Scope 1 / 2 / 3', 'Energy Use Intensity', 'Water + waste diversion', 'ESG reporting templates'],
        requires: ['env_monitoring'],
        backendPaths: ['/api/esg'],
    },
    {
        key: 'grc', name: 'GRC (Governance / Risk / Compliance)',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'Enterprise risk register, control library, board-level GRC reporting. The strategic layer above Compliance Controls.',
        includes: ['Enterprise risk register', 'Control library', 'Board-level reporting'],
        requires: ['compliance_controls', 'audits_findings'],
        backendPaths: ['/api/grc'],
    },
    {
        key: 'automation_workflows', name: 'Automation & Workflows',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'No-code workflow builder with event triggers, conditional actions and approval chains. Wired to every module\'s state changes.',
        includes: ['No-code workflow builder', 'Event triggers', 'Conditional actions + approvals'],
        requires: ['work_orders'],
        backendPaths: ['/api/workflows'],
    },

    // ───────────────────── VERTICAL PACKS (Enterprise) ──────────────────
    {
        key: 'vertical_healthcare', name: 'Industry Vertical Pack — Healthcare',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Healthcare-specific templates: JCI FMS / MMU, biomedical equipment PM library, patient safety incident types, clinical engineering surface.',
        includes: ['JCI FMS + MMU templates', 'Biomedical PM library', 'Patient safety incidents', 'Clinical Engineering module'],
        requires: ['regulatory_library'],
        backendPaths: ['/api/clinical-engineering', '/api/healthcare-evidence'],
    },
    {
        key: 'vertical_manufacturing', name: 'Industry Vertical Pack — Manufacturing',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Process-industry templates: process safety evidence, allergen changeover, batch records aligned to GMP.',
        includes: ['Process safety evidence', 'Allergen changeover', 'GMP-aligned batch records'],
        requires: ['regulatory_library'],
        backendPaths: ['/api/manufacturing-evidence', '/api/process-safety', '/api/process-safety-evidence'],
    },
    {
        key: 'vertical_mining', name: 'Industry Vertical Pack — Mining',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Mining-specific templates: blast design + events, closure plans, ore control, bowtie risk.',
        includes: ['Blast design + events', 'Closure plans', 'Bowtie risk', 'Mining evidence packs'],
        requires: ['regulatory_library'],
        backendPaths: ['/api/mining-evidence'],
    },
    {
        key: 'vertical_data_centre', name: 'Industry Vertical Pack — Data Centre',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Data-centre operations: colo SLAs, backup configs, backflow testing, uptime / PUE KPI tabs.',
        includes: ['Colo SLAs', 'Backup config', 'Backflow testing', 'PUE + uptime KPIs'],
        requires: ['regulatory_library'],
        backendPaths: ['/api/data-centre-evidence'],
    },
    {
        key: 'vertical_construction', name: 'Industry Vertical Pack — Construction',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Construction projects: RFIs, change orders, submittals, BOQ, schedule tracking. Separate top-level nav from facility management.',
        includes: ['RFIs + change orders', 'Submittals', 'BOQ', 'Schedule tracking'],
        requires: ['capital_planning'],
        backendPaths: ['/api/construction'],
    },
    {
        key: 'vertical_property', name: 'Industry Vertical Pack — Property Management',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Property operator surface: lease accounting, CAM charges, tenant management, rent roll. Only for landlords / operators — most clients turn this off.',
        includes: ['Lease accounting (ASC 842 / IFRS 16)', 'CAM charges', 'Tenant management', 'Rent roll'],
        requires: ['locations'],
        backendPaths: ['/api/property-mgmt'],
    },

    // ───────────────────── INTEGRATION & ADMIN (cross-tier) ─────────────
    {
        key: 'accounting_integration', name: 'Accounting Integration',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'Sync invoices, payments and expenses with the client\'s accounting system (QuickBooks / Xero / SAP / Oracle Financials). Bidirectional with conflict log.',
        includes: ['QuickBooks / Xero / SAP / Oracle Financials', 'Bidirectional sync', 'Sync log + conflict log'],
        requires: ['invoices', 'payments'],
        backendPaths: ['/api/accounting', '/api/accounting-sync-log'],
    },
    {
        key: 'multi_currency', name: 'Multi-Currency',
        category: 'Advanced', tier: 'Professional', status: 'ga',
        description: 'FX rates, base-currency rollup, per-transaction currency with revaluation on month-close.',
        includes: ['FX rates + feeds', 'Per-transaction currency', 'Month-close revaluation'],
        requires: ['invoices'],
        backendPaths: ['/api/currency'],
    },
    {
        key: 'audit_log', name: 'Immutable Audit Log',
        category: 'Advanced', tier: 'Professional', status: 'ga',
        description: 'Every state change, approval, and permission grant written to an append-only audit log. The record a compliance auditor reads before they read anything else.',
        includes: ['Append-only log', 'Every state change captured', 'Signed export for regulators'],
        requires: ['user_access'],
        backendPaths: ['/api/audit-log', '/api/compliance-audit-log'],
    },

    // ═══════════════════════════════════════════════════════════════════════
    // WAVE-2 DOMAINS added after the initial manifest. Each of these shipped
    // during the gap-matrix completion pass (release tag
    // matrix-complete-2026-11-01) and had real models + routes in the
    // backend but no entry here. Keep descriptions anchored to the actual
    // models so a reader can trace a module → files.
    // ═══════════════════════════════════════════════════════════════════════

    // ───────────────────── DEEP PROCESS SAFETY (Safety, Professional) ──
    {
        key: 'process_safety_deep', name: 'Process Safety (PSSR / SCE / LSI)',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'The deeper process-safety surface beyond generic Safety Programs: Pre-Startup Safety Reviews, Safety Critical Elements with performance standards, Life Safety Impairments with mitigations, site-wide safety plans, and process safety indicator programs. For plants that have to answer to a process safety regulator, not just an occupational safety one.',
        includes: ['Pre-Startup Safety Review (PSSR)', 'Safety Critical Elements + performance standards', 'Life Safety Impairments + mitigations', 'Site Safety Plan', 'Process Safety Indicator Program', 'Process Safety Events register'],
        requires: ['safety_programs', 'incidents'],
        backendPaths: ['/api/process-safety', '/api/process-safety-evidence'],
    },
    {
        key: 'bowtie_risk', name: 'Bowtie Risk Analysis',
        category: 'Safety', tier: 'Professional', status: 'ga',
        description: 'Bowtie diagrams linking hazards → threats → preventive barriers → top event → mitigative barriers → consequences. The barrier-based risk model major-hazard facilities actually use.',
        includes: ['Bowtie diagrams', 'Threat + consequence trees', 'Barrier register + health checks', 'Link to Safety Critical Elements'],
        requires: ['process_safety_deep'],
        backendPaths: ['/api/bowtie'],
    },

    // ───────────────────── CROSS-INDUSTRY OPS (Advanced, Enterprise) ──
    {
        key: 'cold_chain', name: 'Cold Chain Logistics',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'End-to-end temperature-controlled logistics: shipments with per-reading history, storage units with alarm events, excursion detection, and Mean Kinetic Temperature (MKT) assessments for regulated products (vaccines, biologics, pharma raw materials, food). Cross-industry — used by healthcare, pharma, food and biotech.',
        includes: ['Cold-chain shipments + readings', 'Storage units + alarm events', 'Excursion detection', 'MKT assessments', 'Threshold → auto-WO'],
        requires: ['iot', 'assets'],
        backendPaths: ['/api/cold-chain'],
    },
    {
        key: 'laboratory_management', name: 'Laboratory Management',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'Dedicated lab surface: analytical methods with validation state, sample intake and chain-of-custody, qualification protocols (IQ/OQ/PQ), instrument calibration records, Certificates of Analysis issued to customers, and SLA breach tracking. Sits alongside Batch Records + IQC but handles the lab as a service, not a step in a production run.',
        includes: ['Analytical Methods + validation', 'Laboratory Samples + chain-of-custody', 'Qualification Protocols (IQ/OQ/PQ)', 'Calibration Records', 'Certificates of Analysis', 'SLA breach tracking'],
        requires: ['batch_records', 'document_management'],
        backendPaths: ['/api/laboratory'],
    },
    {
        key: 'pest_control', name: 'Pest Control',
        category: 'Advanced', tier: 'Enterprise', status: 'ga',
        description: 'Pest control device placement + inspection visits. Required for food-safety audits (SQF, BRC, FSSC 22000) and for hospitals / pharmaceutical facilities under JCI FMS. Device map, visit log, finding → corrective action.',
        includes: ['Pest control devices + map', 'Inspection visits + findings', 'Corrective actions', 'Audit-ready reports'],
        requires: ['locations'],
        backendPaths: ['/api/pest-control'],
    },

    // ───────────────────── INDUSTRY VERTICAL PACKS (added Wave-2) ─────
    {
        key: 'vertical_food_safety', name: 'Industry Vertical Pack — Food Safety',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'HACCP-first food-safety operations. CCP plans with monitoring + deviation flows, allergen changeover procedures, foreign-body detector logs (metal detectors, X-ray, optical sorters), and mock recall exercises for audit readiness. Covers SQF / BRC / FSSC 22000 evidence.',
        includes: ['HACCP Plans', 'CCP Monitoring Records + Deviations', 'Allergen Changeover', 'Foreign Body Detector logs', 'Mock Recall Exercises'],
        requires: ['regulatory_library', 'compliance_controls'],
        backendPaths: ['/api/food-safety', '/api/haccp', '/api/mock-recall', '/api/foreign-body'],
    },
    {
        key: 'vertical_dairy', name: 'Industry Vertical Pack — Milk Quality & Dairy',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Milk collection → milking plant → quality testing operations. Fat, protein, somatic cell count, total bacterial count tracked per collection with plant-side tests on milking equipment. Pairs with Food Safety and Cold Chain for dairy processors.',
        includes: ['Milk Collection records', 'Milking Plants + Plant Tests', 'Milk Quality Results (fat/protein/SCC/TBC)', 'Link to Cold Chain shipments'],
        requires: ['assets', 'cold_chain'],
        backendPaths: ['/api/milk', '/api/milking'],
    },
    {
        key: 'vertical_livestock', name: 'Industry Vertical Pack — Livestock & Animal Management',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Animal-centric operations: individual animals, groups, movements between locations, veterinary treatments with withdrawal periods, and Animal Enterprise Management assignments. For dairy, beef, poultry, fisheries and research herds.',
        includes: ['Animals + Animal Groups', 'Animal Movements between locations', 'Livestock Treatments + withdrawal periods', 'AEM Assignments'],
        requires: ['locations'],
        backendPaths: ['/api/animals', '/api/livestock'],
    },
    {
        key: 'vertical_crop', name: 'Industry Vertical Pack — Crop Production & Agriculture',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Field-based crop operations: crop blocks (field + season), harvest records, irrigation events, agrochemical applications with re-entry and pre-harvest intervals, and field safety notices. Pairs with Compliance for GAP / organic certification trails.',
        includes: ['Crop Blocks (field + season)', 'Harvest Records', 'Irrigation Events', 'Agrochemical Applications + REI/PHI', 'Field Safety Notices'],
        requires: ['locations'],
        backendPaths: ['/api/crop', '/api/agriculture'],
    },
    {
        key: 'vertical_water_utility', name: 'Industry Vertical Pack — Water & Wastewater Operations',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Water utility operations: backflow prevention assembly register + annual tests, chemical dosing logs by dosing point, water balance accounting (abstracted vs billed vs non-revenue), Water Quality Sampling Plans, and CSO/SSO sewer overflow reporting required by consent.',
        includes: ['Backflow Assemblies + Annual Tests', 'Chemical Dose Logs by Dosing Point', 'Water Balance accounting', 'Water Quality Sampling Plans', 'CSO/SSO sewer overflow reporting'],
        requires: ['env_monitoring', 'assets'],
        backendPaths: ['/api/backflow', '/api/water', '/api/wastewater'],
    },
    {
        key: 'vertical_mining_deep', name: 'Industry Vertical Pack — Mine Safety & Blast Management',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Deeper mining operations than the base Mining pack: blast design with hole patterns + explosives, blast event execution + post-blast inspection, and strata monitoring stations with instrumentation for ground-control hazards.',
        includes: ['Blast Designs + hole patterns', 'Blast Events + post-blast inspections', 'Strata Monitoring Stations', 'Ground-control hazard register'],
        requires: ['vertical_mining'],
        backendPaths: ['/api/blast', '/api/strata'],
    },
    {
        key: 'vertical_tailings', name: 'Industry Vertical Pack — Tailings & Mine Waste',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Tailings Storage Facility (TSF) operations under GISTM / Canadian OMS: dams with Emergency Preparedness & Response Plans, piezometer / inclinometer instruments with readings, and approved closure plans. For facilities that have to declare conformance to a regulator.',
        includes: ['Tailings Dams + metadata', 'Emergency Preparedness & Response Plans (EPRPs)', 'Tailings Instruments + Readings (piezometer, inclinometer, pond level)', 'Closure Plans'],
        requires: ['vertical_mining'],
        backendPaths: ['/api/tailings'],
    },
    {
        key: 'vertical_power_grid', name: 'Industry Vertical Pack — Power Generation & Grid',
        category: 'Vertical', tier: 'Enterprise', status: 'ga',
        description: 'Power utility operations: Power Transformers with their maintenance history, Outage Events (planned + unplanned) with cause codes, and the asset model needed for grid-reliability KPIs (SAIDI / SAIFI). Pairs with Analytics for regulator reporting.',
        includes: ['Power Transformers + nameplate', 'Outage Events (planned + unplanned)', 'Cause codes + duration', 'Hooks into reliability KPIs (SAIDI / SAIFI)'],
        requires: ['assets'],
        backendPaths: ['/api/power', '/api/grid'],
    },
    {
        key: 'vertical_refrigeration', name: 'Industry Vertical Pack — Refrigeration Plant',
        category: 'Vertical', tier: 'Enterprise', status: 'beta',
        description: 'Refrigeration plant management for F-gas and ammonia systems: plant register with charge quantities, leak-tightness inspection cadence, refrigerant movement log, and compliance against the F-gas Regulation / IMO MARPOL for marine refrigeration. Being wired to HTTP on `feat/food-safety-and-refrigeration-http`.',
        includes: ['Refrigeration Plants + charge quantities', 'Leak-tightness inspection cadence', 'Refrigerant movement log', 'F-gas / MARPOL compliance evidence'],
        requires: ['assets', 'env_monitoring'],
        backendPaths: ['/api/refrigeration'],
    },
];

/**
 * Group modules by category (stable order for the UI).
 */
const CATEGORY_ORDER = [
    'Foundation', 'Operations', 'Safety', 'Quality',
    'Vendor', 'Finance', 'Analytics', 'Advanced', 'Vertical',
];

/**
 * Tier inclusion rules: each tier includes everything in the tiers below it,
 * plus the modules whose own `tier` matches this one.
 */
const TIER_ORDER = ['Free', 'Starter', 'Professional', 'Enterprise'];

function tierRank(t) {
    const r = TIER_ORDER.indexOf(t);
    return r < 0 ? 0 : r;
}

/**
 * Returns the list of modules granted at `tier` (includes everything from
 * lower tiers). Each entry is a fresh copy — safe to mutate on the licence.
 */
function modulesForTier(tier) {
    const cutoff = tierRank(tier);
    return ANCORH_MODULES
        .filter((m) => tierRank(m.tier) <= cutoff)
        .map((m) => ({ ...m }));
}

/** Returns the full enriched module list, unchanged — for admin surfaces. */
function allModules() {
    return ANCORH_MODULES.map((m) => ({ ...m }));
}

/** Returns one module by key, or null. */
function moduleByKey(key) {
    const m = ANCORH_MODULES.find((x) => x.key === key);
    return m ? { ...m } : null;
}

module.exports = {
    ANCORH_MODULES,
    CATEGORY_ORDER,
    TIER_ORDER,
    modulesForTier,
    allModules,
    moduleByKey,
};
