/**
 * Overdue-task escalation rules by priority (SRS F8).
 *   notifySupervisor           when the task passes its due time (FR-8.2)
 *   escalateToAdminAfterMinutes  further escalation to Central Admin if still unresolved
 *                                this many minutes after the supervisor was alerted (FR-8.3)
 * Every unresolved task past its due time is marked Overdue, whatever its priority.
 */
const ESCALATION_RULES = {
  High: { notifySupervisor: true, escalateToAdminAfterMinutes: 30 },
  Medium: { notifySupervisor: true, escalateToAdminAfterMinutes: null },
  Low: { notifySupervisor: false, escalateToAdminAfterMinutes: null },
};

// How often the server checks for overdue tasks (FR-8.5, default one minute)
const ESCALATION_CHECK_SECONDS = Number(process.env.ESCALATION_CHECK_SECONDS) || 60;

module.exports = { ESCALATION_RULES, ESCALATION_CHECK_SECONDS };