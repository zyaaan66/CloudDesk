/** The only settings the API accepts. Secrets must never be added here. */
export interface SettingDef {
  key: string;
  description: string;
  default: number;
  min: number;
  max: number;
}

export const SETTINGS_REGISTRY: SettingDef[] = [
  {
    key: 'ticket.reopen_window_days',
    description: 'Days after closing during which a ticket can be reopened',
    default: 7,
    min: 0,
    max: 90,
  },
  {
    key: 'sla.warning_threshold_percent',
    description: 'Percentage of the SLA window after which a warning is sent',
    default: 80,
    min: 50,
    max: 99,
  },
];
